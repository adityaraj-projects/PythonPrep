# NPTEL assignment quiz setup

The twelve supplied solution PDFs contain 15 questions each and an answer-key table on the final page. The extracted banks include both single-answer MCQ and multiple-answer MSQ items. Detailed rationales are not present in those PDFs, so each bank includes a concise explanation derived from the keyed answers.

## Apply the database migration

1. In Supabase, open **SQL Editor** and create a new query.
2. Copy the complete contents of `supabase/migrations/20261128120000_nptel_assignments.sql` into the editor and run it once.
3. Refresh the local DataPrep app and open **Admin → NPTEL Assignments**.

The migration creates a separate assignment catalog, questions, private quiz sessions, answer checks, and assignment attempts. Correct options and explanations are not returned to students until they check an answer. Existing course MCQ tables and counts are kept separate.

## Import the 12 assignment banks

On **Admin → NPTEL Assignments**, select `data/nptel-assignments/all-assignments-bank.json` and click **Import and publish**. The UI and database verify each week has 15 questions, four options per question, valid MCQ/MSQ answer keys, and explanations. The database import is transactional: if a selected bank fails validation, none of that import is published. Banks already imported from the same source filename are skipped.

Students can open **NPTEL Assignments** from the main navigation or the MCQ Practice page. Single-answer questions use one selection; MSQ questions require selecting the exact keyed set. Feedback appears after checking each answer. Results show correct, incorrect, unanswered, the keyed answers, and the explanation for all 15 questions.

The original solution PDFs are retained under `data/nptel-assignments/week-01` through `week-12` for source review. They are not exposed as student downloads because they contain the answer keys.
