# CyberSid Academy database

Run in the database SQL Editor, in order (Raj runs these himself):

1. `01-tables.sql`: progress, certificates, attempts, answer key table, public certificate check, hide switch.
2. The answer key: private, never committed.
3. `02-final-check.sql`: starts an attempt, records answers, issues certificates.
4. Step 4: private, never committed. Adds the explanations to the answer key, makes `academy_answer` return the right option and why, adds `academy_rename_certificate`.

The final check answers and explanations are never in this repository or in the app.
