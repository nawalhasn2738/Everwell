# Public-review import (independent Step E tooling)

No public input CSV has been supplied under `examples/public/`; the public-data run is **waiting for dataset**, not passed. No reviews are downloaded automatically and no API/model is called by this converter.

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
