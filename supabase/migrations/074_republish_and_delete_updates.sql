-- 074: delete posted updates and publish unpublished ones again (OpenSpec
-- change republish-and-delete-updates, design D1-D5).
--
-- A workspace admin can delete a posted or an unpublished update, and publish
-- an unpublished one again. In order:
--   (a) update_deletions, the record of a deleted update, without its text:
--       written only by vitally_update_action, readable for a short time so
--       that realtime can tell open windows, and closed while the workspace is
--       paused (072);
--   (b) update_deletions joins the realtime publication;
--   (c) vitally_update_action, vitally_mark_updates and vitally_posted_updates,
--       re-created from 049 with their signatures unchanged. Each changed line
--       is marked 074.
-- It only adds: no existing row changes, and every call and every key the
-- site reads today stay as they are.

-- ---------------------------------------------------------------------------
-- (a) The record of a deleted update (design D3, D4). It holds no title,
-- message, link or count. Deleting a draft writes none: only admins saw it.
-- update_id has no foreign key, because the update is gone. For
-- vitally_policy.unpublished_read_window() after the delete, admins and the
-- update's audience read the row: realtime checks this policy when it sends
-- the change. After that no browser reads it.

create table public.update_deletions (
 update_id uuid primary key,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 audience text not null check (audience in ('everyone','roles')),
 audience_roles text[] not null,
 deleted_by_person_id uuid not null,
 deleted_at timestamptz not null default now()
);
create index update_deletions_workspace on public.update_deletions(workspace_id);
alter table public.update_deletions enable row level security;
revoke all on public.update_deletions from public,anon,authenticated,service_role;
grant select on public.update_deletions to authenticated;

create policy recent_update_deletions on public.update_deletions for select to authenticated
 using (deleted_at>now()-vitally_policy.unpublished_read_window()
  and (vitally_policy.is_workspace_admin(workspace_id)
   or vitally_policy.in_update_audience(workspace_id,audience,audience_roles)));
-- The pause gate, as 072 gives every table authenticated reads.
create policy paused_gate on public.update_deletions as restrictive for select to authenticated
 using (vitally_policy.workspace_open(workspace_id));

-- ---------------------------------------------------------------------------
-- (b) Realtime, with 049's pattern: INSERT and UPDATE only, under the same RLS.
-- The deleted posted_updates row itself is never announced; this one is.
do $$
declare v_table text;
begin
 if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
  raise exception 'The supabase_realtime publication is missing; enable Realtime on this project before migrating.';
 end if;
 foreach v_table in array array['update_deletions'] loop
  if not exists(
   select 1 from pg_publication_tables
   where pubname='supabase_realtime' and schemaname='public' and tablename=v_table
  ) then
   execute format('alter publication supabase_realtime add table public.%I',v_table);
  end if;
 end loop;
end $$;

-- ---------------------------------------------------------------------------
-- (c) The functions.

-- POST: a draft is posted, and an unpublished update is posted again as new:
-- today's date and the caller's name, no "edited" mark, and no reads or
-- confirmations. keep_top_until stays; a date that has passed doesn't pin.
-- UNPUBLISH: as in 049. DELETE: the update goes, with its reads and
-- confirmations (its foreign key); a posted or unpublished one leaves its
-- record in update_deletions. The receipt answers `deleted`, so a replay after
-- the delete is not NOT_FOUND. Any other state is INVALID_TRANSITION; an
-- unknown type is VALIDATION.
create or replace function public.vitally_update_action(p_action_id uuid,p_update_id uuid,p_expected_revision bigint,p_type text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_person public.people;
 v_receipt public.action_receipts;
 v_row public.posted_updates;
 v_digest text;
 v_revision bigint;
 v_status text;
 v_result jsonb;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 if v_member.access<>'staff' or v_person.id is null or not vitally_policy.is_workspace_admin(v_member.workspace_id) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 if p_action_id is null or p_update_id is null or p_expected_revision is null then
  raise sqlstate 'VT007' using message='VALIDATION',detail='update';
 end if;
 if p_type is null or p_type not in ('POST','UNPUBLISH','DELETE') then
  raise sqlstate 'VT007' using message='VALIDATION',detail='type';
 end if;
 v_digest=encode(extensions.digest(jsonb_build_object('operation','UPDATE_ACTION','updateId',p_update_id,
  'expectedRevision',p_expected_revision,'personId',v_person.id,'type',p_type)::text,'sha256'),'hex');
 v_receipt=vitally_private.reserve_receipt(v_member,p_action_id,'UPDATE_ACTION',v_digest,v_person.id);
 if v_receipt.receipt is not null then
  return v_receipt.receipt;
 end if;
 select * into v_row from public.posted_updates
  where workspace_id=v_member.workspace_id and id=p_update_id for update;
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 if v_row.revision<>p_expected_revision then
  raise sqlstate 'VT003' using message='CONFLICT';
 end if;
 v_revision=v_row.revision+1;
 if p_type='POST' and v_row.status in ('draft','unpublished') then -- 074
  v_status='posted';
  update public.posted_updates set status=v_status,posted_at=now(),posted_by_person_id=v_person.id, -- 074
    unpublished_at=null,edited_at=null,revision=v_revision -- 074
   where id=v_row.id;
  delete from public.update_reads where workspace_id=v_member.workspace_id and update_id=v_row.id; -- 074
 elsif p_type='UNPUBLISH' and v_row.status='posted' then
  v_status='unpublished';
  update public.posted_updates set status=v_status,unpublished_at=now(),revision=v_revision
   where id=v_row.id;
 elsif p_type='DELETE' then -- 074
  v_status='deleted';
  if v_row.status<>'draft' then -- 074
   insert into public.update_deletions(update_id,workspace_id,audience,audience_roles,deleted_by_person_id) -- 074
    values(v_row.id,v_row.workspace_id,v_row.audience,v_row.audience_roles,v_person.id); -- 074
  end if; -- 074
  delete from public.posted_updates where id=v_row.id;
 else
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 v_result=jsonb_build_object('actionId',p_action_id,'updateId',v_row.id,'revision',v_revision,'status',v_status);
 update public.action_receipts set target_id=v_row.id,receipt=v_result where id=v_receipt.id;
 return v_result;
end;
$$;
revoke all on function public.vitally_update_action(uuid,uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.vitally_update_action(uuid,uuid,bigint,text) to authenticated;

-- As in 049, and a read that meets a delete is ignored (design D5).
create or replace function public.vitally_mark_updates(p_update_ids uuid[],p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_person public.people;
 v_marked integer;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 if v_member.access<>'staff' or v_person.id is null then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 if p_update_ids is null or cardinality(p_update_ids)>200 then
  raise sqlstate 'VT007' using message='VALIDATION',detail='updateIds';
 end if;
 if p_confirm is null then
  raise sqlstate 'VT007' using message='VALIDATION',detail='confirm';
 end if;
 insert into public.update_reads(workspace_id,update_id,person_id,read_at,confirmed_at)
  select u.workspace_id,u.id,v_person.id,now(),case when p_confirm and u.ask_confirm then now() end
   from public.posted_updates u
   where u.workspace_id=v_member.workspace_id and u.id in (select distinct i from unnest(p_update_ids) i)
    and u.status='posted'
    and vitally_private.audience_member(u.workspace_id,v_person.id,u.audience,u.audience_roles)
   -- 074: a delete in progress is waited for, and then its row is skipped, so
   -- the insert never meets a missing update. In id order, so two calls that
   -- mark the same updates take their locks in the same order.
   order by u.id for key share of u -- 074
  on conflict (update_id,person_id) do update
   set confirmed_at=coalesce(public.update_reads.confirmed_at,excluded.confirmed_at);
 get diagnostics v_marked=row_count;
 return jsonb_build_object('marked',v_marked);
end;
$$;
revoke all on function public.vitally_mark_updates(uuid[],boolean) from public,anon,authenticated,service_role;
grant execute on function public.vitally_mark_updates(uuid[],boolean) to authenticated;

-- As in 049, and each update also has readTotal and confirmedTotal: every read
-- and confirmation it has, those of people no longer in the audience included.
-- Deleting the update removes them all.
create or replace function public.vitally_posted_updates()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_person public.people;
 v_updates jsonb;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 if v_member.access<>'staff' or v_person.id is null or not vitally_policy.is_workspace_admin(v_member.workspace_id) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
    'id',u.id,'kind',u.kind,'title',u.title,'message',u.message,'irsLink',u.irs_link,
    'audience',u.audience,'roles',to_jsonb(u.audience_roles),'keepTopUntil',u.keep_top_until,
    'askConfirm',u.ask_confirm,'status',u.status,'createdAt',u.created_at,'postedAt',u.posted_at,
    'postedByName',poster.name,'editedAt',u.edited_at,'unpublishedAt',u.unpublished_at,'revision',u.revision,
    'audienceSize',a.size,'readCount',a.read_count,'confirmedCount',a.confirmed_count,'people',a.people, -- 074
    'readTotal',t.read_total,'confirmedTotal',t.confirmed_total) -- 074
   order by coalesce(u.posted_at,u.created_at) desc,u.id),'[]'::jsonb)
  into v_updates
  from public.posted_updates u
  left join public.people poster on poster.workspace_id=u.workspace_id and poster.id=u.posted_by_person_id
  cross join lateral (
   select count(*)::integer as size,
     count(r.read_at)::integer as read_count,
     count(r.confirmed_at)::integer as confirmed_count,
     coalesce(jsonb_agg(jsonb_build_object('personId',p.id,'name',p.name,'readAt',r.read_at,'confirmedAt',r.confirmed_at)
      order by p.name,p.id) filter (where p.id is not null),'[]'::jsonb) as people
    from public.people p
    left join public.update_reads r on r.update_id=u.id and r.person_id=p.id
    where p.workspace_id=u.workspace_id
     and vitally_private.audience_member(u.workspace_id,p.id,u.audience,u.audience_roles)
  ) a
  cross join lateral ( -- 074
   select count(*)::integer as read_total,count(r.confirmed_at)::integer as confirmed_total -- 074
    from public.update_reads r where r.workspace_id=u.workspace_id and r.update_id=u.id -- 074
  ) t -- 074
  where u.workspace_id=v_member.workspace_id;
 return jsonb_build_object('updates',v_updates);
end;
$$;
revoke all on function public.vitally_posted_updates() from public,anon,authenticated,service_role;
grant execute on function public.vitally_posted_updates() to authenticated;
