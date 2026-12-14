// Draws the unit map as SVG, with zoom and drag. It knows nothing about hunting data.

const WIDTH = 768;

export function createMap(svg, geojson, cities, { onPick, onHover }) {
  const { project, height } = projection(geojson);
  const units = new Map();

  svg.innerHTML = '<g class="shapes"></g><g class="labels"></g><defs></defs>';
  const [shapes, labels, patterns] = svg.children;
  for (const { properties, geometry } of geojson.features) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const rings = polygons.flat().map((ring) => ring.map(project));
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', rings.map((ring) => `M${ring.map((p) => p.map((n) => n.toFixed(1))).join('L')}Z`).join(''));
    path.dataset.unit = properties.unit;
    shapes.append(path);
    units.set(properties.unit, { path, box: bounds(rings.flat()), center: centerOf(rings) });
  }

  let view = { x: 0, y: 0, width: WIDTH };
  const zoomedOut = () => view.width > WIDTH - 1;

  function draw() {
    const scale = view.width / (svg.clientWidth || WIDTH); // map units per screen pixel
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${(view.width * height) / WIDTH}`);
    for (const pattern of patterns.children) { // stripes stay the same width at any zoom
      pattern.setAttribute('patternTransform', `rotate(45) scale(${scale})`);
    }
    svg.style.touchAction = zoomedOut() ? 'auto' : 'none'; // let phones scroll past the whole map
    const text = (x, y, label, anchor = 'middle') => (
      `<text x="${x}" y="${y}" font-size="${13 * scale}" stroke-width="${3.5 * scale}" text-anchor="${anchor}">${label}</text>`
    );
    if (view.width > WIDTH * 0.55) {
      const small = svg.clientWidth < 520;
      labels.innerHTML = cities.filter(([, , , always]) => always || !small).map(([name, lon, lat]) => {
        const [x, y] = project([lon, lat]);
        const anchor = x < WIDTH * 0.2 ? 'start' : 'middle';
        return `<circle cx="${x}" cy="${y}" r="${3 * scale}"/>${text(x, y - 7 * scale, name, anchor)}`;
      }).join('');
    } else {
      labels.innerHTML = [...units].filter(([, { box }]) => (box[2] - box[0]) / scale > 30)
        .map(([unit, { center }]) => text(center[0], center[1] + 4 * scale, unit)).join('');
    }
  }

  function moveTo(centerX, centerY, width) {
    const w = Math.min(WIDTH, Math.max(90, width));
    const h = (w * height) / WIDTH;
    view = {
      x: Math.max(0, Math.min(WIDTH - w, centerX - w / 2)),
      y: Math.max(0, Math.min(height - h, centerY - h / 2)),
      width: w,
    };
    draw();
  }

  function zoom(factor) {
    moveTo(view.x + view.width / 2, view.y + (view.width * height) / WIDTH / 2, view.width * factor);
  }

  function fit(wanted) {
    const boxes = wanted.map((unit) => units.get(unit)?.box).filter(Boolean);
    if (!boxes.length) return;
    const [x1, y1, x2, y2] = bounds(boxes.flatMap(([a, b, c, d]) => [[a, b], [c, d]]));
    const width = Math.max(230, (x2 - x1) * 1.7, ((y2 - y1) * 1.7 * WIDTH) / height);
    moveTo((x1 + x2) / 2, (y1 + y2) / 2, width);
  }

  // A fill with light slanted lines over a color
  function striped(color) {
    const id = `striped-${color.slice(1)}`;
    if (!document.getElementById(id)) {
      patterns.innerHTML += `<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse">
        <rect width="9" height="9" fill="${color}"/><rect width="3" height="9" fill="#fffaf0"/></pattern>`;
      draw();
    }
    return `url(#${id})`;
  }

  let drag = null;
  svg.onpointerdown = (event) => {
    drag = { x: event.clientX, y: event.clientY, view, moved: false, unit: event.target.dataset.unit };
  };
  svg.onpointermove = (event) => {
    if (drag) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) > 6) drag.moved = true;
      if (drag.moved && !zoomedOut()) {
        const scale = view.width / svg.clientWidth;
        const h = (view.width * height) / WIDTH;
        moveTo(drag.view.x + view.width / 2 - dx * scale, drag.view.y + h / 2 - dy * scale, view.width);
      }
    }
    const { unit } = event.target.dataset;
    onHover(event.pointerType === 'mouse' && unit && !drag?.moved ? Number(unit) : null, event);
  };
  svg.onpointerup = () => {
    if (drag && !drag.moved && drag.unit) onPick(Number(drag.unit));
    drag = null;
  };
  svg.onpointercancel = () => { drag = null; };
  svg.onpointerleave = () => { drag = null; onHover(null); };
  new ResizeObserver(draw).observe(svg);

  return {
    has: (unit) => units.has(unit),
    unitNumbers: [...units.keys()],
    zoom,
    fit,
    striped,
    wholeState: () => moveTo(0, 0, WIDTH),
    paint(colorOf, outlined) {
      for (const [unit, { path }] of units) {
        path.setAttribute('fill', colorOf(unit));
        path.classList.toggle('outlined', outlined.has(unit));
        if (outlined.has(unit)) shapes.append(path); // on top, so its outline isn't covered
      }
    },
  };
}

// Degrees to map units. Good enough for one state: a degree east is shorter than one north.
function projection(geojson) {
  const points = geojson.features.flatMap(({ geometry }) => geometry.coordinates.flat(geometry.type === 'Polygon' ? 1 : 2));
  const [west, south, east, north] = bounds(points);
  const narrow = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const scale = WIDTH / ((east - west) * narrow);
  return {
    height: (north - south) * scale,
    project: ([lon, lat]) => [(lon - west) * narrow * scale, (north - lat) * scale],
  };
}

function bounds(points) {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
  }
  return [x1, y1, x2, y2];
}

// The middle of the largest part of a unit, for its number.
function centerOf(rings) {
  let best = { area: 0 };
  for (const ring of rings) {
    let [area, x, y] = [0, 0, 0];
    ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length];
      const cross = ax * by - bx * ay;
      area += cross / 2; x += (ax + bx) * cross; y += (ay + by) * cross;
    });
    if (Math.abs(area) > Math.abs(best.area)) best = { area, x: x / (6 * area), y: y / (6 * area) };
  }
  return [best.x, best.y];
}
