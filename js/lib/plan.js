// Pure: planned days → weekly targets, per-day planned vs done.
// A plan day: { date, items: [{ kind: 'strength', templateId } | { kind: 'climb' } | { kind: 'swim' }] }
// (empty items = rest day). Weeks without plan days fall back to the default rule.

export const KIND_TO_ACTIVITY = { strength: 'gym', climb: 'climbing', swim: 'swim' };

export function countPlanned(days, filter = () => true) {
  const c = { gym: 0, climbing: 0, swim: 0 };
  for (const d of days || []) {
    if (!filter(d.date)) continue;
    for (const it of d.items || []) if (KIND_TO_ACTIVITY[it.kind]) c[KIND_TO_ACTIVITY[it.kind]]++;   // 'rehab' items are optional: never a target
  }
  return c;
}

/**
 * Remaining planned items for a day once what was done is matched off.
 * done: { gym, climb, swim, templates: [templateIds of finished sessions] }.
 * Optional 'rehab' items are matched by template, the others by count.
 */
export function remainingPlanned(items, done) {
  const doneTpl = [...(done.templates || [])];
  const left = { gym: done.gym || 0, climbing: done.climb || 0, swim: done.swim || 0 };
  return (items || []).filter((it) => {
    if (it.kind === 'rehab') {
      const i = doneTpl.indexOf(it.templateId);
      if (i >= 0) { doneTpl.splice(i, 1); return false; }
      return true;
    }
    const a = KIND_TO_ACTIVITY[it.kind];
    if (left[a] > 0) { left[a]--; return false; }
    return true;
  });
}

/** First planned strength template of a day, if any. */
export const plannedTemplateId = (day) => (day?.items || []).find((i) => i.kind === 'strength')?.templateId || null;

const only = (day, tplId) => (day?.items || []).length === 1 && day.items[0].kind === 'strength' && day.items[0].templateId === tplId;

/**
 * Thursday Upper B ↔ Friday Lower B, from `fromISO` on. Returns the plan days to
 * write. Days the user edited are left alone, and so is a week whose Thursday
 * already has a finished strength session (to avoid doing Upper B twice).
 */
export function swapThuFri(planDays, fromISO, strengthDoneDates = []) {
  const by = new Map(planDays.map((d) => [d.date, d]));
  const done = new Set(strengthDoneDates);
  const out = [];
  for (const thu of planDays) {
    if (thu.date < fromISO || thu.editedAt) continue;
    const [y, m, d] = thu.date.split('-').map(Number);
    if (new Date(y, m - 1, d).getDay() !== 4) continue;
    const f = new Date(y, m - 1, d + 1);
    const friISO = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
    const fri = by.get(friISO);
    if (!fri || fri.editedAt || done.has(thu.date)) continue;
    if (!only(thu, 'p1-upper-b') || !only(fri, 'p1-lower-b')) continue;
    out.push({ ...thu, items: [{ kind: 'strength', templateId: 'p1-lower-b' }] });
    out.push({ ...fri, items: [{ kind: 'strength', templateId: 'p1-upper-b' }] });
  }
  return out;
}

/** Replace one exercise by another inside a template (keeps sets, reps, rest). */
export function replaceInTemplate(tpl, fromId, toId) {
  if (!tpl?.exercises?.some((e) => e.exerciseId === fromId)) return null;
  return { ...tpl, exercises: tpl.exercises.map((e) => (e.exerciseId === fromId ? { ...e, exerciseId: toId } : e)) };
}

/** Put given days back to a planned template, unless the user edited them or already chose it. */
export function restoreDays(planDays, wanted) {
  return planDays.filter((d) => wanted[d.date] && !d.editedAt && plannedTemplateId(d) !== wanted[d.date]
    && (d.items || []).every((i) => i.kind === 'strength'))
    .map((d) => ({ ...d, items: [{ kind: 'strength', templateId: wanted[d.date] }] }));
}

/** Point planned days from `fromISO` on at another template (user-edited days untouched). */
export function retargetTemplate(planDays, fromId, toId, fromISO) {
  return planDays.filter((d) => d.date >= fromISO && !d.editedAt && (d.items || []).some((i) => i.kind === 'strength' && i.templateId === fromId))
    .map((d) => ({ ...d, items: d.items.map((i) => (i.kind === 'strength' && i.templateId === fromId ? { ...i, templateId: toId } : i)) }));
}

// ---- Reschedule / cancel ----------------------------------------------------

/**
 * Move a day's planned sessions to another date. Returns the two plan days to
 * write. The target keeps what it had (the sessions are added) and takes the
 * moved note; the source becomes a rest day saying where the session went.
 */
export function moveSessions(fromDay, toDay, toISO, now = Date.now()) {
  const items = fromDay?.items || [];
  if (!items.length || !toISO || toISO === fromDay.date) return [];
  const target = toDay || { date: toISO, items: [] };
  const [y, m, d] = toISO.split('-');
  return [
    { ...fromDay, items: [], note: `Séance déplacée au ${d}.${m}.${y}.`, movedTo: toISO, editedAt: now },
    {
      ...target, date: toISO,
      items: [...(target.items || []), ...items.map((i) => ({ ...i, movedFrom: fromDay.date }))],
      note: target.items?.length ? [target.note, fromDay.note].filter(Boolean).join(' ') : (fromDay.note || target.note || ''),
      label: target.label || fromDay.label, editedAt: now,
    },
  ];
}

/** Cancel a day's planned sessions (kept in the note, so the reason stays visible). */
export function cancelSessions(day, now = Date.now()) {
  if (!day?.items?.length) return null;
  return { ...day, items: [], cancelled: day.items, note: 'Séance annulée.', editedAt: now };
}

/** First optional tendon/rehab template of a day, if any. */
export const plannedRehabId = (day) => (day?.items || []).find((i) => i.kind === 'rehab')?.templateId || null;
