alter table public.quiz_attempts
  add column question_ids uuid[] not null default '{}',
  add column review_data jsonb not null default '[]'::jsonb
    check (jsonb_typeof(review_data) = 'array'),
  add column time_taken_seconds integer not null default 0
    check (time_taken_seconds >= 0);

revoke all on function public.submit_quiz_attempt(text, jsonb) from public, anon, authenticated;

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  quiz_type text not null check (quiz_type in ('week', 'topic', 'random', 'mock')),
  question_ids uuid[] not null check (cardinality(question_ids) > 0),
  time_limit_seconds integer check (time_limit_seconds between 60 and 14400),
  started_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  result_data jsonb,
  check ((completed_at is null) = (result_data is null))
);

create index practice_sessions_user_started_idx
  on public.practice_sessions (user_id, started_at desc)
  where user_id is not null;

alter table public.practice_sessions enable row level security;
revoke all on public.practice_sessions from public, anon, authenticated;

create or replace function public.get_practice_catalog()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total_questions',
    (select count(*) from public.practice_questions),
    'difficulty_counts',
    (
      select jsonb_build_object(
        'easy', count(*) filter (where difficulty = 'easy'),
        'medium', count(*) filter (where difficulty = 'medium'),
        'hard', count(*) filter (where difficulty = 'hard')
      )
      from public.practice_questions
    ),
    'weeks',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', w.id,
            'week_number', w.week_number,
            'title', w.title,
            'question_count', (
              select count(*) from public.practice_questions q where q.week_id = w.id
            ),
            'difficulty_counts', (
              select jsonb_build_object(
                'easy', count(*) filter (where q.difficulty = 'easy'),
                'medium', count(*) filter (where q.difficulty = 'medium'),
                'hard', count(*) filter (where q.difficulty = 'hard')
              )
              from public.practice_questions q
              where q.week_id = w.id
            ),
            'topics', coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'id', t.id,
                    'title', t.title,
                    'question_count', (
                      select count(*)
                      from public.practice_questions q
                      where q.week_id = w.id and q.topic_id = t.id
                    ),
                    'difficulty_counts', (
                      select jsonb_build_object(
                        'easy', count(*) filter (where q.difficulty = 'easy'),
                        'medium', count(*) filter (where q.difficulty = 'medium'),
                        'hard', count(*) filter (where q.difficulty = 'hard')
                      )
                      from public.practice_questions q
                      where q.week_id = w.id and q.topic_id = t.id
                    )
                  )
                  order by t.display_order
                )
                from public.topics t
                where t.week_id = w.id
              ),
              '[]'::jsonb
            )
          )
          order by w.week_number
        )
        from public.weeks w
        where w.is_published
      ),
      '[]'::jsonb
    )
  );
$$;

revoke all on function public.get_practice_catalog() from public;
grant execute on function public.get_practice_catalog() to anon, authenticated;

create or replace function public.start_practice_quiz(
  p_quiz_type text,
  p_question_count integer,
  p_week_id uuid default null,
  p_topic_id uuid default null,
  p_difficulty text default null,
  p_time_limit_seconds integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question record;
  v_question_ids uuid[] := '{}'::uuid[];
  v_questions jsonb := '[]'::jsonb;
  v_session_id uuid;
  v_started_at timestamptz;
begin
  if p_quiz_type not in ('week', 'topic', 'random', 'mock') then
    raise exception 'Invalid quiz type.';
  end if;
  if p_question_count is null or p_question_count < 1 or p_question_count > 100 then
    raise exception 'Question count must be between 1 and 100.';
  end if;
  if p_difficulty is not null and p_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'Invalid difficulty.';
  end if;
  if p_quiz_type = 'week' and p_week_id is null then
    raise exception 'Select a week for week practice.';
  end if;
  if p_quiz_type = 'topic' and p_topic_id is null then
    raise exception 'Select a topic for topic practice.';
  end if;
  if p_quiz_type = 'mock'
    and (p_time_limit_seconds is null or p_time_limit_seconds not between 60 and 14400) then
    raise exception 'Mock test time limit must be between 1 and 240 minutes.';
  end if;
  if p_quiz_type <> 'mock' and p_time_limit_seconds is not null then
    raise exception 'A time limit is supported only for mock tests.';
  end if;

  for v_question in
    select q.id, q.week_id, q.topic_id, q.question_text,
      q.option_a, q.option_b, q.option_c, q.option_d, q.difficulty
    from public.practice_questions q
    where (p_week_id is null or q.week_id = p_week_id)
      and (p_topic_id is null or q.topic_id = p_topic_id)
      and (p_difficulty is null or q.difficulty = p_difficulty)
    order by random()
    limit p_question_count
  loop
    v_question_ids := array_append(v_question_ids, v_question.id);
    v_questions := v_questions || jsonb_build_array(jsonb_build_object(
      'id', v_question.id,
      'week_id', v_question.week_id,
      'topic_id', v_question.topic_id,
      'question_text', v_question.question_text,
      'options', jsonb_build_object(
        'A', v_question.option_a,
        'B', v_question.option_b,
        'C', v_question.option_c,
        'D', v_question.option_d
      ),
      'difficulty', v_question.difficulty
    ));
  end loop;

  if cardinality(v_question_ids) = 0 then
    raise exception 'No published questions match these filters.';
  end if;

  insert into public.practice_sessions (user_id, quiz_type, question_ids, time_limit_seconds)
  values ((select auth.uid()), p_quiz_type, v_question_ids, p_time_limit_seconds)
  returning id, started_at into v_session_id, v_started_at;

  return jsonb_build_object(
    'session_id', v_session_id,
    'quiz_type', p_quiz_type,
    'started_at', v_started_at,
    'time_limit_seconds', p_time_limit_seconds,
    'questions', v_questions
  );
end;
$$;

revoke all on function public.start_practice_quiz(text, integer, uuid, uuid, text, integer) from public;
grant execute on function public.start_practice_quiz(text, integer, uuid, uuid, text, integer) to anon, authenticated;

create or replace function public.submit_practice_quiz(
  p_session_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.practice_sessions%rowtype;
  v_user_id uuid := (select auth.uid());
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_review jsonb;
  v_duration integer;
  v_completed_at timestamptz := clock_timestamp();
  v_attempt_id uuid;
  v_result jsonb;
begin
  select *
  into v_session
  from public.practice_sessions
  where id = p_session_id
  for update;

  if not found or v_session.user_id is distinct from v_user_id then
    raise exception 'Quiz session not found.';
  end if;

  if v_session.completed_at is not null then
    return v_session.result_data;
  end if;

  if jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'Answers must be a JSON object keyed by question ID.';
  end if;
  if exists (
    select 1
    from jsonb_each_text(p_answers) answer
    where upper(answer.value) not in ('A', 'B', 'C', 'D')
      or not exists (
        select 1
        from unnest(v_session.question_ids) question_id
        where question_id::text = answer.key
      )
  ) then
    raise exception 'Answers contain an invalid question or option.';
  end if;

  v_total := cardinality(v_session.question_ids);

  select
    count(*) filter (where answer.chosen_option is not null),
    count(*) filter (where answer.chosen_option = q.correct_option),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'question_id', q.id,
          'question_text', q.question_text,
          'options', jsonb_build_object(
            'A', q.option_a,
            'B', q.option_b,
            'C', q.option_c,
            'D', q.option_d
          ),
          'selected_option', answer.chosen_option,
          'correct_option', q.correct_option,
          'is_correct', coalesce(answer.chosen_option = q.correct_option, false),
          'explanation', q.explanation,
          'difficulty', q.difficulty
        )
        order by selected.ordinality
      ),
      '[]'::jsonb
    )
  into v_answered, v_correct, v_review
  from unnest(v_session.question_ids) with ordinality selected(id, ordinality)
  join public.questions q on q.id = selected.id
  left join lateral (
    select upper(p_answers ->> q.id::text) as chosen_option
  ) answer on true;

  if jsonb_array_length(v_review) <> v_total then
    raise exception 'A question in this quiz is no longer available.';
  end if;

  v_duration := greatest(
    0,
    floor(extract(epoch from (v_completed_at - v_session.started_at)))::integer
  );
  if v_session.time_limit_seconds is not null then
    v_duration := least(v_duration, v_session.time_limit_seconds);
  end if;

  v_result := jsonb_build_object(
    'quiz_type', v_session.quiz_type,
    'total_questions', v_total,
    'correct_answers', v_correct,
    'incorrect_answers', v_answered - v_correct,
    'unanswered_questions', v_total - v_answered,
    'score', round(100.0 * v_correct / v_total, 2),
    'accuracy', case when v_answered = 0 then 0 else round(100.0 * v_correct / v_answered, 2) end,
    'time_taken_seconds', v_duration,
    'completed_at', v_completed_at,
    'review', v_review
  );

  if v_user_id is not null then
    insert into public.quiz_attempts (
      user_id, quiz_type, total_questions, correct_answers, score,
      question_ids, review_data, time_taken_seconds, completed_at
    )
    values (
      v_user_id, v_session.quiz_type, v_total, v_correct,
      round(100.0 * v_correct / v_total, 2), v_session.question_ids,
      v_review, v_duration, v_completed_at
    )
    returning id into v_attempt_id;

    v_result := v_result || jsonb_build_object('attempt_id', v_attempt_id);
  end if;

  update public.practice_sessions
  set completed_at = v_completed_at, result_data = v_result
  where id = p_session_id;

  return v_result;
end;
$$;

revoke all on function public.submit_practice_quiz(uuid, jsonb) from public;
grant execute on function public.submit_practice_quiz(uuid, jsonb) to anon, authenticated;
