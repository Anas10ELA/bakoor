export const DEMO_PLAN_STORAGE_KEY = "bakoor-day-plans-demo-v1";

export function demoPlanStorageTarget(isShowcase, persistentStorage, sessionStorage) {
  return isShowcase
    ? { storage: sessionStorage, key: `${DEMO_PLAN_STORAGE_KEY}:showcase` }
    : { storage: persistentStorage, key: DEMO_PLAN_STORAGE_KEY };
}
