-- Read-only full-course check. Run in Supabase SQL Editor as postgres.
-- Returns one row per week and a TOTAL row; student_visible_questions is
-- the count exposed by the public practice catalog.
with question_counts as (
  select w.week_number,
    count(q.id) as total_questions,
    count(q.id) filter (where q.is_published and q.review_status = 'published') as published_questions,
    count(q.id) filter (where q.review_status = 'draft') as drafts,
    count(q.id) filter (where q.review_status = 'approved') as approved,
    count(q.id) filter (where q.review_status = 'rejected') as rejected,
    count(q.id) filter (where q.topic_id is null) as unassigned,
    count(q.id) filter (where q.difficulty = 'easy') as easy,
    count(q.id) filter (where q.difficulty = 'medium') as medium,
    count(q.id) filter (where q.difficulty = 'hard') as hard
  from public.weeks w
  left join public.questions q on q.week_id = w.id
  group by w.week_number
), topic_counts as (
  select w.week_number, count(distinct t.id) as topics
  from public.weeks w left join public.topics t on t.week_id = w.id
  group by w.week_number
), material_counts as (
  select w.week_number,
    count(m.id) as total_materials,
    count(m.id) filter (where m.is_published) as published_materials,
    count(m.id) filter (where m.is_published and m.storage_path is not null) as published_with_storage,
    count(m.id) filter (where m.is_published and e.status = 'ready') as published_extraction_ready
  from public.weeks w
  left join public.materials m on m.week_id = w.id
  left join public.material_extractions e on e.material_id = m.id
  group by w.week_number
), visible_counts as (
  select (item->>'week_number')::integer as week_number,
    (item->>'question_count')::integer as student_visible_questions
  from jsonb_array_elements(public.get_practice_catalog()->'weeks') as result(item)
), storage_counts as (
  select w.week_number, count(distinct m.id) as storage_objects_found
  from public.weeks w
  left join public.materials m on m.week_id = w.id and m.storage_path is not null
  left join storage.objects o on o.bucket_id = 'dataprep-materials' and o.name = m.storage_path
  where o.id is not null
  group by w.week_number
), week_audit as (
  select q.week_number, t.topics, q.total_questions, q.published_questions,
    coalesce(v.student_visible_questions, 0) as student_visible_questions,
    q.drafts, q.approved, q.rejected, q.unassigned, q.easy, q.medium, q.hard,
    m.total_materials, m.published_materials, m.published_with_storage,
    m.published_extraction_ready,
    coalesce(s.storage_objects_found, 0) as storage_objects_found
  from question_counts q
  join topic_counts t using (week_number)
  join material_counts m using (week_number)
  left join visible_counts v using (week_number)
  left join storage_counts s using (week_number)
)
select * from (
  select week_number::text as week, topics, total_questions, published_questions,
    student_visible_questions, drafts, approved, rejected, unassigned,
    easy, medium, hard, total_materials, published_materials,
    published_with_storage, published_extraction_ready, storage_objects_found
  from week_audit
  union all
  select 'TOTAL', sum(topics), sum(total_questions), sum(published_questions),
    sum(student_visible_questions), sum(drafts), sum(approved), sum(rejected),
    sum(unassigned), sum(easy), sum(medium), sum(hard), sum(total_materials),
    sum(published_materials), sum(published_with_storage), sum(published_extraction_ready),
    sum(storage_objects_found)
  from week_audit
) audit
order by case when week = 'TOTAL' then 13 else week::integer end;
