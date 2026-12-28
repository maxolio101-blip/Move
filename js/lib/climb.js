// Pure: "Résistance courte" climbing sessions.
//
// Stored in the `climbs` store next to quick logs:
// {
//   id, date, kind: 'resistance', draft: true|false,
//   startedAt, endedAt, restEndsAt, restTotal,
//   routes: [{ grade: '6a+', climbs: [100, 50, 20] }],   // % of the route, step 10; null = not done yet
//   elbowPain: 0–10 | null,           // end of session
//   elbowPainNext: 0–10 | null,       // next morning
//   physio: true when the plan asked for the physio's approval
//   grade: best grade with a 100 % climb (for the "best grade sent" summaries)
// }
import { GRADES } from './model.js';

export const PCTS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
export const CLIMBS_PER_ROUTE = 3;
export const REST_BETWEEN_ROUTES = 600;     // 10 min
export const ELBOW_STOP_ABOVE = 2;

export const isResistance = (c) => c?.kind === 'resistance';
/** Quick logs and finished resistance sessions (drafts are still in progress). */
export const doneClimbs = (list) => (list || []).filter((c) => !c.draft);

export function newResistance({ id, date, routes = 3, now, lastGrades = [] }) {
  return {
    id, date, kind: 'resistance', draft: true,
    startedAt: now, endedAt: null, restEndsAt: null, restTotal: 0,
    routes: Array.from({ length: routes }, (_, i) => ({ grade: lastGrades[i] || lastGrades[0] || '6a+', climbs: Array(CLIMBS_PER_ROUTE).fill(null) })),
    elbowPain: null,
    grade: null,
  };
}

/** Route total in routes: 100 + 50 + 20 → 1.7 */
export const routeTotal = (r) => r.climbs.reduce((n, p) => n + (p || 0), 0) / 100;
export const sessionTotal = (s) => Math.round(s.routes.reduce((n, r) => n + routeTotal(r), 0) * 10) / 10;
export const sessionMax = (s) => s.routes.length * CLIMBS_PER_ROUTE;
export const routeComplete = (r) => r.climbs.every((p) => p != null);
export const formatRoutes = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '');

/** Hardest grade with at least one climb at 100 %. */
export function bestSent(s) {
  return s.routes.filter((r) => r.grade && r.climbs.some((p) => p === 100))
    .map((r) => r.grade).sort((a, b) => GRADES.indexOf(b) - GRADES.indexOf(a))[0] || null;
}

/** Index of the first route still missing a climb (for resuming), or the last route. */
export function firstOpenRoute(s) {
  const i = s.routes.findIndex((r) => !routeComplete(r));
  return i < 0 ? s.routes.length - 1 : i;
}

/** Grades of the most recent finished resistance session, route by route. */
export function lastGrades(climbs) {
  const last = doneClimbs(climbs).filter(isResistance).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.startedAt - a.startedAt))[0];
  return last ? last.routes.map((r) => r.grade) : [];
}

/** Finished resistance sessions, oldest first: { date, total, max, grades }. */
export function resistanceSeries(climbs) {
  return doneClimbs(climbs).filter(isResistance)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.startedAt - b.startedAt))
    .map((s) => ({ id: s.id, date: s.date, total: sessionTotal(s), max: sessionMax(s), grades: s.routes.map((r) => r.grade), elbowPain: s.elbowPain, elbowPainNext: s.elbowPainNext ?? null }));
}

/** Every route climbed at `grade`, oldest first: { date, total (0–3), climbs }. */
export function routesAtGrade(climbs, grade) {
  return doneClimbs(climbs).filter(isResistance)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.startedAt - b.startedAt))
    .flatMap((s) => s.routes.filter((r) => r.grade === grade).map((r) => ({ date: s.date, total: routeTotal(r), climbs: r.climbs })));
}

/** Grades that appear in finished resistance sessions, easiest first. */
export function gradesUsed(climbs) {
  const set = new Set(doneClimbs(climbs).filter(isResistance).flatMap((s) => s.routes.map((r) => r.grade)).filter(Boolean));
  return GRADES.filter((g) => set.has(g));
}

/**
 * The finished resistance session awaiting its next-morning elbow score:
 * done yesterday (or the day before, if a day was skipped), not scored yet.
 */
export function pendingMorningPain(climbs, todayISO) {
  const [y, m, d] = todayISO.split('-').map(Number);
  const back = (n) => { const x = new Date(y, m - 1, d - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const window = [back(1), back(2)];
  return doneClimbs(climbs).filter((c) => isResistance(c) && c.elbowPainNext == null && window.includes(c.date))
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
}
