import { getKV, setKV, transaction, openDB } from './db.js';
import { DEFAULT_SETTINGS, SEED_EXERCISES, SEED_TEMPLATES } from './lib/model.js';
import * as P1 from './data/phase1.js';
import * as P2 from './data/phase2.js';
import { swapThuFri, replaceInTemplate, restoreDays, retargetTemplate } from './lib/plan.js';

const SWAP_FROM = '2026-12-14';
const RESTORE = { '2026-12-10': 'p1-upper-b', '2026-12-11': 'p1-lower-b' };
import { toISODate } from './lib/date.js';
import { getAll, put } from './db.js';

/** First-launch setup. Idempotent: does nothing once `meta.seededAt` exists. */
export async function seedIfNeeded() {
  const meta = (await getKV('meta')) || {};
  if (meta.seededAt) return meta;

  await transaction(['kv', 'exercises', 'templates'], ({ kv, exercises, templates }) => {
    kv.put(structuredClone(DEFAULT_SETTINGS), 'settings');
    SEED_EXERCISES.forEach((e) => exercises.put(e));
    SEED_TEMPLATES.forEach((t) => templates.put(t));
  });

  const next = { ...meta, seededAt: Date.now(), activeWorkoutId: null };
  await setKV('meta', next);
  return next;
}

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/**
 * Import the 8-week Phase 1 programme once. Never overwrites anything the
 * user already has (except giving the shared press its programme name).
 */
export async function importPlanIfNeeded() {
  const meta = (await getKV('meta')) || {};
  const done = meta.plansImported || [];
  if (done.includes(P1.PLAN_ID)) return false;

  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['exercises', 'templates', 'plan'], 'readwrite');
    const exS = tx.objectStore('exercises'), tpS = tx.objectStore('templates'), plS = tx.objectStore('plan');
    (async () => {
      for (const e of P1.EXERCISES) {
        const cur = await reqP(exS.get(e.id));
        exS.put(cur ? { ...cur, name: e.name } : { ...e, increment: null });
      }
      for (const t of P1.TEMPLATES) {
        if (!(await reqP(tpS.get(t.id)))) tpS.put(t);
      }
      for (const d of P1.planDays()) {
        if (!(await reqP(plS.get(d.date)))) plS.put(d);
      }
    })().catch((e) => { tx.abort(); reject(e); });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

  await setKV('meta', { ...((await getKV('meta')) || {}), plansImported: [...done, P1.PLAN_ID] });
  return true;
}

/**
 * One-time changes to data already on the phone. Each runs once (tracked in
 * meta.migrations) and only edits plan/template records — never sessions,
 * habits or weigh-ins, so the history is untouched.
 */
export async function runMigrations() {
  const meta = (await getKV('meta')) || {};
  const done = meta.migrations || [];
  const applied = [];

  if (!done.includes('2026-12-10-hammer-thu-fri') && (meta.plansImported || []).includes(P1.PLAN_ID)) {
    // 1. Curl marteau haltères replaces Curl barre in Upper B (Curl barre stays in the exercise list).
    if (!(await getAll('exercises')).some((e) => e.id === P1.HAMMER.id)) await put('exercises', { ...P1.HAMMER, increment: null });
    const tpls = await getAll('templates');
    const ub = replaceInTemplate(tpls.find((x) => x.id === 'p1-upper-b'), 'curl-barre', P1.HAMMER.id);
    if (ub) await put('templates', ub);
    // 2. Thursday Lower B, Friday Upper B — from today on.
    const strength = (await getAll('strength')).filter((x) => x.endedAt).map((x) => x.date);
    // From next week on (Mon 14 Dec): this week keeps Thursday Upper B, Friday Lower B.
    for (const day of swapThuFri(await getAll('plan'), SWAP_FROM, strength)) await put('plan', day);
    applied.push('2026-12-10-hammer-thu-fri');
  }

  // 0.7.0 swapped from 10 Dec: put this week back (Thu 10 Upper B, Fri 11 Lower B).
  if (!done.includes('2026-12-10-restore-week-50') && !applied.includes('2026-12-10-hammer-thu-fri')) {
    for (const day of restoreDays(await getAll('plan'), RESTORE)) await put('plan', day);
    applied.push('2026-12-10-restore-week-50');
  } else if (applied.includes('2026-12-10-hammer-thu-fri')) {
    applied.push('2026-12-10-restore-week-50');   // nothing to restore: the swap above started next week
  }

  // 0.8: new Lower B (hip thrust first, superset at the end) from Monday 14 Dec.
  // The old template stays — renamed — for this week and for the history.
  if (!done.includes('2026-12-11-lower-b-v2') && (meta.plansImported || []).includes(P1.PLAN_ID)) {
    const tpls = await getAll('templates');
    if (!tpls.some((x) => x.id === P1.LOWER_B_2.id)) await put('templates', structuredClone(P1.LOWER_B_2));
    const old = tpls.find((x) => x.id === 'p1-lower-b');
    if (old && old.name === 'Lower B') await put('templates', { ...old, name: 'Lower B (until 13 Dec)', order: 6 });
    for (const day of retargetTemplate(await getAll('plan'), 'p1-lower-b', P1.LOWER_B_2.id, '2026-12-14')) await put('plan', day);
    applied.push('2026-12-11-lower-b-v2');
  }

  // 0.8.1: Curl marteau haltères replaces Curl incliné haltères in Upper A (same 2 × 10–12, 90 s).
  // No Upper A is left this week, so the template is edited in place; sessions keep their own copy.
  if (!done.includes('2026-12-11-upper-a-hammer') && (meta.plansImported || []).includes(P1.PLAN_ID)) {
    if (!(await getAll('exercises')).some((e) => e.id === P1.HAMMER.id)) await put('exercises', { ...P1.HAMMER, increment: null });
    const ua = replaceInTemplate((await getAll('templates')).find((x) => x.id === 'p1-upper-a'), 'curl-incline-halteres', P1.HAMMER.id);
    if (ua) await put('templates', ua);
    applied.push('2026-12-11-upper-a-hammer');
  }

  // 0.9: décharge, reprise légère and phase 2 (28.12.2026 → 07.03.2027).
  // Adds exercises, templates and plan days only where missing; phase-1 templates
  // get a "· Phase 1" suffix so the picker isn't ambiguous. Sessions untouched.
  if (!done.includes('2026-12-21-phase2')) {
    const exs = new Set((await getAll('exercises')).map((e) => e.id));
    for (const e of P2.EXERCISES) if (!exs.has(e.id)) await put('exercises', { ...e, increment: null });
    const tpls = await getAll('templates');
    const have = new Set(tpls.map((x) => x.id));
    for (const tp of P2.TEMPLATES) if (!have.has(tp.id)) await put('templates', structuredClone(tp));
    const P1_NAMES = { 'p1-upper-a': 'Upper A', 'p1-lower-a': 'Lower A', 'p1-upper-b': 'Upper B', 'p1-lower-b-2': 'Lower B' };
    for (const tp of tpls) {
      if (P1_NAMES[tp.id] && tp.name === P1_NAMES[tp.id]) await put('templates', { ...tp, name: `${tp.name} · Phase 1`, order: 20 + (tp.order || 0) });
    }
    const days = new Set((await getAll('plan')).map((d) => d.date));
    for (const d of P2.planDays()) if (!days.has(d.date)) await put('plan', d);
    applied.push('2026-12-21-phase2');
  }

  // 0.10: Résistance courte replaces the climbing content, 28.12 → 07.03 (user-edited days untouched).
  if (!done.includes('2026-12-26-resistance')) {
    const wanted = Object.fromEntries(P2.planDays().filter((d) => d.items.some((i) => i.kind === 'climb' && i.mode)).map((d) => [d.date, d]));
    for (const day of await getAll('plan')) {
      const w = wanted[day.date];
      if (!w || day.editedAt) continue;
      if ((day.items || []).length === 1 && day.items[0].kind === 'climb') await put('plan', { ...day, items: w.items, note: w.note });
    }
    applied.push('2026-12-26-resistance');
  }

  // 0.11 (update of 28.12): no climbing on 28–29.12 (isometric curl instead), physio
  // approval on résistance courte, new phase-2 start loads. User-edited days untouched.
  if (!done.includes('2026-12-28-update') && done.concat(applied).includes('2026-12-21-phase2')) {
    if (!(await getAll('exercises')).some((e) => e.id === 'curl-isometrique-90')) {
      await put('exercises', { ...P2.EXERCISES.find((e) => e.id === 'curl-isometrique-90'), increment: null });
    }
    const tpls = await getAll('templates');
    if (!tpls.some((x) => x.id === 'p2d-curl-iso')) await put('templates', structuredClone(P2.TEMPLATES.find((x) => x.id === 'p2d-curl-iso')));
    const LOADS = { 'semi-incline-db-press': 25, 'hip-thrust-barre': 125, 'presse-a-cuisses': 143, 'extension-triceps-derriere-tete-corde': 25 };
    for (const tp of tpls.filter((x) => /^p2-/.test(x.id))) {
      let changed = false;
      const exercises = tp.exercises.map((e) => (LOADS[e.exerciseId] && e.programLoad > 0 && e.programLoad !== LOADS[e.exerciseId]
        ? (changed = true, { ...e, programLoad: LOADS[e.exerciseId] }) : e));
      if (changed) await put('templates', { ...tp, exercises });
    }
    const wanted = Object.fromEntries(P2.planDays().map((d) => [d.date, d]));
    for (const day of await getAll('plan')) {
      const w = wanted[day.date];
      if (!w || day.editedAt) continue;
      const isClimb = (day.items || []).length === 1 && day.items[0].kind === 'climb';
      if ((day.date === '2026-12-28' || day.date === '2026-12-29') && isClimb) await put('plan', { ...day, items: w.items, note: w.note });
      else if (isClimb && day.items[0].mode === 'resistance' && !day.items[0].physio) await put('plan', { ...day, items: w.items, note: w.note });
    }
    applied.push('2026-12-28-update');
  }

  // 0.12: optional tendon progression 28.12 → 10.01 (biceps side), physio approval, not counted.
  if (!done.includes('2026-12-28-tendon') && done.concat(applied).includes('2026-12-21-phase2')) {
    const exs = new Set((await getAll('exercises')).map((e) => e.id));
    for (const e of P2.EXERCISES) if (!exs.has(e.id)) await put('exercises', { ...e, increment: null });
    const have = new Set((await getAll('templates')).map((x) => x.id));
    for (const tp of P2.TEMPLATES) if (/^p2d-tendon/.test(tp.id) && !have.has(tp.id)) await put('templates', structuredClone(tp));
    for (const day of await getAll('plan')) {
      if (day.editedAt) continue;
      const next = P2.withTendon(day);
      if (next) await put('plan', next);
    }
    applied.push('2026-12-28-tendon');
  }

  if (applied.length) await setKV('meta', { ...((await getKV('meta')) || {}), migrations: [...done, ...applied] });
  return applied;
}
