-- Run in an isolated transaction as database owner. All changes roll back.
begin;
do $$
declare
  key text := gen_random_uuid()::text;
  token text := 'VS1-'||upper(replace(gen_random_uuid()::text,'-',''));
  receipt jsonb;
  batch jsonb;
begin
  insert into club.staff(digest) values(sha256(convert_to(key,'UTF8')))
    on conflict(singleton) do update set digest=excluded.digest;
  begin
    perform public.vsoj(token);
    raise exception 'Public draft accepted';
  exception when others then if sqlerrm<>'NOT_FOUND' then raise; end if; end;
  begin
    perform public.vsoj(token,key,1,0);
    raise exception 'Unissued card activated';
  exception when others then if sqlerrm<>'NOT_FOUND' then raise; end if; end;
  begin
    perform public.vsoj_issue(null,4,1);
    raise exception 'Anonymous issue';
  exception when others then if sqlerrm<>'INVALID_KEY' then raise; end if; end;
  begin
    perform public.vsoj_issue('invalid',4,4);
    raise exception 'Wrong key accepted';
  exception when others then if sqlerrm<>'INVALID_KEY' then raise; end if; end;
  batch:=public.vsoj_issue(key,4,4);
  if jsonb_array_length(batch)<>4 or (select count(distinct value->>'num') from jsonb_array_elements(batch))<>4 then
    raise exception 'Expected four cards';
  end if;
  token:=public.vsoj_issue(key,1,1)->0->>'code';
  begin
    perform public.vsoj(token,key,8,0);
    raise exception 'Wrong first credit';
  exception when others then if sqlerrm<>'NOT_ACTIVE' then raise; end if; end;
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
  perform public.vsoj(token,key,-1,3);
  receipt:=public.vsoj(token,key,-1,4);
  if (receipt->>'balance')::int <> 6 or (receipt->>'revision')::int <> 5 or
     jsonb_array_length(receipt->'history') <> 5 then
    raise exception 'Immediate consecutive visits';
  end if;
  begin
    perform public.vsoj(token,key,-1,4);
    raise exception 'Repeated request';
  exception when others then if sqlerrm<>'STALE' then raise; end if; end;
  if (public.vsoj(token)->>'balance')::int <> 6 then raise exception 'Duplicate debit'; end if;
end $$;
rollback;
