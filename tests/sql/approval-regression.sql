do $$
declare a uuid; m uuid; c uuid; r uuid; result jsonb; e uuid;
begin
  if has_function_privilege('authenticated','public.decide_content_approval(uuid,uuid,boolean)','execute') then raise exception 'approval_rpc_exposed'; end if;
  select id,charter_id into a,c from public.profiles where is_app_admin and account_status='active' limit 1;
  select id into m from public.profiles where id<>a limit 1;
  insert into public.approval_requests(request_type,content_kind,payload,source_charter_id,status,submitted_by)
    values('national_content','event',jsonb_build_object('title','__approval_rollback__','scope','national','starts_at',now(),'distance_km',42,'importance','Normal','participation_status','Açık','status','active'),c,'pending',m) returning id into r;
  result:=public.decide_content_approval(r,a,true); e:=(result->>'publishedId')::uuid;
  if not exists(select 1 from public.events where id=e) then raise exception 'publish_failed'; end if;
  begin
    perform public.decide_content_approval(r,a,true);
    raise exception 'duplicate_approval_accepted';
  exception when others then
    if sqlerrm<>'approval_not_pending' then raise; end if;
  end;
  if (select count(*) from public.events where title='__approval_rollback__')<>1 then raise exception 'duplicate_publish'; end if;
  raise notice 'Atomic content approval and duplicate decision protection passed';
end $$;
