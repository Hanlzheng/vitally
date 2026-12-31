-- 079: a client's folder link on each case (OpenSpec change
-- add-client-folder-link, #343, design D1 to D6, D8).
--
-- PCDC keeps each client's files in a OneDrive folder. A case can hold the link
-- to it. Only admins set it, and the database decides on every read who gets
-- it. This migration only adds. In order:
--   (a) the table, which nobody reads directly;
--   (b) which addresses are accepted;
--   (c) the read;
--   (d) the two writes.
-- The address is stored in case_client_folders.url only. It is never in a
-- history detail, a receipt or an error.

-- ---------------------------------------------------------------------------
-- (a) The table (design D1). Row security is on with no policy and no grant,
-- and the table is not broadcast: vitally_client_folder is the only way to an
-- address. The row stays when the link is cleared, so the revision keeps
-- counting and the exception keeps its state.
--
-- url has no check constraint on purpose. When a check fails, PostgreSQL logs
-- the whole failing row, address included. client_folder_url checks the
-- address before anything is written.

create table public.case_client_folders (
 case_id uuid primary key,
 workspace_id uuid not null,
 url text,
 shown_when_finished boolean not null default false,
 revision bigint not null default 1,
 foreign key(workspace_id,case_id) references public.cases(workspace_id,id) on delete cascade
);
alter table public.case_client_folders enable row level security;
revoke all on public.case_client_folders from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- (b) Which addresses are accepted (design D4).

-- The only list of accepted hosts. '*.' stands for one name or more. Links
-- already saved are not checked again, so a migration that narrows this list
-- must look at them too.
create function vitally_private.client_folder_hosts()
returns text[] language sql immutable security definer set search_path='' as $$
 select array['*.sharepoint.com','1drv.ms','onedrive.live.com'];
$$;

-- The address without the spaces around it, or null for a blank one. The
-- refusal never holds the address.
create function vitally_private.client_folder_url(p_url text)
returns text language plpgsql immutable security definer set search_path='' as $$
declare v_url text=regexp_replace(coalesce(p_url,''),'^\s+|\s+$','','g');
 v_host text;
begin
 if v_url='' then
  return null;
 end if;
 v_host=lower(substring(v_url from '^[Hh][Tt][Tt][Pp][Ss]://([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/[A-Za-z0-9._~:/?#\[\]@!$&''()*+,;=%-]+$'));
 if v_host is null or length(v_url)>2000
  or not exists(select 1 from unnest(vitally_private.client_folder_hosts()) h(host)
   where v_host=h.host or (left(h.host,2)='*.' and right(v_host,length(h.host)-1)=substr(h.host,2))) then
  raise sqlstate 'VT007' using message='VALIDATION',detail='CLIENT_FOLDER_LINK';
 end if;
 return v_url;
end;
$$;

revoke all on function vitally_private.client_folder_hosts() from public,anon,authenticated,service_role;
revoke all on function vitally_private.client_folder_url(text) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- (c) The read (design D2). Always the same four keys; one that is not the
-- caller's is null. The case, the link and the rule are read in one statement,
-- so an answer can't mix the case before Accepted with the link after it.

create function public.vitally_client_folder(p_case_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_person public.people;
 v_result jsonb;
begin
 v_person=vitally_private.cleared_staff_person();
 if p_case_id is null then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 select jsonb_build_object('access',a.access,
   'url',case when a.access in ('manage','view','work') then k.url end,
   'revision',case when a.access='manage' then coalesce(k.revision,0) end,
   'shownWhenFinished',case when a.access in ('manage','view') then coalesce(k.shown_when_finished,false) end)
  into v_result
  from public.cases c
  left join public.case_client_folders k on k.workspace_id=c.workspace_id and k.case_id=c.id
  -- The first that fits. Whoever is left can see the case for another reason:
  -- they hold its help request.
  cross join lateral (select case
    when 'admin'=any(v_person.capabilities) then 'manage'
    when vitally_private.is_site_coordinator(c.workspace_id,v_person.id) then 'view'
    when v_person.id in (c.preparer_id,c.reviewer_id) then
     case when c.stage not in ('accepted','closed') or k.shown_when_finished then 'work' else 'finished' end
    else 'none' end as access) a
  where c.id=p_case_id and c.workspace_id=v_person.workspace_id and vitally_private.can_see_case(c,v_person);
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 return v_result;
end;
$$;
revoke all on function public.vitally_client_folder(uuid) from public,anon,authenticated,service_role;
grant execute on function public.vitally_client_folder(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- (d) The writes (design D3, D5, D6, D8). The check order follows
-- vitally_set_case_label (051): the caller, clearance, arguments, staff only,
-- the receipt (a repeat asks for the admin capability again), the case lock,
-- the admin capability, the link's revision (0 with no row), then the content.
-- The case row is never touched, so its revision stays valid. Each real change
-- adds one history row with an empty detail; open pages follow by it.

-- Saves the link of a case that is already locked, and gives its revision after
-- that. A blank address clears it. What is already saved writes nothing.
create function vitally_private.save_client_folder(p_case public.cases,p_person public.people,p_user_id uuid,p_url text)
returns bigint language plpgsql security definer set search_path='' as $$
declare v_url text=vitally_private.client_folder_url(p_url);
 v_folder public.case_client_folders;
 v_revision bigint;
begin
 select * into v_folder from public.case_client_folders k where k.case_id=p_case.id;
 if v_url is not distinct from v_folder.url then
  return coalesce(v_folder.revision,0);
 end if;
 insert into public.case_client_folders as k(case_id,workspace_id,url) values(p_case.id,p_case.workspace_id,v_url)
  on conflict(case_id) do update set url=excluded.url,revision=k.revision+1
  returning k.revision into v_revision;
 insert into public.case_events(workspace_id,case_id,actor_user_id,actor_person_id,action,detail)
 values(p_case.workspace_id,p_case.id,p_user_id,p_person.id,
  case when v_url is null then 'CLEAR_CLIENT_FOLDER'
   when v_folder.url is null then 'SET_CLIENT_FOLDER'
   else 'CHANGE_CLIENT_FOLDER' end,'{}'::jsonb);
 return v_revision;
end;
$$;
revoke all on function vitally_private.save_client_folder(public.cases,public.people,uuid,text) from public,anon,authenticated,service_role;

create function public.vitally_set_client_folder(p_action_id uuid,p_case_id uuid,p_expected_revision bigint,p_url text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_person public.people;
 v_receipt public.action_receipts;
 v_case public.cases;
 v_digest text;
 v_revision bigint;
 v_result jsonb;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 perform vitally_private.require_cleared(v_member);
 -- p_url may be null: it clears the link, as a blank one does.
 if p_action_id is null or p_case_id is null or p_expected_revision is null then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 if v_member.access<>'staff' or v_person.id is null then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 v_digest=encode(extensions.digest(jsonb_build_object('operation','SET_CLIENT_FOLDER','caseId',p_case_id,
  'expectedRevision',p_expected_revision,'url',p_url,'personId',v_person.id)::text,'sha256'),'hex');
 v_receipt=vitally_private.reserve_receipt(v_member,p_action_id,'SET_CLIENT_FOLDER',v_digest,v_person.id);
 if v_receipt.receipt is not null then
  v_person=vitally_private.contact_person(v_member,v_person.id);
  if not ('admin'=any(v_person.capabilities)) then
   raise sqlstate 'VT001' using message='FORBIDDEN';
  end if;
  return v_receipt.receipt;
 end if;
 v_case=vitally_private.lock_case(v_member,p_case_id);
 v_person=vitally_private.contact_person(v_member,v_person.id);
 if not ('admin'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 if p_expected_revision<>coalesce((select k.revision from public.case_client_folders k where k.case_id=v_case.id),0) then
  raise sqlstate 'VT003' using message='CONFLICT';
 end if;
 v_revision=vitally_private.save_client_folder(v_case,v_person,v_member.user_id,p_url);
 v_result=jsonb_build_object('actionId',p_action_id,'caseId',v_case.id,'revision',v_revision,
  'set',exists(select 1 from public.case_client_folders k where k.case_id=v_case.id and k.url is not null));
 update public.action_receipts set target_id=v_case.id,receipt=v_result where id=v_receipt.id;
 return v_result;
end;
$$;
revoke all on function public.vitally_set_client_folder(uuid,uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.vitally_set_client_folder(uuid,uuid,bigint,text) to authenticated;

-- The exception: a finished case's preparer and reviewer get the link again,
-- until an admin turns it off. Turning it on needs a finished case and a link;
-- turning it off always works.
create function public.vitally_show_client_folder(p_action_id uuid,p_case_id uuid,p_expected_revision bigint,p_shown boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_person public.people;
 v_receipt public.action_receipts;
 v_case public.cases;
 v_folder public.case_client_folders;
 v_digest text;
 v_revision bigint;
 v_result jsonb;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 perform vitally_private.require_cleared(v_member);
 if p_action_id is null or p_case_id is null or p_expected_revision is null or p_shown is null then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 if v_member.access<>'staff' or v_person.id is null then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 v_digest=encode(extensions.digest(jsonb_build_object('operation','SHOW_CLIENT_FOLDER','caseId',p_case_id,
  'expectedRevision',p_expected_revision,'shown',p_shown,'personId',v_person.id)::text,'sha256'),'hex');
 v_receipt=vitally_private.reserve_receipt(v_member,p_action_id,'SHOW_CLIENT_FOLDER',v_digest,v_person.id);
 if v_receipt.receipt is not null then
  v_person=vitally_private.contact_person(v_member,v_person.id);
  if not ('admin'=any(v_person.capabilities)) then
   raise sqlstate 'VT001' using message='FORBIDDEN';
  end if;
  return v_receipt.receipt;
 end if;
 v_case=vitally_private.lock_case(v_member,p_case_id);
 v_person=vitally_private.contact_person(v_member,v_person.id);
 if not ('admin'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 select * into v_folder from public.case_client_folders k where k.case_id=v_case.id;
 v_revision=coalesce(v_folder.revision,0);
 if p_expected_revision<>v_revision then
  raise sqlstate 'VT003' using message='CONFLICT';
 end if;
 if p_shown and (v_case.stage not in ('accepted','closed') or v_folder.url is null) then
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 if p_shown<>coalesce(v_folder.shown_when_finished,false) then
  update public.case_client_folders set shown_when_finished=p_shown,revision=revision+1
   where case_id=v_case.id returning revision into v_revision;
  insert into public.case_events(workspace_id,case_id,actor_user_id,actor_person_id,action,detail)
  values(v_case.workspace_id,v_case.id,v_member.user_id,v_person.id,
   case when p_shown then 'SHOW_CLIENT_FOLDER' else 'HIDE_CLIENT_FOLDER' end,'{}'::jsonb);
 end if;
 v_result=jsonb_build_object('actionId',p_action_id,'caseId',v_case.id,'revision',v_revision,'shown',p_shown);
 update public.action_receipts set target_id=v_case.id,receipt=v_result where id=v_receipt.id;
 return v_result;
end;
$$;
revoke all on function public.vitally_show_client_folder(uuid,uuid,bigint,boolean) from public,anon,authenticated,service_role;
grant execute on function public.vitally_show_client_folder(uuid,uuid,bigint,boolean) to authenticated;
