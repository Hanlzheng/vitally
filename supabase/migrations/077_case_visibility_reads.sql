-- 077: case visibility, the reads and the signals (OpenSpec change
-- limit-case-visibility, #162, design D1, D3, D4).
--
-- Volunteers will read only the cases they work on. This migration only adds;
-- 078 narrows the policies and the actions. In order:
--   (a) who a case belongs to: person_sees_all, person_case_ids and the three
--       caller-only policy helpers that wrap them, with their indexes;
--   (b) what is waiting, and who may chase documents;
--   (c) the name search's matching rules;
--   (d) five read functions, each answering named fields only;
--   (e) case_access_signals: its reads, its realtime and its triggers.
-- No existing function, policy or answer changes.

-- ---------------------------------------------------------------------------
-- (a) Whose case it is (design D1).

create index cases_preparer on public.cases(workspace_id,preparer_id);
create index cases_reviewer on public.cases(workspace_id,reviewer_id);
create index assistance_items_assignee on public.assistance_items(workspace_id,assignee_person_id);

-- A cleared admin or site coordinator sees every case.
create function vitally_private.person_sees_all(p_workspace_id uuid,p_person_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select vitally_private.cleared(p_workspace_id,p_person_id)
  and ('admin'=any(vitally_private.effective_capabilities(p_workspace_id,p_person_id))
   or vitally_private.is_site_coordinator(p_workspace_id,p_person_id));
$$;

-- The current season's cases a cleared person prepares, reviews, or helps with
-- through a claimed help request. A client's draft is nobody's.
create function vitally_private.person_case_ids(p_workspace_id uuid,p_person_id uuid)
returns setof uuid language sql stable security definer set search_path='' as $$
 select c.id from public.cases c
  join public.workspaces w on w.id=c.workspace_id and w.current_season=c.season
  where c.id in (
    select p.id from public.cases p where p.workspace_id=p_workspace_id and p.preparer_id=p_person_id
    union all
    select r.id from public.cases r where r.workspace_id=p_workspace_id and r.reviewer_id=p_person_id
    union all
    select i.case_id from public.assistance_items i
     where i.workspace_id=p_workspace_id and i.assignee_person_id=p_person_id and i.status='assigned')
   and (c.origin<>'client' or c.stage<>'draft')
   and vitally_private.cleared(p_workspace_id,p_person_id);
$$;

-- The caller's own, for policies. They take no argument, so a policy can run
-- each once per statement and nobody can ask about someone else.
create function vitally_policy.my_person_id()
returns uuid language sql stable security definer set search_path='' as $$
 select p.id from public.memberships m
  join public.people p on p.workspace_id=m.workspace_id and p.user_id=m.user_id
  where m.user_id=(select auth.uid()) and m.active and m.access='staff';
$$;
create function vitally_policy.sees_all_cases()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select vitally_private.person_sees_all(p.workspace_id,p.id) from public.people p
  where p.id=(select vitally_policy.my_person_id())),false);
$$;
create function vitally_policy.my_case_ids()
returns setof uuid language sql stable security definer set search_path='' as $$
 select ids.id from public.people p
  cross join lateral vitally_private.person_case_ids(p.workspace_id,p.id) ids(id)
  where p.id=(select vitally_policy.my_person_id());
$$;

revoke all on function vitally_private.person_sees_all(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function vitally_private.person_case_ids(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function vitally_policy.my_person_id() from public,anon,authenticated,service_role;
revoke all on function vitally_policy.sees_all_cases() from public,anon,authenticated,service_role;
revoke all on function vitally_policy.my_case_ids() from public,anon,authenticated,service_role;
grant execute on function vitally_policy.my_person_id() to authenticated;
grant execute on function vitally_policy.sees_all_cases() to authenticated;
grant execute on function vitally_policy.my_case_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- (b) What is waiting (design D2, D3).

-- The queue a case waits in, whoever asks: 'preparation', 'review' or null.
create function vitally_private.waiting_queue(p_case public.cases)
returns text language sql immutable security definer set search_path='' as $$
 select case
  when p_case.stage='preparation_ready' and p_case.preparer_id is null then 'preparation'
  when p_case.stage='review_ready' and p_case.reviewer_id is null then 'review' end;
$$;

-- The queue in which a case of this season waits for this person. The person
-- carries their effective capabilities, as acting_person returns them. Nobody
-- reviews a case they ever took part in preparing.
create function vitally_private.waits_for(p_case public.cases,p_person public.people)
returns text language sql stable security definer set search_path='' as $$
 select q.queue from (select vitally_private.waiting_queue(p_case) as queue) q
  where p_person.workspace_id=p_case.workspace_id
   and p_case.season=(select w.current_season from public.workspaces w where w.id=p_case.workspace_id)
   and case q.queue
    when 'preparation' then 'prepare'=any(p_person.capabilities)
    when 'review' then 'review'=any(p_person.capabilities)
     and not exists(select 1 from public.preparation_participants pp
      where pp.case_id=p_case.id and pp.person_id=p_person.id)
    else false end;
$$;

-- Whether this person may call the client about missing documents: the case is
-- of this season, at Waiting for documents (not on Hold), with a request still
-- open. The list below and 078's lock both ask this.
create function vitally_private.can_chase_documents(p_case public.cases,p_person public.people)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_person.workspace_id=p_case.workspace_id
  and 'receive_documents'=any(p_person.capabilities)
  and p_case.stage='awaiting_documents'
  and p_case.season=(select w.current_season from public.workspaces w where w.id=p_case.workspace_id)
  and exists(select 1 from public.document_requests r
   where r.workspace_id=p_case.workspace_id and r.case_id=p_case.id and r.status='open'),false);
$$;

revoke all on function vitally_private.waiting_queue(public.cases) from public,anon,authenticated,service_role;
revoke all on function vitally_private.waits_for(public.cases,public.people) from public,anon,authenticated,service_role;
revoke all on function vitally_private.can_chase_documents(public.cases,public.people) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- (c) Matching a name, by the rules of nameMatches (src/case-names.mjs).
-- tests/fixtures/name-search.json runs through both.

-- A name's words: compatibility forms folded, accents and apostrophes gone,
-- lower case, letters and digits only. The ICU collation gives the letter
-- classes, whatever the database's own locale. The accents are the general
-- combining marks and the kana voicing marks; a mark of another script ends a
-- word, in the name and in the search alike.
create function vitally_private.name_words(p_text text)
returns text[] language sql stable security definer set search_path='' as $$
 select array(select s.word from regexp_split_to_table(
   translate(lower(regexp_replace(normalize(coalesce(p_text,''),NFKD),
     '[''’‘\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\u3099\u309a\ufe20-\ufe2f]','','g')
     collate pg_catalog."und-x-icu"),'đłø','dlo'),
   '[^[:alnum:]]+') with ordinality s(word,place)
  where s.word<>'' order by s.place);
$$;

-- Whether the query is part of a client's name: each of its words is part of
-- the first or the last name. One with Chinese characters is compared without
-- spaces, with the family name first or last, and with the name's Chinese
-- characters alone. position(), never a pattern, so % and _ mean nothing.
create function vitally_private.name_matches(p_first text,p_last text,p_query text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare c_han constant text='\u2e80-\u2fdf\u3005\u3007\u3021-\u3029\u3038-\u303b\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U0003ffff';
 v_words text[]=vitally_private.name_words(p_query);
 v_asked text=array_to_string(v_words,'');
 v_first text=array_to_string(vitally_private.name_words(p_first),' ');
 v_last text=array_to_string(vitally_private.name_words(p_last),' ');
 v_han_first text;
 v_han_last text;
begin
 if v_asked='' then
  return false;
 end if;
 if v_asked ~ ('['||c_han||']') then
  v_han_first=regexp_replace(v_first,'[^'||c_han||']','','g');
  v_han_last=regexp_replace(v_last,'[^'||c_han||']','','g');
  return position(v_asked in replace(v_last||v_first,' ',''))>0
   or position(v_asked in replace(v_first||v_last,' ',''))>0
   or position(v_asked in v_han_last||v_han_first)>0
   or position(v_asked in v_han_first||v_han_last)>0;
 end if;
 return not exists(select 1 from unnest(v_words) w(word)
  where position(w.word in v_first)=0 and position(w.word in v_last)=0);
end;
$$;

revoke all on function vitally_private.name_words(text) from public,anon,authenticated,service_role;
revoke all on function vitally_private.name_matches(text,text,text) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- (d) The read functions (design D3). Each builds its answer from named keys,
-- never from a row, and refuses in the order the other RPCs do: no membership
-- or paused, a client, not cleared, no capability. None gives the Application
-- ID, and none locks a case.

-- The caller as a cleared staff person, with their effective capabilities.
create function vitally_private.cleared_staff_person()
returns public.people language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_person public.people;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 if v_member.access<>'staff' or v_person.id is null then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 perform vitally_private.require_cleared(v_member);
 return v_person;
end;
$$;

-- The named answers and nothing else; one not given is null.
create function vitally_private.named_answers(p_answers jsonb,p_keys text[])
returns jsonb language sql immutable security definer set search_path='' as $$
 select jsonb_object_agg(k.key,p_answers->k.key) from unnest(p_keys) k(key);
$$;

revoke all on function vitally_private.cleared_staff_person() from public,anon,authenticated,service_role;
revoke all on function vitally_private.named_answers(jsonb,text[]) from public,anon,authenticated,service_role;

-- This season's cases waiting for the caller, longest wait first. The wait
-- counts from the event that put the case in the queue, so a reminder doesn't
-- restart it; a case with no such event counts from its last change.
create function public.vitally_waiting_cases()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_person public.people;
 v_result jsonb;
begin
 v_person=vitally_private.cleared_staff_person();
 if not (v_person.capabilities && array['prepare','review']) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
    'caseId',c.id,'revision',c.revision,'queue',q.queue,'clientNumber',c.client_number,
    'answers',vitally_private.named_answers(c.answers,array['tp_first_name','tp_last_name',
     'language','language_other','language_also','language_also_other','service']),
    'labelIds',coalesce((select jsonb_agg(k.label_id order by k.label_id) from public.case_label_links k
     where k.case_id=c.id and k.active),'[]'::jsonb),
    'waitingSince',s.since)
   ||case when q.queue='review' then jsonb_build_object('preparerName',p.name) else '{}'::jsonb end
   order by s.since,c.client_number,c.id),'[]'::jsonb)
  into v_result
  from public.cases c
  cross join lateral (select vitally_private.waits_for(c,v_person) as queue) q
  left join public.people p on p.workspace_id=c.workspace_id and p.id=c.preparer_id
  left join (select e.case_id,
     max(e.created_at) filter (where e.action in ('VERIFY_INTAKE','VERIFY_DOCUMENT')) as ready_at,
     max(e.created_at) filter (where e.action in ('SUBMIT_REVIEW','RESUBMIT_REVIEW')) as handed_at
    from public.case_events e where e.workspace_id=v_person.workspace_id group by e.case_id) h on h.case_id=c.id
  cross join lateral (select coalesce(case q.queue when 'preparation' then h.ready_at else h.handed_at end,
    c.updated_at) as since) s
  where c.workspace_id=v_person.workspace_id and c.stage in ('preparation_ready','review_ready')
   and q.queue is not null;
 return v_result;
end;
$$;

-- Up to twenty of this season's submitted cases by part of the client's name,
-- and whether there are more.
create function public.vitally_find_client(p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_person public.people;
 v_result jsonb;
begin
 v_person=vitally_private.cleared_staff_person();
 if not ('receive_documents'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 if length(regexp_replace(coalesce(p_name,''),'[\s\u00a0\u3000]','','g'))<2 then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 select jsonb_build_object(
   'clients',coalesce(jsonb_agg(jsonb_build_object('caseId',m.id,'clientNumber',m.client_number,
     'firstName',m.answers->'tp_first_name','lastName',m.answers->'tp_last_name','stage',m.stage)
    order by m.place) filter (where m.place<=20),'[]'::jsonb),
   'more',count(*)>20)
  into v_result
  from (select c.id,c.client_number,c.answers,c.stage,row_number() over (order by c.client_number,c.id) as place
    from public.cases c
    join public.workspaces w on w.id=c.workspace_id and w.current_season=c.season
    where c.workspace_id=v_person.workspace_id and c.stage<>'draft'
     and vitally_private.name_matches(c.answers->>'tp_first_name',c.answers->>'tp_last_name',p_name)
    order by place limit 21) m;
 return v_result;
end;
$$;

-- One client's open document requests and received documents. A draft, a case
-- of another season or workspace, and an unknown id answer alike.
create function public.vitally_client_documents(p_case_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_person public.people;
 v_result jsonb;
begin
 v_person=vitally_private.cleared_staff_person();
 if not ('receive_documents'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 if p_case_id is null then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 select jsonb_build_object('caseId',c.id,'revision',c.revision,'clientNumber',c.client_number,
   'firstName',c.answers->'tp_first_name','lastName',c.answers->'tp_last_name',
   'stage',c.stage,'holdOrigin',c.hold_origin,'hasAccount',c.owner_user_id is not null,
   'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'message',r.message)
      order by r.created_at,r.id) from public.document_requests r
     where r.workspace_id=c.workspace_id and r.case_id=c.id and r.status='open'),'[]'::jsonb),
   'received',coalesce((select jsonb_agg(jsonb_build_object('name',d.filename,'requestTitle',r.title,'receivedAt',d.created_at)
      order by d.created_at,d.id) from public.documents d
     join public.document_requests r on r.id=d.request_id
     where d.workspace_id=c.workspace_id and d.case_id=c.id),'[]'::jsonb))
  into v_result
  from public.cases c
  join public.workspaces w on w.id=c.workspace_id and w.current_season=c.season
  where c.id=p_case_id and c.workspace_id=v_person.workspace_id and c.stage<>'draft';
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 return v_result;
end;
$$;

-- The clients who still owe documents, longest wait first: how to reach them,
-- the last contact without its note, and the caller's own entries in full.
-- Contacts sort as the Contacts tab does: contact time, logged-at, id.
create function public.vitally_documents_waiting()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_person public.people;
 v_result jsonb;
begin
 v_person=vitally_private.cleared_staff_person();
 if not ('receive_documents'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
    'caseId',c.id,'revision',c.revision,'clientNumber',c.client_number,
    'answers',vitally_private.named_answers(c.answers,array['tp_first_name','tp_last_name',
     'language','language_other','language_also','language_also_other']),
    'hasAccount',c.owner_user_id is not null,
    'missing',o.titles,'waitingSince',o.since,
    'contact',jsonb_build_object('phone',cc.phone,'bestContactTime',cc.best_contact_time,'bestContactNote',cc.best_contact_note),
    'lastContact',(select jsonb_build_object('contactedAt',l.contacted_at,'direction',l.direction,
       'method',l.method,'outcome',l.outcome,'loggedByName',p.name)
      from public.contact_log l
      join public.people p on p.workspace_id=l.workspace_id and p.id=l.logged_by_person_id
      where l.workspace_id=c.workspace_id and l.case_id=c.id
      order by l.contacted_at desc,l.logged_at desc,l.id desc limit 1),
    'myContacts',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'revision',l.revision,
        'direction',l.direction,'contactedAt',l.contacted_at,'withWhom',l.with_whom,'otherName',l.other_name,
        'method',l.method,'purpose',l.purpose,'outcome',l.outcome,'note',l.note,'editedAt',l.edited_at)
       order by l.contacted_at,l.logged_at,l.id)
      from public.contact_log l
      where l.workspace_id=c.workspace_id and l.case_id=c.id and l.logged_by_person_id=v_person.id),'[]'::jsonb))
   order by o.since,c.client_number,c.id),'[]'::jsonb)
  into v_result
  from public.cases c
  cross join lateral (select jsonb_agg(r.title order by r.created_at,r.id) as titles,min(r.created_at) as since
    from public.document_requests r
    where r.workspace_id=c.workspace_id and r.case_id=c.id and r.status='open') o
  left join public.case_contacts cc on cc.workspace_id=c.workspace_id and cc.case_id=c.id
  where c.workspace_id=v_person.workspace_id and c.stage='awaiting_documents'
   and vitally_private.can_chase_documents(c,v_person);
 return v_result;
end;
$$;

-- The help requests the caller can claim, oldest first. The contact preference
-- is left out: it is free text and often holds a phone number.
create function public.vitally_open_help_requests()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_person public.people;
 v_result jsonb;
begin
 v_person=vitally_private.cleared_staff_person();
 if not ('assist'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'revision',i.revision,'title',i.title,
    'language',i.language,'waitingSince',i.created_at,'clientNumber',c.client_number,
    'firstName',c.answers->'tp_first_name','lastName',c.answers->'tp_last_name')
   order by i.created_at,i.id),'[]'::jsonb)
  into v_result
  from public.assistance_items i
  join public.workspaces w on w.id=i.workspace_id
  left join public.cases c on c.workspace_id=i.workspace_id and c.id=i.case_id
  where i.workspace_id=v_person.workspace_id and i.status='open'
   -- What a claim accepts today: no case, or one that is not a client's draft
   -- and not of an earlier season (an office draft has no season yet).
   and (i.case_id is null or ((c.origin<>'client' or c.stage<>'draft')
    and coalesce(c.season,w.current_season)=w.current_season));
 return v_result;
end;
$$;

revoke all on function public.vitally_waiting_cases() from public,anon,authenticated,service_role;
revoke all on function public.vitally_find_client(text) from public,anon,authenticated,service_role;
revoke all on function public.vitally_client_documents(uuid) from public,anon,authenticated,service_role;
revoke all on function public.vitally_documents_waiting() from public,anon,authenticated,service_role;
revoke all on function public.vitally_open_help_requests() from public,anon,authenticated,service_role;
grant execute on function public.vitally_waiting_cases() to authenticated;
grant execute on function public.vitally_find_client(text) to authenticated;
grant execute on function public.vitally_client_documents(uuid) to authenticated;
grant execute on function public.vitally_documents_waiting() to authenticated;
grant execute on function public.vitally_open_help_requests() to authenticated;

-- ---------------------------------------------------------------------------
-- (e) The signals (design D4): "read again", for every cleared staff member
-- (person_id null) or for one person. A row names no case, client or action.
-- Only the triggers write it. person_id has no foreign key, so a signal locks
-- no person; the workspace's key share is one its action's receipt already
-- holds.

create table public.case_access_signals (
 id bigint generated always as identity primary key,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 person_id uuid,
 created_at timestamptz not null default now()
);
create index case_access_signals_created on public.case_access_signals(created_at);
alter table public.case_access_signals enable row level security;
revoke all on public.case_access_signals from public,anon,authenticated,service_role;
grant select on public.case_access_signals to authenticated;

create policy cleared_staff_signals on public.case_access_signals for select to authenticated
 using (workspace_id=(select vitally_policy.cleared_workspace_id())
  and (person_id is null or person_id=(select vitally_policy.my_person_id())));
-- The pause gate, as 072 gives every table authenticated reads.
create policy paused_gate on public.case_access_signals as restrictive for select to authenticated
 using (vitally_policy.workspace_open(workspace_id));

do $$
begin
 if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
  raise exception 'The supabase_realtime publication is missing; enable Realtime on this project before migrating.';
 end if;
 if not exists(
  select 1 from pg_publication_tables
  where pubname='supabase_realtime' and schemaname='public' and tablename='case_access_signals'
 ) then
  alter publication supabase_realtime add table public.case_access_signals;
 end if;
end $$;

-- One signal. It also clears up to fifty signals older than a day, passing
-- over rows another transaction is clearing, so signals never wait for each
-- other.
create function vitally_private.signal_access(p_workspace_id uuid,p_person_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.case_access_signals(workspace_id,person_id) values(p_workspace_id,p_person_id);
 with old as materialized (select s.id from public.case_access_signals s
   where s.created_at<now()-interval '1 day' order by s.created_at limit 50 for update skip locked)
 delete from public.case_access_signals s using old where s.id=old.id;
end;
$$;

-- A case: everyone, when it enters, leaves or changes in a waiting list or at
-- Waiting for documents; and the person who stops being its preparer or
-- reviewer.
create function vitally_private.signal_case_access()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_listed boolean=vitally_private.waiting_queue(new) is not null or new.stage='awaiting_documents';
begin
 if tg_op='UPDATE' then
  if old is not distinct from new then
   return null;
  end if;
  v_listed=v_listed or vitally_private.waiting_queue(old) is not null or old.stage='awaiting_documents';
  if old.preparer_id is not null and new.preparer_id is distinct from old.preparer_id then
   perform vitally_private.signal_access(old.workspace_id,old.preparer_id);
  end if;
  if old.reviewer_id is not null and new.reviewer_id is distinct from old.reviewer_id then
   perform vitally_private.signal_access(old.workspace_id,old.reviewer_id);
  end if;
 end if;
 if v_listed then
  perform vitally_private.signal_access(new.workspace_id,null);
 end if;
 return null;
end;
$$;
create trigger signal_case_access after insert or update on public.cases
 for each row execute function vitally_private.signal_case_access();

-- A label put on or taken off a case in a waiting list.
create function vitally_private.signal_label_access()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.active is not distinct from new.active then
  return null;
 end if;
 if exists(select 1 from public.cases c where c.id=new.case_id and vitally_private.waiting_queue(c) is not null) then
  perform vitally_private.signal_access(new.workspace_id,null);
 end if;
 return null;
end;
$$;
create trigger signal_label_access after insert or update on public.case_label_links
 for each row execute function vitally_private.signal_label_access();

-- A help request: everyone, when it becomes open or stops being open; and the
-- person who stops holding it.
create function vitally_private.signal_help_access()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.status='open' then
   perform vitally_private.signal_access(new.workspace_id,null);
  end if;
  return null;
 end if;
 if (old.status='open')<>(new.status='open') then
  perform vitally_private.signal_access(new.workspace_id,null);
 end if;
 if old.status='assigned'
  and (new.status<>'assigned' or new.assignee_person_id is distinct from old.assignee_person_id) then
  perform vitally_private.signal_access(old.workspace_id,old.assignee_person_id);
 end if;
 return null;
end;
$$;
create trigger signal_help_access after insert or update on public.assistance_items
 for each row execute function vitally_private.signal_help_access();

-- What the list of clients waiting for documents shows beside the case: the
-- requests, the contact details and the contact log, at that stage only.
create function vitally_private.signal_documents_access()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old is not distinct from new then
  return null;
 end if;
 if exists(select 1 from public.cases c where c.id=new.case_id and c.stage='awaiting_documents') then
  perform vitally_private.signal_access(new.workspace_id,null);
 end if;
 return null;
end;
$$;
create trigger signal_documents_access after insert or update on public.document_requests
 for each row execute function vitally_private.signal_documents_access();
create trigger signal_documents_access after insert or update on public.case_contacts
 for each row execute function vitally_private.signal_documents_access();
create trigger signal_documents_access after insert or update on public.contact_log
 for each row execute function vitally_private.signal_documents_access();

revoke all on function vitally_private.signal_access(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function vitally_private.signal_case_access() from public,anon,authenticated,service_role;
revoke all on function vitally_private.signal_label_access() from public,anon,authenticated,service_role;
revoke all on function vitally_private.signal_help_access() from public,anon,authenticated,service_role;
revoke all on function vitally_private.signal_documents_access() from public,anon,authenticated,service_role;
