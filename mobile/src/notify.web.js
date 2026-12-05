// The web preview has no phone notifications. This stands in for notify.js
// so «حسابي» and the «تم» flow can be checked: permission is granted when
// asked, the exact-minute permission starts off, and what would be
// scheduled is kept on `globalThis.__bakoorScheduled`;
// `globalThis.__bakoorRespond(response)` plays a tap on a notification.
let granted = "undetermined";
let exact = false;
let handlers = [];

export const prepare = async () => {};
export const permission = async () => granted;
export const requestPermission = async () => { granted = "granted"; return granted; };
export const exactAlarm = async () => exact;
export const requestExactAlarm = async () => { exact = true; return exact; };
export const openSettings = async () => {};
export async function replaceScheduled(items) { globalThis.__bakoorScheduled = items; }
export async function cancelAll() { globalThis.__bakoorScheduled = []; }
export function onResponse(handler) {
  handlers = [...handlers, handler];
  globalThis.__bakoorRespond = (response) => handlers.forEach((item) => item(response));
  return () => { handlers = handlers.filter((item) => item !== handler); };
}
export const dismiss = async () => {};
