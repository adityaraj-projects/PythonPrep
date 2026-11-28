alter table public.weeks
  add column display_order integer not null default 0;

update public.weeks set display_order = week_number where display_order = 0;

alter table public.materials
  add column uploaded_by uuid references auth.users (id) on delete set null,
  add column storage_path text unique,
  add column file_name text,
  add column file_size bigint check (file_size is null or file_size between 1 and 20971520);

create table public.material_extractions (
  material_id uuid primary key references public.materials (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'ready', 'needs_ocr', 'failed', 'not_applicable')),
  extracted_pages jsonb not null default '[]'::jsonb
    check (jsonb_typeof(extracted_pages) = 'array'),
  extracted_text text not null default '',
  processing_error text,
  updated_at timestamptz not null default now()
);

alter table public.material_extractions enable row level security;
revoke all on public.material_extractions from public, anon, authenticated;
grant select, insert, update, delete on public.material_extractions to authenticated;

create policy "Admins manage material extractions"
on public.material_extractions for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create trigger material_extractions_set_updated_at
before update on public.material_extractions
for each row execute function public.set_updated_at();

alter table public.questions
  add column is_published boolean not null default true,
  add column review_status text not null default 'published'
    check (review_status in ('draft', 'approved', 'rejected', 'published')),
  add column source_material_id uuid references public.materials (id) on delete restrict,
  add column source_page integer check (source_page is null or source_page > 0),
  add column generated_by uuid references auth.users (id) on delete set null,
  add constraint questions_publication_consistency
    check (not is_published or review_status = 'published');

alter table public.practice_sessions
  drop constraint if exists practice_sessions_quiz_type_check;
alter table public.practice_sessions
  add constraint practice_sessions_quiz_type_check
    check (quiz_type in ('week', 'topic', 'random', 'mock', 'course'));

alter table public.quiz_attempts
  drop constraint if exists quiz_attempts_quiz_type_check;
alter table public.quiz_attempts
  add constraint quiz_attempts_quiz_type_check
    check (quiz_type in ('week', 'topic', 'random', 'mock', 'course'));

alter table public.quiz_attempts
  add column week_breakdown jsonb not null default '[]'::jsonb
    check (jsonb_typeof(week_breakdown) = 'array'),
  add column topic_breakdown jsonb not null default '[]'::jsonb
    check (jsonb_typeof(topic_breakdown) = 'array');

create or replace view public.practice_questions
with (security_barrier = true)
as
select
  q.id,
  q.week_id,
  q.topic_id,
  q.question_text,
  q.option_a,
  q.option_b,
  q.option_c,
  q.option_d,
  q.difficulty,
  q.created_at
from public.questions q
join public.weeks w on w.id = q.week_id
where w.is_published
  and q.is_published
  and q.review_status = 'published';

grant select on public.practice_questions to anon, authenticated;

create index materials_week_order_idx on public.materials (week_id, created_at desc);
create index materials_uploaded_by_idx on public.materials (uploaded_by);
create index questions_week_published_idx on public.questions (week_id, is_published, difficulty);
create index questions_topic_published_idx on public.questions (topic_id, is_published, difficulty)
  where topic_id is not null;
create index questions_source_material_idx on public.questions (source_material_id)
  where source_material_id is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dataprep-materials',
  'dataprep-materials',
  false,
  20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain']
)
on conflict (id) do nothing;

create policy "Admins upload course materials"
on storage.objects for insert to authenticated
with check (bucket_id = 'dataprep-materials' and (select public.is_admin()));

create policy "Admins replace course materials"
on storage.objects for update to authenticated
using (bucket_id = 'dataprep-materials' and (select public.is_admin()))
with check (bucket_id = 'dataprep-materials' and (select public.is_admin()));

create policy "Admins delete course materials"
on storage.objects for delete to authenticated
using (bucket_id = 'dataprep-materials' and (select public.is_admin()));

create policy "Users read published course material objects"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'dataprep-materials'
  and exists (
    select 1
    from public.materials m
    join public.weeks w on w.id = m.week_id
    where m.storage_path = name
      and m.is_published
      and w.is_published
  )
);

create or replace function public.prevent_attempted_content_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has_attempts boolean;
begin
  if tg_table_name = 'questions' then
    select exists (
      select 1
      from public.quiz_attempts a
      where old.id = any(a.question_ids)
        or exists (
          select 1
          from jsonb_array_elements(a.review_data) as review(item)
          where review.item ->> 'question_id' = old.id::text
        )
    ) into v_has_attempts;
  elsif tg_table_name = 'topics' then
    select exists (
      select 1
      from public.questions q
      join public.quiz_attempts a
        on q.id = any(a.question_ids)
        or exists (
          select 1
          from jsonb_array_elements(a.review_data) as review(item)
          where review.item ->> 'question_id' = q.id::text
        )
      where q.topic_id = old.id
    ) into v_has_attempts;
  elsif tg_table_name = 'weeks' then
    select exists (
      select 1
      from public.questions q
      join public.quiz_attempts a
        on q.id = any(a.question_ids)
        or exists (
          select 1
          from jsonb_array_elements(a.review_data) as review(item)
          where review.item ->> 'question_id' = q.id::text
        )
      where q.week_id = old.id
    ) into v_has_attempts;
  end if;

  if v_has_attempts then
    raise exception 'Cannot delete course content referenced by a student quiz attempt.';
  end if;
  return old;
end;
$$;

revoke all on function public.prevent_attempted_content_delete() from public, anon, authenticated;

create trigger prevent_question_delete_with_attempts
before delete on public.questions
for each row execute function public.prevent_attempted_content_delete();

create trigger prevent_topic_delete_with_attempts
before delete on public.topics
for each row execute function public.prevent_attempted_content_delete();

create trigger prevent_week_delete_with_attempts
before delete on public.weeks
for each row execute function public.prevent_attempted_content_delete();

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
          order by w.display_order, w.week_number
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
  if p_quiz_type not in ('week', 'topic', 'random', 'mock', 'course') then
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
  if p_quiz_type in ('mock', 'course')
    and (p_time_limit_seconds is null or p_time_limit_seconds not between 60 and 14400) then
    raise exception 'Timed assessments require a 1 to 240 minute time limit.';
  end if;
  if p_quiz_type not in ('mock', 'course') and p_time_limit_seconds is not null then
    raise exception 'A time limit is supported only for timed assessments.';
  end if;
  if p_quiz_type = 'course' and (p_week_id is not null or p_topic_id is not null) then
    raise exception 'A complete course assessment cannot be filtered to a week or topic.';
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
  v_answers jsonb;
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_review jsonb;
  v_week_breakdown jsonb;
  v_topic_breakdown jsonb;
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
          'week_id', q.week_id,
          'topic_id', q.topic_id,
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

  select coalesce(jsonb_agg(jsonb_build_object(
    'week_id', breakdown.week_id,
    'week_number', breakdown.week_number,
    'title', breakdown.title,
    'total_questions', breakdown.total_questions,
    'correct_answers', breakdown.correct_answers,
    'score', round(100.0 * breakdown.correct_answers / breakdown.total_questions, 2)
  ) order by breakdown.week_number), '[]'::jsonb)
  into v_week_breakdown
  from (
    select q.week_id, w.week_number, w.title, count(*) as total_questions,
      count(*) filter (where q.correct_option = upper(v_answers ->> q.id::text)) as correct_answers
    from unnest(v_session.question_ids) question_id
    join public.questions q on q.id = question_id
    join public.weeks w on w.id = q.week_id
    group by q.week_id, w.week_number, w.title
  ) breakdown;

  select coalesce(jsonb_agg(jsonb_build_object(
    'topic_id', breakdown.topic_id,
    'title', breakdown.title,
    'total_questions', breakdown.total_questions,
    'correct_answers', breakdown.correct_answers,
    'score', round(100.0 * breakdown.correct_answers / breakdown.total_questions, 2)
  ) order by breakdown.title), '[]'::jsonb)
  into v_topic_breakdown
  from (
    select q.topic_id, coalesce(t.title, 'Week-wide questions') as title,
      count(*) as total_questions,
      count(*) filter (where q.correct_option = upper(v_answers ->> q.id::text)) as correct_answers
    from unnest(v_session.question_ids) question_id
    join public.questions q on q.id = question_id
    left join public.topics t on t.id = q.topic_id
    group by q.topic_id, t.title
  ) breakdown;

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
    'review', v_review,
    'week_breakdown', v_week_breakdown,
    'topic_breakdown', v_topic_breakdown
  );

  if v_user_id is not null then
    insert into public.quiz_attempts (
      user_id, quiz_type, total_questions, correct_answers, score,
      question_ids, review_data, time_taken_seconds, week_breakdown, topic_breakdown, completed_at
    )
    values (
      v_user_id, v_session.quiz_type, v_total, v_correct,
      round(100.0 * v_correct / v_total, 2), v_session.question_ids,
      v_review, v_duration, v_week_breakdown, v_topic_breakdown, v_completed_at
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
