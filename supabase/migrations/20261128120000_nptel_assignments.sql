-- Separate, answer-key protected NPTEL assignment quiz area.
create table public.nptel_assignments (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null unique references public.weeks(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  source_file_name text not null check (char_length(source_file_name) between 1 and 255),
  question_count integer not null default 0 check (question_count between 0 and 100),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.nptel_assignment_questions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.nptel_assignments(id) on delete cascade,
  question_number integer not null check (question_number between 1 and 100),
  question_type text not null check (question_type in ('single', 'multiple')),
  question_text text not null check (char_length(question_text) between 1 and 10000),
  option_a text not null,
  option_b text not null,
  option_c text not null,
  option_d text not null,
  correct_options text[] not null check (
    cardinality(correct_options) between 1 and 4
    and correct_options <@ array['A', 'B', 'C', 'D']::text[]
    and ((question_type = 'single' and cardinality(correct_options) = 1)
      or (question_type = 'multiple' and cardinality(correct_options) > 1))
  ),
  explanation text not null check (char_length(explanation) between 1 and 5000),
  source_page integer not null check (source_page > 0),
  created_at timestamptz not null default now(),
  unique (assignment_id, question_number)
);

create table public.nptel_assignment_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  assignment_id uuid not null references public.nptel_assignments(id) on delete cascade,
  question_ids uuid[] not null check (cardinality(question_ids) > 0),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  checked_answers jsonb not null default '{}'::jsonb check (jsonb_typeof(checked_answers) = 'object'),
  started_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  result_data jsonb,
  check ((completed_at is null) = (result_data is null))
);

create table public.nptel_assignment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  assignment_id uuid not null references public.nptel_assignments(id) on delete cascade,
  total_questions integer not null check (total_questions > 0),
  correct_answers integer not null check (correct_answers between 0 and total_questions),
  score numeric(5,2) not null check (score between 0 and 100),
  time_taken_seconds integer not null default 0 check (time_taken_seconds >= 0),
  review_data jsonb not null check (jsonb_typeof(review_data) = 'array'),
  completed_at timestamptz not null default now()
);

create index nptel_assignment_questions_order_idx
  on public.nptel_assignment_questions(assignment_id, question_number);
create index nptel_assignment_attempts_user_idx
  on public.nptel_assignment_attempts(user_id, completed_at desc);

create trigger nptel_assignments_set_updated_at
before update on public.nptel_assignments
for each row execute function public.set_updated_at();

alter table public.nptel_assignments enable row level security;
alter table public.nptel_assignment_questions enable row level security;
alter table public.nptel_assignment_sessions enable row level security;
alter table public.nptel_assignment_sessions enable row level security;
alter table public.nptel_assignment_attempts enable row level security;

revoke all on public.nptel_assignments, public.nptel_assignment_questions,
  public.nptel_assignment_sessions, public.nptel_assignment_attempts
  from public, anon, authenticated;
grant select, insert, update, delete on public.nptel_assignments,
  public.nptel_assignment_questions to authenticated;
grant select on public.nptel_assignment_attempts to authenticated;

create policy "Admins manage NPTEL assignments"
on public.nptel_assignments for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage NPTEL assignment questions"
on public.nptel_assignment_questions for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Students read own NPTEL assignment attempts"
on public.nptel_assignment_attempts for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.get_nptel_assignment_catalog()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'week_id', a.week_id,
    'week_number', w.week_number,
    'week_title', w.title,
    'title', a.title,
    'question_count', a.question_count
  ) order by w.week_number), '[]'::jsonb)
  from public.nptel_assignments a
  join public.weeks w on w.id = a.week_id and w.is_published
  where a.is_published and a.question_count > 0
    and a.question_count = (
      select count(*) from public.nptel_assignment_questions q where q.assignment_id = a.id
    );
$$;

create or replace function public.start_nptel_assignment(p_assignment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_started_at timestamptz;
  v_questions jsonb;
  v_question_ids uuid[];
  v_assignment public.nptel_assignments%rowtype;
begin
  select a.* into v_assignment
  from public.nptel_assignments a
  join public.weeks w on w.id = a.week_id and w.is_published
  where a.id = p_assignment_id and a.is_published;
  if not found then raise exception 'This NPTEL assignment is not available.'; end if;

  select array_agg(q.id order by q.question_number),
    jsonb_agg(jsonb_build_object(
      'id', q.id,
      'question_number', q.question_number,
      'question_type', q.question_type,
      'question_text', q.question_text,
      'options', jsonb_build_object('A', q.option_a, 'B', q.option_b, 'C', q.option_c, 'D', q.option_d)
    ) order by q.question_number)
  into v_question_ids, v_questions
  from public.nptel_assignment_questions q
  where q.assignment_id = v_assignment.id;

  if coalesce(cardinality(v_question_ids), 0) <> v_assignment.question_count then
    raise exception 'Assignment content is incomplete. Ask an admin to review it.';
  end if;
  insert into public.nptel_assignment_sessions(user_id, assignment_id, question_ids)
  values ((select auth.uid()), v_assignment.id, v_question_ids)
  returning id, started_at into v_session_id, v_started_at;

  return jsonb_build_object(
    'session_id', v_session_id,
    'assignment_id', v_assignment.id,
    'title', v_assignment.title,
    'week_number', (select w.week_number from public.weeks w where w.id = v_assignment.week_id),
    'started_at', v_started_at,
    'questions', coalesce(v_questions, '[]'::jsonb)
  );
end;
$$;

create or replace function public.check_nptel_assignment_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_selected_options text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.nptel_assignment_sessions%rowtype;
  v_question public.nptel_assignment_questions%rowtype;
  v_selected text[];
  v_correct text[];
  v_previous text[];
begin
  select * into v_session from public.nptel_assignment_sessions
  where id = p_session_id for update;
  if not found or v_session.user_id is distinct from (select auth.uid()) then
    raise exception 'Assignment session not found.';
  end if;
  if v_session.completed_at is not null then raise exception 'This assignment is already complete.'; end if;
  if not (p_question_id = any(v_session.question_ids)) then raise exception 'Question is not part of this assignment.'; end if;
  if p_selected_options is null or cardinality(p_selected_options) = 0
    or exists(select 1 from unnest(p_selected_options) value where upper(value) not in ('A','B','C','D')) then
    raise exception 'Select a valid answer.';
  end if;
  select * into v_question from public.nptel_assignment_questions
  where id = p_question_id and assignment_id = v_session.assignment_id;
  if not found then raise exception 'Question is no longer available.'; end if;
  select array_agg(distinct upper(value) order by upper(value)) into v_selected
  from unnest(p_selected_options) value;
  if v_question.question_type = 'single' and cardinality(v_selected) <> 1 then
    raise exception 'Choose one answer for this question.';
  end if;
  select array_agg(value order by value) into v_correct from unnest(v_question.correct_options) value;
  if v_session.checked_answers ? p_question_id::text then
    select array_agg(value order by value) into v_previous
    from jsonb_array_elements_text(v_session.checked_answers -> p_question_id::text) value;
    if v_previous is distinct from v_selected then raise exception 'This answer has already been checked.'; end if;
  else
    update public.nptel_assignment_sessions
    set answers = jsonb_set(answers, array[p_question_id::text], to_jsonb(v_selected), true),
        checked_answers = jsonb_set(checked_answers, array[p_question_id::text], to_jsonb(v_selected), true)
    where id = p_session_id;
  end if;
  return jsonb_build_object(
    'is_correct', v_selected = v_correct,
    'correct_options', to_jsonb(v_correct),
    'explanation', v_question.explanation
  );
end;
$$;

create or replace function public.submit_nptel_assignment(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.nptel_assignment_sessions%rowtype;
  v_question_count integer;
  v_answered integer;
  v_correct integer;
  v_review jsonb;
  v_completed_at timestamptz := clock_timestamp();
  v_duration integer;
  v_result jsonb;
  v_attempt_id uuid;
begin
  select * into v_session from public.nptel_assignment_sessions
  where id = p_session_id for update;
  if not found or v_session.user_id is distinct from (select auth.uid()) then
    raise exception 'Assignment session not found.';
  end if;
  if v_session.completed_at is not null then return v_session.result_data; end if;

  select count(*), count(*) filter (where selected.selected_options is not null),
    count(*) filter (where selected.selected_options = correct.correct_options),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id,
      'question_number', q.question_number,
      'question_type', q.question_type,
      'question_text', q.question_text,
      'options', jsonb_build_object('A',q.option_a,'B',q.option_b,'C',q.option_c,'D',q.option_d),
      'selected_options', coalesce(to_jsonb(selected.selected_options), '[]'::jsonb),
      'correct_options', to_jsonb(correct.correct_options),
      'is_correct', coalesce(selected.selected_options = correct.correct_options, false),
      'explanation', q.explanation,
      'source_page', q.source_page
    ) order by q.question_number), '[]'::jsonb)
  into v_question_count, v_answered, v_correct, v_review
  from unnest(v_session.question_ids) with ordinality chosen(id, position)
  join public.nptel_assignment_questions q on q.id = chosen.id
  cross join lateral (
    select array_agg(value order by value) as correct_options
    from unnest(q.correct_options) value
  ) correct
  left join lateral (
    select array_agg(distinct upper(value) order by upper(value)) as selected_options
    from jsonb_array_elements_text(v_session.answers -> q.id::text) value
  ) selected on true;

  if v_question_count <> cardinality(v_session.question_ids) then
    raise exception 'Some questions are missing; the assignment could not be submitted.';
  end if;
  v_duration := greatest(0, floor(extract(epoch from (v_completed_at - v_session.started_at)))::integer);
  v_result := jsonb_build_object(
    'quiz_type', 'nptel_assignment',
    'assignment_id', v_session.assignment_id,
    'total_questions', v_question_count,
    'correct_answers', v_correct,
    'incorrect_answers', v_answered - v_correct,
    'unanswered_questions', v_question_count - v_answered,
    'score', round(100.0 * v_correct / nullif(v_question_count, 0), 2),
    'accuracy', case when v_answered = 0 then 0 else round(100.0 * v_correct / v_answered, 2) end,
    'time_taken_seconds', v_duration,
    'completed_at', v_completed_at,
    'review', v_review
  );
  if v_session.user_id is not null then
    insert into public.nptel_assignment_attempts(
      user_id, assignment_id, total_questions, correct_answers, score,
      time_taken_seconds, review_data, completed_at
    ) values (
      v_session.user_id, v_session.assignment_id, v_question_count, v_correct,
      (v_result->>'score')::numeric, v_duration, v_review, v_completed_at
    ) returning id into v_attempt_id;
    v_result := v_result || jsonb_build_object('attempt_id', v_attempt_id);
  end if;
  update public.nptel_assignment_sessions
  set completed_at = v_completed_at, result_data = v_result where id = p_session_id;
  return v_result;
end;
$$;

revoke all on function public.get_nptel_assignment_catalog() from public;
revoke all on function public.start_nptel_assignment(uuid) from public;
revoke all on function public.check_nptel_assignment_answer(uuid, uuid, text[]) from public;
revoke all on function public.submit_nptel_assignment(uuid) from public;
grant execute on function public.get_nptel_assignment_catalog() to anon, authenticated;
grant execute on function public.start_nptel_assignment(uuid) to anon, authenticated;
grant execute on function public.check_nptel_assignment_answer(uuid, uuid, text[]) to anon, authenticated;
grant execute on function public.submit_nptel_assignment(uuid) to anon, authenticated;

create or replace function public.admin_import_nptel_assignments(p_banks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bank jsonb;
  v_question jsonb;
  v_week_number integer;
  v_week_id uuid;
  v_assignment_id uuid;
  v_existing_count integer;
  v_imported integer := 0;
  v_skipped integer := 0;
  v_done_weeks integer[] := '{}';
begin
  if not (select public.is_admin()) then raise exception 'Admin access is required.'; end if;
  if jsonb_typeof(p_banks) is distinct from 'array'
    or jsonb_array_length(p_banks) < 1 or jsonb_array_length(p_banks) > 12 then
    raise exception 'Select one combined assignment bank containing 1 to 12 weeks.';
  end if;

  for v_bank in select value from jsonb_array_elements(p_banks)
  loop
    if jsonb_typeof(v_bank) is distinct from 'object'
      or jsonb_typeof(v_bank->'questions') is distinct from 'array' then
      raise exception 'Each week bank must include a question array.';
    end if;
    v_week_number := (v_bank->>'week_number')::integer;
    if v_week_number not between 1 and 12 or v_week_number = any(v_done_weeks) then
      raise exception 'Week number is invalid or duplicated in this import.';
    end if;
    v_done_weeks := array_append(v_done_weeks, v_week_number);
    if jsonb_array_length(v_bank->'questions') <> 15
      or (v_bank->>'question_count')::integer <> 15
      or nullif(btrim(v_bank->>'source_file'), '') is null then
      raise exception 'Week % must contain 15 questions and a source PDF name.', v_week_number;
    end if;
    select id into v_week_id from public.weeks where week_number = v_week_number;
    if not found then raise exception 'Week % is missing from the course database.', v_week_number; end if;

    select a.id, a.question_count into v_assignment_id, v_existing_count
    from public.nptel_assignments a where a.week_id = v_week_id for update;
    if found then
      if exists(select 1 from public.nptel_assignment_questions q where q.assignment_id = v_assignment_id)
        or exists(select 1 from public.nptel_assignment_attempts at where at.assignment_id = v_assignment_id) then
        if v_existing_count = 15
          and (select count(*) from public.nptel_assignment_questions q where q.assignment_id = v_assignment_id) = 15
          and exists(select 1 from public.nptel_assignments a where a.id = v_assignment_id and a.source_file_name = v_bank->>'source_file') then
          v_skipped := v_skipped + 1;
          continue;
        end if;
        raise exception 'Week % already has assignment content or attempts; it was left unchanged.', v_week_number;
      end if;
      update public.nptel_assignments set title = v_bank->>'title',
        source_file_name = v_bank->>'source_file', is_published = false, question_count = 0
      where id = v_assignment_id;
    else
      insert into public.nptel_assignments(week_id, title, source_file_name)
      values (v_week_id, v_bank->>'title', v_bank->>'source_file')
      returning id into v_assignment_id;
    end if;
    if nullif(btrim(v_bank->>'title'), '') is null then raise exception 'Week % title is empty.', v_week_number; end if;

    for v_question in select value from jsonb_array_elements(v_bank->'questions')
    loop
      if (v_question->>'question_number')::integer not between 1 and 15
        or v_question->>'question_type' not in ('single', 'multiple')
        or jsonb_typeof(v_question->'options') is distinct from 'array'
        or jsonb_array_length(v_question->'options') <> 4
        or jsonb_typeof(v_question->'correct_options') is distinct from 'array'
        or nullif(btrim(v_question->>'question_text'), '') is null
        or nullif(btrim(v_question->>'explanation'), '') is null then
        raise exception 'Week % contains an invalid question entry.', v_week_number;
      end if;
      if exists(select 1 from jsonb_array_elements_text(v_question->'options') option_text where btrim(option_text) = '')
        or exists(select 1 from jsonb_array_elements_text(v_question->'correct_options') answer where answer not in ('A','B','C','D')) then
        raise exception 'Week % question % has an empty option or invalid answer.', v_week_number, v_question->>'question_number';
      end if;
      if (v_question->>'question_type' = 'single' and jsonb_array_length(v_question->'correct_options') <> 1)
        or (v_question->>'question_type' = 'multiple' and jsonb_array_length(v_question->'correct_options') < 2) then
        raise exception 'Week % question % answer count does not match its type.', v_week_number, v_question->>'question_number';
      end if;
      if (select count(distinct answer) from jsonb_array_elements_text(v_question->'correct_options') answer)
        <> jsonb_array_length(v_question->'correct_options') then
        raise exception 'Week % question % repeats a correct answer option.', v_week_number, v_question->>'question_number';
      end if;
      insert into public.nptel_assignment_questions(
        assignment_id, question_number, question_type, question_text,
        option_a, option_b, option_c, option_d, correct_options,
        explanation, source_page
      ) values (
        v_assignment_id,
        (v_question->>'question_number')::integer,
        v_question->>'question_type',
        btrim(v_question->>'question_text'),
        v_question->'options'->>0, v_question->'options'->>1,
        v_question->'options'->>2, v_question->'options'->>3,
        array(select jsonb_array_elements_text(v_question->'correct_options')),
        btrim(v_question->>'explanation'),
        greatest(1, coalesce((v_question->>'source_page')::integer, 1))
      );
    end loop;
    if (select count(*) from public.nptel_assignment_questions q where q.assignment_id = v_assignment_id) <> 15 then
      raise exception 'Week % did not import exactly 15 questions.', v_week_number;
    end if;
    update public.nptel_assignments set question_count = 15, is_published = true, updated_at = now()
    where id = v_assignment_id;
    v_imported := v_imported + 1;
  end loop;

  return jsonb_build_object('imported_weeks', v_imported, 'already_present_weeks', v_skipped, 'total_weeks', cardinality(v_done_weeks));
end;
$$;

revoke all on function public.admin_import_nptel_assignments(jsonb) from public;
grant execute on function public.admin_import_nptel_assignments(jsonb) to authenticated;
