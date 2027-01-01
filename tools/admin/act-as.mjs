import { databaseError } from "./database.mjs";

// The role and claims PostgREST sets, for the rest of the open transaction.
async function becomeUser(client, userId) {
  await client.query("set local role authenticated");
  await client.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
}

async function selectRpc(client, name, args) {
  const keys = Object.keys(args);
  const params = keys.map((key, i) => `${key} => $${i + 1}`).join(", ");
  const { rows } = await client.query(
    `select public.${name}(${params}) as result`,
    keys.map((key) => args[key]),
  );
  return rows[0].result;
}

// Runs `fn` as the given auth user, so the public RPCs see auth.uid() and apply
// their own permission checks.
export async function actAs(client, userId, fn) {
  try {
    await client.query("begin");
    await becomeUser(client, userId);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw databaseError(error);
  }
}

export async function callRpc(client, userId, name, args) {
  return actAs(client, userId, (c) => selectRpc(c, name, args));
}

// Several RPCs, each as its own user, that commit or fail together. A call is
// (previousResult) => ({ userId, name, args }).
export async function callRpcsTogether(client, calls) {
  try {
    await client.query("begin");
    const results = [];
    for (const call of calls) {
      const { userId, name, args } = call(results.at(-1));
      await becomeUser(client, userId);
      results.push(await selectRpc(client, name, args));
    }
    await client.query("commit");
    return results;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw databaseError(error);
  }
}
