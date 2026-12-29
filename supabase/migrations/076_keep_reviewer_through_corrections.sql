-- 076: The reviewer keeps the case through corrections (change
-- keep-reviewer-through-corrections). Asking for corrections no longer clears
-- cases.reviewer_id; the reviewer can read the case but not change it while the
-- preparer corrects it; and the resubmission gives it back to them with a new
-- active review. No RPC's arguments or grants change, and no row is changed: a
-- case already in corrections has no reviewer, and goes to Pending review when
-- it is resubmitted, as before.
--
--   §1 vitally_private.reads_only(case, person), new, and works_on_case, which
--      asks it: contact details, materials, document cards and labels;
--   §2 vitally_log_contact and vitally_edit_contact, which had no per-case
--      check, ask it too;
--   §3 act_request_corrections, act_resubmit_review and act_assign_case;
--   §4 act_withdraw: the stop-work notice says the case was in corrections, so
--      Follow-ups can name the preparer although the case has a reviewer.
--
-- The checks run after the case lock, and so after a stored receipt is
-- returned: a reviewer's change whose reply was lost still answers its retry.
--
-- The fallback to Pending review is a safety net: vitally_save_volunteer (065),
-- Remove from roster and Deactivate (067) refuse with OPEN_WORK to take the
-- role, the clearance or the account from someone who holds a case.
--
-- The lock order. A resubmission: the preparer's membership, the case, then the
-- reviewer's roster entry FOR SHARE, the order of an ASSIGN_CASE (066). No
-- cycle: nothing that locks an entry to change it (Save, Remove from roster,
-- Deactivate, Mark sent, Mark reviewed, the certificate trigger) goes on to
-- wait on a case.
--
-- Each re-created function starts from its latest definition, named above it;
-- the changed lines are marked -- 076.

-- ---------------------------------------------------------------------------
-- §1. Who reads a case without changing it: its reviewer while the preparer
-- corrects it, unless they are office staff (`admin` or `followup`).
create function vitally_private.reads_only(p_case public.cases,p_person public.people)
returns boolean language sql stable security definer set search_path='' as $$
 select p_person.id is not null
  and not ('followup'=any(p_person.capabilities) or 'admin'=any(p_person.capabilities))
  and p_person.id is not distinct from p_case.reviewer_id
  and p_case.stage='corrections_required'
$$;
revoke all on function vitally_private.reads_only(public.cases,public.people) from public,anon,authenticated,service_role;

-- vitally_private.works_on_case, from 013_contact_materials.sql.
create or replace function vitally_private.works_on_case(p_case public.cases,p_person public.people)
returns boolean language sql stable security definer set search_path='' as $$
 select p_person.id is not null and (
  'followup'=any(p_person.capabilities) or 'admin'=any(p_person.capabilities)
  or ((p_person.id is not distinct from p_case.preparer_id -- 076
    or p_person.id is not distinct from p_case.reviewer_id) -- 076
   and not vitally_private.reads_only(p_case,p_person))) -- 076
$$;

-- ---------------------------------------------------------------------------
-- §2. The contact log.

-- public.vitally_log_contact, from 045_volunteer_clearance.sql.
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
 v_case=vitally_private.lock_case(v_member,p_case_id);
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
revoke all on function public.vitally_log_contact(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vitally_log_contact(uuid,uuid,uuid,jsonb) to authenticated;

-- public.vitally_edit_contact, from 045_volunteer_clearance.sql.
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
 v_case=vitally_private.lock_case(v_member,v_contact.case_id);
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
revoke all on function public.vitally_edit_contact(uuid,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vitally_edit_contact(uuid,uuid,bigint,jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- §3. Corrections, the resubmission and a reassignment.

-- vitally_private.act_request_corrections, from 006_review.sql.
create or replace function vitally_private.act_request_corrections(p_member public.memberships,p_case public.cases,p_person public.people,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_review public.reviews;
begin
 if p_case.stage<>'reviewing' then
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 perform vitally_private.require_case_reviewer(p_case,p_person);
 v_review=vitally_private.lock_active_review(p_case,p_person);
 update public.reviews set status='corrections_requested',findings=p_payload->>'findings',decided_at=now()
  where id=v_review.id;
 update public.cases set stage='corrections_required' where id=p_case.id; -- 076
 return jsonb_build_object('detail',jsonb_build_object('reviewId',v_review.id,'preparationVersion',v_review.preparation_version),
  'message','The reviewer asked your preparer to make corrections. No action is needed from you right now.');
end;
$$;

-- vitally_private.act_resubmit_review, from 033_review_questionnaires.sql.
create or replace function vitally_private.act_resubmit_review(p_member public.memberships,p_case public.cases,p_person public.people,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_review public.reviews;
 v_version bigint;
 v_q jsonb=p_payload->'questionnaire'; -- 033
 v_reviewer_id uuid; -- 076
begin
 if p_case.stage<>'corrections_required' then
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 perform vitally_private.require_case_preparer(p_case,p_person);
 -- Readiness, after the assignment, exactly as the first hand-off orders it.
 perform vitally_private.require_documents_settled(p_case);
 select * into v_review from public.reviews
  where workspace_id=p_case.workspace_id and case_id=p_case.id and status='corrections_requested'
  order by preparation_version desc,created_at desc limit 1 for update;
 if not found then
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 update public.reviews set resolution=p_payload->>'resolution' where id=v_review.id;
 v_version=vitally_private.hand_to_review(p_case);
 perform vitally_private.check_taxslayer_date(p_case,vitally_private.payload_date(v_q,'readyForReviewOn')); -- 033
 insert into public.preparer_questionnaires(workspace_id,case_id,preparation_version,submitted_by_person_id,confirmed_by,confirmed_by_name,confirmed_method,shaded_parts_completed,state_forgiveness_set,ready_for_review_on) -- 033
 values(p_case.workspace_id,p_case.id,v_version,p_person.id,v_q->>'confirmedBy',btrim(v_q->>'confirmedByName'),v_q->>'confirmedMethod',true,true,vitally_private.payload_date(v_q,'readyForReviewOn')); -- 033
 -- The case goes back to its reviewer when they can still take it; otherwise -- 076
 -- it stays at Pending review for anyone (design D2). Their roster entry is -- 076
 -- locked FOR SHARE, after the case, before the checks read it (066). -- 076
 if p_case.reviewer_id is not null then -- 076
  perform vitally_private.lock_roster_entry(p_case.workspace_id,p_case.reviewer_id); -- 076
  if vitally_private.cleared(p_case.workspace_id,p_case.reviewer_id) -- 076
   and 'review'=any(vitally_private.effective_capabilities(p_case.workspace_id,p_case.reviewer_id)) -- 076
   and not exists(select 1 from public.preparation_participants p -- 076
    where p.case_id=p_case.id and p.person_id=p_case.reviewer_id) then -- 076
   v_reviewer_id=p_case.reviewer_id; -- 076
   update public.cases set stage='reviewing',reviewer_id=v_reviewer_id where id=p_case.id; -- 076
   insert into public.reviews(workspace_id,case_id,preparation_version,reviewer_person_id,status) -- 076
   values(p_case.workspace_id,p_case.id,v_version,v_reviewer_id,'active'); -- 076
  end if; -- 076
 end if; -- 076
 return jsonb_build_object('detail',jsonb_build_object('reviewId',v_review.id,'preparationVersion',v_version, -- 076
   'reviewerPersonId',v_reviewer_id), -- 076
  'message','Your volunteer recorded the requested corrections in the tax software. An independent reviewer will check the updated return.');
end;
$$;

-- vitally_private.act_assign_case, from 066_lock_roster_entry_for_work.sql.
create or replace function vitally_private.act_assign_case(p_member public.memberships,p_case public.cases,p_person public.people,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_slot text;
 v_person_id uuid;
 v_expected uuid;
 v_holder uuid;
 v_allowed boolean;
 v_assignee public.people;
begin
 v_slot=p_payload->>'slot';
 v_person_id=vitally_private.payload_uuid(p_payload,'personId');
 v_expected=vitally_private.payload_uuid(p_payload,'expectedHolderId');
 v_holder=case v_slot when 'preparer' then p_case.preparer_id else p_case.reviewer_id end;
 -- 0. The holder the admin saw is still the holder.
 if v_holder is distinct from v_expected then
  raise sqlstate 'VT003' using message='CONFLICT';
 end if;
 -- 1. The stage allows the slot; the current holder again is no change.
 if v_slot='preparer' then
  v_allowed=case when v_holder is null then p_case.stage='preparation_ready'
   else p_case.stage in ('preparing','corrections_required','review_ready','reviewing') end;
 else
  v_allowed=case when v_holder is null then p_case.stage='review_ready'
   else p_case.stage in ('reviewing','corrections_required') end; -- 076
 end if;
 if not v_allowed or v_holder is not distinct from v_person_id then
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 -- 2. The person, in the case's workspace, with effective capabilities.
 select * into v_assignee from public.people where workspace_id=p_case.workspace_id and id=v_person_id;
 if not found then
  raise sqlstate 'VT001' using message='FORBIDDEN';
 end if;
 -- The assignee's current-season roster entry, FOR SHARE, before their -- 066
 -- capabilities and clearance are read below (#312). -- 066
 perform vitally_private.lock_roster_entry(p_case.workspace_id,v_assignee.id); -- 066
 v_assignee.capabilities=vitally_private.effective_capabilities(p_case.workspace_id,v_assignee.id);
 -- 3. Cleared.
 perform vitally_private.require_cleared_assignee(p_case.workspace_id,v_assignee.id);
 -- 4. The slot's effective capability.
 if not ((case v_slot when 'preparer' then 'prepare' else 'review' end)=any(v_assignee.capabilities)) then
  raise sqlstate 'VT006' using message='INELIGIBLE';
 end if;
 -- 5. Independence. require_review_eligibility checks participation first;
 -- its capability check cannot fail after step 4.
 if v_slot='reviewer' then
  perform vitally_private.require_review_eligibility(p_case,v_assignee);
 elsif p_case.reviewer_id is not distinct from v_assignee.id then
  raise sqlstate 'VT005' using message='SELF_REVIEW';
 end if;
 -- ------------------------------------------------------------------------
 -- Effects (design D5, D6). An Assign has the effects of the person's own
 -- claim, with the claim's client line; a Reassign keeps the stage, hands over
 -- the work in progress and adds no client line.
 if v_slot='preparer' then
  if v_holder is null then
   update public.cases set stage='preparing',preparer_id=v_assignee.id where id=p_case.id;
  else
   update public.cases set preparer_id=v_assignee.id where id=p_case.id;
  end if;
  -- The previous preparer stays a participant, so never this case's reviewer.
  insert into public.preparation_participants(workspace_id,case_id,person_id)
  values(p_case.workspace_id,p_case.id,v_assignee.id) on conflict do nothing;
 elsif v_holder is null then
  update public.cases set stage='reviewing',reviewer_id=v_assignee.id where id=p_case.id;
  insert into public.reviews(workspace_id,case_id,preparation_version,reviewer_person_id,status)
  values(p_case.workspace_id,p_case.id,p_case.preparation_version,v_assignee.id,'active');
 else
  update public.cases set reviewer_id=v_assignee.id where id=p_case.id;
  -- At Corrections in progress there is no active review to hand over, and -- 076
  -- the finished one keeps the person who wrote its findings (design D4). -- 076
  if p_case.stage='reviewing' then -- 076
   -- The same active review passes to the new reviewer: its id, start time and -- 076
   -- preparation version are kept. -- 076
   update public.reviews set reviewer_person_id=v_assignee.id -- 076
    where workspace_id=p_case.workspace_id and case_id=p_case.id and status='active'; -- 076
   -- A reviewing case always has its active review; without one the invariant -- 076
   -- is broken, and the handover fails rather than leaving the case half moved. -- 076
   if not found then -- 076
    raise sqlstate 'VT004' using message='INVALID_TRANSITION'; -- 076
   end if; -- 076
  end if; -- 076
 end if;
 return jsonb_build_object('detail',jsonb_build_object('slot',v_slot,'personId',v_assignee.id,'previousPersonId',v_holder))
  || case when v_holder is not null then '{}'::jsonb
     when v_slot='preparer' then jsonb_build_object('message','A volunteer has started preparing your return.')
     else jsonb_build_object('message','An independent reviewer is checking your return.') end;
end;
$$;
revoke all on function vitally_private.act_assign_case(public.memberships,public.cases,public.people,jsonb) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- §4. The client withdraws.

-- vitally_private.act_withdraw, from 066_lock_roster_entry_for_work.sql.
create or replace function vitally_private.act_withdraw(p_member public.memberships,p_case public.cases,p_person public.people,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_assignee public.people;
begin
 if not (p_case.stage in ('received','screening','awaiting_documents','preparation_ready','preparing','corrections_required','review_ready','reviewing')
   or (p_case.stage='on_hold' and p_case.hold_origin='awaiting_documents')) then
  raise sqlstate 'VT004' using message='INVALID_TRANSITION';
 end if;
 if p_case.stage in ('preparing','corrections_required','reviewing')
   and (p_case.preparer_id is not null or p_case.reviewer_id is not null) then
  select p.* into v_assignee from public.people p
   join public.workspaces w on w.id=p.workspace_id and w.default_followup_person_id=p.id
   where w.id=p_case.workspace_id;
  perform vitally_private.lock_roster_entry(p_case.workspace_id,v_assignee.id); -- 066
  if v_assignee.id is null or not vitally_private.can_be_default_followup(p_case.workspace_id,v_assignee.id) then -- 052, 066
   raise sqlstate 'VT007' using message='VALIDATION';
  end if;
 end if;
 perform vitally_private.close_case_steps(p_case,'withdrawn');
 if v_assignee.id is not null then
  insert into public.admin_followups(workspace_id,case_id,request_id,purpose,assignee_person_id,reason,created_by_person_id)
  values(p_case.workspace_id,p_case.id,null,'withdrawal_notice',v_assignee.id, -- 076
   case when p_case.stage='corrections_required' -- 076
    then 'The client withdrew the application during corrections: tell the preparer to stop work.' -- 076
    else 'The client withdrew the application: tell the volunteer to stop work.' end,v_assignee.id); -- 076
 end if;
 return jsonb_build_object('detail','{}'::jsonb,
  'message','You withdrew your application. Your return was not filed.');
end;
$$;
