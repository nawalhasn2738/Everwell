# Permanent Playwright browser QA closeout

Closed 20 December 2026, Asia/Karachi; execution spanned 19–20 December. Repository `D:/Documents/Projects/Everwell`, branch `main`.

**Implemented and genuinely executed: Playwright/Chromium browser QA across all six MVP screens at desktop and narrow viewports. Final matrix: 30 passed, zero failed, two intentional duplicate-write skips, zero flaky cases (32 configured).** This is independent of the unavailable host in-app browser. No host-runtime repair or external MCP browser controller was used. Overall Everwell MVP acceptance remains incomplete because the earlier sentiment/domain-validation and deployment gates are separate.

- [Permanent setup and commands](../BROWSER_QA.md)
- [Final HTML report](../../tmp/e2e-artifacts/acceptance-final-afbc5806/report/index.html)
- [Final raw Playwright report](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results.json)
- [Reviewed, non-secret evidence ledger](playwright-qa-evidence.json)

## Existing work and added infrastructure

No repository browser framework or Playwright dependency existed. The existing Express/EJS application, PostgreSQL sessions, completed model analyses/recommendations, QA users/roles, queue/verification code and software tests were reused.

Added `@playwright/test` **1.66.1**, `@axe-core/playwright` **4.14.1** and archive-redaction helper `fflate` **0.8.4** as development dependencies. Six dependency entries were added including their transitive Playwright/axe packages; **no prior dependency entry/version was replaced**. Node remained **24.14.0**. Installed Chromium **161.0.8219.4**, full and headless distributions of the same engine; no Firefox/WebKit, Docker or WSL was installed. Startup executed a real browser button interaction before application testing.

Infrastructure: `playwright.config.mjs`; eight spec files under `tests/e2e/` including startup/smoke and six screen files; shared role authentication, environment, page/selectors, observations, accessibility and owned-canary helpers; disabled example/private QA configuration; QA-only server wrapper; report and install helpers. Scripts: `test:e2e`, `test:e2e:headed`, `test:e2e:report`, `test:e2e:install`. Browser specs use `.spec.mjs` and stay separate from the existing Node test lane.

The initial official installer automatically garbage-collected its older unused Chromium/headless cache revision 1255 while installing revision 1260. No repository file or application/browser profile was removed. The permanent installation helper now sets `PLAYWRIGHT_SKIP_BROWSER_GC=1` to retain other cached versions in future. No host in-app runtime directory was altered or repaired.

## Safe target and permitted writes

Fresh CLI branch/compute reads identified project `wandering-sky-60616421`, non-default/non-primary QA branch `br-quiet-lab-bifm2056`, database `neondb`. The configured QA endpoint matched that compute and differed from production. Actual logins verified `everwell_app` and `everwell_worker`, both superuser=false and BYPASSRLS=false. Startup and postflight found **zero pending/running jobs**. Web traffic used only the verified loopback QA server at **http://127.0.0.1:3107**; port 3000 and old-target databases were not tested.

Private QA configuration explicitly enabled test writes and existing test-role credential reuse. No credentials, session state or connection strings are included in this report. No root `.env`/`.neon` selection was rewritten. No hosted migration, seed, role/credential change, account provisioning or production analysis occurred.

Normal results/recommendations came from existing completed real-model analyses: positive sample 12, low-sample 4 and pagination/export sample 1,000. Rendering tests did not enqueue model work. Actual browser form tests added small synthetic CSV surveys and immutable questionnaire versions; earlier versions and historical analysis context were verified unchanged. They are retained, not cleaned up.

A cached four-row HTML-like source canary was created through real upload/mapping/analysis forms and the normal restricted worker. Its ordinary short-response path completed with **zero units/embedding inputs/labels**, four verified short-response classifications and no inference allowed. It is a browser/source-escaping fixture, **not** model-quality evidence. The desktop progress scenario queued one additional owned canary run, observed real status polling, then exercised a controlled terminal worker failure. It verified latest-completed navigation before and after failure without partial publication. Queue exclusivity was checked before the normal worker claim; unrelated work was never processed. These terminal fixtures are retained. The two narrow skips avoid repeating those persistent questionnaire/progress mutations; corresponding desktop cases passed.

## Actual execution sequence and results

| Run | Executed result | Scope/interpretation |
| --- | --- | --- |
| `startup-afbc5806` | 1 passed | Installed Chromium, real page/button interaction, no app or database |
| `smoke-afbc5806` | 1 passed | Verified QA endpoint and genuine local-account browser login/navigation |
| `six-screen-first-afbc5806` | 10 passed, 6 failed | Initial desktop expansion; five wrapped-label selector failures and one ambiguous sample-size selector; artifacts retained |
| `focused-screen-afbc5806` | 9 passed | Corrected mapping/verbatim semantic selectors and results selector; queued/failed, source, CSV/JSON cases passed |
| `narrow-first-afbc5806` | 13 passed, 1 failed, 2 intentional skips | Questionnaire assertion compared stored CRLF with browser textarea LF; other narrow checks passed |
| `questionnaire-narrow-fixed-afbc5806` | 1 passed, 1 intentional skip | Complete value comparison now accounts only for standard textarea line-ending normalization |
| `acceptance-final-afbc5806` | **30 passed, 0 failed, 2 intentional skips** | Complete Chromium desktop/narrow matrix; 262.409 seconds; no retries/flaky cases |
| `privacy-smoke-afbc5806` | **2 passed** | Fresh genuine login/navigation at both widths after report-redaction changes; report privacy scan passed |

The observed failures were in the new harness's assumptions/selectors. They were corrected without changing product functionality, weakening assertions/security, or changing sentiment/recommendation rules. **No application defect requiring a product-code change was found in the executed scenarios.** This does not prove every possible app behavior correct.

## Screen coverage and actual screenshots

All links below are genuine final-run PNGs. Password fields are intentionally privacy-masked; the mask is not application styling. Full-page images are used where practical; the large Verbatims page uses a viewport screenshot plus real scrolling/pagination interactions.

| Screen | Desktop screenshot | Narrow screenshot |
| --- | --- | --- |
| Login | [desktop](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/login-login-renders-with-k-c3c41-focus-and-responsive-layout-chromium-desktop/01-login.png) | [narrow](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/login-login-renders-with-k-c3c41-focus-and-responsive-layout-chromium-narrow/01-login.png) |
| Questionnaire | [desktop](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/questionnaire-saved-questi-433c0--receive-browser-validation-chromium-desktop/02-questionnaire.png) | [narrow](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/questionnaire-saved-questi-433c0--receive-browser-validation-chromium-narrow/02-questionnaire.png) |
| CSV upload/mapping | [desktop](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/upload-CSV-upload-and-mapp-aeb37-required-mapping-validation-chromium-desktop/03-csv-mapping.png) | [narrow](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/upload-CSV-upload-and-mapp-aeb37-required-mapping-validation-chromium-narrow/03-csv-mapping.png) |
| Analyses/progress | [desktop](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/analyses-analyses-navigati-54338-d-completed-progress-render-chromium-desktop/04-analyses.png) | [narrow](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/analyses-analyses-navigati-54338-d-completed-progress-render-chromium-narrow/04-analyses.png) |
| Results/recommendations | [desktop](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/results-verified-themes-se-fb401-nked-recommendations-render-chromium-desktop/05-results-recommendations.png) | [narrow](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/results-verified-themes-se-fb401-nked-recommendations-render-chromium-narrow/05-results-recommendations.png) |
| Verbatims | [desktop](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/verbatims-verbatims-suppor-f98cd-board-responsive-navigation-chromium-desktop/06-verbatims.png) | [narrow](../../tmp/e2e-artifacts/acceptance-final-afbc5806/results/verbatims-verbatims-suppor-f98cd-board-responsive-navigation-chromium-narrow/06-verbatims.png) |

Final run produced **23 PNGs**, including the six-screen pairs, separate upload/mapping, saved-version, controlled queued/failed, escaped-source, startup and smoke screenshots. Four actual downloaded files (JSON and CSV per viewport) remain under the corresponding test output folders; expected filenames, parsed content, complete 1,000-row source-text multisets and matching source-ID sets passed. These are browser download events/files, not HTTP integration results relabelled as downloads.

| Screen | Browser acceptance exercised |
| --- | --- |
| Login | Labels/rendering; valid and invalid credentials; explicit invalid 401; unauthenticated redirect; authenticated navigation/reload; logout and subsequent denial |
| Questionnaire | Saved answers; native required-field message; visible server validation; actual version submission; previous questionnaire content and saved analysis context unchanged |
| CSV upload/mapping | Actual file selection/upload; mapping UI; native required ID validation; server missing-text mapping validation; valid remap with all three respondents; malformed CSV/empty response errors; no analysis enqueued for rendering |
| Analyses/progress | Links and persisted completed 100%; owned queued 0% plus real poll response; controlled persisted failure; latest completed unaffected by newer queued/failed run |
| Results/recommendations | Actual themes, sentiment, samples, low-sample cautions and uncertainty sections; existing positive recommendation; source-response navigation; low-sample suppression; Viewer controls absent/prohibited access denied; foreign tenant 404 |
| Verbatims | Exact source linkage; inert escaped HTML-like cells; filters; actual next/previous pages; JSON/CSV browser downloads and all expected source data retained |

## Accessibility, visual and request observations

**14 automated screen audits passed**, seven per viewport (upload and mapping separately). There were **zero reported violations** in the selected axe WCAG 2/2.1 A/AA rules, **zero unexpected console/page errors**, **zero unexpected HTTP failures**, and **zero unexpected failed requests**. Expected 400/401/403/404 negative-test responses and any verified download-abort events are explicitly recorded rather than silently ignored.

Each audit sent actual Tab/Shift+Tab keys, checked the focused skip link and a visible outline of at least two pixels, and activated the skip link with Enter. It checked body width against the viewport and captured a screenshot. Form labels/validation and buttons/links were exercised in the actual workflows. Desktop results and narrow login/questionnaire screenshots were also visually inspected: navigation wraps, fields remain readable, the focus outline is visible, and content stays within the page width. Results/rule-audit pages are long and dense; automated fit checks are not a full usability assessment.

These are limited observed checks, **not complete accessibility compliance**. Full screen-reader testing, exhaustive keyboard routes/traps, other engines, real mobile devices, headed execution and production HTTPS/secure-cookie behavior were not tested in this phase. Narrow Chromium emulation is not a real-device certification.

## Failure evidence, privacy and reports

Artifacts and HTML/JSON reports are ignored under `tmp/e2e-artifacts/<run>/`; previous failed runs remain intact. Failure screenshots and ZIP traces were captured in the first desktop/narrow runs and remain inspectable. Traces start after real credential entry and deliberately exclude DOM/network snapshots and source files, so hidden CSRF/session values and password-fill actions are not recorded. Archive inspection confirmed zero network payload bytes and zero DOM snapshot events in retained failure traces. Assertions and sanitized browser observations remain in reports. This is less detailed than a default full trace and is intentional.

The final privacy audit found that Playwright HTML reports separately stored the entered password in embedded ZIP action titles. The new archive-aware final reporter, npm runner and report viewer redact private values automatically. All six earlier affected HTML reports were sanitized in place; outcomes, screenshots, downloads and failed-run evidence were preserved. Three unit regressions verify embedded ZIP/encoded attachment redaction, outcome/binary preservation, repeat processing and path restrictions. A fresh two-viewport login run verified automatic finalization. A recursive scan of all eight owned runs (191 files) found zero remaining configured credential values, including embedded archives/attachments; seven unique failure traces had zero network bytes and DOM snapshot events. All four final download hashes remained unchanged. No credential value was printed.

Only this reviewed JSON ledger is intentional repository evidence; PNGs, downloads, traces and generated HTML/raw reports are not added to Git. The supplied `test:e2e:report` command opens the most recent run's report. See [setup](../BROWSER_QA.md) for installation, explicit QA configuration, fresh metadata, commands and artifact locations.

## Existing software verification and preservation

After browser runs, the existing `npm test` passed: **433 total, 432 passed, zero failed, one native-only skip**. The final run, including three report-privacy regressions, passed **436 total, 435 passed, zero failed, one native-only skip**, in 38,455.887 ms. `npm run build` passed **134 JavaScript modules, 20 EJS templates and policy/function types**. `git diff --check` passed with only the pre-existing `.gitignore` LF/CRLF warning. The new `.mjs` server/install/report/privacy helpers also passed `node --check` and browser specs executed through Playwright. No Node-test discovery change was necessary.

The software lane used a newly created empty dotenv file and removed inherited `TEST_DATABASE_URL`, so it could not choose hosted native setup/seed tests. Browser results, embedded/HTTP tests, identity SQL and historical model evidence remain distinct. Final logs: `tmp/e2e/verification/npm-test-final.log`, `tmp/e2e/verification/build-final.log`. Initial sandboxed attempts blocked subprocess spawning with EPERM; the build and suite were rerun with subprocess permission.

Initial inspection inventoried/hashes **95 pre-existing changed/untracked files**, retained their non-lock diff and package/lock snapshots under ignored `tmp/e2e-initial-afbc58069c6d470b9850e8146d1291b4/`. Before documentation followups, only the intended package/lock/gitignore files differed and no file was missing; all prior dependency entries matched. Final preservation/credential checks are recorded in the evidence ledger. Existing application/source changes were preserved, no product code was modified by this phase, and no reset/clean/stash/revert/stage/commit/push/deployment occurred.

## Remaining gates and exact commands

The six-screen automated Chromium baseline is now executed rather than blocked on the in-app host. The host in-app browser was not repaired or retested and is not a prerequisite for this framework. No current Chromium startup/QA-identity blocker remains. Broader manual accessibility/browser/device/production-runtime checks remain not tested, not passed. Earlier sentiment/domain-validation, sampling/annotation and deployment gates remain open; **overall MVP acceptance is not declared complete**.

Significant executed commands (all from the existing repository; private values omitted):

```powershell
npm install --save-dev @playwright/test @axe-core/playwright
npm install --save-dev fflate
npx playwright install chromium
npm ls @playwright/test @axe-core/playwright --depth=0
# Current branch/compute reads were saved privately before browser writes:
neon branches get br-quiet-lab-bifm2056 --project-id wandering-sky-60616421 -o json
neon postgres computes list --branch br-quiet-lab-bifm2056 --project-id wandering-sky-60616421 -o json
# Unique E2E_RUN_ID was set for each invocation listed in the run table.
# Startup only used E2E_BOOTSTRAP_ONLY=1; subsequent app runs did not.
npm run test:e2e -- startup.spec.mjs --project=chromium-desktop
npm run test:e2e -- smoke.spec.mjs --project=chromium-desktop
npm run test:e2e -- --project=chromium-desktop
npm run test:e2e -- analyses.spec.mjs results.spec.mjs upload.spec.mjs verbatims.spec.mjs --project=chromium-desktop
npm run test:e2e -- --project=chromium-narrow
npm run test:e2e -- questionnaire.spec.mjs --project=chromium-narrow
npm run test:e2e
# Existing tests used an explicitly empty DOTENV_CONFIG_PATH and removed TEST_DATABASE_URL:
npm test
npm run build
node --check scripts/e2e-server.mjs
node --check scripts/e2e-report.mjs
node --check scripts/e2e-install.mjs
git diff --check
```

Full final test ledger follows; intentional skipped mutations are never counted as passed:

| Spec | Viewport | Actual scenario | Status |
| --- | --- | --- | --- |
| analyses.spec.mjs | desktop | analyses navigation and persisted completed progress render | passed |
| analyses.spec.mjs | narrow | analyses navigation and persisted completed progress render | passed |
| analyses.spec.mjs | desktop | new queued and failed runs preserve the latest completed result | passed |
| analyses.spec.mjs | narrow | new queued and failed runs preserve the latest completed result | skipped |
| login.spec.mjs | desktop | login renders with keyboard, labels, focus and responsive layout | passed |
| login.spec.mjs | narrow | login renders with keyboard, labels, focus and responsive layout | passed |
| login.spec.mjs | desktop | invalid login is rejected and unauthenticated protected navigation redirects | passed |
| login.spec.mjs | narrow | invalid login is rejected and unauthenticated protected navigation redirects | passed |
| login.spec.mjs | desktop | valid login persists across navigation and logout removes protected access | passed |
| login.spec.mjs | narrow | valid login persists across navigation and logout removes protected access | passed |
| questionnaire.spec.mjs | desktop | saved questionnaire renders and invalid required fields receive browser validation | passed |
| questionnaire.spec.mjs | narrow | saved questionnaire renders and invalid required fields receive browser validation | passed |
| questionnaire.spec.mjs | desktop | questionnaire submission appends a version and preserves historical analysis context | passed |
| questionnaire.spec.mjs | narrow | questionnaire submission appends a version and preserves historical analysis context | skipped |
| results.spec.mjs | desktop | verified themes, sentiment, sample sizes and evidence-linked recommendations render | passed |
| results.spec.mjs | narrow | verified themes, sentiment, sample sizes and evidence-linked recommendations render | passed |
| results.spec.mjs | desktop | low samples suppress recommendations and Viewer cannot access write/admin actions | passed |
| results.spec.mjs | narrow | low samples suppress recommendations and Viewer cannot access write/admin actions | passed |
| smoke.spec.mjs | desktop | safe login smoke uses the verified QA application in a real browser | passed |
| smoke.spec.mjs | narrow | safe login smoke uses the verified QA application in a real browser | passed |
| startup.spec.mjs | desktop | Chromium starts and executes a real page interaction | passed |
| startup.spec.mjs | narrow | Chromium starts and executes a real page interaction | passed |
| upload.spec.mjs | desktop | CSV upload and mapping retain all respondents and show required mapping validation | passed |
| upload.spec.mjs | narrow | CSV upload and mapping retain all respondents and show required mapping validation | passed |
| upload.spec.mjs | desktop | malformed CSV and missing required response values are rejected in the UI | passed |
| upload.spec.mjs | narrow | malformed CSV and missing required response values are rejected in the UI | passed |
| verbatims.spec.mjs | desktop | verbatims support filters, pagination and keyboard/responsive navigation | passed |
| verbatims.spec.mjs | narrow | verbatims support filters, pagination and keyboard/responsive navigation | passed |
| verbatims.spec.mjs | desktop | HTML-like original source is escaped without executing or creating markup | passed |
| verbatims.spec.mjs | narrow | HTML-like original source is escaped without executing or creating markup | passed |
| verbatims.spec.mjs | desktop | JSON and CSV download in the browser and retain all expected source data | passed |
| verbatims.spec.mjs | narrow | JSON and CSV download in the browser and retain all expected source data | passed |
