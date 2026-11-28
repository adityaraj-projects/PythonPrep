# MCQ practice and assessment

## Database setup

Apply migrations in filename order, including
`supabase/migrations/20261110220000_mcq_practice_engine.sql`, then run
`supabase/migrations/20261110230000_enforce_mock_deadlines.sql` and
`supabase/migrations/20261110240000_phase4_content_management.sql`, followed by
`supabase/migrations/20261127090000_immediate_practice_feedback.sql`, then run
`supabase/seed.sql` if course week rows are not already present. The seed includes
week metadata only; it deliberately creates no fabricated questions, topics, or
answers. Add topics and MCQs through the admin database workflow and publish each
week before making its questions available to practice.

The migration adds `question_ids`, `review_data`, and `time_taken_seconds` to
`quiz_attempts`. It also creates the RLS-protected, client-inaccessible
`practice_sessions` table and the following RPCs:

- `get_practice_catalog()` returns totals by difficulty, published week, and topic.
- `start_practice_quiz(...)` selects distinct random questions matching the requested
  week/topic/difficulty and returns only question text and options. The opaque session
  is associated with the current user, or remains anonymous for public visitors.
- `submit_practice_quiz(session_id, answers)` validates the session, calculates score
  in PostgreSQL, and returns the answer review only after submission. Signed-in
  attempts are saved by the function; anonymous results are returned without a saved
  history record.
- `save_practice_answers(session_id, answers)` checkpoints timed quiz selections
  server-side while the session is active. The database rejects checkpoint writes
  after expiry. A timed submission received after its deadline is scored using only
  the last successfully checkpointed answers; late client-supplied answers are
  ignored.
- `check_practice_answer(session_id, question_id, selected_option)` checks only
  the selected question, saves that answer in the active session, and returns its
  correct option and explanation. The session owner must check each answer before
  changing questions; a checked answer cannot be changed.

  The Phase 4 `course` quiz type starts a timed assessment using published questions
  from all published weeks. The database scores it through the same submission
  function and saves per-week and per-topic totals in `quiz_attempts`. This
  breakdown, like the total score, is computed server-side.

The old unrestricted `submit_quiz_attempt(text, jsonb)` RPC is revoked by the
migration. Students have no direct insert/update grant on `quiz_attempts`; RLS
continues to permit reading only the current user's attempts.

## Frontend behavior

The practice dashboard reads totals and published question counts from
`get_practice_catalog`. All 12 course-week titles are display metadata in
`src/features/practice/courseWeeks.ts`; question counts, topics, difficulty counts,
question text, and choices come from Supabase. Unpublished weeks show zero available
questions and cannot start a quiz.

Week/topic/difficulty filters and question count are passed to the database when a
quiz session is created. After a learner selects an option and presses **Check
answer**, the page displays whether it is correct, the correct option, and its
explanation. **Next question** advances after that feedback has been shown. On the
last question, **Finish test** submits the attempt and displays the total score,
correct/incorrect/unanswered counts, and the full answer-by-answer review. Random
quizzes do not repeat questions within an attempt.
Mock tests accept 1–100 questions and a 10, 20, 30, or 60 minute timer. The client
uses the database-issued start time to display a countdown, checkpoints selected
answers in PostgreSQL, and submits automatically at expiry. PostgreSQL checks the
deadline and supplies the authoritative elapsed time and score; selections not
checkpointed before expiry remain unanswered.
Complete-course assessments use this same timed-question and answer-checkpoint
flow, selected across all published weeks. Results include server-computed week
and topic breakdowns.

The quiz UI receives no answer keys when a quiz starts. The database returns
feedback only for the question and option the learner checks. The final result
screen displays server-returned totals, score, accuracy, elapsed time, and the full
question-by-question review.

Signed-in users can open `/practice/history` and review their own saved attempts.
Public visitors can complete quizzes and see the immediate result; those anonymous
results are not persisted, and account registration is required to save future
progress.

## Security notes

- Question fetches use the existing answer-safe `practice_questions` view through
  security-definer database RPCs.
- Quiz question selection and scoring are tied to an opaque server-issued session.
- Correct options and explanations are accessed only by the per-answer check or
  final scoring functions, and on the admin-only question management screen.
- The database calculates score/accuracy and saves authenticated attempts. Do not
  add direct frontend writes to `quiz_attempts` or expose service-role credentials.
- Public question availability is controlled by the published-week RLS boundary.
