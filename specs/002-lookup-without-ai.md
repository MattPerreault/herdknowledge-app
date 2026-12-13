# 002: Look up herd data without AI

**Type:** Feature | **Priority:** P1 | **Status:** Draft | **Depends on:** 001

## Goal
Basic lookups work without AI, so they cost nothing and keep working when the OpenAI
credit runs out or a model is retired. AI is kept for comparisons and open questions.

## Requirements
1. The home page has a lookup form: data type (harvest or population), species, year and
   unit. Year and unit can be "All".
2. Choices come from the database, so new years, species and states appear after a data
   load with no code change. The state picker is hidden while there is only one state.
3. Results come from fixed, parameterized queries, never from AI-written SQL.
4. Harvest results show a totals row. Its success rate is total harvest / total hunters.
5. Population results have one row per herd, with its units listed together, so a herd is
   never counted twice. The total is the sum of those herds.
6. Every lookup has a shareable URL, such as
   `/lookup?data=harvest&species=elk&year=2023&unit=10`.
7. The "Try" buttons and basic example cards run a lookup in one click. Comparison
   examples still use the question box.
8. The question box stays, labelled for comparisons and trends. If AI is unavailable, the
   message points to the lookup form.

## Tasks
- [ ] A. Lookup queries and `GET /lookup`, with tests
- [ ] B. Home page form, example buttons and wording (after A)

## Acceptance criteria
- [ ] Every lookup works with `OPENAI_API_KEY` unset
- [ ] Elk, 2024, all units: harvest totals 6,302 and population totals 308,610
- [ ] An invalid species, year or unit shows a clear message, not an error page
- [ ] The form works on a phone-sized screen

## Out of scope
- Accounts, payments and paid AI features. Revisit once there is traffic or more states.
- Maps, and new states or seasons
