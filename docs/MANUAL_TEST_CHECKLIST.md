# Manual browser checklist

For the user to execute in a real browser. **Not executed by the agent; no visual passes claimed.** Record browser/version, date, company and evidence (screenshot or exact error) below. Leave pass/fail blank until observed.

Prerequisites: working Docker/native deployment, completed migrations and runtime roles, both seeded companies, known seed password, Ollama models available if starting a new live analysis. Use separate browser profiles for the two companies. Local CPU inference can take hours; starting it here is a deliberate manual action. Do not mistake the saved evaluation report for a database-backed completed run.

| Step | Action | Expected result | Pass/fail | Evidence / issue |
| --- | --- | --- | --- | --- |
| 1 | Open `/health` then `/login` | Health returns `{"status":"ok"}`; login form is usable | | |
| 2 | Log in to `everwell-demo` as `admin@everwell.local` | Own-company navigation and Admin access; no other-company data | | |
| 3 | Open Questionnaire, fill company profile/goals and save | Versioned JSON saved; current version/history shown | | |
| 4 | Save a changed questionnaire; test stale second-tab save | New version; stale conflicting save gives conflict instead of silently overwriting | | |
| 5 | Upload `examples/synthetic-survey.csv`, choose correct reference year | Mapping page lists actual headers; no premature analysis | | |
| 6 | Map respondent ID, text, birth year/age and optional actual columns | Saved mapping leads to Validation | | |
| 7 | Read Validation counts, warnings and generation breakdown | 300 accepted respondents for the unchanged valid file; sample sizes/Unknown/low-sample warnings visible | | |
| 8 | Upload malformed CSV or submit missing text mapping | Clear errors; invalid survey cannot start analysis | | |
| 9 | Start analysis from valid survey; repeat start once | Queued/running status, progress and refresh; duplicate submission reuses backend job | | |
| 10 | Wait for completion, or inspect failure/retry | Only verified complete output appears; failed run shows a safe error, not partial Results | | |
| 11 | Read Results | Themes/counts/shares, sentiment, exact quotes, sample sizes, method and cautions present; tables readable at desktop/mobile widths | | |
| 12 | Start/read recommendation run | Hypothesis labels, context references, fired rules and evidence; pending/failed run has no partial recommendation claims | | |
| 13 | Follow a quote/Verbatims drill-down | Original respondent text and source association; filters, pagination and sample sizes retained | | |
| 14 | Download JSON and CSV | Both open; include method, sample size, limitations and evidence; no private paths/secrets | | |
| 15 | Log out and revisit protected URL; use Back/refresh | Protected data requires login; logout is POST; no refreshed authorized response | | |
| 16 | Log in as `analyst@everwell.local` | Upload/start allowed; questionnaire readable but save not allowed; Admin directory denied | | |
| 17 | Log in as `viewer@everwell.local` | Own Results/Verbatims/exports readable; questionnaire/upload/start/retry/write actions denied | | |
| 18 | Repeat role logins for `second-demo` | Same role rules; no first-company data or IDs visible | | |
| 19 | Paste first-company survey/analysis/recommendation/export IDs while in second company, and reverse | 404/no foreign data; no attachment returned on denied export | | |
| 20 | Upload a CSV containing only `respondent_id,text`; leave both age and birth-year unmapped | Valid ingestion with Unknown generation; no inferred ages | | |
| 21 | Complete that no-age analysis and read Results | Segment view explicitly unavailable; no all-Unknown generation table or invented segments | | |
| 22 | Reopen the earlier with-age analysis | Existing segment tables/sample sizes remain available | | |
| 23 | Leave a login idle for over 30 minutes, then request a protected page | Login required; record actual timing; don't keep polling because sessions roll | | |
| 24 | Check keyboard navigation, form labels, focus, horizontal tables and visible errors | All controls usable; evidence readable without hidden/clipped content | | |

Browser/version: ______ Date: ______ Company/profile: ______ Overall result: ______

Do not edit guards or truth to make a failed check pass. Report exact URL (without credentials), expected/actual behavior and evidence. Security/verification changes require approval.
