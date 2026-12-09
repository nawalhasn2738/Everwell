# Public-review import (independent Step E tooling)

Step E is **Amazon only**: place the original 1000-row `amazon_cells_labelled.txt` at `examples/public/amazon_cells_labelled.txt`. The dedicated TSV importer generates stable respondent IDs from source row numbers, preserves original binary sentiment labels separately, leaves all demographics missing, and records an explicitly synthetic questionnaire. If the file is absent it writes `waiting for dataset` with null metrics and makes no model call. The earlier three-domain preparation is superseded and kept under ignored tmp/, not used as Step E evidence.

```powershell
node scripts/import-uci-amazon.js
node --test --test-concurrency=1 tests/uci-amazon-import.test.js
```

Outputs when the source exists: `examples/public-amazon.csv`, `.csv.labels.json`, `.csv.import.json`; source TSV is never overwritten. Import requires exactly 1000 rows, UTF-8, two tab-separated columns with labels 0/1; malformed rows fail rather than being silently skipped or truncated. The approved official source and full 1000-row import are retained.

The revised live Step E evaluates a **documented subset: the first 300 data rows in original TSV source order**, one-based rows 1–300, IDs `uci-amazon-0001` through `uci-amazon-0300`. No shuffle, balancing or label-based selection. The status and metrics record the rule, full source identity, full imported count and evaluated count. Original binary labels remain separate and unchanged. Report sentiment accuracy, accepted quote/number verification rates, the actual no-segment Results rendering check, and failures; short sentences, binary labels and missing demographics limit interpretation. Public themes receive qualitative review only, no theme precision/recall.

The Results display now shows the segment view as unavailable when age/birth-year mapping is absent, without a generation table or invented segments. With-age surveys keep the existing table. Stored statistics and guard logic are unchanged.

Final decision: long evaluation jobs are stopped. Amazon first-300 inference is **not run** because the prior estimate was 2–5 hours, which does not meet the user's under-3-hour condition. Public sentiment/verification metrics and the actual public no-segment rendering check are unavailable; software rendering tests are separate evidence. Fresh reproducibility and dedicated timing are skipped by decision. Reproducibility evidence is cached/backend replay only; no measured end-to-end timing beyond the historical resumed 300-row run is claimed. The live control/adversarial probe is reported separately, with observed failures and no tuning.

The generic CSV converter below remains available for other tasks; its examples do not define this Step E dataset.

Two free dataset options, checked against their primary dataset cards on 8 December 2026:

| Dataset | Source and preparation | Text mapping | Limits of evaluation |
| --- | --- | --- | --- |
| UCI Sentiment Labelled Sentences | [Official dataset and CC BY 4.0 licence](https://archive.ics.uci.edu/dataset/331/sentiment+labelled+sentences). Amazon, Yelp and IMDb sentences; export a selected text/score subset to UTF-8 CSV with a header. Original files are tab-separated, not CSV. | `--text=sentence`; let the tool generate row IDs. Retain attribution separately. | Binary positive/negative selections, no neutral examples; no planted Everwell theme labels. |
| Amazon Review Polarity | [Official Hugging Face dataset card](https://huggingface.co/datasets/fancyzhx/amazon_polarity/blob/main/README.md), tagged Apache-2.0. Export a small subset of its current Parquet data to CSV before importing. | `--text=content`; generated row IDs. The title and label are not imported as evidence. | Product-review domain and binary sentiment labels; no five-category Everwell theme ground truth. |

Provide a prepared CSV within the existing ingestion limits (10 MB, 10,000 input rows, UTF-8, 10,000 characters per cell). The converter reuses those limits without changing them, selects the first **at most 1,000** rows in source order, and records input/output counts and truncation explicitly. It does not sample randomly, infer age, convert ratings into sentiment, or manufacture ground truth. The output remains subject to the normal upload validation and cleaning workflow.

```powershell
node scripts/import-public-reviews.js --input=examples/public/reviews.csv --output=examples/public-import.csv --text=content --limit=1000
# Optional source identifier column:
node scripts/import-public-reviews.js --input=examples/public/reviews.csv --output=examples/public-import-ids.csv --text=content --id=review_id --limit=1000
```

Existing output files are never overwritten. Supply a different output name to repeat conversion. The input must differ from the CSV and sidecar output paths.

| Everwell column | Source |
| --- | --- |
| respondent_id | Explicit `--id` column, or stable `public-0001` source-row sequence |
| text | Exact `--text` cell, preserving quotes/newlines/instruction-like content as data |
| birth_year | Empty; ingestion assigns Unknown generation |
| region, rating, likes, dislikes | Empty; no invented demographics or ratings |

The `.import.json` sidecar records the source SHA-256 identity used by the existing hash utility, mapping, counts and cap. It contains no source response text. Duplicate/missing selected IDs or empty selected text are errors; repeated text with distinct IDs remains distinct respondents. Public labels are deliberately not mapped into synthetic truth. This tool does not make the fixed 300-row synthetic benchmark accept public files, and it does not provide public-data precision/recall without independent reviewed labels.

```powershell
node --test --test-concurrency=1 tests/public-review-import.test.js
```
