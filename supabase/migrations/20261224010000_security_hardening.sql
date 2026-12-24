-- =========================================================
-- Security hardening: безопасная регистрация мастера,
-- случайный временный пароль и ограничения на поля профиля.
-- Выполнить целиком в Supabase SQL Editor один раз.
-- =========================================================

-- Публичная регистрация всегда создаёт ученика.
-- Роль master назначается вручную в SQL Editor после создания аккаунта:
--   update public.profiles set role = 'master'
--   where id = (select id from auth.users where email = '<email_мастера>');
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

revoke all on function public.handle_new_user() from public, anon, authenticated;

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

revoke all on function public.is_master() from public, anon;
grant execute on function public.is_master() to authenticated;

-- Ограничения на поля, которые пишет клиент. NOT VALID не блокирует
-- миграцию из-за старых данных, но проверяет все новые INSERT/UPDATE.
alter table public.profiles drop constraint if exists profiles_avatar_safe;
alter table public.profiles add constraint profiles_avatar_safe
  check (
    avatar is null or (
      char_length(avatar) <= 1000000
      and avatar ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
    )
  ) not valid;

alter table public.profiles drop constraint if exists profiles_progress_safe;
alter table public.profiles add constraint profiles_progress_safe
  check (jsonb_typeof(progress) = 'object' and pg_column_size(progress) <= 200000) not valid;
