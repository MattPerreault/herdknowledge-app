// The home page: reads the choices, then draws the map, side panel and table from them.

import { COLORADO as STATE } from './colorado.js';
import { SHOW, SPECIES, SpeciesData, capital, number, percent, showOptions, successOf } from './data.js';
import { createMap } from './map.js';
import { HUNT_COLUMNS, huntRow, suggestedQuestions } from './questions.js';

const RAMP = ['#e3e6cf', '#b9c5a3', '#8ca078', '#5f7a52', '#34502f'];
const NO_DATA = '#efdfc0';
const TAGS = {
  otc: { color: '#dfbb78', label: 'Over the counter' },
  private: { color: '#dfbb78', striped: true, label: 'Over the counter, private land only' },
  residents: { color: '#aaa565', label: 'Over the counter, residents only' },
  nonresidents: { color: '#c9b48f', label: 'Over the counter, nonresidents only' },
  draw: { color: '#5f7a52', label: 'Draw only' },
  none: { color: NO_DATA, label: 'No hunts listed' },
};
const SHORT_TABLE = 10;

const $ = (id) => document.getElementById(id);
const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const isWide = () => window.innerWidth >= 900;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

// Brings the map back on screen after a tap further down the page changes it.
function lookAtMap() {
  const { top } = $('map').getBoundingClientRect();
  if (top >= 0 && top < window.innerHeight / 3) return;
  $('map').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
}

// What the visitor has chosen. These are also kept in the page address.
const view = { species: 'elk', show: null, take: 'archery', year: null, unit: null };
// What is open right now, and is forgotten when a choice changes.
const open = { hunt: null, outline: [], answer: null, sort: null, allRows: false, allHunts: false };

let map;
let data;
const loaded = new Map();

// ---- Choices ----

function readAddress() {
  const params = new URLSearchParams(location.search);
  if (SPECIES[params.get('species')]) view.species = params.get('species');
  view.show = params.get('show') ?? view.show;
  view.take = params.get('take') ?? view.take;
  view.year = Number(params.get('year')) || null;
  view.unit = Number(params.get('unit')) || null;
}

function saveAddress() {
  const params = new URLSearchParams({ species: view.species, show: view.show, take: view.take, year: view.year });
  if (view.unit != null) params.set('unit', view.unit);
  history.replaceState(null, '', `?${params}`);
}

// Not every choice exists for every species and year, so move to the nearest one that does.
function fixChoices() {
  if (!data.years.includes(view.year)) {
    // The latest year, or the latest one that has what the address asks to show
    view.year = data.years.findLast((year) => showOptions(data, year).includes(view.show)) ?? data.years.at(-1);
  }
  const shows = showOptions(data, view.year);
  if (!shows.includes(view.show)) [view.show] = shows;
  const takes = data.takeTypes(view.year);
  if (takes.length && !takes.includes(view.take)) [view.take] = takes;
  if (!map.has(view.unit)) view.unit = null;
}

function choose(changes) {
  Object.assign(view, changes);
  Object.assign(open, { hunt: null, outline: [], answer: null, sort: null, allHunts: false });
  fixChoices();
  render();
}

async function chooseSpecies(species) {
  try {
    if (!loaded.has(species)) {
      const response = await fetch(`/api/${STATE.code}/${species}`);
      if (!response.ok) throw new Error(`Status ${response.status}`);
      loaded.set(species, new SpeciesData(await response.json(), STATE));
    }
  } catch {
    $('map-title').textContent = "The numbers didn't load. Check your connection and try again.";
    return;
  }
  data = loaded.get(species);
  choose({ species });
}

function chooseUnit(unit) {
  choose({ unit });
  map.fit(view.show === 'herd' ? data.herdOf(view.year, unit)?.units ?? [unit] : [unit]);
}

function wholeState() {
  choose({ unit: null });
  map.wholeState();
}

// ---- Drawing ----

function render() {
  saveAddress();
  renderChoices();
  renderMap();
  renderPanel();
  renderQuestions();
  renderTable();
}

const option = (value, label, chosen) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${label}</option>`;

function renderChoices() {
  for (const button of $('species').children) {
    button.setAttribute('aria-pressed', button.dataset.species === view.species);
  }
  $('show').innerHTML = showOptions(data, view.year).map((show) => option(show, SHOW[show].label, view.show)).join('');
  $('take').innerHTML = data.takeTypes(view.year).map((take) => option(take, capital(take), view.take)).join('');
  $('year').innerHTML = [...data.years].reverse().map((year) => option(year, year, view.year)).join('');
  $('unit').value = view.unit ?? '';
}

function renderMap() {
  const name = SPECIES[view.species].name;
  const { outline } = open;
  const herd = view.show === 'herd' && view.unit != null && data.herdOf(view.year, view.unit);
  const chosen = herd ? herd.units : [view.unit];
  const outlined = new Set(outline.length ? outline : chosen);
  $('map-note').hidden = view.show !== 'tags';
  renderShowing();

  if (view.show === 'tags') {
    const tags = data.tags(view.year, view.take);
    const tagOf = (unit) => TAGS[tags.get(unit) ?? 'none'];
    $('map-title').textContent = `${name} ${view.take} tags, ${view.year}`;
    $('map-note').textContent = STATE.tagNote;
    map.paint((unit) => (tagOf(unit).striped ? map.striped(tagOf(unit).color) : tagOf(unit).color), outlined);
    const used = new Set(map.unitNumbers.map(tagOf));
    $('legend').innerHTML = Object.values(TAGS).filter((tag) => used.has(tag)).map((tag) => swatch(background(tag), tag.label)).join('');
    map.describe = (unit) => tagOf(unit).label;
    return;
  }

  const { of, label, format } = SHOW[view.show];
  const valueOf = (unit) => of(data, view, unit);
  const values = map.unitNumbers.map(valueOf).filter((value) => value > 0).sort((a, b) => a - b);
  // Five shades with about the same number of units in each.
  const limits = [...new Set([0.2, 0.4, 0.6, 0.8, 1].map((share) => values[Math.floor(share * (values.length - 1))]))];
  const shade = (value) => RAMP[RAMP.length - limits.length + limits.findIndex((limit) => value <= limit)];
  $('map-title').textContent = view.show === 'herd'
    ? `${name} herd size, ${view.year}`
    : `${name} ${view.take} ${label.toLowerCase()} by unit, ${view.year}`;
  map.paint((unit) => (valueOf(unit) == null ? NO_DATA : shade(valueOf(unit))), outlined);
  $('legend').innerHTML = (values.length ? limits : []).map((limit, i) => (
    swatch(shade(limit), i ? `${format(limits[i - 1] + 1)} to ${format(limit)}` : `Up to ${format(limit)}`)
  )).join('') + swatch(NO_DATA, 'No data');
  map.describe = (unit) => {
    const unitHerd = view.show === 'herd' && data.herdOf(view.year, unit);
    return valueOf(unit) == null ? 'no data' : `${format(valueOf(unit))} ${unitHerd ? `in the ${unitHerd.name} herd` : label.toLowerCase()}`;
  };
}

// Says which hunt is outlined, because the tap that opened it may have been in the table below.
function renderShowing() {
  $('showing').hidden = !open.hunt;
  if (!open.hunt) return;
  const hunt = data.hunt(view.year, open.hunt);
  const count = hunt.units.length;
  const where = !count ? "CPW's brochure doesn't list its units."
    : `Valid in the ${count === 1 ? 'unit' : `${count} units`} outlined below.`;
  $('showing').firstElementChild.innerHTML = `<strong>${escape(data.huntName(hunt))}, ${hunt.take_type} (${escape(hunt.code)}).</strong> ${where}`;
}

const background = ({ color, striped }) => (
  striped ? `repeating-linear-gradient(135deg, ${color} 0 4px, #fffaf0 4px 6px)` : color
);
const swatch = (color, label) => `<span><i style="background:${color}"></i>${label}</span>`;
const figures = (list) => `<dl class="figures">${list.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

function bars(valueOf, years, format = number) {
  const values = years.map((year) => [year, valueOf(year)]);
  const most = Math.max(1, ...values.map(([, value]) => value ?? 0));
  return values.map(([year, value]) => `
    <div class="bar ${year === view.year ? 'now' : ''}"><span>${year}</span>
    <b style="width:${(100 * (value ?? 0)) / most}%"></b><span>${format(value)}</span></div>`).join('');
}

function takeTypeTable(rowOf) {
  const rows = data.takeTypes(view.year).map((take) => [take, rowOf(take)]).filter(([, row]) => row);
  if (!rows.length) return '';
  return `<table><thead><tr><th>Take type</th><th>Hunters</th><th>Harvest</th><th>Success</th></tr></thead><tbody>
    ${rows.map(([take, row]) => `<tr class="${take === view.take ? 'chosen' : ''}"><td>${capital(take)}</td>
    <td>${number(row.hunters)}</td><td>${number(row.harvest)}</td><td>${percent(row.success_percent ?? successOf(row))}</td></tr>`).join('')}
    </tbody></table>`;
}

function renderPanel() {
  $('panel').innerHTML = (view.unit == null ? statePanel() : unitPanel()) + sources();
}

function statePanel() {
  const { name } = SPECIES[view.species];
  const byHerd = view.show === 'herd';
  const show = ['tags', 'herd'].includes(view.show) ? 'hunters' : view.show;
  const ofTotal = (total) => (total && (show === 'success' ? successOf(total) : total[show]));
  return `<h2>${STATE.name} ${name.toLowerCase()}</h2><p class="sub">Whole state, ${view.year}</p>
    ${takeTypeTable((take) => data.total(view.year, take))}
    ${figures([['Herd size after the hunt, all herds', number(data.herdTotal(view.year))]])}
    <h3>${byHerd ? 'Herd size' : `${capital(view.take)} ${SHOW[show].label.toLowerCase()}`} by year</h3>
    ${byHerd ? bars((year) => data.herdTotal(year), data.years) : bars((year) => ofTotal(data.total(year, view.take)), data.years, SHOW[show].format)}
    <p class="note">Tap a unit on the map, or type its number, to see its hunters and herd.</p>`;
}

function unitPanel() {
  const { unit, year, take } = view;
  const { properties } = map.features.get(unit);
  const herd = data.herdOf(year, unit);
  const byUnit = data.hasUnits(year);
  return `<div class="top"><h2>Unit ${unit}</h2><button class="ghost" data-do="whole-state">Whole state</button></div>
    <p class="sub">${escape(properties.county)} County, ${SPECIES[view.species].name.toLowerCase()}, ${year}</p>
    ${byUnit ? unitNumbers() : unitHunts()}
    ${herd ? herdSection(herd) : `<p class="note">CPW lists no herd estimate for this unit in ${year}.</p>`}
    ${unitHistory(unit, take, byUnit)}`;
}

function unitNumbers() {
  return takeTypeTable((take) => data.unit(view.year, take, view.unit))
    || `<p>CPW lists no hunters here in ${view.year}.</p>`;
}

function unitHunts() {
  const hunts = data.hunts(view.year, view.take, view.unit);
  const tag = TAGS[data.tags(view.year, view.take).get(view.unit) ?? 'none'];
  const shown = open.allHunts ? hunts : hunts.slice(0, 3);
  return `<span class="tag" style="background:${tag.color}" data-tag="${tag.label}">${tag.label}</span>
    ${hunts.length ? `<h3>${capital(view.take)} hunts valid here</h3>` : ''}
    ${shown.map(huntCard).join('')}
    ${hunts.length > 3 ? `<button class="ghost" data-do="all-hunts">${open.allHunts ? 'Show fewer' : `Show all ${hunts.length} hunts`}</button>` : ''}`;
}

function huntCard(hunt) {
  const { units } = hunt;
  const where = units.length === 1 ? 'In this unit only'
    : units.length > 12 ? `Hunters could choose from ${units.length} units`
      : `Shared across units ${units.join(', ')}`;
  return `<button class="hunt" data-hunt="${escape(hunt.code)}" aria-pressed="${open.hunt === hunt.code}">
    <b>${escape(data.huntName(hunt))}</b>
    <span><strong>${number(hunt.hunters)}</strong> hunters</span> <span><strong>${percent(successOf(hunt))}</strong> success</span>
    <span>${data.tagName(hunt)}</span>
    <small>${where}. Code ${escape(hunt.code)}.${hunt.private_units.includes(view.unit) ? ` Private land only in unit ${view.unit}.` : ''}${hunt.few_responses ? ' Few hunters answered the survey, so this is a rough estimate.' : ''}</small></button>`;
}

function herdSection(herd) {
  return `<h3>${escape(herd.name)} herd</h3>
    ${figures([['Herd size after the hunt', number(herd.estimate)], [SPECIES[view.species].ratio, number(herd.males_per_100_females)], ['Units in its range', herd.units.length]])}
    <p class="note">The estimate is for the whole herd, in ${herd.units.length > 1 ? 'units' : 'unit'} ${herd.units.join(', ')}.</p>
    ${view.show === 'herd' ? '' : '<button class="ghost" data-do="herd-range">Show the herd\'s range</button>'}`;
}

function unitHistory(unit, take, byUnit) {
  const show = ['harvest', 'success'].includes(view.show) ? view.show : 'hunters';
  const valueOf = (year) => SHOW[show].of(data, { year, take }, unit);
  const years = data.unitYears;
  if (!years.some((year) => valueOf(year) != null)) return '';
  return `<h3>${capital(take)} ${SHOW[show].label.toLowerCase()} in unit ${unit}</h3>${bars(valueOf, years, SHOW[show].format)}
    ${byUnit ? '' : `<p class="note">${STATE.byUnitNote}</p>`}`;
}

function sources() {
  const links = STATE.sources(view.species, view.year, !data.hasUnits(view.year));
  return `<div class="sources"><strong>Check these numbers at CPW</strong>
    ${links.map(([label, address]) => `<a href="${address}" target="_blank" rel="noopener">${label}</a>`).join('')}</div>`;
}

// ---- Questions and table ----

function renderQuestions() {
  $('ask-title').textContent = view.unit == null ? 'Compare or ask a question' : `Ask about unit ${view.unit}`;
  $('question').placeholder = view.unit == null ? 'Which units are getting better?' : `Is unit ${view.unit} getting better?`;
  $('suggestions').innerHTML = suggestedQuestions(data, view).map(([question]) => `<button type="button">${escape(question)}</button>`).join('');
}

function ranking() {
  const { name, ratio } = SPECIES[view.species];
  if (view.show === 'herd') {
    return {
      title: `${name} herds, ${view.year}`,
      columns: [{ label: 'Herd', text: true }, { label: 'Herd size' }, { label: ratio, wide: true }, { label: 'Units' }],
      rows: data.herds(view.year).map((herd) => ({ cells: [herd.name, herd.estimate, herd.males_per_100_females, herd.units.length], unit: herd.units[0], units: herd.units })),
      sortedBy: 1,
    };
  }
  if (view.show === 'tags') {
    return {
      title: `${name} ${view.take} hunts, ${view.year}`,
      text: 'Each row is one hunt. Tap one to see its units on the map above.',
      columns: HUNT_COLUMNS,
      rows: data.hunts(view.year, view.take).map((hunt) => huntRow(data, hunt)),
      sortedBy: 1,
    };
  }
  return {
    title: `${name} ${view.take} by unit, ${view.year}`,
    columns: [{ label: 'Unit', text: true }, { label: 'Hunters' }, { label: 'Harvest' }, { label: 'Success', format: percent }, { label: 'Herd', text: true, wide: true }],
    rows: data.units(view.year, view.take).map((row) => ({
      cells: [row.unit, row.hunters, row.harvest, row.success_percent, data.herdOf(view.year, row.unit)?.name], unit: row.unit,
    })),
    sortedBy: ['unit', 'hunters', 'harvest', 'success'].indexOf(view.show),
  };
}

function compare(a, b) {
  if (a == null || b == null) return (a == null) - (b == null);
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true });
}

function renderTable() {
  const table = open.answer ?? ranking();
  const ranked = !open.answer;
  const sort = open.sort ?? (ranked ? { column: table.sortedBy, down: true } : null);
  const rows = [...table.rows];
  if (sort) {
    rows.sort((a, b) => {
      const [x, y] = [a.cells[sort.column], b.cells[sort.column]];
      return x == null || y == null ? compare(x, y) : compare(x, y) * (sort.down ? -1 : 1);
    });
  }
  const isChosen = (row) => view.unit != null && (row.units ? row.units.includes(view.unit) : row.unit === view.unit);
  const numbered = rows.map((row, i) => ({ ...row, rank: i + 1, chosen: isChosen(row) }));
  const limit = ranked ? SHORT_TABLE : 25;
  // The chosen unit stays in the short table, with its rank.
  const shown = open.allRows ? numbered : [
    ...numbered.slice(0, limit),
    ...numbered.slice(limit).filter((row) => row.chosen).slice(0, 3).map((row, i) => ({ ...row, gap: !i })),
  ];

  const classes = (column) => `${column.text ? 'text' : ''} ${column.wide ? 'wide' : ''}`;
  const heading = (column, i) => {
    const sorted = sort?.column === i;
    return `<th class="${classes(column)}" ${sorted ? `aria-sort="${sort.down ? 'descending' : 'ascending'}"` : ''}>
      <button data-sort="${i}">${escape(column.label)}${sorted ? (sort.down ? ' ↓' : ' ↑') : ''}</button></th>`;
  };
  const cell = (row, i) => {
    const column = table.columns[i];
    const value = row.cells[i];
    const text = typeof value === 'number' ? (column.format ?? number)(value) : escape(value ?? '–');
    if (i > 0 || (row.unit == null && !row.hunt)) return text;
    return `<button ${row.hunt ? `data-hunt="${escape(row.hunt)}"` : `data-unit="${row.unit}"`}>${text}</button>`;
  };

  $('table').innerHTML = `<h3>${escape(table.title)}</h3>${table.text ? `<p>${escape(table.text)}</p>` : ''}
    ${table.columns.length ? `<div class="scroll"><table>
      <thead><tr>${ranked ? '<th class="rank">#</th>' : ''}${table.columns.map(heading).join('')}</tr></thead>
      <tbody>${shown.map((row) => `<tr class="${row.chosen ? 'chosen' : ''} ${row.gap ? 'gap' : ''} ${row.hunt && row.hunt === open.hunt ? 'open' : ''}">
        ${ranked ? `<td class="rank">${row.rank}</td>` : ''}
        ${row.cells.map((_, i) => `<td class="${classes(table.columns[i])}">${cell(row, i)}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>` : ''}
    <div class="actions">
      ${rows.length > limit ? `<button class="ghost" data-do="all-rows">${open.allRows ? `Show the first ${limit}` : `Show all ${rows.length}`}</button>` : ''}
      ${ranked ? '' : '<button class="ghost" data-do="back">Back to the full list</button>'}
      <button class="ghost narrow-only" data-do="to-map">See on the map</button>
    </div>`;
}

function showAnswer(title, answer) {
  const { outline = [], ...table } = answer;
  Object.assign(open, { answer: { title, ...table }, outline, hunt: null, sort: null, allRows: false });
  if (outline.length) map.fit(outline);
  renderMap();
  renderTable();
  renderPanel();
  if (!isWide()) $('table').scrollIntoView({ block: 'start' });
}

async function askTyped(question) {
  const waiting = { title: question, text: 'Looking that up…', columns: [], rows: [] };
  showAnswer(question, waiting);
  const { answer } = open;
  let reply;
  try {
    const response = await fetch('/ask', { method: 'POST', body: new URLSearchParams({ question }) });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    reply = await response.json();
  } catch {
    reply = { error: 'Search is temporarily unavailable. The map and suggested questions still work.' };
  }
  if (open.answer !== answer) return; // they moved on while waiting
  showAnswer(question, reply.error ? { text: reply.error, columns: [], rows: [] } : typedAnswer(reply));
}

// Turns whatever the AI's query returned into a table, and outlines its units on the map.
function typedAnswer({ columns, rows }) {
  if (!rows.length) return { text: 'No results found.', columns: [], rows: [] };
  const unitColumn = columns.indexOf('unit');
  const unitsColumn = columns.indexOf('valid_units');
  const isLabel = (column) => /year|unit|dau/.test(column); // numbers that are names, so no commas
  const units = new Set(rows.flatMap((row) => [
    ...(unitColumn >= 0 ? [row[unitColumn]] : []),
    ...(unitsColumn >= 0 ? String(row[unitsColumn] ?? '').split(', ').map(Number) : []),
  ]).filter((unit) => map.has(unit)));
  const all = columns.map((column, i) => ({
    index: i,
    label: capital(column.replaceAll('_', ' ')),
    text: rows.some((row) => typeof row[i] === 'string'),
    format: isLabel(column) ? String : (value) => value.toLocaleString('en-US', { maximumFractionDigits: 1 }),
  }));
  const plain = (value) => (typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value);
  // A value that is the same on every row, such as the species, goes above the table. On a phone
  // it would push the numbers off the screen.
  const same = rows.length > 1
    ? all.filter(({ index }) => rows.every((row) => row[index] != null && row[index] === rows[0][index])) : [];
  const shown = same.length < all.length ? all.filter((column) => !same.includes(column)) : all;
  return {
    text: shown === all ? '' : same.map(({ index, label, format }) => {
      const value = plain(rows[0][index]);
      return `${label}: ${typeof value === 'number' ? format(value) : value}`;
    }).join(' · '),
    columns: shown,
    rows: rows.map((row) => ({ cells: shown.map(({ index }) => plain(row[index])) })),
    outline: units.size < map.unitNumbers.length / 2 ? [...units] : [], // outlining everything says nothing
  };
}

function showHunt(code) {
  const { units } = data.hunt(view.year, code);
  Object.assign(open, { hunt: code, outline: units });
  if (units.length) map.fit(units);
  renderMap();
  renderPanel();
  renderTable();
  $('showing').focus({ preventScroll: true });
  lookAtMap();
}

function clearHunt() {
  Object.assign(open, { hunt: null, outline: [] });
  if (view.unit == null) map.wholeState(); else map.fit([view.unit]);
  renderMap();
  renderPanel();
  renderTable();
}

// ---- Start ----

const ACTIONS = {
  'whole-state': wholeState,
  'all-hunts': () => { open.allHunts = !open.allHunts; renderPanel(); },
  'all-rows': () => { open.allRows = !open.allRows; renderTable(); },
  back: () => choose({}),
  'to-map': lookAtMap,
  'herd-range': () => {
    choose({ show: 'herd' }); // outlines the unit's whole herd
    map.fit(data.herdOf(view.year, view.unit).units);
    lookAtMap();
  },
  'clear-hunt': clearHunt,
};

function listen() {
  $('species').onclick = (event) => {
    const button = event.target.closest('button');
    if (button) chooseSpecies(button.dataset.species);
  };
  $('show').onchange = (event) => choose({ show: event.target.value });
  $('take').onchange = (event) => choose({ take: event.target.value });
  $('year').onchange = (event) => choose({ year: Number(event.target.value) });
  $('unit').onchange = ({ target }) => {
    if (!target.value.trim()) { wholeState(); return; }
    const unit = Number(target.value);
    if (map.has(unit)) { chooseUnit(unit); return; }
    target.setCustomValidity(`${STATE.name} has no unit ${target.value}`);
    target.reportValidity();
  };
  $('unit').oninput = ({ target }) => target.setCustomValidity('');
  $('zoom-in').onclick = () => map.zoom(0.6);
  $('zoom-out').onclick = () => map.zoom(1.7);

  $('main').onclick = (event) => {
    const { dataset } = event.target.closest('button') ?? {};
    if (!dataset) return;
    if (dataset.do) ACTIONS[dataset.do]();
    else if (dataset.hunt) {
      // Tapping an open hunt in the side panel closes it. In the table it goes back to the map.
      const closing = open.hunt === dataset.hunt && event.target.closest('#panel');
      if (closing) clearHunt(); else showHunt(dataset.hunt);
    }
    else if (dataset.sort) {
      const column = Number(dataset.sort);
      const heading = event.target.closest('th').getAttribute('aria-sort');
      open.sort = { column, down: heading ? heading === 'ascending' : column > 0 };
      renderTable();
    } else if (dataset.unit) {
      chooseUnit(Number(dataset.unit));
      lookAtMap();
    }
  };
  $('suggestions').onclick = (event) => {
    const found = suggestedQuestions(data, view).find(([question]) => question === event.target.textContent);
    if (found) showAnswer(found[0], found[1]());
  };
  $('ask').onsubmit = (event) => {
    event.preventDefault();
    const question = $('question').value.trim();
    if (question) askTyped(question);
  };
}

function hover(unit, event) {
  $('tip').hidden = unit == null;
  if (unit == null) return;
  $('tip').textContent = `Unit ${unit}: ${map.describe(unit)}`;
  $('tip').style.left = `${Math.min(event.clientX + 14, innerWidth - 250)}px`;
  $('tip').style.top = `${event.clientY + 16}px`;
}

async function start() {
  readAddress();
  try {
    const response = await fetch(STATE.map);
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const geojson = await response.json();
    map = createMap($('units'), geojson, STATE.cities, { onPick: chooseUnit, onHover: hover });
    map.features = new Map(geojson.features.map((feature) => [feature.properties.unit, feature]));
  } catch {
    $('map-title').textContent = "The map didn't load. Refresh the page to try again.";
    return;
  }
  await chooseSpecies(view.species);
  if (!data) return;
  listen();
  if (view.unit != null) chooseUnit(view.unit);
}

start();
