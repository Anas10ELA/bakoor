export function isExpiredSession(error) {
  return Number(error?.status ?? error?.response?.status) === 401;
}

export async function listAllRecords(entity, { sort = "created_date", pageSize = 100, maxPages = 500 } = {}) {
  const records = new Map();
  for (let page = 0; page < maxPages; page++) {
    const batch = await entity.list(sort, pageSize, page * pageSize);
    if (!Array.isArray(batch) || batch.some((item) => !item || typeof item.id !== "string")) throw new Error("INVALID_ENTITY_PAGE");
    const before = records.size;
    for (const record of batch) records.set(record.id, record);
    if (batch.length < pageSize) return [...records.values()];
    if (records.size === before) throw new Error("ENTITY_PAGINATION_STALLED");
  }
  throw new Error("ENTITY_PAGINATION_LIMIT");
}
