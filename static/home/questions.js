// Suggested questions, answered from the loaded data without AI. Each is [question, answer()].
// An answer has text, columns and rows for the table, and the units to outline on the map.

import { SPECIES, capital, number, percent, successOf } from './data.js';

const UNIT_COLUMNS = [{ label: 'Unit', text: true }, { label: 'Hunters' }, { label: 'Harvest' }, { label: 'Success', format: percent }];
const YEAR_COLUMN = { label: 'Year', format: String };

const unitRow = (row) => ({ cells: [row.unit, row.hunters, row.harvest, row.success_percent], unit: row.unit });
const change = (from, to) => (from === to ? `stayed at ${number(from)}` : `${to > from ? 'rose' : 'fell'} from ${number(from)} to ${number(to)}`);
const top = (rows, value, count = 5) => [...rows].sort((a, b) => value(b) - value(a)).slice(0, count);

export const HUNT_COLUMNS = [
  { label: 'Hunt', text: true }, { label: 'Hunters' }, { label: 'Success', format: percent },
  { label: 'Tag', text: true, wide: true }, { label: 'Units' },
];
export const huntRow = (data, hunt) => ({
  cells: [`${data.huntName(hunt)} (${hunt.code})`, hunt.hunters, successOf(hunt),
    data.tagName(hunt), hunt.units.length],
  hunt: hunt.code,
  units: hunt.units,
});

export function suggestedQuestions(data, view) {
  const questions = view.unit == null ? statewide(data, view) : aboutUnit(data, view);
  return questions.filter(Boolean);
}

function statewide(data, { year, take }) {
  const species = SPECIES[data.species].name.toLowerCase();
  const ratio = SPECIES[data.species].ratio;
  const mostBulls = [`Which herds have the most ${ratio.toLowerCase()}?`, () => {
    const herds = top(data.herds(year).filter((h) => h.males_per_100_females && h.estimate >= 1000), (h) => h.males_per_100_females);
    return {
      text: `Among herds of at least 1,000 ${species}, ${year}.`,
      columns: [{ label: 'Herd', text: true }, { label: ratio }, { label: 'Herd size' }, { label: 'Units' }],
      rows: herds.map((h) => ({ cells: [h.name, h.males_per_100_females, h.estimate, h.units.length], units: h.units })),
      outline: herds.flatMap((h) => h.units),
    };
  }];

  if (!data.hasUnits(year)) {
    return [
      [`Where can I hunt ${species} over the counter? (${take})`, () => {
        const hunts = data.hunts(year, take).filter((hunt) => hunt.over_the_counter);
        const units = [...new Set(hunts.flatMap((hunt) => hunt.units))];
        const tags = [...data.tags(year, take).values()];
        const limits = [['residents', 'for residents only'], ['private', 'private land only']]
          .map(([tag, meaning]) => [tags.filter((t) => t === tag).length, meaning])
          .filter(([count]) => count).map(([count, meaning]) => ` ${count} of them are ${meaning}.`).join('');
        return {
          text: hunts.length
            ? `${units.length} units have over-the-counter ${take} tags, outlined on the map.${limits} ${data.state.tagNote}`
            : `Nowhere. Every ${take} ${species} hunt needed a draw tag in ${year}.`,
          columns: hunts.length ? HUNT_COLUMNS : [],
          rows: hunts.map((hunt) => huntRow(data, hunt)),
          outline: units,
        };
      }],
      [`Which ${take} hunts had the best success?`, () => {
        const hunts = top(data.hunts(year, take).filter((h) => h.hunters >= 50 && !h.few_responses), successOf);
        return {
          text: 'Among hunts with at least 50 hunters. The best hunts are often the hardest tags to draw.',
          columns: HUNT_COLUMNS,
          rows: hunts.map((hunt) => huntRow(data, hunt)),
          outline: hunts.flatMap((hunt) => hunt.units),
        };
      }],
      mostBulls,
    ];
  }

  const rows = data.units(year, take);
  const first = data.unitYears.find((y) => data.units(y, take).length);
  return [
    [`Which 5 units had the most ${take} ${species} hunters?`, () => {
      const most = top(rows, (row) => row.hunters);
      return {
        text: `Unit ${most[0].unit} had the most in ${year}, with ${number(most[0].hunters)} ${take} hunters.`,
        columns: UNIT_COLUMNS, rows: most.map(unitRow), outline: most.map((row) => row.unit),
      };
    }],
    [`Where was ${take} success highest?`, () => {
      const best = top(rows.filter((row) => row.hunters >= 50), (row) => row.success_percent);
      return {
        text: `Among units with at least 50 ${take} hunters in ${year}.`,
        columns: UNIT_COLUMNS, rows: best.map(unitRow), outline: best.map((row) => row.unit),
      };
    }],
    year > first && [`Where has ${take} pressure dropped most since ${first}?`, () => {
      const drops = rows.map((row) => ({ unit: row.unit, now: row.hunters, then: data.unit(first, take, row.unit)?.hunters }))
        .filter((row) => row.then != null);
      const most = top(drops, (row) => row.then - row.now);
      return {
        text: `Unit ${most[0].unit} ${change(most[0].then, most[0].now)} ${take} hunters.`,
        columns: [{ label: 'Unit', text: true }, { label: String(first) }, { label: String(year) }, { label: 'Change' }],
        rows: most.map((row) => ({ cells: [row.unit, row.then, row.now, row.now - row.then], unit: row.unit })),
        outline: most.map((row) => row.unit),
      };
    }],
    mostBulls,
  ];
}

function aboutUnit(data, { year, take, unit }) {
  const species = SPECIES[data.species].name.toLowerCase();
  const herd = data.herdOf(year, unit);

  const herdHistory = herd && [`How has the ${herd.name} herd changed?`, () => {
    const history = data.years.map((y) => [y, data.herds(y).find((h) => h.id === herd.id)]).filter(([, h]) => h);
    const [[from, then], [to, now]] = [history[0], history.at(-1)];
    return {
      text: `The herd ${change(then.estimate, now.estimate)} between ${from} and ${to}.`,
      columns: [YEAR_COLUMN, { label: 'Herd size' }, { label: SPECIES[data.species].ratio }],
      rows: history.map(([y, h]) => ({ cells: [y, h.estimate, h.males_per_100_females] })),
      outline: herd.units,
    };
  }];

  const takeTypes = data.takeTypes(year);
  if (!data.hasUnits(year)) {
    return [
      [`What can I hunt ${species} with in unit ${unit}?`, () => {
        const open = takeTypes.map((type) => [type, data.hunts(year, type, unit)]).filter(([, hunts]) => hunts.length);
        return {
          text: open.length ? `Hunts valid in unit ${unit} in ${year}.` : `CPW lists no ${species} hunts here in ${year}.`,
          columns: open.length ? [{ label: 'Take type', text: true }, { label: 'Hunts' }, { label: 'Over the counter' }, { label: 'Draw' }] : [],
          rows: open.map(([type, hunts]) => {
            const otc = hunts.filter((hunt) => hunt.over_the_counter).length;
            return { cells: [capital(type), hunts.length, otc, hunts.length - otc] };
          }),
          outline: [unit],
        };
      }],
      herdHistory,
    ];
  }

  return [
    [`How has ${take} changed in unit ${unit}?`, () => {
      const history = data.unitYears.map((y) => [y, data.unit(y, take, unit)]).filter(([, row]) => row);
      const [then, now] = [history[0]?.[1], history.at(-1)?.[1]];
      return {
        text: history.length > 1
          ? `${capital(take)} hunters ${change(then.hunters, now.hunters)} between ${history[0][0]} and ${history.at(-1)[0]}. Harvest ${change(then.harvest, now.harvest)}.`
          : `CPW doesn't list enough years of ${take} for this unit.`,
        columns: [YEAR_COLUMN, ...UNIT_COLUMNS.slice(1)],
        rows: history.map(([y, row]) => ({ cells: [y, ...unitRow(row).cells.slice(1)] })),
        outline: [unit],
      };
    }],
    herd?.units.length > 1 && [`How do units in the ${herd.name} herd compare?`, () => {
      const rows = top(herd.units.map((u) => data.unit(year, take, u)).filter(Boolean), (row) => row.success_percent, Infinity);
      return {
        text: `${capital(take)}, ${year}. These units share one herd of ${number(herd.estimate)} ${species}.`,
        columns: UNIT_COLUMNS, rows: rows.map(unitRow), outline: herd.units,
      };
    }],
    herdHistory,
  ];
}
