-- =========================================================
-- ТехноАкадемия — схема базы данных Supabase
-- Выполнить целиком в Supabase SQL Editor один раз.
-- =========================================================

create extension if not exists pgcrypto;

-- Профили учеников и мастера (связаны с auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  course smallint not null check (course in (1, 2)),
  group_num smallint not null check (group_num in (1, 2)),
  role text not null default 'student' check (role in ('student', 'master')),
  avatar text,
  progress jsonb not null default '{"passed":[],"gameBest":0,"gamePlays":0,"examBest":null,"examGrade":null,"read":[],"projects":[],"seenNews":null,"seenHw":null,"gameTainted":false}'::jsonb,
  created_at timestamptz not null default now(),
  last_login timestamptz not null default now()
);

-- Один ученик = уникальная комбинация имя + курс + подгруппа
create unique index if not exists profiles_name_course_group_idx
  on public.profiles (course, group_num, lower(name));
create index if not exists profiles_course_group_idx
  on public.profiles (course, group_num);

-- Новости и домашние задания от мастера
create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  target text not null default 'all',
  title text not null,
  text text not null,
  at timestamptz not null default now()
);
create index if not exists news_at_idx on public.news (at desc);

create table if not exists public.homework (
  id uuid primary key default gen_random_uuid(),
  target text not null default 'all',
  text text not null,
  deadline date,
  at timestamptz not null default now()
);
create index if not exists homework_at_idx on public.homework (at desc);

-- Автоматически создаёт профиль после регистрации в Supabase Auth.
-- Публичная регистрация всегда создаёт ученика; роль master назначается
-- вручную в SQL Editor после создания аккаунта мастера в Dashboard.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, course, group_num, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), 'Ученик'),
    coalesce(nullif(new.raw_user_meta_data ->> 'course', '')::smallint, 1),
    coalesce(nullif(new.raw_user_meta_data ->> 'group', '')::smallint, 1),
    'student'
  )
  on conflict (id) do nothing;
  return new;
exception
  when unique_violation then
    raise exception 'Профиль с таким именем, курсом и подгруппой уже существует';
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Проверка роли мастера для RLS-политик
create or replace function public.is_master()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'master'
  );
$$;

-- Сброс пароля ученика мастером: возвращает случайный временный пароль.
drop function if exists public.reset_student_password(uuid);
create or replace function public.reset_student_password(target_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_pass text;
begin
  if not public.is_master() then
    raise exception 'Недостаточно прав' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = target_id and role = 'master') then
    raise exception 'Нельзя сбросить пароль мастера' using errcode = '42501';
  end if;
  v_pass := encode(gen_random_bytes(8), 'hex');
  update auth.users
     set encrypted_password = crypt(v_pass, gen_salt('bf')),
         updated_at = now()
   where id = target_id;
  if not found then
    raise exception 'Ученик не найден';
  end if;
  return v_pass;
end;
$$;

revoke all on function public.reset_student_password(uuid) from public, anon;
grant execute on function public.reset_student_password(uuid) to authenticated;

-- =========================================================
-- RLS и права доступа
-- =========================================================

alter table public.profiles enable row level security;
alter table public.news enable row level security;
alter table public.homework enable row level security;

-- Ограничения на поля, которые пишет клиент.
alter table public.profiles drop constraint if exists profiles_avatar_safe;
alter table public.profiles add constraint profiles_avatar_safe
  check (
    avatar is null or (
      char_length(avatar) <= 1000000
      and avatar ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
    )
  );

alter table public.profiles drop constraint if exists profiles_progress_safe;
alter table public.profiles add constraint profiles_progress_safe
  check (jsonb_typeof(progress) = 'object' and pg_column_size(progress) <= 200000);

-- profiles: ученик видит и редактирует только свой профиль,
-- мастер видит все профили (для панели успеваемости).
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, avatar, progress, last_login) on public.profiles to authenticated;

drop policy if exists "profiles_select_own_or_master" on public.profiles;
create policy "profiles_select_own_or_master"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_master());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- news: читают все, публикует только мастер
revoke all on public.news from anon, authenticated;
grant select on public.news to anon, authenticated;
grant insert, update, delete on public.news to authenticated;

drop policy if exists "news_read_all" on public.news;
create policy "news_read_all"
  on public.news for select
  to anon, authenticated
  using (true);

drop policy if exists "news_master_insert" on public.news;
create policy "news_master_insert"
  on public.news for insert
  to authenticated
  with check (public.is_master());

drop policy if exists "news_master_update" on public.news;
create policy "news_master_update"
  on public.news for update
  to authenticated
  using (public.is_master())
  with check (public.is_master());

drop policy if exists "news_master_delete" on public.news;
create policy "news_master_delete"
  on public.news for delete
  to authenticated
  using (public.is_master());

-- homework: читают все, публикует только мастер
revoke all on public.homework from anon, authenticated;
grant select on public.homework to anon, authenticated;
grant insert, update, delete on public.homework to authenticated;

drop policy if exists "homework_read_all" on public.homework;
create policy "homework_read_all"
  on public.homework for select
  to anon, authenticated
  using (true);

drop policy if exists "homework_master_insert" on public.homework;
create policy "homework_master_insert"
  on public.homework for insert
  to authenticated
  with check (public.is_master());

drop policy if exists "homework_master_update" on public.homework;
create policy "homework_master_update"
  on public.homework for update
  to authenticated
  using (public.is_master())
  with check (public.is_master());

drop policy if exists "homework_master_delete" on public.homework;
create policy "homework_master_delete"
  on public.homework for delete
  to authenticated
  using (public.is_master());
