// «احذف حسابي الآن» (docs/play-store.md §5), shared by the website
// (AccountDeleteSheet) and the phone app (DeleteAccountSheet): the Appwrite
// Function functions/delete-account deletes the signed-in person's rows and
// account at once. The function learns who is calling from Appwrite, so the
// app sends nothing about the account. No browser API here: `functions` is
// Appwrite's Functions service (or a fake in tests).
//
// Until the function is deployed, Appwrite answers "not found": the sheets
// then send the old request (a Feedback row, deleted by hand within 30 days),
// so «احذف حسابي» always does something the privacy page promises.

export const DELETE_ACCOUNT_FUNCTION = "delete-account";

const failure = (code, cause) => Object.assign(new Error(code), { code, ...(cause ? { cause } : {}) });

function readBody(text) {
  try { return JSON.parse(String(text || "")); } catch { return null; }
}

// Not deployed (yet), or switched off: the request route instead.
function unavailable(error) {
  const type = String(error?.type || "");
  return Number(error?.code) === 404 || /^(function|deployment|build)_/.test(type);
}

function offline(error) {
  const code = Number(error?.code ?? error?.status);
  if (Number.isFinite(code) && code > 0) return false;
  return /network|fetch|offline|timeout|abort/i.test(String(error?.message || ""));
}

// Resolves to the function's answer ({ ok, deleted, total }) once the
// account is gone; otherwise throws with `code`: UNAVAILABLE (use the
// request), OFFLINE, NOT_SIGNED_IN or FAILED.
export async function runAccountDeletion(functions) {
  let execution;
  try {
    execution = await functions.createExecution({ functionId: DELETE_ACCOUNT_FUNCTION, async: false });
  } catch (error) {
    if (offline(error)) throw failure("OFFLINE", error);
    if (unavailable(error)) throw failure("UNAVAILABLE", error);
    if (Number(error?.code) === 401) throw failure("NOT_SIGNED_IN", error);
    throw failure("FAILED", error);
  }
  const body = readBody(execution?.responseBody);
  const status = Number(execution?.responseStatusCode);
  if (execution?.status === "completed" && status === 200 && body?.ok === true) return body;
  if (status === 401 || body?.code === "NOT_SIGNED_IN") throw failure("NOT_SIGNED_IN");
  throw failure("FAILED");
}

// The message for a failed deletion (the sheet stays open to try again).
export function deletionErrorKey(error) {
  if (error?.code === "DEMO") return "noteDemoBody";
  if (error?.code === "OFFLINE") return "deleteOffline";
  if (error?.code === "NOT_SIGNED_IN") return "deleteSignedOut";
  return "deleteFailed";
}

// The sheets' one action: delete now, or (function not deployed) send the
// request. `run` runs the function; `request` sends the Feedback row.
// Resolves to "deleted" or "requested".
export async function deleteOrRequest({ run, request }) {
  try {
    await run();
    return "deleted";
  } catch (error) {
    if (error?.code !== "UNAVAILABLE") throw error;
    await request();
    return "requested";
  }
}
