# 002: Map-first home page

**Type:** Feature | **Priority:** P1 | **Status:** Home page built
**Depends on:** 001, and pipeline specs 003 and 004 (all done)

## Goal
Someone arrives with a species and a place in mind, and gets the numbers in a tap or two,
mostly on a phone. Lookups and suggested questions use no AI, so they cost nothing and keep
working when the OpenAI credit runs out. AI is only for questions people type.

It is a quick, first look for someone new to hunting or new to Colorado: where tags are sold over
the counter, which herds are there, how hunters did and how much pressure there is. It doesn't
try to replace tools such as onX.

## Design
Layout C in the mock, approved by the owner on 2026-12-13:
https://claude.ai/artifact/BLczBeX2qBWvmLSgg3EdfN

The source is in `specs/mocks/`. To run it: `python -m http.server -d specs/mocks`.
Match its look and behavior. Leave out layouts A and B and the bar that switches between them.

## Requirements

**Choosing**
1. Species buttons, then Show, Take type, Year and Unit. Show offers hunters, harvest, success rate
   and herd size. Numbers always say which take type they are for.
2. From 2025, CPW reports harvest by hunt and not by unit, so Show offers "OTC or draw tags" and
   herd size instead. The page opens on the latest year with numbers by unit.
3. Years and take types come from the database, so new data appears with no code change.
4. The page address reflects the choices, so a view can be bookmarked and shared.

**Map**
5. All 186 units, colored by the chosen statistic. Tapping a unit selects it. When showing
   herd size, its whole herd is outlined.
6. Zoom, drag and a "Whole state" button. Unit numbers appear when zoomed in.
7. Boundaries are a simplified file kept in this repo, taken from CPW's public layer
   ("CPW GMU Boundary (Big Game)" in `CPWAdminData`), with a script to refresh it. The site
   never calls CPW while someone is using it. CPW is credited on the page.
   Herds are outlined from the units listed in that year's report, not from CPW's herd map
   layer, which only shows the current herd areas.

**Side panel**
8. Statewide figures at first. For a unit: hunters, harvest and CPW's printed success rate for
   every take type, a chart by year, its herd, and the units in that herd's range.
9. For 2025, the hunts valid in the unit. Tapping a hunt outlines all its units. A hunt's numbers
   are never shown as one unit's.
10. Links to the CPW reports and brochure behind the numbers, so people can check them.
11. Herd estimates are always described as covering the whole herd, never one unit.

**Questions and table (one panel)**
12. The table shows the ranking for the current choices. Columns sort. The selected unit stays
   visible with its rank, even outside the top 10.
13. Suggested questions follow the selection and are answered from the data, without AI.
14. Answers replace the table, and the map outlines the units involved. "Back to all units"
    restores the ranking. Tapping a unit in the table selects it on the map.
15. Typed questions go to the existing `/ask` AI flow, and the answer appears in the same
    table. `/ask` returns plain data for this. If the result has a unit column, those units are outlined.
16. If AI is unavailable, the message says so and the rest of the page keeps working.

**Quality**
17. Every control works by keyboard, and the table gives the same facts as the map.
18. Values from the database or AI are escaped before they are shown.

## Tasks
- [x] A. Boundary file and refresh script
- [x] B. Data endpoint with everything the page needs for a species, plus tests
- [x] C. Home page: choices, map and side panel (after A, B)
- [x] D. Questions and table panel, with suggested questions (after C)
- [x] E. Connect typed questions to `/ask` (after D)
- [ ] F. Match the About and How to Use pages to the new look and wording (after C)

## Acceptance criteria
- [x] Everything except typed questions works with `OPENAI_API_KEY` unset
- [x] Elk 2024 archery, statewide, shows harvest 6,302, hunters 45,818 and herd size 308,610
- [x] Elk 2024 archery, unit 12 shows harvest 151, hunters 576, success 26% and the White River herd
      (36,480, in 12 units)
- [x] No sideways scrolling at 360, 390, 768 and 1280 pixels wide
- [x] First load is under 500 KB without fonts
- [ ] The owner has tried it on their phone

## Out of scope
- Accounts, payments and paid AI features. Revisit once there is traffic or more states.
- Other states, live animal locations, and land ownership layers
- Limits on over-the-counter tags in the database. Residents-only tags and private land units are
  listed in `static/home/colorado.js` and need checking every year.
- How CPW calculates unit success rates (open question in pipeline spec 003). Show the
  printed figure and don't calculate one for a single unit.
