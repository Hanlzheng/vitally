// The two fictional staff who hold the practice cases until a volunteer takes
// them. Their accounts are banned, so nobody can sign in as either one.
// Errors never print an address, a user id or a key.
import { randomUUID } from "node:crypto";
import { callRpc } from "./act-as.mjs";
import { serializable } from "./database.mjs";

export const PRACTICE_STAFF = Object.freeze({
  office: Object.freeze({
    personKey: "practice_office",
    name: "Practice Office",
    email: "practice-office@vitally.invalid",
    roles: Object.freeze(["admin"]),
    certificates: Object.freeze(["vsc", "itqr"]),
  }),
  preparer: Object.freeze({
    personKey: "practice_preparer",
    name: "Practice Preparer",
    email: "practice-preparer@vitally.invalid",
    roles: Object.freeze(["preparer"]),
    certificates: Object.freeze(["vsc", "itqr", "basic"]),
  }),
});

const BAN = "876000h";

const setupError = (message) => Object.assign(new Error(message), { code: "TRAINING_SETUP" });
const includesAll = (have, want) => want.every((x) => have.includes(x));
const union = (a, b) => [...new Set([...a, ...b])];

async function readAuthUser(client, email) {
  const { rows } = await client.query(
    `select id, coalesce(banned_until > now() + interval '50 years', false) as banned
       from auth.users where lower(email) = lower($1)`,
    [email],
  );
  return rows[0] ?? null;
}

// The person as stored, or null. Refuses a key or an address that is someone
// else's: the command would otherwise ban or change a real volunteer.
async function readPerson(client, workspaceId, { personKey, name, email, roles, certificates }) {
  const user = await readAuthUser(client, email);
  const { rows } = await client.query(
    `select p.id, p.name, p.user_id, a.status, v.email, v.phone, v.works, v.languages,
            v.other_language, v.revision,
            coalesce(e.roles, '{}') as roles, e.is_new,
            e.photo_id_checked_at is not null as photo_id_checked,
            array(select c.certificate from public.certificates c
                   where c.workspace_id = p.workspace_id and c.person_id = p.id
                     and c.season = w.current_season and c.status = 'confirmed') as confirmed
       from public.people p
       join public.workspaces w on w.id = p.workspace_id
       join public.volunteer_profiles v on v.workspace_id = p.workspace_id and v.person_id = p.id
       left join public.accounts a on a.workspace_id = p.workspace_id and a.person_id = p.id
       left join public.roster_entries e
         on e.workspace_id = p.workspace_id and e.person_id = p.id and e.season = w.current_season
      where p.workspace_id = $1 and p.person_key = $2`,
    [workspaceId, personKey],
  );
  const person = rows[0];
  const someoneElse = () => setupError(`${name}'s person key or address already belongs to someone else.`);
  if (!person) {
    const { rows: taken } = await client.query(
      `select exists(select 1 from public.memberships where user_id = $2 and (active or workspace_id = $1))
           or exists(select 1 from public.volunteer_profiles where workspace_id = $1 and email = lower($3)) as taken`,
      [workspaceId, user?.id ?? null, email],
    );
    if (taken[0].taken) throw someoneElse();
    return null;
  }
  if (!user || person.user_id !== user.id) throw someoneElse();
  if (person.status !== "active")
    throw setupError(`${name}'s account is ${person.status ?? "missing"}. An Admin must reactivate it on the Roster first.`);
  const cleared =
    person.is_new === false && includesAll(person.roles, roles) && includesAll(person.confirmed, certificates);
  return { ...person, cleared, ready: cleared && user.banned };
}

// Only reads, so the dry run can call it in a read-only transaction.
export async function readPracticeStaff(client, { workspaceId, siteCoordinator, staff }) {
  const { rows } = await client.query(
    `select user_id from public.people
      where workspace_id = $1 and person_key = $2 and vitally_private.is_site_coordinator(workspace_id, id)`,
    [workspaceId, siteCoordinator],
  );
  if (!rows[0]?.user_id) throw setupError("--site-coordinator must name an active site coordinator.");
  const result = { coordinatorUserId: rows[0].user_id };
  for (const who of ["office", "preparer"]) {
    const person = await readPerson(client, workspaceId, staff[who]);
    result[who] = person && { userId: person.user_id, ready: person.ready };
  }
  return result;
}

// The banned auth user, made if missing. The ban is read back from the
// database, so nobody joins the workspace on the Auth API's word alone.
async function ensureBannedUser(client, admin, { name, email }) {
  const user = await readAuthUser(client, email);
  if (!user?.banned) {
    const { error } = user
      ? await admin.auth.admin.updateUserById(user.id, { ban_duration: BAN })
      : await admin.auth.admin.createUser({ email, email_confirm: true, ban_duration: BAN });
    if (error)
      throw setupError(
        `${name}'s account could not be ${user ? "banned" : "created"} (${error.code ?? error.status ?? "SERVER_ERROR"}). ` +
          "This run added no cases. Check VITALLY_ADMIN_AUTH_KEY in .env.admin, then run the same command again.",
      );
  }
  const stored = await readAuthUser(client, email);
  if (!stored?.banned) throw setupError(`${name}'s account isn't banned from signing in. Nothing more was done.`);
  return stored.id;
}

async function ensurePerson(client, { admin, workspaceId, coordinatorUserId, wanted }) {
  const userId = await ensureBannedUser(client, admin, wanted);
  let person = await readPerson(client, workspaceId, wanted);
  if (!person) {
    await serializable(client, (c) =>
      c.query("select vitally_private.add_staff_member($1, $2, $3, $4)", [
        workspaceId,
        userId,
        wanted.personKey,
        wanted.name,
      ]),
    );
    person = await readPerson(client, workspaceId, wanted);
  }
  if (!person.cleared)
    await callRpc(client, coordinatorUserId, "vitally_save_volunteer", {
      p_action_id: randomUUID(),
      p_volunteer_id: person.id,
      p_expected_revision: person.revision,
      p_volunteer: {
        name: person.name,
        email: person.email,
        phone: person.phone,
        works: person.works,
        languages: person.languages,
        otherLanguage: person.other_language,
        roles: union(person.roles, wanted.roles),
        certificates: union(person.confirmed, wanted.certificates),
        isNew: false,
        photoIdChecked: person.photo_id_checked,
      },
    });
  return { userId };
}

export async function ensurePracticeStaff(client, { admin, workspaceId, siteCoordinator, staff = PRACTICE_STAFF }) {
  // Both people are checked before either is written.
  const { coordinatorUserId } = await readPracticeStaff(client, { workspaceId, siteCoordinator, staff });
  const result = {};
  for (const who of ["office", "preparer"])
    result[who] = await ensurePerson(client, { admin, workspaceId, coordinatorUserId, wanted: staff[who] });
  return result;
}
