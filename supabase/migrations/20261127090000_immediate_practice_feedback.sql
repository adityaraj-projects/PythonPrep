alter table public.practice_sessions
  add column checked_answers jsonb not null default '{}'::jsonb
    check (jsonb_typeof(checked_answers) = 'object');

create or replace function public.check_practice_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_selected_option text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.practice_sessions%rowtype;
  v_correct_option text;
  v_explanation text;
  v_selected_option text := upper(p_selected_option);
  v_now timestamptz;
begin
  select *
  into v_session
  from public.practice_sessions
  where id = p_session_id
  for update;

  if not found or v_session.user_id is distinct from (select auth.uid()) then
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

  if not (p_question_id = any(v_session.question_ids)) then
    raise exception 'Question is not part of this quiz.';
  end if;
  if v_selected_option is null or v_selected_option not in ('A', 'B', 'C', 'D') then
    raise exception 'Choose a valid answer option.';
  end if;

  if v_session.checked_answers ? p_question_id::text
    and upper(v_session.checked_answers ->> p_question_id::text) <> v_selected_option then
    raise exception 'This answer was already checked and cannot be changed.';
  end if;

  select q.correct_option, q.explanation
  into v_correct_option, v_explanation
  from public.questions q
  where q.id = p_question_id;

  if not found then
    raise exception 'Question is no longer available.';
  end if;

  if not (v_session.checked_answers ? p_question_id::text) then
    update public.practice_sessions
    set answers = jsonb_set(
          coalesce(answers, '{}'::jsonb),
          array[p_question_id::text],
          to_jsonb(v_selected_option),
          true
        ),
        checked_answers = jsonb_set(
          coalesce(checked_answers, '{}'::jsonb),
          array[p_question_id::text],
          to_jsonb(v_selected_option),
          true
        )
    where id = p_session_id;
  end if;

  return jsonb_build_object(
    'is_correct', v_selected_option = v_correct_option,
    'correct_option', v_correct_option,
    'explanation', v_explanation
  );
end;
$$;

revoke all on function public.check_practice_answer(uuid, uuid, text) from public;
grant execute on function public.check_practice_answer(uuid, uuid, text) to anon, authenticated;
