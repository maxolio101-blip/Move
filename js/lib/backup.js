// Pure: backup file format and validation.
//
// {
//   "app": "move",
//   "schemaVersion": 3,
//   "appVersion": "0.6.0",
//   "exportedAt": "2026-12-10T15:20:00.000Z",
//   "stores": { "kv": [{ "key", "value" }], "exercises": [...], ... }
// }

export const KNOWN_STORES = ['kv', 'exercises', 'templates', 'strength', 'climbs', 'swims', 'habits', 'steps', 'weights', 'plan'];

export function buildBackup(stores, { schemaVersion, appVersion, now = new Date() }) {
  return { app: 'move', schemaVersion, appVersion, exportedAt: now.toISOString(), stores };
}

export const backupFilename = (now = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `move-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
};

/**
 * @returns {{ ok: true, backup, counts, exportedAt } | { ok: false, error }}  error is a strings.js key
 */
export function validateBackup(text, currentSchema) {
  let b;
  try { b = typeof text === 'string' ? JSON.parse(text) : text; } catch { return { ok: false, error: 'backup.errJson' }; }
  if (!b || b.app !== 'move' || typeof b.stores !== 'object' || b.stores === null) return { ok: false, error: 'backup.errNotMove' };
  if (!Number.isInteger(b.schemaVersion) || b.schemaVersion < 1) return { ok: false, error: 'backup.errNotMove' };
  if (b.schemaVersion > currentSchema) return { ok: false, error: 'backup.errNewer' };
  for (const [name, list] of Object.entries(b.stores)) {
    if (!KNOWN_STORES.includes(name) || !Array.isArray(list)) return { ok: false, error: 'backup.errNotMove' };
    if (name === 'kv' && list.some((r) => !r || typeof r.key !== 'string')) return { ok: false, error: 'backup.errNotMove' };
  }
  const n = (k) => (b.stores[k] || []).length;
  const counts = {
    strength: (b.stores.strength || []).filter((s) => s.endedAt).length,
    climbs: n('climbs'), swims: n('swims'), weights: n('weights'),
    habits: n('habits'), templates: n('templates'), exercises: n('exercises'), plan: n('plan'),
  };
  return { ok: true, backup: b, counts, exportedAt: b.exportedAt || null };
}

/** Days since the last backup (or since first use when never backed up). */
export function backupAgeDays(lastBackupAt, seededAt, now = Date.now()) {
  const from = lastBackupAt || seededAt;
  return from ? Math.floor((now - from) / 86400000) : 0;
}
