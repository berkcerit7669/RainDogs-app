begin;

-- Browser data mutations go through app-api; auth restoration only reads these
-- two tables. Retain RLS as defense in depth and service_role privileges.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.charters to authenticated;

-- Never accept a browser-supplied actor for a privileged SECURITY DEFINER RPC.
revoke all on function public.finalize_event_attendance(uuid, uuid) from public, anon, authenticated;
grant execute on function public.finalize_event_attendance(uuid, uuid) to service_role;

create or replace function public.finalize_event_attendance(p_event_id uuid, p_actor_id uuid default auth.uid())
returns integer language plpgsql security definer set search_path=public as $$
declare v_event public.events; v_actor public.profiles; v_count integer;
begin
  select * into v_event from public.events where id=p_event_id for update;
  if not found then raise exception 'event_not_found'; end if;
  select * into v_actor from public.profiles where id=p_actor_id and account_status='active';
  if not found then raise exception 'forbidden'; end if;
  if not coalesce((v_actor.is_app_admin or coalesce(v_actor.national_role in ('Amir','NVP','National Secretary','National Sgt. at Arms','National Road Captain'),false)
      or (v_actor.charter_id=v_event.owner_charter_id and coalesce(v_actor.charter_role in ('President','Vice President','Sgt. at Arms','Road Captain','Tail Gunner'),false))),false) then
    raise exception 'forbidden';
  end if;
  if coalesce(v_event.distance_km,0)<=0 then raise exception 'distance_required'; end if;
  if exists(select 1 from public.attendance where event_id=p_event_id and finalized) then return 0; end if;
  insert into public.km_entries(member_id,event_id,route_name,km,status,submitted_by,approved_by)
    select member_id,p_event_id,v_event.title,v_event.distance_km,'active',p_actor_id,p_actor_id
    from public.attendance where event_id=p_event_id and status='attended'
    on conflict(event_id,member_id) do nothing;
  get diagnostics v_count=row_count;
  update public.attendance set finalized=true, marked_by=p_actor_id, marked_at=now(),
    km_credited=case when status='attended' then v_event.distance_km else 0 end where event_id=p_event_id;
  return v_count;
end $$;

-- Serialize attendance changes against finalization on the same event row.
create or replace function public.guard_finalized_attendance()
returns trigger language plpgsql set search_path=public as $$
begin
  perform 1 from public.events where id=new.event_id for update;
  if TG_OP='UPDATE' and old.finalized and
    (new.event_id,new.member_id,new.status,new.finalized,new.km_credited) is distinct from
    (old.event_id,old.member_id,old.status,old.finalized,old.km_credited) then raise exception 'attendance_finalized'; end if;
  if TG_OP='INSERT' and exists(select 1 from public.attendance where event_id=new.event_id and finalized) then
    raise exception 'attendance_finalized';
  end if;
  return new;
end $$;
revoke all on function public.guard_finalized_attendance() from public, anon, authenticated;
create trigger attendance_finalization_guard before insert or update on public.attendance
for each row execute function public.guard_finalized_attendance();
commit;
