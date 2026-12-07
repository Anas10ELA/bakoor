import { createClient } from "@base44/sdk";
import { base44 } from "@/api/base44Client";

// The account platform the website talks to. This file is Base44, the
// published site's platform today. A build with VITE_BACKEND=appwrite uses
// accountClient.appwrite.js instead (vite.config.js), with the same exports
// (docs/website-move-plan.md, W1 and W2). `client` keeps Base44's shape:
// `auth`, `entities`, `cleanup`.
export const BACKEND = "base44";
export const client = base44;

const savedToken = () => localStorage.getItem("base44_access_token") || localStorage.getItem("token");

// A session kept on this device, to restore on opening.
export const hasSavedSession = () => Boolean(savedToken());

// A session the server no longer accepts.
export function forgetSession() {
  localStorage.removeItem("base44_access_token");
  localStorage.removeItem("token");
}

const accountError = () => Object.assign(new Error("ACCOUNT_CHANGED"), { code: "ACCOUNT_CHANGED" });

// A client pinned to the session signed in now, for work that must not land
// in another account if the person signs in again meanwhile (day plans).
// `sameAccount()` is false once this device's session has changed.
export async function openPinnedClient(userId) {
  const token = savedToken();
  if (!token || !userId) throw accountError();
  const pinned = createClient({ appId: "6a578ee7ef5ff0c842e34f57", token });
  const sameAccount = () => token === savedToken();
  try {
    const user = await pinned.auth.me();
    if (!sameAccount() || user?.id !== userId) throw accountError();
  } catch (error) { pinned.cleanup(); throw error; }
  return { entities: pinned.entities, sameAccount, close: () => pinned.cleanup() };
}
