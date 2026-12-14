// Lookups over the data from /api/{state}/{species}. Nothing here touches the page.

export const SPECIES = {
  elk: { name: 'Elk', image: 'bull_elk', ratio: 'Bulls per 100 cows', sexes: { male: 'Bull', female: 'Cow' } },
  deer: { name: 'Deer', image: 'mule_deer', ratio: 'Bucks per 100 does', sexes: { male: 'Buck', female: 'Doe' } },
  pronghorn: { name: 'Pronghorn', image: 'pronghorn', ratio: 'Bucks per 100 does', sexes: { male: 'Buck', female: 'Doe' } },
};

const TAKE_TYPES = ['archery', 'muzzleloader', 'rifle', 'season choice'];

export const number = (value) => (value == null ? '–' : Math.round(value).toLocaleString('en-US'));
export const percent = (value) => (value == null ? '–' : `${Math.round(value)}%`);
export const capital = (text) => text[0].toUpperCase() + text.slice(1);
export const successOf = (row) => (row?.hunters ? (100 * row.harvest) / row.hunters : null);

export class SpeciesData {
  constructor(json, state) {
    this.state = state;
    this.species = json.species;
    this.byYear = json.years;
    this.years = Object.keys(json.years).map(Number);
    this.unitYears = this.years.filter((year) => Object.keys(json.years[year].units).length);
    for (const year of this.years) {
      for (const hunt of json.years[year].hunts) {
        hunt.buyers = state.buyers(hunt, year);
        hunt.private_units = state.privateUnits(hunt, year);
      }
    }
    this.rows = {}; // year -> take type -> unit -> row
    for (const year of this.years) {
      this.rows[year] = {};
      for (const [take, rows] of Object.entries(json.years[year].units)) {
        this.rows[year][take] = new Map(rows.map((row) => [row.unit, row]));
      }
    }
  }

  // From some years, the state reports harvest by hunt and not by unit.
  hasUnits(year) { return this.unitYears.includes(year); }

  takeTypes(year) {
    return TAKE_TYPES.filter((take) => this.byYear[year].totals.take_types[take]);
  }

  units(year, take) { return [...(this.rows[year][take]?.values() ?? [])]; }
  unit(year, take, unit) { return this.rows[year]?.[take]?.get(unit); }
  herds(year) { return this.byYear[year].herds; }
  herdOf(year, unit) { return this.herds(year).find((herd) => herd.units.includes(unit)); }
  total(year, take) { return this.byYear[year].totals.take_types[take]; }
  herdTotal(year) { return this.byYear[year].totals.herd_size; }

  hunts(year, take, unit = null) {
    return this.byYear[year].hunts
      .filter((hunt) => hunt.take_type === take && (unit == null || hunt.units.includes(unit)))
      .sort((a, b) => b.over_the_counter - a.over_the_counter || b.hunters - a.hunters);
  }

  hunt(year, code) { return this.byYear[year].hunts.find((hunt) => hunt.code === code); }

  // The best tag in each unit that has a hunt: 'otc' for everyone, 'residents' or 'nonresidents' for
  // over the counter to them only, 'private' for over the counter on private land only, or 'draw'
  tags(year, take) {
    const tags = new Map();
    for (const hunt of this.hunts(year, take)) { // over-the-counter hunts come first
      for (const unit of hunt.units) {
        const tag = !hunt.over_the_counter ? 'draw'
          : hunt.private_units.includes(unit) ? 'private' : hunt.buyers ?? 'otc';
        const other = tags.get(unit);
        if (!other || other === 'private') {
          if (tag !== 'draw' || !other) tags.set(unit, tag);
        } else if (!['draw', 'private', other].includes(tag)) {
          tags.set(unit, 'otc'); // one tag for residents and one for nonresidents
        }
      }
    }
    return tags;
  }

  tagName(hunt) {
    if (!hunt.over_the_counter) return 'Draw';
    return hunt.buyers ? `Over the counter, ${hunt.buyers} only` : 'Over the counter';
  }

  huntName(hunt) {
    const sex = SPECIES[this.species].sexes[hunt.sex] ?? 'Either sex';
    return [sex, this.state.seasonName(hunt)].filter(Boolean).join(', ');
  }
}

// The statistics a map can show. `of` gives one unit's value.
export const SHOW = {
  hunters: { label: 'Hunters', format: number, of: (d, v, unit) => d.unit(v.year, v.take, unit)?.hunters },
  harvest: { label: 'Harvest', format: number, of: (d, v, unit) => d.unit(v.year, v.take, unit)?.harvest },
  success: { label: 'Success rate', format: percent, of: (d, v, unit) => d.unit(v.year, v.take, unit)?.success_percent },
  tags: { label: 'OTC or draw tags' },
  herd: { label: 'Herd size', format: number, of: (d, v, unit) => d.herdOf(v.year, unit)?.estimate },
};

export const showOptions = (data, year) => (
  data.hasUnits(year) ? ['hunters', 'harvest', 'success', 'herd'] : ['tags', 'herd']
);
