begin;
create schema if not exists club;
revoke all on schema club from public, anon, authenticated;

create table if not exists club.staff (
  singleton boolean primary key default true check(singleton),
  digest bytea not null
);
create table if not exists club.cards (
  id bytea primary key,
  num text unique not null,
  plan int not null check (plan in (1,4,8)),
  balance int not null check (balance >= 0),
  revision int not null default 1,
  updated timestamptz not null default now()
);
create table if not exists club.entries (
  card_id bytea not null references club.cards(id),
  revision int not null,
  amount int not null check(amount=-1 or amount between 1 and 100),
  happened timestamptz not null default now(),
  primary key(card_id,revision)
);
create index if not exists recent_cards on club.cards(updated desc);
alter table club.cards enable row level security;
alter table club.entries enable row level security;
alter table club.staff enable row level security;

-- A new QR is a proposal only. The first paid credit creates the actual card.
create or replace function public.vsoj(
  code text default '', staff_key text default null,
  change_by integer default null, expected integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  staff boolean := false;
  key_hash bytea;
  item club.cards;
  pack integer;
  short_id text;
  entries jsonb;
begin
  if staff_key is not null then
    select exists(select 1 from club.staff where digest=sha256(convert_to(staff_key,'UTF8'))) into staff;
    if not staff then raise exception 'INVALID_KEY'; end if;
  end if;
  if code='' and staff and change_by is null then
    return jsonb_build_object('recent',coalesce((
      select jsonb_agg(to_jsonb(r) order by r.updated desc) from (
        select c.num,c.updated,c.balance,e.amount from club.cards c join club.entries e
        on e.card_id=c.id and e.revision=c.revision order by c.updated desc limit 25
      ) r
    ),'[]'::jsonb));
  end if;
  if staff and code ~ '^[A-F0-9]{10}$' then
    select id into key_hash from club.cards where num=code;
    if not found then raise exception 'NOT_FOUND'; end if;
  elsif code ~ '^VS(1|4|8)-[A-F0-9]{32}$' then
    pack := substr(code,3,1)::int;
    key_hash := sha256(convert_to(code,'UTF8'));
  else raise exception 'BAD_CODE';
  end if;
  short_id := upper(left(encode(key_hash,'hex'),10));
  if change_by is not null then
    if not staff then raise exception 'DENIED'; end if;
    if change_by <> -1 and change_by not between 1 and 100 then raise exception 'BAD_AMOUNT'; end if;
    select * into item from club.cards where id=key_hash for update;
    if not found then
      if expected is distinct from 0 or change_by is distinct from pack then raise exception 'NOT_ACTIVE'; end if;
      insert into club.cards(id,num,plan,balance) values(key_hash,short_id,pack,pack)
        on conflict do nothing returning * into item;
      if not found then raise exception 'STALE'; end if;
    else
      if item.revision is distinct from expected then raise exception 'STALE'; end if;
      if item.balance+change_by < 0 then raise exception 'EMPTY'; end if;
      if change_by=-1 and exists(select from club.entries where card_id=key_hash
        and amount=-1 and happened > now()-interval '1 minute') then raise exception 'TOO_SOON'; end if;
      update club.cards set revision=revision+1, balance=balance+change_by,updated=now()
        where id=key_hash returning * into item;
    end if;
    insert into club.entries(card_id,revision,amount) values(key_hash,item.revision,change_by);
  else
    select * into item from club.cards where id=key_hash;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('date',happened,'amount',amount,'revision',revision)
    order by revision desc),'[]'::jsonb) into entries
    from club.entries where card_id=key_hash and revision<=item.revision;
  return jsonb_build_object('num',short_id,'plan',coalesce(item.plan,pack),
    'balance',coalesce(item.balance,0),'revision',coalesce(item.revision,0),'history',entries);
end $$;
revoke all on function public.vsoj(text,text,integer,integer) from public,authenticated,anon;
grant execute on function public.vsoj(text,text,integer,integer) to anon;
notify pgrst,'reload schema';
commit;
