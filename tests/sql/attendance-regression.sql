-- Run inside a transaction and always ROLLBACK. Fixtures are never committed.
do $$
declare a uuid; m uuid; e uuid; n integer;
begin
  if has_function_privilege('authenticated','public.finalize_event_attendance(uuid,uuid)','execute') then raise exception 'client_rpc_exposed'; end if;
  if has_table_privilege('authenticated','public.attendance','update') then raise exception 'client_write_exposed'; end if;
  if not has_table_privilege('authenticated','public.profiles','select') then raise exception 'session_restore_broken'; end if;
  select id into a from public.profiles where account_status='active' and is_app_admin limit 1;
  select id into m from public.profiles where account_status='active' and not is_app_admin and national_role is null limit 1;
  if a is null or m is null then raise exception 'missing_test_roles'; end if;
  insert into public.events(title,scope,starts_at,distance_km,created_by) values('__rollback_test__','national',now(),42,a) returning id into e;
  insert into public.attendance(event_id,member_id,status) values(e,m,'attended');
  begin
    perform public.finalize_event_attendance(e,m);
    raise exception 'unauthorized_finalize_accepted';
  exception when others then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  n:=public.finalize_event_attendance(e,a);
  if n<>1 then raise exception 'expected_one_credit'; end if;
  n:=public.finalize_event_attendance(e,a);
  if n<>0 then raise exception 'repeat_finalize_not_idempotent'; end if;
  if (select count(*) from public.km_entries where event_id=e)<>1 then raise exception 'duplicate_credit'; end if;
  if (select km_credited from public.attendance where event_id=e and member_id=m)<>42 then raise exception 'incorrect_credit'; end if;
  begin
    update public.attendance set status='absent' where event_id=e and member_id=m;
    raise exception 'finalized_attendance_mutable';
  exception when others then
    if sqlerrm <> 'attendance_finalized' then raise; end if;
  end;
  begin
    insert into public.attendance(event_id,member_id,status) values(e,a,'attended');
    raise exception 'late_attendance_accepted';
  exception when others then
    if sqlerrm <> 'attendance_finalized' then raise; end if;
  end;
  raise notice 'Attendance authorization, idempotency, credit and immutability passed';
end $$;
