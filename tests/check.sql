-- Run in an isolated transaction as database owner. All changes roll back.
begin;
do $$
declare
  key text := gen_random_uuid()::text;
  token text := 'VS1-'||upper(replace(gen_random_uuid()::text,'-',''));
  receipt jsonb;
begin
  insert into club.staff(digest) values(sha256(convert_to(key,'UTF8')))
    on conflict(singleton) do update set digest=excluded.digest;
  if (public.vsoj(token)->>'balance')::int <> 0 then raise exception 'Initial balance'; end if;
  begin
    perform public.vsoj(token,null,1,0);
    raise exception 'Unexpected credit';
  exception when others then if sqlerrm<>'DENIED' then raise; end if; end;
  perform public.vsoj(token,key,1,0);
  begin
    perform public.vsoj(token,key,1,0);
    raise exception 'Duplicate activation';
  exception when others then if sqlerrm<>'STALE' then raise; end if; end;
  perform public.vsoj(token,key,-1,1);
  begin
    perform public.vsoj(token,key,-1,2);
    raise exception 'Negative balance';
  exception when others then if sqlerrm<>'EMPTY' then raise; end if; end;
  receipt:=public.vsoj(token,key,8,2);
  if (receipt->>'balance')::int <> 8 or jsonb_array_length(receipt->'history') <> 3 then
    raise exception 'Unexpected history';
  end if;
  begin
    perform public.vsoj(token,key,-1,3);
    raise exception 'Repeated visit';
  exception when others then if sqlerrm<>'TOO_SOON' then raise; end if; end;
end $$;
rollback;
