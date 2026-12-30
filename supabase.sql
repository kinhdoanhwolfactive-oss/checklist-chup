-- Checklist chụp Wolf Active: kho dữ liệu dùng chung cho bản web.
-- Chạy một lần trong Supabase, mục SQL Editor. Chạy lại không mất dữ liệu.
-- Chỉ người đã đăng nhập mới đọc và ghi được. Nhớ tắt "Allow new users to sign up" trong Authentication.

-- ---------- dữ liệu: sản phẩm đang chụp, góc chụp team sửa, loại đồ team thêm ----------
create table if not exists public.docs (
  col  text not null check (col in ('products', 'angles', 'types')),
  id   text not null check (id ~ '^[A-Za-z0-9_.-]{1,80}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 260000),
  rev  bigint not null default 0,
  at   timestamptz not null default now(),
  who  uuid,
  primary key (col, id)
);
create sequence if not exists public.docs_rev;

create or replace function public.docs_stamp() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.rev := nextval('public.docs_rev'); new.at := now(); new.who := auth.uid();
  return new;
end $$;
drop trigger if exists docs_stamp on public.docs;
create trigger docs_stamp before insert or update on public.docs for each row execute function public.docs_stamp();

-- Gộp hai đối tượng JSON theo từng khoá, khoá trùng thì lấy bên mới
create or replace function public.jmerge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; r jsonb := a;
begin
  if a is null or jsonb_typeof(a) <> 'object' or jsonb_typeof(b) <> 'object' then return b; end if;
  for k, v in select * from jsonb_each(b) loop
    r := jsonb_set(r, array[k], case when a ? k then public.jmerge(a -> k, v) else v end, true);
  end loop;
  return r;
end $$;

-- Tạo hoặc ghi cả tài liệu. Riêng sản phẩm thì gộp, để hai người cùng tick lần đầu không đè nhau
create or replace function public.doc_set(p_col text, p_id text, p_data jsonb) returns public.docs
language sql security invoker set search_path = '' as $$
  insert into public.docs as d (col, id, data) values (p_col, p_id, p_data)
  on conflict (col, id) do update
    set data = case when d.col = 'products' then public.jmerge(d.data, excluded.data) else excluded.data end
  returning d.*;
$$;

-- Chỉ ghi phần thay đổi. Tài liệu đã bị xoá thì báo lỗi, không tự tạo lại
create or replace function public.doc_update(p_col text, p_id text, p_data jsonb) returns public.docs
language plpgsql security invoker set search_path = '' as $$
declare r public.docs;
begin
  update public.docs d set data = public.jmerge(d.data, p_data) where d.col = p_col and d.id = p_id returning d.* into r;
  if not found then raise exception 'doc missing' using errcode = 'P0002'; end if;
  return r;
end $$;

-- ---------- tên người sửa ----------
create table if not exists public.people (
  id   uuid primary key references auth.users (id) on delete cascade,
  name text not null default ''
);
create or replace function public.people_add() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.people (id, name)
  values (new.id, left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(coalesce(new.email, ''), '@', 1)), 60))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists people_add on auth.users;
create trigger people_add after insert on auth.users for each row execute function public.people_add();
insert into public.people (id, name) select id, split_part(coalesce(email, ''), '@', 1) from auth.users on conflict (id) do nothing;

-- ---------- quyền ----------
alter table public.docs enable row level security;
alter table public.people enable row level security;
revoke all on public.docs, public.people from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.people to authenticated;
revoke all on sequence public.docs_rev from anon, authenticated;
grant usage on sequence public.docs_rev to authenticated;
revoke all on function public.docs_stamp(), public.people_add(), public.jmerge(jsonb, jsonb), public.doc_set(text, text, jsonb), public.doc_update(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.jmerge(jsonb, jsonb), public.doc_set(text, text, jsonb), public.doc_update(text, text, jsonb) to authenticated;

drop policy if exists "team dung chung" on public.docs;
create policy "team dung chung" on public.docs for all to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) is false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) is false);
drop policy if exists "team xem ten" on public.people;
create policy "team xem ten" on public.people for select to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) is false);

-- ---------- ảnh team tải lên: ai có đúng link ảnh thì xem được, chỉ team tải lên được ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anh', 'anh', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "team tai anh" on storage.objects;
create policy "team tai anh" on storage.objects for insert to authenticated
  with check (bucket_id = 'anh' and name ~ '^[0-9a-f]{32}\.(jpg|png|webp)$' and (select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) is false);

-- ---------- cập nhật tức thì giữa các máy ----------
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
