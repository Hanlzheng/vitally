-- 078: volunteers read and act on only the cases they work on (OpenSpec change
-- limit-case-visibility, #162, design D1, D2, D7, D8).
--
-- 077 added the helpers, the read functions and the signals; from here on the
-- database uses them. In order:
--   (a) the reads: every case-data policy asks whose case it is;
--   (b) who may see one case or help request, in the actions;
--   (c) the two locks decide it, on the row they locked;
--   (d) the three actions that name themselves to the lock, and who is told the
--       Application ID in an answer;
--   (e) finished cases are read-only for their preparer and reviewer.
-- Clients, admins and site coordinators read what they read before. No row
-- changes. A re-created function is its latest definition with the added or
-- changed lines marked "-- 078".

-- ---------------------------------------------------------------------------
-- (a) The reads (design D1). Each staff branch keeps its private-draft rule and
-- its clearance check, and adds: the caller sees every case, or this is one of
-- theirs. Each helper is a subquery of its own, so it runs once per statement.
-- The client branches and the paused_gate policies do not change.
-- tests/database-catalog.mjs fails for a table with a case_id that skips this.

alter policy visible_cases on public.cases using(exists(select 1 from public.memberships m where m.workspace_id=cases.workspace_id and m.user_id=(select auth.uid()) and m.active and ((m.access='applicant' and cases.owner_user_id=m.user_id) or (m.access='staff' and (cases.origin<>'client' or cases.stage<>'draft') and cases.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or cases.id in (select vitally_policy.my_case_ids()))))));
alter policy visible_document_requests on public.document_requests using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=document_requests.case_id where m.workspace_id=document_requests.workspace_id and m.user_id=(select auth.uid()) and m.active and ((m.access='applicant' and c.owner_user_id=m.user_id) or (m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and document_requests.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))))));
alter policy visible_documents on public.documents using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=documents.case_id where m.workspace_id=documents.workspace_id and m.user_id=(select auth.uid()) and m.active and ((m.access='applicant' and c.owner_user_id=m.user_id) or (m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and documents.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))))));
alter policy visible_client_events on public.client_events using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=client_events.case_id where m.workspace_id=client_events.workspace_id and m.user_id=(select auth.uid()) and m.active and ((m.access='applicant' and c.owner_user_id=m.user_id) or (m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and client_events.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))))));
alter policy visible_case_contacts on public.case_contacts using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=case_contacts.case_id where m.workspace_id=case_contacts.workspace_id and m.user_id=(select auth.uid()) and m.active and ((m.access='applicant' and c.owner_user_id=m.user_id) or (m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and case_contacts.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))))));
alter policy visible_case_document_cards on public.case_document_cards using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=case_document_cards.case_id where m.workspace_id=case_document_cards.workspace_id and m.user_id=(select auth.uid()) and m.active and ((m.access='applicant' and c.owner_user_id=m.user_id) or (m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and case_document_cards.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))))));
alter policy staff_preparation_participants on public.preparation_participants using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=preparation_participants.case_id where m.workspace_id=preparation_participants.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and preparation_participants.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_admin_followups on public.admin_followups using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=admin_followups.case_id where m.workspace_id=admin_followups.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and admin_followups.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_contact_attempts on public.contact_attempts using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=contact_attempts.case_id where m.workspace_id=contact_attempts.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and contact_attempts.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_case_events on public.case_events using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=case_events.case_id where m.workspace_id=case_events.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and case_events.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_reviews on public.reviews using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=reviews.case_id where m.workspace_id=reviews.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and reviews.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_case_materials on public.case_materials using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=case_materials.case_id where m.workspace_id=case_materials.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and case_materials.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_contact_log on public.contact_log using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=contact_log.case_id where m.workspace_id=contact_log.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and contact_log.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_contact_log_versions on public.contact_log_versions using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=contact_log_versions.case_id where m.workspace_id=contact_log_versions.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and contact_log_versions.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_preparer_questionnaires on public.preparer_questionnaires using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=preparer_questionnaires.case_id where m.workspace_id=preparer_questionnaires.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and preparer_questionnaires.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_reviewer_questionnaires on public.reviewer_questionnaires using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=reviewer_questionnaires.case_id where m.workspace_id=reviewer_questionnaires.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and reviewer_questionnaires.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_filing_attempts on public.filing_attempts using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=filing_attempts.case_id where m.workspace_id=filing_attempts.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and filing_attempts.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_filing_returns on public.filing_returns using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=filing_returns.case_id where m.workspace_id=filing_returns.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and filing_returns.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_filing_notes on public.filing_notes using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=filing_notes.case_id where m.workspace_id=filing_notes.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and filing_notes.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_preparer_shaded_fields on public.preparer_shaded_fields using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=preparer_shaded_fields.case_id where m.workspace_id=preparer_shaded_fields.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and preparer_shaded_fields.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_read_case_label_links on public.case_label_links using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=case_label_links.case_id where m.workspace_id=case_label_links.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and case_label_links.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));
alter policy staff_return_to_signing_exit_forms on public.return_to_signing_exit_forms using(exists(select 1 from public.memberships m join public.cases c on c.workspace_id=m.workspace_id and c.id=return_to_signing_exit_forms.case_id where m.workspace_id=return_to_signing_exit_forms.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and (c.origin<>'client' or c.stage<>'draft') and return_to_signing_exit_forms.workspace_id=(select vitally_policy.cleared_workspace_id()) and ((select vitally_policy.sees_all_cases()) or c.id in (select vitally_policy.my_case_ids()))));

-- Help requests, the one exception: a person who does not see every case reads
-- one only while they hold it. The open ones they could claim come from
-- vitally_open_help_requests(), without the contact preference.
alter policy staff_assistance_items on public.assistance_items using(exists(select 1 from public.memberships m where m.workspace_id=assistance_items.workspace_id and m.user_id=(select auth.uid()) and m.active and m.access='staff' and assistance_items.workspace_id=(select vitally_policy.cleared_workspace_id())) and (((select vitally_policy.sees_all_cases()) and (assistance_items.case_id is null or exists(select 1 from public.cases c where c.workspace_id=assistance_items.workspace_id and c.id=assistance_items.case_id and (c.origin<>'client' or c.stage<>'draft')))) or (assistance_items.status='assigned' and assistance_items.assignee_person_id=(select vitally_policy.my_person_id()))));

-- ---------------------------------------------------------------------------
-- (b) Whether a person sees this case: the rule of the policies above, from the
-- same private functions. Never null, so a caller can negate it.

create function vitally_private.can_see_case(p_case public.cases,p_person public.people)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_person.workspace_id=p_case.workspace_id
  and (p_case.origin<>'client' or p_case.stage<>'draft')
  and (vitally_private.person_sees_all(p_person.workspace_id,p_person.id)
   or p_case.id in (select vitally_private.person_case_ids(p_person.workspace_id,p_person.id))),false);
$$;
revoke all on function vitally_private.can_see_case(public.cases,public.people) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- (c) The locks (design D2). A staff member's action on a case they can't see is
-- NOT_FOUND, exactly as for an unknown id, before the season, the revision, the
-- payload or the stage is looked at. The check reads the locked row, so a claim
-- that lost the race and a reassignment that landed first are answered right. A
-- repeat of an accepted action never gets here: its stored receipt comes first.
--
-- p_type names the action. These have one more way in, each ending with it:
--   the two claims, for a case that waits for the caller in that queue;
--   LOG_CONTACT and EDIT_CONTACT, while the caller may chase its documents;
--   RECORD_DOCUMENT_RESPONSE, for whoever receives documents, on a submitted
--   case of this season.
-- The callers' own checks still follow. The two-argument function goes, or a
-- call with two arguments would be ambiguous.

drop function vitally_private.lock_case(public.memberships,uuid);
create function vitally_private.lock_case(p_member public.memberships,p_case_id uuid,p_type text default null) -- 078
returns public.cases language plpgsql security definer set search_path='' as $$
declare v_case public.cases;
 v_person public.people; -- 078
 v_allowed boolean; -- 078
begin
 select * into v_case from public.cases c
  where c.id=p_case_id and c.workspace_id=p_member.workspace_id
   and ((p_member.access='applicant' and c.owner_user_id=p_member.user_id)
     or (p_member.access='staff' and (c.origin<>'client' or c.stage<>'draft')))
  for update;
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 if p_member.access='staff' then -- 078
  -- The person with the capabilities their roles give them now. -- 078
  v_person=vitally_private.acting_person(p_member); -- 078
  v_allowed=vitally_private.can_see_case(v_case,v_person) or case p_type -- 078
   when 'CLAIM_PREPARATION' then vitally_private.waits_for(v_case,v_person) is not distinct from 'preparation' -- 078
   when 'CLAIM_REVIEW' then vitally_private.waits_for(v_case,v_person) is not distinct from 'review' -- 078
   when 'LOG_CONTACT' then vitally_private.can_chase_documents(v_case,v_person) -- 078
   when 'EDIT_CONTACT' then vitally_private.can_chase_documents(v_case,v_person) -- 078
   when 'RECORD_DOCUMENT_RESPONSE' then 'receive_documents'=any(v_person.capabilities) and v_case.stage<>'draft' -- 078
    and v_case.season is not distinct from (select w.current_season from public.workspaces w where w.id=v_case.workspace_id) -- 078
   else false end; -- 078
  if v_allowed is not true then -- 078
   raise sqlstate 'VT002' using message='NOT_FOUND'; -- 078
  end if; -- 078
 end if; -- 078
 if v_case.season is not null -- 055
   and v_case.season<>(select w.current_season from public.workspaces w where w.id=v_case.workspace_id) then -- 055
  raise sqlstate 'VT004' using message='INVALID_TRANSITION',detail='PAST_SEASON'; -- 055
 end if; -- 055
 return v_case;
end;
$$;
revoke all on function vitally_private.lock_case(public.memberships,uuid,text) from public,anon,authenticated,service_role;

-- A help request the same way: the caller sees every case, or holds it, or it
-- is open and they can claim it. One that names a case of an earlier season is
-- nobody else's: it is not in vitally_open_help_requests() either.
create or replace function vitally_private.lock_assistance_item(p_member public.memberships,p_item_id uuid)
returns public.assistance_items language plpgsql security definer set search_path='' as $$
declare v_item public.assistance_items;
 v_person public.people; -- 078
begin
 select * into v_item from public.assistance_items i
  where i.id=p_item_id and i.workspace_id=p_member.workspace_id and p_member.access='staff'
   and (i.case_id is null or exists(select 1 from public.cases c
    where c.workspace_id=i.workspace_id and c.id=i.case_id and (c.origin<>'client' or c.stage<>'draft')))
  for update;
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 v_person=vitally_private.acting_person(p_member); -- 078
 if vitally_private.person_sees_all(v_person.workspace_id,v_person.id) is not true -- 078
  and (((v_item.status='assigned' and v_item.assignee_person_id=v_person.id) -- 078
    or (v_item.status='open' and 'assist'=any(v_person.capabilities))) -- 078
   and (v_item.case_id is null or exists(select 1 from public.cases c -- 078
    join public.workspaces w on w.id=c.workspace_id -- 078
    where c.workspace_id=v_item.workspace_id and c.id=v_item.case_id -- 078
     and coalesce(c.season,w.current_season)=w.current_season))) is not true then -- 078
  raise sqlstate 'VT002' using message='NOT_FOUND'; -- 078
 end if; -- 078
 return v_item;
end;
$$;

-- ---------------------------------------------------------------------------
-- (d) The actions that tell the lock which one they are. The other callers of
-- lock_case (vitally_set_case_label, vitally_close_unsigned) have no other way
-- in, so they still pass two arguments.
--
-- What vitally_apply_action answers: the Application ID (`reference`) only to
-- someone who can open the case when the answer is given, a repeat's included
-- (design D3). A client, and whoever sees every case, always gets it. The stored
-- receipt stays whole. Someone whose own action ended their access is no
-- exception. By id, because the case may be gone since. No other RPC a volunteer
-- can call answers with it: vitally_create_case and vitally_close_unsigned ask
-- for the admin capability on a repeat too.

create function vitally_private.answer_for(p_member public.memberships,p_person_id uuid,p_receipt jsonb)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when p_member.access='applicant'
   or vitally_private.person_sees_all(p_member.workspace_id,p_person_id)
   or (p_receipt->>'caseId')::uuid in (select vitally_private.person_case_ids(p_member.workspace_id,p_person_id))
  then p_receipt else p_receipt-'reference' end;
$$;
revoke all on function vitally_private.answer_for(public.memberships,uuid,jsonb) from public,anon,authenticated,service_role;

create or replace function public.vitally_apply_action(p_action_id uuid,p_case_id uuid,p_expected_revision bigint,p_type text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_receipt public.action_receipts;
 v_case public.cases;
 v_person public.people;
 v_outcome jsonb;
 v_digest text;
 v_result jsonb; -- 078
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 perform vitally_private.require_cleared(v_member);
 -- A malformed envelope cannot be digested or reserved; payload contents are
 -- still whitelisted at step 5, after the target and authority checks.
 if p_action_id is null or p_case_id is null or p_expected_revision is null or p_type is null
  or p_payload is null or jsonb_typeof(p_payload)<>'object' then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 v_digest=encode(extensions.digest(jsonb_build_object('operation',p_type,'caseId',p_case_id,'expectedRevision',p_expected_revision,'personId',v_person.id,'payload',p_payload)::text,'sha256'),'hex');
 v_receipt=vitally_private.reserve_receipt(v_member,p_action_id,p_type,v_digest,v_person.id);
 -- An identical accepted replay returns its receipt after the current membership
 -- and operation-authority checks, without repeating the mutation and without
 -- reaching the target, which may since have been deleted.
 if v_receipt.receipt is not null then
  perform vitally_private.check_operation_authority(v_member,v_person.id,p_type);
  return vitally_private.answer_for(v_member,v_person.id,v_receipt.receipt); -- 078
 end if;
 v_case=vitally_private.lock_case(v_member,p_case_id,p_type); -- 078
 -- A claim locks the claimer's current-season roster entry FOR SHARE, then -- 066
 -- checks their clearance again; check_authority reads their capabilities -- 066
 -- under the lock (#312). -- 066
 if p_type in ('CLAIM_PREPARATION','CLAIM_REVIEW') then -- 066
  perform vitally_private.lock_roster_entry(v_member.workspace_id,v_person.id); -- 066
  perform vitally_private.require_cleared(v_member); -- 066
 end if; -- 066
 v_person=vitally_private.check_authority(v_member,v_case,v_person.id,p_type);
 if v_case.revision<>p_expected_revision then
  raise sqlstate 'VT003' using message='CONFLICT';
 end if;
 perform vitally_private.check_payload(p_type,p_payload);
 perform vitally_private.check_related(v_case,p_type,p_payload);
 case p_type
  when 'SAVE_ANSWERS' then v_outcome=vitally_private.act_save_answers(v_member,v_case,v_person,p_payload);
  when 'SUBMIT' then v_outcome=vitally_private.act_submit(v_member,v_case,v_person,p_payload);
  when 'VERIFY_INTAKE' then v_outcome=vitally_private.act_verify_intake(v_member,v_case,v_person,p_payload);
  when 'CLAIM_PREPARATION' then v_outcome=vitally_private.act_claim_preparation(v_member,v_case,v_person,p_payload);
  when 'REQUEST_DOCUMENT' then v_outcome=vitally_private.act_request_document(v_member,v_case,v_person,p_payload);
  when 'RESPOND_DOCUMENT' then v_outcome=vitally_private.act_respond_document(v_member,v_case,v_person,p_payload);
  when 'RECORD_DOCUMENT_RESPONSE' then v_outcome=vitally_private.act_record_document_response(v_member,v_case,v_person,p_payload);
  when 'VERIFY_DOCUMENT' then v_outcome=vitally_private.act_verify_document(v_member,v_case,v_person,p_payload);
  when 'ESCALATE_CONTACT' then v_outcome=vitally_private.act_escalate_contact(v_member,v_case,v_person,p_payload);
  when 'RECORD_CONTACT' then v_outcome=vitally_private.act_record_contact(v_member,v_case,v_person,p_payload);
  when 'RESOLVE_FOLLOWUP' then v_outcome=vitally_private.act_resolve_followup(v_member,v_case,v_person,p_payload);
  when 'SUBMIT_REVIEW' then v_outcome=vitally_private.act_submit_review(v_member,v_case,v_person,p_payload);
  when 'CLAIM_REVIEW' then v_outcome=vitally_private.act_claim_review(v_member,v_case,v_person,p_payload);
  when 'REQUEST_CORRECTIONS' then v_outcome=vitally_private.act_request_corrections(v_member,v_case,v_person,p_payload);
  when 'RESUBMIT_REVIEW' then v_outcome=vitally_private.act_resubmit_review(v_member,v_case,v_person,p_payload);
  when 'APPROVE_REVIEW' then v_outcome=vitally_private.act_approve_review(v_member,v_case,v_person,p_payload);
  when 'RECORD_REVIEW_CONTACT' then v_outcome=vitally_private.act_record_review_contact(v_member,v_case,v_person,p_payload);
  when 'REMIND' then v_outcome=vitally_private.act_remind(v_member,v_case,v_person,p_payload);
  when 'CLOSE_CASE' then v_outcome=vitally_private.act_close_case(v_member,v_case,v_person,p_payload);
  when 'START_SCREENING' then v_outcome=vitally_private.act_start_screening(v_member,v_case,v_person,p_payload); -- 032
  when 'MARK_READY_TO_EFILE' then v_outcome=vitally_private.act_mark_ready_to_efile(v_member,v_case,v_person,p_payload); -- 032
  when 'MARK_EFILED' then v_outcome=vitally_private.act_mark_efiled(v_member,v_case,v_person,p_payload); -- 032
  when 'RECORD_FILING_RESULT' then v_outcome=vitally_private.act_record_filing_result(v_member,v_case,v_person,p_payload); -- 035
  when 'RETURN_TO_SIGNING' then v_outcome=vitally_private.act_return_to_signing(v_member,v_case,v_person,p_payload); -- 035
  when 'REQUEST_DOCUMENTS_AT_INTAKE' then v_outcome=vitally_private.act_request_documents_at_intake(v_member,v_case,v_person,p_payload); -- 036
  when 'PUT_ON_HOLD' then v_outcome=vitally_private.act_put_on_hold(v_member,v_case,v_person,p_payload); -- 036
  when 'RESUME_FROM_HOLD' then v_outcome=vitally_private.act_resume_from_hold(v_member,v_case,v_person,p_payload); -- 036
  when 'WITHDRAW' then v_outcome=vitally_private.act_withdraw(v_member,v_case,v_person,p_payload); -- 036
  when 'UPDATE_CONTACT' then v_outcome=vitally_private.act_update_contact(v_member,v_case,v_person,p_payload);
  when 'RECORD_MATERIALS' then v_outcome=vitally_private.act_record_materials(v_member,v_case,v_person,p_payload);
  when 'SET_DOCUMENT_CARD' then v_outcome=vitally_private.act_set_document_card(v_member,v_case,v_person,p_payload);
  when 'SET_DOCUMENT_GROUP' then v_outcome=vitally_private.act_set_document_group(v_member,v_case,v_person,p_payload);
  when 'SAVE_PREPARER_FIELDS' then v_outcome=vitally_private.act_save_preparer_fields(v_member,v_case,v_person,p_payload); -- 039
  when 'ASSIGN_CASE' then v_outcome=vitally_private.act_assign_case(v_member,v_case,v_person,p_payload); -- 046
  else raise sqlstate 'VT007' using message='VALIDATION';
 end case;
 v_result=vitally_private.commit_action(v_member,v_case,v_person,p_action_id,p_type,v_outcome,v_receipt); -- 078
 return vitally_private.answer_for(v_member,v_person.id,v_result); -- 078
end;
$$;

create or replace function public.vitally_log_contact(p_action_id uuid,p_case_id uuid,p_followup_id uuid,p_entry jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_receipt public.action_receipts;
 v_case public.cases;
 v_person public.people;
 v_entry jsonb;
 v_digest text;
 v_id uuid;
 v_result jsonb;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 perform vitally_private.require_cleared(v_member);
 if p_action_id is null or p_case_id is null or p_entry is null or jsonb_typeof(p_entry)<>'object' then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 -- Staff only: an applicant is refused before any target is read.
 if v_member.access<>'staff' or v_person.id is null then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 v_digest=encode(extensions.digest(jsonb_build_object('operation','LOG_CONTACT','caseId',p_case_id,'personId',v_person.id,
  'followupId',p_followup_id,'entry',p_entry)::text,'sha256'),'hex');
 v_receipt=vitally_private.reserve_receipt(v_member,p_action_id,'LOG_CONTACT',v_digest,v_person.id);
 -- An identical accepted replay returns its receipt after re-checking the
 -- staff member's person, without reaching the target.
 if v_receipt.receipt is not null then
  perform vitally_private.contact_person(v_member,v_person.id);
  return v_receipt.receipt;
 end if;
 v_case=vitally_private.lock_case(v_member,p_case_id,'LOG_CONTACT'); -- 078
 v_person=vitally_private.contact_person(v_member,v_person.id);
 if vitally_private.reads_only(v_case,v_person) then -- 076
  raise sqlstate 'VT001' using message='FORBIDDEN'; -- 076
 end if; -- 076
 -- A contact linked to a follow-up task keeps RECORD_CONTACT's rule: the
 -- task's assignee, holding `followup`, on an open task.
 if p_followup_id is not null then
  if not ('followup'=any(v_person.capabilities)) then
   raise sqlstate 'VT001' using message='FORBIDDEN';
  end if;
  perform vitally_private.lock_open_followup(v_case,v_person,jsonb_build_object('followupId',p_followup_id));
 end if;
 v_entry=vitally_private.check_contact_entry(p_entry);
 insert into public.contact_log(workspace_id,case_id,followup_id,logged_by_user_id,logged_by_person_id,
   direction,contacted_at,with_whom,other_name,method,purpose,outcome,note)
 values(v_case.workspace_id,v_case.id,p_followup_id,v_member.user_id,v_person.id,
   v_entry->>'direction',(v_entry->>'contactedAt')::timestamptz,v_entry->>'withWhom',v_entry->>'otherName',
   v_entry->>'method',v_entry->>'purpose',v_entry->>'outcome',v_entry->>'note')
 returning id into v_id;
 insert into public.contact_log_versions(contact_id,version,workspace_id,case_id,edited_by_user_id,edited_by_person_id,created_at,
   direction,contacted_at,with_whom,other_name,method,purpose,outcome,note)
 select l.id,1,l.workspace_id,l.case_id,l.logged_by_user_id,l.logged_by_person_id,l.logged_at,
   l.direction,l.contacted_at,l.with_whom,l.other_name,l.method,l.purpose,l.outcome,l.note
 from public.contact_log l where l.id=v_id;
 v_result=jsonb_build_object('actionId',p_action_id,'contactId',v_id,'caseId',v_case.id,'revision',1);
 update public.action_receipts set target_id=v_id,receipt=v_result where id=v_receipt.id;
 return v_result;
end;
$$;

-- An unknown contact and one on a case the caller can't see answer alike.
create or replace function public.vitally_edit_contact(p_action_id uuid,p_contact_id uuid,p_expected_revision bigint,p_entry jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_member public.memberships;
 v_receipt public.action_receipts;
 v_contact public.contact_log;
 v_case public.cases;
 v_person public.people;
 v_entry jsonb;
 v_digest text;
 v_revision bigint;
 v_result jsonb;
begin
 v_member=vitally_private.require_membership();
 v_person=vitally_private.acting_person(v_member);
 perform vitally_private.require_cleared(v_member);
 if p_action_id is null or p_contact_id is null or p_expected_revision is null
  or p_entry is null or jsonb_typeof(p_entry)<>'object' then
  raise sqlstate 'VT007' using message='VALIDATION';
 end if;
 if v_member.access<>'staff' or v_person.id is null then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 v_digest=encode(extensions.digest(jsonb_build_object('operation','EDIT_CONTACT','contactId',p_contact_id,
  'expectedRevision',p_expected_revision,'personId',v_person.id,'entry',p_entry)::text,'sha256'),'hex');
 v_receipt=vitally_private.reserve_receipt(v_member,p_action_id,'EDIT_CONTACT',v_digest,v_person.id);
 if v_receipt.receipt is not null then
  perform vitally_private.contact_person(v_member,v_person.id);
  return v_receipt.receipt;
 end if;
 -- The case first, then the entry, in the same order as every case action;
 -- the entry is re-read under its lock and must still be on that case.
 select * into v_contact from public.contact_log
  where id=p_contact_id and workspace_id=v_member.workspace_id;
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 v_case=vitally_private.lock_case(v_member,v_contact.case_id,'EDIT_CONTACT'); -- 078
 select * into v_contact from public.contact_log
  where id=p_contact_id and workspace_id=v_member.workspace_id and case_id=v_case.id for update;
 if not found then
  raise sqlstate 'VT002' using message='NOT_FOUND';
 end if;
 v_person=vitally_private.contact_person(v_member,v_person.id);
 if vitally_private.reads_only(v_case,v_person) then -- 076
  raise sqlstate 'VT001' using message='FORBIDDEN'; -- 076
 end if; -- 076
 if v_contact.logged_by_person_id is distinct from v_person.id and not ('admin'=any(v_person.capabilities)) then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 if v_contact.revision<>p_expected_revision then
  raise sqlstate 'VT003' using message='CONFLICT';
 end if;
 v_entry=vitally_private.check_contact_entry(p_entry);
 v_revision=v_contact.revision+1;
 insert into public.contact_log_versions(contact_id,version,workspace_id,case_id,edited_by_user_id,edited_by_person_id,created_at,
   direction,contacted_at,with_whom,other_name,method,purpose,outcome,note)
 values(v_contact.id,v_revision,v_contact.workspace_id,v_contact.case_id,v_member.user_id,v_person.id,now(),
   v_entry->>'direction',(v_entry->>'contactedAt')::timestamptz,v_entry->>'withWhom',v_entry->>'otherName',
   v_entry->>'method',v_entry->>'purpose',v_entry->>'outcome',v_entry->>'note');
 update public.contact_log set direction=v_entry->>'direction',contacted_at=(v_entry->>'contactedAt')::timestamptz,
   with_whom=v_entry->>'withWhom',other_name=v_entry->>'otherName',method=v_entry->>'method',
   purpose=v_entry->>'purpose',outcome=v_entry->>'outcome',note=v_entry->>'note',
   revision=v_revision,edited_at=now()
  where id=v_contact.id;
 v_result=jsonb_build_object('actionId',p_action_id,'contactId',v_contact.id,'caseId',v_contact.case_id,'revision',v_revision);
 update public.action_receipts set target_id=v_contact.id,receipt=v_result where id=v_receipt.id;
 return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- (e) Who may only read a case they are on (design D7): its reviewer while the
-- preparer corrects it (076), and its preparer and reviewer once it is Accepted
-- or Closed. Admins are not limited. works_on_case and the two contact RPCs
-- already ask this.
create or replace function vitally_private.reads_only(p_case public.cases,p_person public.people)
returns boolean language sql stable security definer set search_path='' as $$
 select p_person.id is not null
  and not ('followup'=any(p_person.capabilities) or 'admin'=any(p_person.capabilities))
  and ((p_person.id is not distinct from p_case.reviewer_id -- 078
    and p_case.stage='corrections_required') -- 078
   or (p_case.stage in ('accepted','closed') -- 078
    and (p_person.id is not distinct from p_case.preparer_id -- 078
     or p_person.id is not distinct from p_case.reviewer_id))) -- 078
$$;
