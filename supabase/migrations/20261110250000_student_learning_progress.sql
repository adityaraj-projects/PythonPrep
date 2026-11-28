create table public.student_topic_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id uuid not null,
  topic_id uuid not null,
  is_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, topic_id),
  foreign key (topic_id, week_id)
    references public.topics (id, week_id) on delete cascade,
  check (is_completed = (completed_at is not null))
);

create index student_topic_progress_user_week_idx
  on public.student_topic_progress (user_id, week_id, is_completed);

create or replace function public.set_student_topic_completion_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_completed then
    if tg_op = 'INSERT' then
      new.completed_at := clock_timestamp();
    elsif old.is_completed then
      new.completed_at := old.completed_at;
    else
      new.completed_at := clock_timestamp();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.set_student_topic_completion_time() from public, anon, authenticated;

create trigger student_topic_progress_set_completion_at
before insert or update on public.student_topic_progress
for each row execute function public.set_student_topic_completion_time();

create trigger student_topic_progress_set_updated_at
before update on public.student_topic_progress
for each row execute function public.set_updated_at();

alter table public.student_topic_progress enable row level security;
revoke all on public.student_topic_progress from public, anon, authenticated;
grant select, insert, update on public.student_topic_progress to authenticated;

create policy "Students read own topic progress"
on public.student_topic_progress for select to authenticated
using (user_id = (select auth.uid()));

create policy "Students create own topic progress for published content"
on public.student_topic_progress for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.topics t
    join public.weeks w on w.id = t.week_id
    where t.id = student_topic_progress.topic_id
      and t.week_id = student_topic_progress.week_id
      and w.is_published
  )
);

create policy "Students update own topic progress"
on public.student_topic_progress for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.topics t
    join public.weeks w on w.id = t.week_id
    where t.id = student_topic_progress.topic_id
      and t.week_id = student_topic_progress.week_id
      and w.is_published
  )
);

create table public.student_material_bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, material_id)
);

create index student_material_bookmarks_user_created_idx
  on public.student_material_bookmarks (user_id, created_at desc);

alter table public.student_material_bookmarks enable row level security;
revoke all on public.student_material_bookmarks from public, anon, authenticated;
grant select, insert, delete on public.student_material_bookmarks to authenticated;

create policy "Students read own material bookmarks"
on public.student_material_bookmarks for select to authenticated
using (user_id = (select auth.uid()));

create policy "Students bookmark published materials"
on public.student_material_bookmarks for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.materials m
    join public.weeks w on w.id = m.week_id
    where m.id = student_material_bookmarks.material_id
      and m.is_published and w.is_published
  )
);

create policy "Students remove own material bookmarks"
on public.student_material_bookmarks for delete to authenticated
using (user_id = (select auth.uid()));

create table public.student_learning_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  topic_id uuid,
  material_id uuid references public.materials (id) on delete cascade,
  accessed_at timestamptz not null default now(),
  activity_key text generated always as (
    case
      when material_id is not null then 'material:' || material_id::text
      when topic_id is not null then 'topic:' || topic_id::text
      else 'week:' || week_id::text
    end
  ) stored not null,
  unique (user_id, activity_key),
  foreign key (topic_id, week_id)
    references public.topics (id, week_id) on delete cascade
);

create index student_learning_activity_user_accessed_idx
  on public.student_learning_activity (user_id, accessed_at desc);
create index student_learning_activity_user_material_idx
  on public.student_learning_activity (user_id, material_id, accessed_at desc)
  where material_id is not null;

alter table public.student_learning_activity enable row level security;
revoke all on public.student_learning_activity from public, anon, authenticated;
grant select, insert, update on public.student_learning_activity to authenticated;

create or replace function public.set_student_learning_accessed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.accessed_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.set_student_learning_accessed_at() from public, anon, authenticated;

create trigger student_learning_activity_set_accessed_at
before insert or update on public.student_learning_activity
for each row execute function public.set_student_learning_accessed_at();

create policy "Students read own learning activity"
on public.student_learning_activity for select to authenticated
using (user_id = (select auth.uid()));

create policy "Students record their own published learning activity"
on public.student_learning_activity for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.weeks w
    where w.id = student_learning_activity.week_id and w.is_published
  )
  and (
    student_learning_activity.topic_id is null
    or exists (
      select 1 from public.topics t
      where t.id = student_learning_activity.topic_id
        and t.week_id = student_learning_activity.week_id
    )
  )
  and (
    student_learning_activity.material_id is null
    or exists (
      select 1
      from public.materials m
      where m.id = student_learning_activity.material_id
        and m.week_id = student_learning_activity.week_id
        and m.is_published
        and (
          student_learning_activity.topic_id is null
          or m.topic_id is null
          or m.topic_id = student_learning_activity.topic_id
        )
    )
  )
);

create policy "Students refresh their own published learning activity"
on public.student_learning_activity for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.weeks w
    where w.id = student_learning_activity.week_id and w.is_published
  )
  and (
    student_learning_activity.topic_id is null
    or exists (
      select 1 from public.topics t
      where t.id = student_learning_activity.topic_id
        and t.week_id = student_learning_activity.week_id
    )
  )
  and (
    student_learning_activity.material_id is null
    or exists (
      select 1
      from public.materials m
      where m.id = student_learning_activity.material_id
        and m.week_id = student_learning_activity.week_id
        and m.is_published
        and (
          student_learning_activity.topic_id is null
          or m.topic_id is null
          or m.topic_id = student_learning_activity.topic_id
        )
    )
  )
);
