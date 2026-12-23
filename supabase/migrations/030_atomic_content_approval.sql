begin;
-- Lock, publish, link partner charters and record the decision atomically.
create or replace function public.decide_content_approval(p_request_id uuid,p_actor_id uuid,p_approve boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.approval_requests; a public.profiles; published uuid; t text; payload jsonb; full_national boolean;
begin
  if p_approve is null then raise exception 'decision_required'; end if;
  select * into r from public.approval_requests where id=p_request_id for update;
  if not found or r.status<>'pending' then raise exception 'approval_not_pending'; end if;
  select * into a from public.profiles where id=p_actor_id and account_status='active';
  if not found then raise exception 'forbidden'; end if;
  full_national:=a.is_app_admin or coalesce(a.national_role in ('Amir','NVP','National Secretary','National Sgt. at Arms'),false);
  if r.request_type='national_content' then
    if not (a.is_app_admin or coalesce(a.national_role in ('Amir','NVP','National Secretary'),false)) then raise exception 'forbidden'; end if;
    if a.national_role='National Secretary' and r.submitted_by=a.id then raise exception 'self_approval_forbidden'; end if;
  elsif r.request_type='joint_event' then
    if not coalesce(full_national or (a.charter_id=r.target_charter_id and a.charter_role is not null),false) then raise exception 'forbidden'; end if;
    if r.content_kind<>'event' then raise exception 'invalid_joint_content'; end if;
  else raise exception 'invalid_request_type'; end if;
  if p_approve then
    t:=case r.content_kind when 'event' then 'events' when 'announcement' then 'announcements' when 'route' then 'routes' end;
    if t is null then raise exception 'invalid_content_kind'; end if;
    published:=gen_random_uuid();
    payload:=r.payload || jsonb_build_object('id',published,'created_by',r.submitted_by,'created_at',now(),'updated_at',now(),
      'scope',case when r.request_type='joint_event' then 'joint' else 'national' end,
      case when r.content_kind='event' then 'owner_charter_id' else 'charter_id' end,r.source_charter_id);
    execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I,$1)',t,t) using payload;
    if r.request_type='joint_event' then
      insert into public.event_charters(event_id,charter_id,approval_status)
      values(published,r.source_charter_id,'active'),(published,r.target_charter_id,'active');
    end if;
  end if;
  update public.approval_requests set status=case when p_approve then 'approved' else 'rejected' end,
    decided_by=a.id,decided_at=now() where id=r.id returning * into r;
  insert into public.admin_logs(actor_id,action,target_type,target_id,detail)
    values(a.id,case when p_approve then 'Talep onaylandı' else 'Talep reddedildi' end,'approval_request',r.id::text,jsonb_build_object('publishedId',published));
  return jsonb_build_object('item',to_jsonb(r),'publishedId',published);
end $$;
revoke all on function public.decide_content_approval(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.decide_content_approval(uuid,uuid,boolean) to service_role;
commit;
