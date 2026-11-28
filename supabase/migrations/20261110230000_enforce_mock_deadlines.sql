alter table public.practice_sessions
  add column answers jsonb not null default '{}'::jsonb
    check (jsonb_typeof(answers) = 'object');

create or replace function public.save_practice_answers(
  p_session_id uuid,
  p_answers jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.practice_sessions%rowtype;
  v_user_id uuid := (select auth.uid());
  v_now timestamptz;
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
    raise exception 'Quiz session is already complete.';
  end if;

  v_now := clock_timestamp();
  if v_session.time_limit_seconds is not null
    and v_now >= v_session.started_at + make_interval(secs => v_session.time_limit_seconds) then
    raise exception 'The quiz time limit has expired.';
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

  update public.practice_sessions
  set answers = p_answers
  where id = p_session_id;
end;
$$;

revoke all on function public.save_practice_answers(uuid, jsonb) from public;
grant execute on function public.save_practice_answers(uuid, jsonb) to anon, authenticated;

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
  v_answers jsonb;
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_review jsonb;
  v_duration integer;
  v_completed_at timestamptz;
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

  v_completed_at := clock_timestamp();
  if v_session.time_limit_seconds is not null
    and v_completed_at >= v_session.started_at + make_interval(secs => v_session.time_limit_seconds) then
    v_answers := v_session.answers;
  else
    v_answers := p_answers;
    if jsonb_typeof(v_answers) is distinct from 'object' then
      raise exception 'Answers must be a JSON object keyed by question ID.';
    end if;
    if exists (
      select 1
      from jsonb_each_text(v_answers) answer
      where upper(answer.value) not in ('A', 'B', 'C', 'D')
        or not exists (
          select 1
          from unnest(v_session.question_ids) question_id
          where question_id::text = answer.key
        )
    ) then
      raise exception 'Answers contain an invalid question or option.';
    end if;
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
    select upper(v_answers ->> q.id::text) as chosen_option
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
  set completed_at = v_completed_at, result_data = v_result, answers = v_answers
  where id = p_session_id;

  return v_result;
end;
$$;

revoke all on function public.submit_practice_quiz(uuid, jsonb) from public;
grant execute on function public.submit_practice_quiz(uuid, jsonb) to anon, authenticated;
