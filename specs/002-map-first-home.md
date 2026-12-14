# 002: Map-first home page

**Type:** Feature | **Priority:** P1 | **Status:** Ready for review
**Depends on:** 001 (done). The corrected deer data (pipeline spec 003) should go live first.

## Goal
Someone arrives with a species and a place in mind, and gets the numbers in a tap or two,
mostly on a phone. Lookups and suggested questions use no AI, so they cost nothing and keep
working when the OpenAI credit runs out. AI is only for questions people type.

## Design
Layout C in the mock, approved by the owner on 2026-12-13:
https://claude.ai/artifact/BLczBeX2qBWvmLSgg3EdfN

The source is in `specs/mocks/`. To run it: `python -m http.server -d specs/mocks`.
Match its look and behavior. Leave out layouts A and B and the bar that switches between them.

## Requirements

**Choosing**
1. Species buttons, then Show (harvest, hunters, success rate, herd size), Year and Unit.
2. Years and species come from the database, so new data appears with no code change.
3. The page address reflects the choices, so a view can be bookmarked and shared.

**Map**
4. All 186 units, colored by the chosen statistic. Tapping a unit selects it. When showing
   herd size, its whole herd is outlined.
5. Zoom, drag and a "Whole state" button. Unit numbers appear when zoomed in.
6. Boundaries are a simplified file kept in this repo, taken from CPW's public layer
   ("CPW GMU Boundary (Big Game)" in `CPWAdminData`), with a script to refresh it. The site
   never calls CPW while someone is using it. CPW is credited on the page.
   Herds are outlined from the units listed in that year's report, not from CPW's herd map
   layer, which only shows the current herd areas.

**Side panel**
7. Statewide figures at first. For a unit: harvest, hunters, CPW's printed success rate,
   a chart by year, its herd, and the units in that herd's range.
8. Herd estimates are always described as covering the whole herd, never one unit.

**Questions and table (one panel)**
9. The table shows the ranking for the current choices. Columns sort. The selected unit stays
   visible with its rank, even outside the top 10.
10. Suggested questions follow the selection and are answered from the data, without AI.
11. Answers replace the table, and the map outlines the units involved. "Back to all units"
    restores the ranking. Tapping a unit in the table selects it on the map.
12. Typed questions go to the existing `/ask` AI flow, and the answer appears in the same
    table. If the result has a unit column, those units are outlined.
13. If AI is unavailable, the message says so and the rest of the page keeps working.

**Quality**
14. Every control works by keyboard, and the table gives the same facts as the map.
15. Values from the database or AI are escaped before they are shown.

## Tasks
- [x] A. Boundary file and refresh script
- [x] B. Data endpoint with everything the page needs for a species, plus tests
- [ ] C. Home page: choices, map and side panel (after A, B)
- [ ] D. Questions and table panel, with suggested questions (after C)
- [ ] E. Connect typed questions to `/ask` (after D)
- [ ] F. Match the About and How to Use pages to the new look and wording (after C)

## Acceptance criteria
- [ ] Everything except typed questions works with `OPENAI_API_KEY` unset
- [ ] Elk 2024 statewide shows harvest 6,302, hunters 45,818 and herd size 308,610
- [ ] Elk 2024, unit 12 shows harvest 151, hunters 576, success 26% and the White River herd
      (36,480, in 12 units)
- [ ] No sideways scrolling at 360, 390, 768 and 1280 pixels wide
- [ ] First load is under 500 KB without fonts
- [ ] The owner has tried it on their phone

## Out of scope
- Accounts, payments and paid AI features. Revisit once there is traffic or more states.
- Other states and seasons, live animal locations, and land ownership layers
- How CPW calculates unit success rates (open question in pipeline spec 003). Show the
  printed figure and don't calculate one for a single unit.
