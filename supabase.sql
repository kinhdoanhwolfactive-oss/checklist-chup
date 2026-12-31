-- Checklist chụp Wolf Active: kho dữ liệu dùng chung cho bản web.
-- Chạy một lần trong Supabase, mục SQL Editor. Chạy lại không mất dữ liệu.
-- Chỉ người đã được duyệt mới đọc và ghi được dữ liệu của team. Luôn tắt "Allow new users to sign up" trong Authentication:
-- tạo tài khoản đi qua hàm máy chủ tai-khoan (file tai-khoan.ts), nơi kiểm tra mã team.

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

-- Tạo hoặc ghi cả tài liệu. Riêng sản phẩm thì gộp, để hai người cùng tick lần đầu không đè nhau.
-- p_rev: số phiên bản mà người ghi đang thấy, 0 là chưa có. Người khác đã ghi trước thì báo lỗi WA409 để trang gộp lại rồi ghi tiếp
drop function if exists public.doc_set(text, text, jsonb);
create or replace function public.doc_set(p_col text, p_id text, p_data jsonb, p_rev bigint default null) returns public.docs
language plpgsql security invoker set search_path = '' as $$
declare r public.docs;
begin
  insert into public.docs as d (col, id, data) values (p_col, p_id, p_data)
  on conflict (col, id) do update
    set data = case when d.col = 'products' then public.jmerge(d.data, excluded.data) else excluded.data end
    where p_rev is null or d.rev = p_rev
  returning d.* into r;
  if r.id is null then raise exception 'doc changed' using errcode = 'WA409'; end if;
  return r;
end $$;

-- Chỉ ghi phần thay đổi. Tài liệu đã bị xoá thì báo lỗi, không tự tạo lại
create or replace function public.doc_update(p_col text, p_id text, p_data jsonb) returns public.docs
language plpgsql security invoker set search_path = '' as $$
declare r public.docs;
begin
  update public.docs d set data = public.jmerge(d.data, p_data) where d.col = p_col and d.id = p_id returning d.* into r;
  if not found then raise exception 'doc missing' using errcode = 'P0002'; end if;
  return r;
end $$;

-- ---------- người trong team: tên, vị trí và quyền ----------
-- role: cho = chờ duyệt, chưa thấy dữ liệu của team. team = đã duyệt, thêm sửa xoá được. khoa = admin tạm khoá, chỉ admin mở lại được. admin = thêm quyền quản lý tài khoản.
create table if not exists public.people (
  id   uuid primary key references auth.users (id) on delete cascade,
  name text not null default ''
);
alter table public.people add column if not exists job text not null default '';
alter table public.people add column if not exists role text not null default 'cho';
alter table public.people drop constraint if exists people_role;
alter table public.people add constraint people_role check (role in ('cho', 'team', 'khoa', 'admin'));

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
-- Chưa có admin nào thì tài khoản tạo sớm nhất, tức chủ trang, là admin
update public.people set role = 'admin'
  where id = (select id from auth.users order by created_at, id limit 1) and not exists (select 1 from public.people where role = 'admin');

-- Quyền của người đang gọi. Tài khoản đã bị xoá thì trả null, nên mất quyền ngay dù phiên đăng nhập chưa hết hạn
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from public.people p
  where p.id = (select auth.uid()) and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is false;
$$;

-- Mã team: ai tạo tài khoản mà nhập đúng thì được duyệt ngay. Chỉ admin xem và đổi được
create table if not exists public.gate (
  one   boolean primary key default true check (one),
  code  text not null,
  wrong int not null default 0,
  since timestamptz not null default now()
);
insert into public.gate (code) values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))) on conflict (one) do nothing;

-- Đếm số lần thử theo địa chỉ người gọi, chỉ giữ dạng băm và tự xoá sau một ngày
create table if not exists public.gate_ip (
  ip    text primary key,
  wrong int not null default 0,
  made  int not null default 0,
  since timestamptz not null default now()
);
alter table public.gate add column if not exists made int not null default 0;

-- Kiểm mã và giữ chỗ cho tài khoản mới, chỉ hàm máy chủ gọi được. Trả: dung, sai, trong (không nhập), khoa (thử sai quá nhiều), day (tạo quá nhiều).
-- Mỗi địa chỉ được sai 10 lần và tạo 6 tài khoản chờ duyệt trong một giờ; cả trang sai 300 lần, tạo 60 tài khoản chờ duyệt trong một giờ
drop function if exists public.gate_try(text);
create or replace function public.gate_try(p_code text, p_ip text default '', p_new boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare g public.gate; i public.gate_ip; c text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')); k text := md5(coalesce(p_ip, '')); r text;
begin
  select * into g from public.gate for update;
  delete from public.gate_ip where since < now() - interval '1 day';
  insert into public.gate_ip (ip) values (k) on conflict (ip) do nothing;
  select * into i from public.gate_ip where ip = k for update;
  if g.since < now() - interval '1 hour' then g.wrong := 0; g.made := 0; g.since := now(); end if;
  if i.since < now() - interval '1 hour' then i.wrong := 0; i.made := 0; i.since := now(); end if;
  if c = '' then r := 'trong';
  elsif i.wrong >= 10 or g.wrong >= 300 then r := 'khoa';
  elsif c = g.code then r := 'dung';
  else r := 'sai'; i.wrong := i.wrong + 1; g.wrong := g.wrong + 1;
  end if;
  if p_new and r <> 'dung' then
    if i.made >= 6 or g.made >= 60 or (select count(*) from public.people where role = 'cho') >= 200 then r := 'day';
    else i.made := i.made + 1; g.made := g.made + 1; end if;
  end if;
  update public.gate set wrong = g.wrong, made = g.made, since = g.since;
  update public.gate_ip set wrong = i.wrong, made = i.made, since = i.since where ip = k;
  return r;
end $$;

-- Xoá người khỏi team, chỉ hàm máy chủ gọi được: mất quyền ngay, còn ảnh họ đã tải lên thì giữ lại và không đứng tên ai.
-- Supabase không cho xoá tài khoản còn đứng tên ảnh, nên phải gỡ tên trước
create or replace function public.team_drop(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.people where id = p_id;
  update storage.objects set owner = null, owner_id = null where bucket_id = 'anh' and (owner = p_id or owner_id = p_id::text);
end $$;

create or replace function public.gate_code(p_new text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(regexp_replace(coalesce(p_new, ''), '\s', '', 'g'));
begin
  if public.my_role() is distinct from 'admin' then raise exception 'chi admin' using errcode = '42501'; end if;
  if p_new is not null then
    if length(c) not between 6 and 40 then raise exception 'ma phai tu 6 den 40 ky tu' using errcode = '22023'; end if;
    update public.gate set code = c, wrong = 0, since = now(); delete from public.gate_ip where true;
  end if;
  return (select code from public.gate);
end $$;

-- Danh sách tài khoản cho trang Quản lý
create or replace function public.team_list() returns table (id uuid, name text, job text, role text, email text, made timestamptz, seen timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'chi admin' using errcode = '42501'; end if;
  return query select p.id, p.name, p.job, p.role, u.email::text, u.created_at::timestamptz, u.last_sign_in_at::timestamptz
    from public.people p join auth.users u on u.id = p.id order by u.created_at;
end $$;

-- Duyệt, thu quyền, đặt admin. Không ai tự đổi quyền của mình, nên lúc nào cũng còn ít nhất một admin
create or replace function public.team_role(p_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'chi admin' using errcode = '42501'; end if;
  lock table public.people in share row exclusive mode;
  if public.my_role() is distinct from 'admin' then raise exception 'chi admin' using errcode = '42501'; end if; -- vừa bị người khác thu quyền trong lúc chờ
  if p_id = (select auth.uid()) then raise exception 'khong tu doi quyen cua minh' using errcode = '22023'; end if;
  if p_role is null or p_role not in ('cho', 'team', 'khoa', 'admin') then raise exception 'quyen la' using errcode = '22023'; end if;
  update public.people set role = p_role where people.id = p_id;
  if not found then raise exception 'khong co nguoi nay' using errcode = 'P0002'; end if;
end $$;

-- ---------- quyền ----------
alter table public.docs enable row level security;
alter table public.people enable row level security;
alter table public.gate enable row level security;
alter table public.gate_ip enable row level security;
revoke all on public.docs, public.people, public.gate, public.gate_ip from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.people to authenticated;
grant select, insert, update on public.people to service_role;
revoke all on sequence public.docs_rev from anon, authenticated;
grant usage on sequence public.docs_rev to authenticated;
revoke all on function public.docs_stamp(), public.people_add(), public.jmerge(jsonb, jsonb), public.doc_set(text, text, jsonb, bigint), public.doc_update(text, text, jsonb),
  public.my_role(), public.gate_try(text, text, boolean), public.team_drop(uuid), public.gate_code(text), public.team_list(), public.team_role(uuid, text) from public, anon, authenticated;
grant execute on function public.jmerge(jsonb, jsonb), public.doc_set(text, text, jsonb, bigint), public.doc_update(text, text, jsonb),
  public.my_role(), public.gate_code(text), public.team_list(), public.team_role(uuid, text) to authenticated;
grant execute on function public.gate_try(text, text, boolean), public.team_drop(uuid) to service_role;

drop policy if exists "team dung chung" on public.docs;
create policy "team dung chung" on public.docs for all to authenticated
  using ((select public.my_role()) in ('team', 'admin'))
  with check ((select public.my_role()) in ('team', 'admin'));
drop policy if exists "team xem ten" on public.people;
create policy "team xem ten" on public.people for select to authenticated
  using (id = (select auth.uid()) or (select public.my_role()) in ('team', 'admin'));

-- ---------- ảnh team tải lên: ai có đúng link ảnh thì xem được, chỉ người đã duyệt tải lên và xoá được ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anh', 'anh', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "team tai anh" on storage.objects;
create policy "team tai anh" on storage.objects for insert to authenticated
  with check (bucket_id = 'anh' and name ~ '^[0-9a-f]{32}\.(jpg|png|webp)$' and (select public.my_role()) in ('team', 'admin'));
drop policy if exists "team thay anh" on storage.objects; -- Supabase cần quyền xem thì mới xoá được file
create policy "team thay anh" on storage.objects for select to authenticated
  using (bucket_id = 'anh' and (select public.my_role()) in ('team', 'admin'));
drop policy if exists "team xoa anh" on storage.objects;
create policy "team xoa anh" on storage.objects for delete to authenticated
  using (bucket_id = 'anh' and (select public.my_role()) in ('team', 'admin'));

-- ---------- cập nhật tức thì giữa các máy ----------
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.people; -- duyệt hay kick thì máy người đó đổi ngay
exception when duplicate_object then null; end $$;
