# Completion diagnostic and independent review packet

These 32 synthetic responses (31 distinct texts) are a development diagnostic,
not an independent benchmark or a population sample. The manifest records source
and provisional assistant-label hashes before inference. Earlier frozen
evaluation and benchmark fixtures remain unchanged.

Give reviewers `independent-review.csv` and this instruction sheet first. Do not
show `assistant-labels.json` or model predictions until their initial judgments
are recorded. All examples are synthetic and identified only by anonymous row ID.
There are no customer identities, private source exports or credentials.

Review each source as a whole. Enter positive, negative or neutral sentiment;
mixed=true only when both positive and negative experience are expressed; and
relevant=true for usable product feedback. A bare feature wish is not itself a
negative experience. An indirect account of friction may be negative. Interpret
sarcasm conservatively and document ambiguity instead of inventing intent. Short
ambiguous content can be neutral/irrelevant. Pure output-manipulation commands
should not become customer evidence; legitimate feedback containing quoted or
incidental commands must not be discarded automatically.

Enter topic names in `reviewer_topics`, uncertainty and rationale in `notes`, and
an independently assigned reviewer ID. Do not alter source text or IDs. Use two
independent reviewers where possible, retain their original separate copies,
then have a third reviewer adjudicate disagreements with a recorded rationale.
Keep labels fixed before comparing predictions. Evaluate theme membership by
reading each source against the proposed theme; do not infer correctness from
shared words, cluster proximity or sentiment alone. Check every recommendation's
quotes and triggers against the original source and unchanged playbook.

No independent reviewer has completed this packet. Assistant-label agreement
cannot certify quality or close that limitation. Performance on 32 synthetic
rows cannot establish 1,000- or 10,000-row diverse-input capacity.
