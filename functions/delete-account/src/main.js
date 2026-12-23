import { Account, Client, Query, TablesDB, Users } from "node-appwrite";
import { DeletionError, deleteAccount } from "./deleteAccount.js";

// Appwrite runs this for a signed-in person who taps «احذف حسابي الآن»
// (execute: users). Its headers come from Appwrite, not from the app:
//   x-appwrite-user-id   who is calling (the only account it deletes)
//   x-appwrite-user-jwt  their session, to find their rows as they see them
//   x-appwrite-key       the ephemeral key, with this function's scopes only
// No API key is stored anywhere (functions/delete-account/README.md).
export default async ({ req, res, log, error }) => {
  const header = (name) => String(req.headers?.[name] || "");
  const userId = header("x-appwrite-user-id");
  const jwt = header("x-appwrite-user-jwt");
  const key = header("x-appwrite-key");
  if (!userId || !jwt) return res.json({ ok: false, code: "NOT_SIGNED_IN" }, 401);
  if (!key) return res.json({ ok: false, code: "NOT_CONFIGURED" }, 500);

  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
  const project = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  const session = new Client().setEndpoint(endpoint).setProject(project).setJWT(jwt);
  const asUser = new TablesDB(session);
  const whoAmI = () => new Account(session).get();
  const server = new Client().setEndpoint(endpoint).setProject(project).setKey(key);

  try {
    const result = await deleteAccount({ userId, whoAmI, asUser, asServer: { tables: new TablesDB(server), users: new Users(server) }, Query, log });
    return res.json({ ok: true, ...result });
  } catch (issue) {
    const failure = issue instanceof DeletionError ? issue : new DeletionError("FAILED", 500, issue);
    error(`delete-account ${failure.code}: ${failure.cause?.message || failure.message}`);
    return res.json({ ok: false, code: failure.code }, failure.status);
  }
};
