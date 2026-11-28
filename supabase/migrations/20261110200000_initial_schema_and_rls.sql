create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  week_number smallint not null unique check (week_number between 1 and 12),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  display_order integer not null default 0 check (display_order >= 0),
  created_at timestamptz not null default now(),
  unique (id, week_id),
  unique (week_id, display_order)
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  topic_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  file_url text not null,
  file_type text not null check (file_type in ('pdf', 'image', 'video', 'link', 'notes', 'other')),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (topic_id, week_id) references public.topics (id, week_id) on delete cascade
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  topic_id uuid,
  question_text text not null check (char_length(question_text) between 1 and 10000),
  option_a text not null,
  option_b text not null,
  option_c text not null,
  option_d text not null,
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  explanation text not null default '',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  created_at timestamptz not null default now(),
  foreign key (topic_id, week_id) references public.topics (id, week_id) on delete cascade
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_type text not null check (quiz_type in ('week', 'topic', 'random', 'mock')),
  total_questions integer not null check (total_questions > 0),
  correct_answers integer not null check (correct_answers between 0 and total_questions),
  score numeric(5, 2) not null check (score between 0 and 100),
  completed_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  message text not null,
  notification_type text not null default 'announcement'
    check (notification_type in ('info', 'success', 'warning', 'announcement')),
  target_url text,
  created_at timestamptz not null default now()
);

create table public.notification_reads (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (notification_id, user_id)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%'),
  subscription_data jsonb not null check (jsonb_typeof(subscription_data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index topics_week_order_idx on public.topics (week_id, display_order);
create index materials_week_published_idx on public.materials (week_id, is_published);
create index materials_topic_idx on public.materials (topic_id) where topic_id is not null;
create index questions_week_idx on public.questions (week_id);
create index questions_topic_idx on public.questions (topic_id) where topic_id is not null;
create index quiz_attempts_user_completed_idx on public.quiz_attempts (user_id, completed_at desc);
create index notifications_created_idx on public.notifications (created_at desc);
create index notification_reads_user_idx on public.notification_reads (user_id, read_at desc);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger push_subscriptions_set_updated_at
before update on public.push_subscriptions
for each row execute function public.set_updated_at();

revoke all on function public.set_updated_at() from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''));

  insert into public.user_roles (user_id, role)
  values (new.id, 'student');

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.submit_quiz_attempt(p_quiz_type text, p_answers jsonb)
returns public.quiz_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_total integer;
  v_correct integer;
  v_attempt public.quiz_attempts;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_quiz_type not in ('week', 'topic', 'random', 'mock') then
    raise exception 'Invalid quiz type.';
  end if;
  if jsonb_typeof(p_answers) <> 'object' or jsonb_object_length(p_answers) = 0 then
    raise exception 'Answers must be a non-empty JSON object keyed by question ID.';
  end if;

  select count(*), count(*) filter (where q.correct_option = upper(answer.value))
  into v_total, v_correct
  from jsonb_each_text(p_answers) as answer(key, value)
  join public.questions q on q.id = answer.key::uuid
  join public.weeks w on w.id = q.week_id and w.is_published;

  if v_total <> jsonb_object_length(p_answers) then
    raise exception 'One or more questions are unavailable.';
  end if;

  insert into public.quiz_attempts (user_id, quiz_type, total_questions, correct_answers, score)
  values (v_user_id, p_quiz_type, v_total, v_correct, round(100.0 * v_correct / v_total, 2))
  returning * into v_attempt;

  return v_attempt;
end;
$$;

revoke all on function public.submit_quiz_attempt(text, jsonb) from public, anon;
grant execute on function public.submit_quiz_attempt(text, jsonb) to authenticated;

create view public.practice_questions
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
where w.is_published;

grant select on public.practice_questions to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.weeks enable row level security;
alter table public.topics enable row level security;
alter table public.materials enable row level security;
alter table public.questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
alter table public.push_subscriptions enable row level security;

grant select, update on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update, delete on public.weeks, public.topics, public.materials, public.questions to authenticated;
grant select on public.weeks, public.topics, public.materials to anon, authenticated;
grant select on public.quiz_attempts to authenticated;
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.notification_reads, public.push_subscriptions to authenticated;

create policy "Users read own profile and admins read profiles"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "Users update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Users read own role and admins read roles"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "Anyone reads published weeks"
on public.weeks for select to anon, authenticated
using (is_published or (select public.is_admin()));
create policy "Admins insert weeks"
on public.weeks for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update weeks"
on public.weeks for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete weeks"
on public.weeks for delete to authenticated using ((select public.is_admin()));

create policy "Anyone reads topics in published weeks"
on public.topics for select to anon, authenticated
using (
  exists (select 1 from public.weeks w where w.id = week_id and w.is_published)
  or (select public.is_admin())
);
create policy "Admins insert topics"
on public.topics for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update topics"
on public.topics for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete topics"
on public.topics for delete to authenticated using ((select public.is_admin()));

create policy "Anyone reads published materials in published weeks"
on public.materials for select to anon, authenticated
using (
  is_published
  and exists (select 1 from public.weeks w where w.id = week_id and w.is_published)
  or (select public.is_admin())
);
create policy "Admins insert materials"
on public.materials for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update materials"
on public.materials for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete materials"
on public.materials for delete to authenticated using ((select public.is_admin()));

create policy "Admins read questions"
on public.questions for select to authenticated using ((select public.is_admin()));
create policy "Admins insert questions"
on public.questions for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update questions"
on public.questions for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete questions"
on public.questions for delete to authenticated using ((select public.is_admin()));

create policy "Users read own quiz attempts"
on public.quiz_attempts for select to authenticated using (user_id = (select auth.uid()));

create policy "Authenticated users read notifications"
on public.notifications for select to authenticated using (true);
create policy "Admins insert notifications"
on public.notifications for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update notifications"
on public.notifications for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete notifications"
on public.notifications for delete to authenticated using ((select public.is_admin()));

create policy "Users manage own notification reads"
on public.notification_reads for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage own push subscriptions"
on public.push_subscriptions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
