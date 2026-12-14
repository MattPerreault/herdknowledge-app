// Everything on the home page that is specific to Colorado.

// What the season part of a hunt code means, from "How to Read Hunt Codes" in CPW's brochure.
const SEASONS = {
  E: 'early season', K: 'youth only', L: 'late season', P: 'private land only',
  S: 'special season', V: 'nonresidents only', W: 'Ranching for Wildlife', J: 'Ranching for Wildlife',
};
const RIFLE_SEASONS = { 1: '1st season', 2: '2nd season', 3: '3rd season', 4: '4th season' };

// Limits on over-the-counter tags, by year, from the elk pages of CPW's brochure. Our data doesn't
// have these, so check them each year.

// Tags that only some hunters can buy (2025: pages 38 and 39).
const BUYERS = {
  2025: { EE000U1A: 'residents', EF000U1A: 'residents', EE087U1A: 'nonresidents' },
};
// Units where a tag is only valid on private land (2025: page 40, bull rifle, 2nd and 3rd seasons).
const PRIVATE_2025 = [3, 4, 5, 11, 12, 13, 14, 23, 24, 131, 211, 214, 231, 301, 441];
const PRIVATE_LAND = {
  2025: { EM000U2R: PRIVATE_2025, EM000U3R: PRIVATE_2025 },
};

export const COLORADO = {
  code: 'co',
  name: 'Colorado',
  map: '/static/maps/co-units.geojson',

  // name, longitude, latitude, shown on small screens
  cities: [
    ['Denver', -104.99, 39.74, true],
    ['Grand Junction', -108.55, 39.06, true],
    ['Durango', -107.88, 37.28, true],
    ['Steamboat Springs', -106.83, 40.48, true],
    ['Gunnison', -106.93, 38.54, false],
    ['Pueblo', -104.61, 38.25, false],
    ['Fort Collins', -105.08, 40.59, false],
    ['Alamosa', -105.87, 37.47, false],
  ],

  seasonName(hunt) {
    const [letter, number] = hunt.season;
    if (hunt.take_type === 'rifle' && 'OU'.includes(letter)) return RIFLE_SEASONS[number];
    return SEASONS[letter];
  },

  // 'residents', 'nonresidents' or undefined for everyone
  buyers: (hunt, year) => BUYERS[year]?.[hunt.code],
  // The units where this tag is only valid on private land
  privateUnits: (hunt, year) => PRIVATE_LAND[year]?.[hunt.code] ?? [],

  tagNote: 'Some units have other limits, such as public land only. Check the CPW brochure before '
    + 'you buy.',
  byUnitNote: 'CPW stopped reporting harvest by unit after 2024. From 2025, its numbers are for '
    + 'each hunt, and a hunt can cover many units.',

  // Where people can check the numbers: [label, address]
  sources(species, year, hasHunts) {
    const links = [[
      'Harvest and herd reports',
      `https://cpw.state.co.us/activities/hunting/big-game/hunting-${species}/${species}-statistics`,
    ]];
    if (hasHunts) {
      links.push([
        `${year} hunting brochure (large PDF)`,
        `https://spl.cde.state.co.us/artemis/nrserials/nr1431internet/nr1431${year}internet.pdf`,
      ]);
    }
    return links;
  },
};
