import { openPinnedClient } from "@/api/accountClient";
import { createDayPlanRepository } from "@/lib/dayMemory";
import { demoPlanStorageTarget } from "@/lib/demoStorage";
import { listAllRecords } from "@/lib/reliability";

const accountError = () => Object.assign(new Error("ACCOUNT_CHANGED"), { code: "ACCOUNT_CHANGED" });

export async function openDayPlanRepository({ isDemo, isShowcase = false, storage, userId, isCurrent }) {
  const demoTarget = demoPlanStorageTarget(isShowcase, localStorage, sessionStorage);
  const demoStorage = storage || demoTarget.storage;
  const demoKey = demoTarget.key;
  let client;
  const check = () => {
    if (!isCurrent() || (!isDemo && client && !client.sameAccount())) throw accountError();
  };
  if (!isDemo) {
    // Pin this operation to the verified session (accountClient.js); a later
    // login cannot retarget it.
    client = await openPinnedClient(userId);
    try { check(); } catch (error) { client.close(); throw error; }
  }
  const readDemo = () => {
    const value = JSON.parse(demoStorage.getItem(demoKey) || "[]");
    if (!Array.isArray(value)) throw new Error("INVALID_PLAN");
    return value;
  };
  const repository = createDayPlanRepository({
    async list(date) {
      check();
      const result = isDemo ? readDemo().filter((record) => record.plan_date === date) : await listAllRecords({ list: (sort, limit, skip) => { check(); return client.entities.DayPlan.filter({ plan_date: date }, sort, limit, skip); } });
      check();
      return result;
    },
    async create(payload) {
      check();
      if (!isDemo) return client.entities.DayPlan.create(payload);
      const record = { ...payload, id: payload.operation_id, created_date: new Date().toISOString() };
      const all = readDemo();
      if (!all.some((item) => item.operation_id === payload.operation_id)) demoStorage.setItem(demoKey, JSON.stringify([...all, record]));
      return record;
    },
  });
  return { ...repository, close: () => client?.close() };
}
