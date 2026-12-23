# delete-account (Appwrite Function)

«احذف حسابي الآن» in the website and the phone app runs this function. It deletes the signed-in person's rows in all nine tables, then their Appwrite account.

- **Who:** only the caller, from Appwrite's `x-appwrite-user-id` header. The request body is ignored.
- **Which rows:** listed with the caller's own session (`x-appwrite-user-jwt`), so only rows they can read; each is deleted only if its permissions name `user:<their id>`.
- **Deleting:** with the ephemeral key Appwrite gives each execution (`x-appwrite-key`), limited to the scopes in `appwrite.config.json` (`rows.read`, `rows.write`, `users.write`). No API key is stored anywhere, and no variables are needed.
- **Retries:** a row or account that is already gone counts as done, so running it again is safe.
- Logic: `src/deleteAccount.js` (tested by `tests/deleteAccountFunction.test.mjs`); wiring: `src/main.js`.

## Deploy (owner only)

1. Restore the Appwrite project (Console, if it is paused).
2. Install the CLI (`npm install -g appwrite-cli`) and run `appwrite login`.
3. From the repository root: `appwrite push functions`, and choose `delete-account`. The settings (runtime `node-22`, execute `users`, scopes, timeout 60 s) come from `appwrite.config.json`.
4. In the Console, check that the function's Execute access is "Users" and its scopes are the three above.

Until it is deployed, the apps fall back to the deletion request (a Feedback row the owner handles within 30 days).
