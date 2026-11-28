alter table public.materials
  add column updated_at timestamptz not null default now();

create trigger materials_set_updated_at
before update on public.materials
for each row execute function public.set_updated_at();

alter table public.notifications
  add column notification_category text not null default 'announcement',
  add column related_week_id uuid references public.weeks (id) on delete set null,
  add column related_material_id uuid references public.materials (id) on delete set null,
  add column assessment_data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(assessment_data) = 'object'),
  add column target_user_id uuid references auth.users (id) on delete cascade,
  add column publication_status text not null default 'published'
    check (publication_status in ('draft', 'published')),
  add column published_at timestamptz default now(),
  add column push_delivery_claimed_at timestamptz,
  add column dedupe_key text,
  add column updated_at timestamptz not null default now();

alter table public.notifications
  drop constraint if exists notifications_notification_type_check;

alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type in ('info', 'success', 'warning', 'announcement'));

alter table public.notifications
  add constraint notifications_category_check
  check (notification_category in (
    'material', 'week', 'topic', 'mcq', 'assessment', 'announcement', 'info', 'success', 'warning'
  ));

alter table public.notifications
  add constraint notifications_published_at_check
  check (publication_status = 'draft' or published_at is not null);

create unique index notifications_dedupe_key_idx
  on public.notifications (dedupe_key)
  where dedupe_key is not null;
create index notifications_published_created_idx
  on public.notifications (published_at desc, created_at desc)
  where publication_status = 'published';
create index notifications_recipient_created_idx
  on public.notifications (target_user_id, published_at desc)
  where target_user_id is not null;

create trigger notifications_set_updated_at
before update on public.notifications
for each row execute function public.set_updated_at();

drop policy if exists "Authenticated users read notifications" on public.notifications;

revoke select on public.notifications from public, anon, authenticated;
grant select (
  id, title, message, notification_type, notification_category, target_url,
  target_user_id, related_week_id, related_material_id, assessment_data,
  publication_status, published_at, created_at
) on public.notifications to authenticated;
grant insert, update, delete on public.notifications to authenticated;

create policy "Students read published notifications intended for them"
on public.notifications for select to authenticated
using (
  (select public.is_admin())
  or (
    publication_status = 'published'
    and (target_user_id is null or target_user_id = (select auth.uid()))
  )
);

create table public.user_notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  in_app_enabled boolean not null default true,
  push_enabled boolean not null default false,
  material_updates boolean not null default true,
  assessment_updates boolean not null default true,
  announcements boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger user_notification_preferences_set_updated_at
before update on public.user_notification_preferences
for each row execute function public.set_updated_at();

alter table public.user_notification_preferences enable row level security;
revoke all on public.user_notification_preferences from public, anon, authenticated;
grant select, insert, update on public.user_notification_preferences to authenticated;

create policy "Students manage their own notification preferences"
on public.user_notification_preferences for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

with ranked_subscriptions as (
  select id, row_number() over (
    partition by endpoint order by updated_at desc, created_at desc, id
  ) as position
  from public.push_subscriptions
)
delete from public.push_subscriptions s
using ranked_subscriptions r
where s.id = r.id and r.position > 1;

create unique index push_subscriptions_endpoint_unique_idx
  on public.push_subscriptions (endpoint);

create or replace function public.register_push_subscription(
  p_endpoint text,
  p_subscription_data jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_endpoint is null
    or p_endpoint not like 'https://%'
    or jsonb_typeof(p_subscription_data) <> 'object'
    or p_subscription_data->>'endpoint' <> p_endpoint
    or p_subscription_data->'keys'->>'p256dh' is null
    or p_subscription_data->'keys'->>'auth' is null then
    raise exception 'Invalid push subscription';
  end if;

  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, subscription_data)
  values (v_user_id, p_endpoint, p_subscription_data);
end;
$$;

revoke all on function public.register_push_subscription(text, jsonb) from public, anon, authenticated;
grant execute on function public.register_push_subscription(text, jsonb) to authenticated;

drop policy if exists "Users manage own notification reads" on public.notification_reads;

create policy "Students read their own notification read state"
on public.notification_reads for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.notifications n
    where n.id = notification_id
      and n.publication_status = 'published'
      and (n.target_user_id is null or n.target_user_id = (select auth.uid()))
  )
);

create policy "Students mark intended published notifications as read"
on public.notification_reads for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.notifications n
    where n.id = notification_id
      and n.publication_status = 'published'
      and (n.target_user_id is null or n.target_user_id = (select auth.uid()))
  )
);

create policy "Students update their own notification read state"
on public.notification_reads for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.notifications n
    where n.id = notification_id
      and n.publication_status = 'published'
      and (n.target_user_id is null or n.target_user_id = (select auth.uid()))
  )
);

create policy "Students remove their own notification read state"
on public.notification_reads for delete to authenticated
using (user_id = (select auth.uid()));

create or replace function public.publish_course_notification(
  p_dedupe_key text,
  p_category text,
  p_title text,
  p_message text,
  p_target_url text,
  p_week_id uuid default null,
  p_material_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    title, message, notification_type, notification_category,
    related_week_id, related_material_id, target_url,
    publication_status, published_at, dedupe_key
  )
  values (
    p_title, p_message, 'announcement', p_category,
    p_week_id, p_material_id, p_target_url,
    'published', clock_timestamp(), p_dedupe_key
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

revoke all on function public.publish_course_notification(text, text, text, text, text, uuid, uuid)
  from public, anon, authenticated;

create or replace function public.claim_notification_push_delivery(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed_at timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required';
  end if;

  update public.notifications
  set push_delivery_claimed_at = clock_timestamp()
  where id = p_notification_id
    and publication_status = 'published'
    and push_delivery_claimed_at is null
  returning push_delivery_claimed_at into v_claimed_at;

  return v_claimed_at is not null;
end;
$$;

revoke all on function public.claim_notification_push_delivery(uuid) from public, anon, authenticated;
grant execute on function public.claim_notification_push_delivery(uuid) to service_role;

create or replace function public.notify_course_content_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'weeks' then
    if new.is_published and (tg_op = 'INSERT' or not old.is_published) then
      perform public.publish_course_notification(
        'week:' || new.id::text || ':published',
        'week',
        'New course week published',
        'Week ' || new.week_number::text || ' — ' || new.title || ' is now available.',
        '/learning/' || new.week_number::text,
        new.id
      );
    end if;
  elsif tg_table_name = 'topics' then
    if (tg_op = 'INSERT' or old.title is distinct from new.title)
      and exists (select 1 from public.weeks w where w.id = new.week_id and w.is_published) then
      perform public.publish_course_notification(
        'topic:' || new.id::text || ':published',
        'topic',
        'New course topic published',
        new.title || ' is now available in the course.',
        '/learning/' || (select w.week_number::text from public.weeks w where w.id = new.week_id)
          || '/topic/' || new.id::text,
        new.week_id
      );
    end if;
  elsif tg_table_name = 'materials' then
    if new.is_published and (tg_op = 'INSERT' or not old.is_published)
      and exists (select 1 from public.weeks w where w.id = new.week_id and w.is_published) then
      perform public.publish_course_notification(
        'material:' || new.id::text || ':published',
        'material',
        'New study material available',
        new.title || ' is now available in the learning materials.',
        '/materials/' || new.id::text,
        new.week_id,
        new.id
      );
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.notify_course_content_publication() from public, anon, authenticated;

create or replace function public.notify_questions_published_statement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week record;
begin
  if tg_op = 'UPDATE' then
    for v_week in
      select distinct new_question.week_id, week.week_number
      from new_questions new_question
      join old_questions old_question on old_question.id = new_question.id
      join public.weeks week on week.id = new_question.week_id and week.is_published
      where not old_question.is_published and new_question.is_published
    loop
      perform public.publish_course_notification(
        'questions:' || v_week.week_id::text || ':' || transaction_timestamp()::text,
        'mcq',
        'New practice questions published',
        'New practice questions are now available for week ' || v_week.week_number::text || '.',
        '/practice',
        v_week.week_id
      );
    end loop;
  else
    for v_week in
      select distinct new_question.week_id, week.week_number
      from new_questions new_question
      join public.weeks week on week.id = new_question.week_id and week.is_published
      where new_question.is_published
    loop
      perform public.publish_course_notification(
        'questions:' || v_week.week_id::text || ':' || transaction_timestamp()::text,
        'mcq',
        'New practice questions published',
        'New practice questions are now available for week ' || v_week.week_number::text || '.',
        '/practice',
        v_week.week_id
      );
    end loop;
  end if;
  return null;
end;
$$;

revoke all on function public.notify_questions_published_statement() from public, anon, authenticated;

create trigger notify_week_published
after insert or update of is_published on public.weeks
for each row execute function public.notify_course_content_publication();

create trigger notify_topic_published
after insert or update of title on public.topics
for each row execute function public.notify_course_content_publication();

create trigger notify_material_published
after insert or update of is_published on public.materials
for each row execute function public.notify_course_content_publication();

create trigger notify_questions_inserted
after insert on public.questions
referencing new table as new_questions
for each statement execute function public.notify_questions_published_statement();

create trigger notify_questions_updated
after update on public.questions
referencing old table as old_questions new table as new_questions
for each statement execute function public.notify_questions_published_statement();
