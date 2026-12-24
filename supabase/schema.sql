-- VÒNG QUAY MAY MẮN – THACO AUTO Bắc Ninh. Chạy 1 lần trên dự án Supabase riêng "vongquay-livestream".
-- Không có bảng nào mở trực tiếp ra ngoài: trình duyệt chỉ gọi được các hàm vq_* và phải có phiên đăng nhập.
create extension if not exists pgcrypto with schema extensions;

create table public.vq_admin(id int primary key default 1 check(id=1), pw text not null, fails int not null default 0, locked_until timestamptz);
create table public.vq_sess(token text primary key, expires timestamptz not null);
create table public.vq_room(
  id bigint generated always as identity primary key, name text not null,
  cfg jsonb not null default '{}', live jsonb not null default '{}',
  rev bigint not null default 1, created_at timestamptz not null default now());
create table public.vq_entry(
  id bigint generated always as identity primary key,
  room bigint not null references public.vq_room(id) on delete cascade,
  n text not null, uid text, cid text, msg text, src text not null default 'tay',
  active boolean not null default true, won boolean not null default false,
  t timestamptz not null default now());
create unique index vq_entry_uid on public.vq_entry(room,uid);
create table public.vq_win(
  id bigint generated always as identity primary key,
  room bigint not null references public.vq_room(id) on delete cascade,
  entry bigint references public.vq_entry(id) on delete set null,
  n text not null, prize text not null default '', msg text, t timestamptz not null default now());
create index vq_win_room on public.vq_win(room);
create index vq_win_entry on public.vq_win(entry);

alter table public.vq_admin enable row level security;
alter table public.vq_sess enable row level security;
alter table public.vq_room enable row level security;
alter table public.vq_entry enable row level security;
alter table public.vq_win enable row level security;
revoke all on public.vq_admin,public.vq_sess,public.vq_room,public.vq_entry,public.vq_win from anon,authenticated;
grant select on public.vq_room to service_role;

-- ĐĂNG NHẬP
create function public.vq_new_sess() returns text language plpgsql security definer set search_path=public,extensions as $$
declare k text:=encode(gen_random_bytes(24),'hex'); begin
  delete from vq_sess where expires<now();
  insert into vq_sess values(encode(digest(k,'sha256'),'hex'),now()+interval '30 days'); return k; end $$;
create function public.vq_ok(p_token text) returns boolean language sql stable security definer set search_path=public,extensions as $$
  select exists(select 1 from vq_sess where token=encode(digest(coalesce(p_token,''),'sha256'),'hex') and expires>now()) $$;
create function public.vq_need(p_token text) returns void language plpgsql stable security definer set search_path=public,extensions as $$
begin if not vq_ok(p_token) then raise exception 'AUTH'; end if; end $$;
create function public.vq_status(p_token text default '') returns jsonb language sql stable security definer set search_path=public,extensions as $$
  select jsonb_build_object('setup',exists(select 1 from vq_admin),'ok',vq_ok(p_token)) $$;
create function public.vq_setup(p_pw text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare c int; begin
  if length(coalesce(p_pw,''))<8 or length(p_pw)>50 then return jsonb_build_object('err','Mật khẩu cần từ 8 đến 50 ký tự'); end if;
  insert into vq_admin(id,pw) values(1,crypt(p_pw,gen_salt('bf',10))) on conflict do nothing;
  get diagnostics c=row_count;
  if c=0 then return jsonb_build_object('err','Mật khẩu đã được tạo trước đó, hãy đăng nhập'); end if;
  return jsonb_build_object('token',vq_new_sess()); end $$;
create function public.vq_login(p_pw text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare a vq_admin; begin
  select * into a from vq_admin where id=1 for update;
  if not found then return jsonb_build_object('err','Chưa tạo mật khẩu'); end if;
  if a.locked_until>now() then return jsonb_build_object('err','Sai nhiều lần, vui lòng thử lại sau 1 phút'); end if;
  if length(coalesce(p_pw,''))<=50 and a.pw=crypt(coalesce(p_pw,''),a.pw) then
    update vq_admin set fails=0,locked_until=null where id=1; return jsonb_build_object('token',vq_new_sess()); end if;
  update vq_admin set fails=case when fails>=4 then 0 else fails+1 end, locked_until=case when fails>=4 then now()+interval '1 minute' end where id=1;
  return jsonb_build_object('err','Mật khẩu chưa đúng'); end $$;
create function public.vq_logout(p_token text) returns void language sql security definer set search_path=public,extensions as $$
  delete from vq_sess where token=encode(digest(coalesce(p_token,''),'sha256'),'hex') $$;

-- CHƯƠNG TRÌNH
create function public.vq_rooms(p_token text) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform vq_need(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by id desc) from vq_room),'[]'); end $$;
create function public.vq_room_new(p_token text,p_name text) returns bigint language plpgsql security definer set search_path=public as $$
declare i bigint; begin perform vq_need(p_token);
  insert into vq_room(name) values(left(coalesce(nullif(trim(p_name),''),'Chương trình mới'),120)) returning id into i; return i; end $$;
create function public.vq_room_del(p_token text,p_room bigint) returns void language plpgsql security definer set search_path=public as $$
begin perform vq_need(p_token); delete from vq_room where id=p_room; end $$;
create function public.vq_cfg(p_token text,p_room bigint,p_cfg jsonb) returns void language plpgsql security definer set search_path=public as $$
begin perform vq_need(p_token); if length(p_cfg::text)>4000 then raise exception 'cfg'; end if;
  update vq_room set cfg=cfg||p_cfg,rev=rev+1 where id=p_room; end $$;
-- p_live: null = dừng nhận; {page,id,title,old} = bắt đầu nhận. floor: không lấy bình luận trước mốc này; since: mốc quét tiếp
create function public.vq_live(p_token text,p_room bigint,p_live jsonb) returns void language plpgsql security definer set search_path=public as $$
declare f bigint; begin perform vq_need(p_token);
  if p_live is null then update vq_room set live=live||'{"on":false}',rev=rev+1 where id=p_room; return; end if;
  f:=case when (p_live->>'old')::boolean then 0 else extract(epoch from now())::bigint end;
  update vq_room set rev=rev+1, live=jsonb_build_object('on',true,'page',left(p_live->>'page',40),'id',left(p_live->>'id',80),
    'title',left(p_live->>'title',200),'floor',f,'since',f) where id=p_room; end $$;

-- DANH SÁCH
create function public.vq_state(p_token text,p_room bigint,p_rev bigint default 0) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r vq_room; begin perform vq_need(p_token);
  select * into r from vq_room where id=p_room;
  if not found then return jsonb_build_object('gone',true); end if;
  if r.rev=p_rev then return jsonb_build_object('same',true); end if;
  return jsonb_build_object('rev',r.rev,'name',r.name,'cfg',r.cfg,'live',r.live,
    'names',coalesce((select jsonb_agg(jsonb_build_object('id',id,'n',n,'s',src) order by id) from vq_entry where room=p_room and active),'[]'),
    'wins',coalesce((select jsonb_agg(jsonb_build_object('id',id,'n',n,'p',prize,'m',msg,'t',t) order by id desc) from vq_win where room=p_room),'[]')); end $$;
create function public.vq_add(p_token text,p_room bigint,p_names text[]) returns void language plpgsql security definer set search_path=public as $$
begin perform vq_need(p_token);
  insert into vq_entry(room,n) select p_room,left(trim(x),80) from unnest(p_names[1:5000]) with ordinality u(x,o) where trim(x)<>'' order by o;
  update vq_room set rev=rev+1 where id=p_room; end $$;
create function public.vq_rm(p_token text,p_room bigint,p_id bigint) returns void language plpgsql security definer set search_path=public as $$
begin perform vq_need(p_token);
  update vq_entry set active=false where room=p_room and id=p_id; update vq_room set rev=rev+1 where id=p_room; end $$;
-- Xóa danh sách: người đã trúng vẫn được ghi nhớ để không vào lại từ livestream; chỉ nhận bình luận mới từ lúc xóa
create function public.vq_clear(p_token text,p_room bigint) returns void language plpgsql security definer set search_path=public as $$
declare f bigint:=extract(epoch from now())::bigint; begin perform vq_need(p_token);
  update vq_room set rev=rev+1, live=case when live?'since' then live||jsonb_build_object('since',f,'floor',f) else live end where id=p_room;
  delete from vq_entry where room=p_room and not won; update vq_entry set active=false where room=p_room; end $$;
create function public.vq_won(p_token text,p_room bigint,p_id bigint,p_prize text,p_remove boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare e vq_entry; begin perform vq_need(p_token);
  select * into e from vq_entry where room=p_room and id=p_id and active for update;
  if not found then return jsonb_build_object('err','Khách này không còn trong danh sách'); end if;
  insert into vq_win(room,entry,n,prize,msg) values(p_room,e.id,e.n,left(coalesce(p_prize,''),200),e.msg);
  update vq_entry set won=true,active=not coalesce(p_remove,true) where id=e.id;
  update vq_room set rev=rev+1 where id=p_room; return jsonb_build_object('ok',true,'m',e.msg); end $$;
create function public.vq_wins_clear(p_token text,p_room bigint) returns void language plpgsql security definer set search_path=public as $$
begin perform vq_need(p_token); delete from vq_win where room=p_room; update vq_room set rev=rev+1 where id=p_room; end $$;

-- NHẬN BÌNH LUẬN: chỉ máy chủ (edge function vq-live) được gọi
create function public.vq_ingest(p_room bigint,p_rows jsonb,p_live text,p_since bigint) returns int language plpgsql security definer set search_path=public as $$
declare c int; r vq_room; begin
  select * into r from vq_room where id=p_room for update;
  if not found or not coalesce((r.live->>'on')::boolean,false) or r.live->>'id' is distinct from p_live then return 0; end if;
  insert into vq_entry(room,n,uid,cid,msg,src)
    select p_room,left(x->>'n',80),x->>'uid',x->>'cid',left(x->>'msg',500),'live' from jsonb_array_elements(p_rows) with ordinality u(x,o)
    where (x->>'ts')::bigint>=(r.live->>'floor')::bigint order by o
    on conflict(room,uid) do nothing;
  get diagnostics c=row_count;
  update vq_room set live=live||jsonb_build_object('since',greatest((live->>'since')::bigint,p_since)), rev=rev+(c>0)::int where id=p_room;
  return c; end $$;

-- NHẬN BÌNH LUẬN TIKTOK: trang vòng quay đọc từ ứng dụng TikFinity trên cùng máy rồi gửi lên
create function public.vq_push(p_token text,p_room bigint,p_rows jsonb) returns int language plpgsql security definer set search_path=public as $$
declare c int; begin perform vq_need(p_token);
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>500 then raise exception 'rows'; end if;
  perform 1 from vq_room where id=p_room for update; if not found then return 0; end if;
  insert into vq_entry(room,n,uid,msg,src)
    select p_room,left(x->>'n',80),left(x->>'uid',100),left(x->>'msg',500),'live' from jsonb_array_elements(p_rows) with ordinality u(x,o)
    where coalesce(x->>'n','')<>'' and coalesce(x->>'uid','')<>'' order by o
    on conflict(room,uid) do nothing;
  get diagnostics c=row_count;
  update vq_room set rev=rev+(c>0)::int where id=p_room; return c; end $$;

-- QUYỀN GỌI HÀM
do $$ declare f record; begin
  for f in select p.oid::regprocedure s,p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'vq\_%' loop
    execute format('revoke all on function %s from public,anon,authenticated',f.s);
    if f.proname in('vq_ok','vq_ingest') then execute format('grant execute on function %s to service_role',f.s);
    elsif f.proname not in('vq_new_sess','vq_need') then execute format('grant execute on function %s to anon',f.s); end if;
  end loop; end $$;
