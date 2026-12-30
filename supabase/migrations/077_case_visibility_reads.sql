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

-- A name's words: compatibility forms folded, marks and apostrophes gone, lower
-- case, letters and numbers only. The ICU collation gives the letter classes,
-- whatever the database's own locale.
--
-- PostgreSQL has no \p{...} classes, so the lists here and in name_matches are
-- the ranges of code points that match in JavaScript, written out by Node 24
-- (Unicode 16) from every code point tested against
--   /\p{M}/u             the marks, removed;
--   /[\p{Nl}\p{No}]/u    the numbers [:alnum:] leaves out, part of a word;
--   /\p{Script=Han}/u    the Chinese characters (c_han).
-- tests/database-case-visibility.mjs compares each character's treatment with
-- the browser's.
create function vitally_private.name_words(p_text text)
returns text[] language sql stable security definer set search_path='' as $$
 select array(select s.word from regexp_split_to_table(
   translate(lower(regexp_replace(normalize(coalesce(p_text,''),NFKD),
     '[''’‘'
     '\u0300-\u036f\u0483-\u0489\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0610-\u061a\u064b-\u065f\u0670'
     '\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed\u0711\u0730-\u074a\u07a6-\u07b0\u07eb-\u07f3\u07fd'
     '\u0816-\u0819\u081b-\u0823\u0825-\u0827\u0829-\u082d\u0859-\u085b\u0897-\u089f\u08ca-\u08e1\u08e3-\u0903'
     '\u093a-\u093c\u093e-\u094f\u0951-\u0957\u0962\u0963\u0981-\u0983\u09bc\u09be-\u09c4\u09c7\u09c8\u09cb-\u09cd'
     '\u09d7\u09e2\u09e3\u09fe\u0a01-\u0a03\u0a3c\u0a3e-\u0a42\u0a47\u0a48\u0a4b-\u0a4d\u0a51\u0a70\u0a71\u0a75'
     '\u0a81-\u0a83\u0abc\u0abe-\u0ac5\u0ac7-\u0ac9\u0acb-\u0acd\u0ae2\u0ae3\u0afa-\u0aff\u0b01-\u0b03\u0b3c'
     '\u0b3e-\u0b44\u0b47\u0b48\u0b4b-\u0b4d\u0b55-\u0b57\u0b62\u0b63\u0b82\u0bbe-\u0bc2\u0bc6-\u0bc8\u0bca-\u0bcd'
     '\u0bd7\u0c00-\u0c04\u0c3c\u0c3e-\u0c44\u0c46-\u0c48\u0c4a-\u0c4d\u0c55\u0c56\u0c62\u0c63\u0c81-\u0c83\u0cbc'
     '\u0cbe-\u0cc4\u0cc6-\u0cc8\u0cca-\u0ccd\u0cd5\u0cd6\u0ce2\u0ce3\u0cf3\u0d00-\u0d03\u0d3b\u0d3c\u0d3e-\u0d44'
     '\u0d46-\u0d48\u0d4a-\u0d4d\u0d57\u0d62\u0d63\u0d81-\u0d83\u0dca\u0dcf-\u0dd4\u0dd6\u0dd8-\u0ddf\u0df2\u0df3'
     '\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u0eb1\u0eb4-\u0ebc\u0ec8-\u0ece\u0f18\u0f19\u0f35\u0f37\u0f39\u0f3e\u0f3f'
     '\u0f71-\u0f84\u0f86\u0f87\u0f8d-\u0f97\u0f99-\u0fbc\u0fc6\u102b-\u103e\u1056-\u1059\u105e-\u1060\u1062-\u1064'
     '\u1067-\u106d\u1071-\u1074\u1082-\u108d\u108f\u109a-\u109d\u135d-\u135f\u1712-\u1715\u1732-\u1734\u1752\u1753'
     '\u1772\u1773\u17b4-\u17d3\u17dd\u180b-\u180d\u180f\u1885\u1886\u18a9\u1920-\u192b\u1930-\u193b\u1a17-\u1a1b'
     '\u1a55-\u1a5e\u1a60-\u1a7c\u1a7f\u1ab0-\u1ace\u1b00-\u1b04\u1b34-\u1b44\u1b6b-\u1b73\u1b80-\u1b82\u1ba1-\u1bad'
     '\u1be6-\u1bf3\u1c24-\u1c37\u1cd0-\u1cd2\u1cd4-\u1ce8\u1ced\u1cf4\u1cf7-\u1cf9\u1dc0-\u1dff\u20d0-\u20f0'
     '\u2cef-\u2cf1\u2d7f\u2de0-\u2dff\u302a-\u302f\u3099\u309a\ua66f-\ua672\ua674-\ua67d\ua69e\ua69f\ua6f0\ua6f1'
     '\ua802\ua806\ua80b\ua823-\ua827\ua82c\ua880\ua881\ua8b4-\ua8c5\ua8e0-\ua8f1\ua8ff\ua926-\ua92d\ua947-\ua953'
     '\ua980-\ua983\ua9b3-\ua9c0\ua9e5\uaa29-\uaa36\uaa43\uaa4c\uaa4d\uaa7b-\uaa7d\uaab0\uaab2-\uaab4\uaab7\uaab8'
     '\uaabe\uaabf\uaac1\uaaeb-\uaaef\uaaf5\uaaf6\uabe3-\uabea\uabec\uabed\ufb1e\ufe00-\ufe0f\ufe20-\ufe2f\U000101fd'
     '\U000102e0\U00010376-\U0001037a\U00010a01-\U00010a03\U00010a05\U00010a06\U00010a0c-\U00010a0f'
     '\U00010a38-\U00010a3a\U00010a3f\U00010ae5\U00010ae6\U00010d24-\U00010d27\U00010d69-\U00010d6d'
     '\U00010eab\U00010eac\U00010efc-\U00010eff\U00010f46-\U00010f50\U00010f82-\U00010f85\U00011000-\U00011002'
     '\U00011038-\U00011046\U00011070\U00011073\U00011074\U0001107f-\U00011082\U000110b0-\U000110ba\U000110c2'
     '\U00011100-\U00011102\U00011127-\U00011134\U00011145\U00011146\U00011173\U00011180-\U00011182'
     '\U000111b3-\U000111c0\U000111c9-\U000111cc\U000111ce\U000111cf\U0001122c-\U00011237\U0001123e\U00011241'
     '\U000112df-\U000112ea\U00011300-\U00011303\U0001133b\U0001133c\U0001133e-\U00011344\U00011347\U00011348'
     '\U0001134b-\U0001134d\U00011357\U00011362\U00011363\U00011366-\U0001136c\U00011370-\U00011374'
     '\U000113b8-\U000113c0\U000113c2\U000113c5\U000113c7-\U000113ca\U000113cc-\U000113d0\U000113d2'
     '\U000113e1\U000113e2\U00011435-\U00011446\U0001145e\U000114b0-\U000114c3\U000115af-\U000115b5'
     '\U000115b8-\U000115c0\U000115dc\U000115dd\U00011630-\U00011640\U000116ab-\U000116b7\U0001171d-\U0001172b'
     '\U0001182c-\U0001183a\U00011930-\U00011935\U00011937\U00011938\U0001193b-\U0001193e\U00011940'
     '\U00011942\U00011943\U000119d1-\U000119d7\U000119da-\U000119e0\U000119e4\U00011a01-\U00011a0a'
     '\U00011a33-\U00011a39\U00011a3b-\U00011a3e\U00011a47\U00011a51-\U00011a5b\U00011a8a-\U00011a99'
     '\U00011c2f-\U00011c36\U00011c38-\U00011c3f\U00011c92-\U00011ca7\U00011ca9-\U00011cb6\U00011d31-\U00011d36'
     '\U00011d3a\U00011d3c\U00011d3d\U00011d3f-\U00011d45\U00011d47\U00011d8a-\U00011d8e\U00011d90\U00011d91'
     '\U00011d93-\U00011d97\U00011ef3-\U00011ef6\U00011f00\U00011f01\U00011f03\U00011f34-\U00011f3a'
     '\U00011f3e-\U00011f42\U00011f5a\U00013440\U00013447-\U00013455\U0001611e-\U0001612f\U00016af0-\U00016af4'
     '\U00016b30-\U00016b36\U00016f4f\U00016f51-\U00016f87\U00016f8f-\U00016f92\U00016fe4\U00016ff0\U00016ff1'
     '\U0001bc9d\U0001bc9e\U0001cf00-\U0001cf2d\U0001cf30-\U0001cf46\U0001d165-\U0001d169\U0001d16d-\U0001d172'
     '\U0001d17b-\U0001d182\U0001d185-\U0001d18b\U0001d1aa-\U0001d1ad\U0001d242-\U0001d244\U0001da00-\U0001da36'
     '\U0001da3b-\U0001da6c\U0001da75\U0001da84\U0001da9b-\U0001da9f\U0001daa1-\U0001daaf\U0001e000-\U0001e006'
     '\U0001e008-\U0001e018\U0001e01b-\U0001e021\U0001e023\U0001e024\U0001e026-\U0001e02a\U0001e08f'
     '\U0001e130-\U0001e136\U0001e2ae\U0001e2ec-\U0001e2ef\U0001e4ec-\U0001e4ef\U0001e5ee\U0001e5ef'
     '\U0001e8d0-\U0001e8d6\U0001e944-\U0001e94a\U000e0100-\U000e01ef'
     ']','','g')
     collate pg_catalog."und-x-icu"),'đłø','dlo'),
   '[^[:alnum:]'
   '\u00b2\u00b3\u00b9\u00bc-\u00be\u09f4-\u09f9\u0b72-\u0b77\u0bf0-\u0bf2\u0c78-\u0c7e\u0d58-\u0d5e\u0d70-\u0d78'
   '\u0f2a-\u0f33\u1369-\u137c\u16ee-\u16f0\u17f0-\u17f9\u19da\u2070\u2074-\u2079\u2080-\u2089\u2150-\u2182'
   '\u2185-\u2189\u2460-\u249b\u24ea-\u24ff\u2776-\u2793\u2cfd\u3007\u3021-\u3029\u3038-\u303a\u3192-\u3195'
   '\u3220-\u3229\u3248-\u324f\u3251-\u325f\u3280-\u3289\u32b1-\u32bf\ua6e6-\ua6ef\ua830-\ua835\U00010107-\U00010133'
   '\U00010140-\U00010178\U0001018a\U0001018b\U000102e1-\U000102fb\U00010320-\U00010323\U00010341\U0001034a'
   '\U000103d1-\U000103d5\U00010858-\U0001085f\U00010879-\U0001087f\U000108a7-\U000108af\U000108fb-\U000108ff'
   '\U00010916-\U0001091b\U000109bc\U000109bd\U000109c0-\U000109cf\U000109d2-\U000109ff\U00010a40-\U00010a48'
   '\U00010a7d\U00010a7e\U00010a9d-\U00010a9f\U00010aeb-\U00010aef\U00010b58-\U00010b5f\U00010b78-\U00010b7f'
   '\U00010ba9-\U00010baf\U00010cfa-\U00010cff\U00010e60-\U00010e7e\U00010f1d-\U00010f26\U00010f51-\U00010f54'
   '\U00010fc5-\U00010fcb\U00011052-\U00011065\U000111e1-\U000111f4\U0001173a\U0001173b\U000118ea-\U000118f2'
   '\U00011c5a-\U00011c6c\U00011fc0-\U00011fd4\U00012400-\U0001246e\U00016b5b-\U00016b61\U00016e80-\U00016e96'
   '\U0001d2c0-\U0001d2d3\U0001d2e0-\U0001d2f3\U0001d360-\U0001d378\U0001e8c7-\U0001e8cf\U0001ec71-\U0001ecab'
   '\U0001ecad-\U0001ecaf\U0001ecb1-\U0001ecb4\U0001ed01-\U0001ed2d\U0001ed2f-\U0001ed3d\U0001f100-\U0001f10c'
   ']+') with ordinality s(word,place)
  where s.word<>'' order by s.place);
$$;

-- Whether the query is part of a client's name: each of its words is part of
-- the first or the last name. One with Chinese characters is compared without
-- spaces, with the family name first or last, and with the name's Chinese
-- characters alone. position(), never a pattern, so % and _ mean nothing.
create function vitally_private.name_matches(p_first text,p_last text,p_query text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare c_han constant text=
  '\u2e80-\u2e99\u2e9b-\u2ef3\u2f00-\u2fd5\u3005\u3007\u3021-\u3029\u3038-\u303b\u3400-\u4dbf\u4e00-\u9fff'
  '\uf900-\ufa6d\ufa70-\ufad9\U00016fe2\U00016fe3\U00016ff0\U00016ff1\U00020000-\U0002a6df\U0002a700-\U0002b739'
  '\U0002b740-\U0002b81d\U0002b820-\U0002cea1\U0002ceb0-\U0002ebe0\U0002ebf0-\U0002ee5d\U0002f800-\U0002fa1d'
  '\U00030000-\U0003134a\U00031350-\U000323af';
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

-- A case's history, for the event each wait counts from.
create index case_events_case on public.case_events(workspace_id,case_id);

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
  cross join lateral (select coalesce((select max(e.created_at) from public.case_events e
     where e.workspace_id=c.workspace_id and e.case_id=c.id
      and e.action=any(case q.queue when 'preparation' then array['VERIFY_INTAKE','VERIFY_DOCUMENT']
       else array['SUBMIT_REVIEW','RESUBMIT_REVIEW'] end)),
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
     and vitally_private.name_matches(
      case when jsonb_typeof(c.answers->'tp_first_name')='string' then c.answers->>'tp_first_name' end,
      case when jsonb_typeof(c.answers->'tp_last_name')='string' then c.answers->>'tp_last_name' end,p_name)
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
