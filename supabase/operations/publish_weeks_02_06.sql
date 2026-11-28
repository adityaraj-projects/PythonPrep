-- Publish the newly imported Week 2–6 bank in bulk.
-- This block stops unless each week has exactly 100 topic-assigned questions
-- with the expected 30/40/30 difficulty split and no rejected questions.
do $publish_weeks_02_06$
declare
  v_invalid_weeks text;
  v_rejected_count integer;
begin
  with weekly_counts as (
    select
      w.week_number,
      count(q.id) as total_count,
      count(q.id) filter (where q.topic_id is null) as unassigned_count,
      count(q.id) filter (where q.difficulty = 'easy') as easy_count,
      count(q.id) filter (where q.difficulty = 'medium') as medium_count,
      count(q.id) filter (where q.difficulty = 'hard') as hard_count
    from public.weeks w
    left join public.questions q on q.week_id = w.id
    where w.week_number between 2 and 6
    group by w.week_number
  )
  select string_agg(
    format('Week %s: total=%s, unassigned=%s, easy=%s, medium=%s, hard=%s',
      week_number, total_count, unassigned_count, easy_count, medium_count, hard_count),
    '; ' order by week_number
  )
  into v_invalid_weeks
  from weekly_counts
  where total_count <> 100
     or unassigned_count <> 0
     or easy_count <> 30
     or medium_count <> 40
     or hard_count <> 30;

  if v_invalid_weeks is not null then
    raise exception 'Nothing published. Week 2–6 counts need fixing first: %', v_invalid_weeks;
  end if;

  select count(*)
  into v_rejected_count
  from public.questions q
  join public.weeks w on w.id = q.week_id
  where w.week_number between 2 and 6
    and q.review_status = 'rejected';

  if v_rejected_count > 0 then
    raise exception 'Nothing published. % Week 2–6 questions are marked rejected.', v_rejected_count;
  end if;

  update public.questions q
  set review_status = 'approved', is_published = false
  from public.weeks w
  where w.id = q.week_id
    and w.week_number between 2 and 6
    and q.review_status = 'draft';

  update public.questions q
  set review_status = 'published', is_published = true
  from public.weeks w
  where w.id = q.week_id
    and w.week_number between 2 and 6
    and (q.review_status <> 'published' or not q.is_published);
end
$publish_weeks_02_06$;

-- Public practice catalog: these are the counts students can actually see.
select
  (week_row->>'week_number')::integer as week_number,
  week_row->>'title' as title,
  (week_row->>'question_count')::integer as visible_questions,
  week_row->'difficulty_counts' as difficulty_counts,
  jsonb_array_length(coalesce(week_row->'topics', '[]'::jsonb)) as topics
from jsonb_array_elements(public.get_practice_catalog()->'weeks') as catalog(week_row)
where (week_row->>'week_number')::integer between 2 and 12
order by week_number;
