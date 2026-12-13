# 001: Restore search

**Type:** Bug | **Priority:** P0 (the site's main feature is down)
**Status:** Code written on `fix/restore-search`, awaiting review

## Problem
Every question on the live site fails with "Unsafe SQL detected. Please rephrase your
question.", including the site's own examples (4 of 4 on 2026-12-13).

## Cause
- The OpenAI account has no credits: `RateLimitError` 429, `credit_balance_exhausted`
  (from the Render logs).
- When the OpenAI call fails, the app returns `--- Error: OpenAI call failed.` as if it
  were SQL. The safety filter rejects `--`, so users see the wrong message.

## Also has to be fixed
- **`gpt-4o` shuts down on 2027-01-14.** Adding credit alone only helps until then.
- **AI-written SQL can read server files**, for example with `read_text('/etc/hostname')`.
- **Joins and totals are unreliable.** The prompt doesn't explain how the tables relate.
  Summing population over units counts each herd several times (2024 elk: 1,444,100
  instead of 308,610).
- **Dependencies aren't pinned.** Current Starlette breaks how `main.py` renders pages, so
  a redeploy could take down the whole site.

## Requirements
1. Use `gpt-6-luna` through the Responses API. `OPENAI_MODEL` overrides the model.
2. The prompt explains what a row means, the join keys and how to total herds. It lives in
   `app/prompts/nl2sql.md`.
3. Queries run read-only, with no file or network access, a 10 second limit and a
   1,000 row cap.
4. Accept any single SELECT, including `WITH` queries. Reject everything else.
5. Show a different message for an AI failure, rejected SQL, a failed query and no rows.
   Details go to the logs, never to the user.
6. Pin dependencies.
7. Show the loading spinner while a question is running.

## Tasks
- [x] Code and tests (requirements 1 to 7)
- [x] Owner: add $5 to $10 of OpenAI credit
- [x] Run `evals/run.py` (2026-12-13, final prompt: 12, 12 and 11 of 12)
- [ ] Owner: review, merge and deploy
- [ ] Retest the example questions on the live site

## Acceptance criteria
- [x] Tests pass without network access, AWS or an OpenAI key
- [x] At least 11 of 12 accuracy questions pass, including all of the join questions
- [ ] All example questions on the home page return rows on the live site

## Out of scope
- Lookup without AI (spec 002)
- Rate limiting `/ask`. Prepaid credit with auto-recharge off caps the spend for now.
- Wrong source data: deer harvest 2020 and deer population 2021-2022 (pipeline repo)
