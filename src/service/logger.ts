// Lightweight logger for refused queries. Stores entries in localStorage and logs to console.

export type RefusalLog = {
  time: string; // ISO
  message: string;
  reason?: string;
};

const STORAGE_KEY = "allumino_refused_queries";

export function logRefusedQuery(message: string, reason?: string) {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    const arr: RefusalLog[] = existing ? JSON.parse(existing) : [];
    const entry: RefusalLog = { time: new Date().toISOString(), message, reason };
    arr.push(entry);
    // Keep last 200 entries to bound size
    const sliced = arr.slice(-200);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sliced));
    // Also emit a console warn for visibility
    // eslint-disable-next-line no-console
    console.warn("Allumino assistant refused query:", entry);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("Failed to log refused query", e);
  }
}

export function readRefusedLogs(): RefusalLog[] {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    return existing ? JSON.parse(existing) : [];
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("Failed to read refused logs", e);
    return [];
  }
}

export default { logRefusedQuery, readRefusedLogs };
