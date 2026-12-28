// Pure: the "Copy summary" Markdown for a week or a month, compared with the
// previous period. Pastes cleanly into a chat.
import { fromISODate, toISODate, addDays, startOfWeek, isoWeek } from './date.js';
import { HABITS, GRADES } from './model.js';
import { formatLast, lastSetsFor, formatLoad } from './workout.js';
import { countPlanned } from './plan.js';
import { weekTargets } from './week.js';
import { isResistance, sessionTotal, sessionMax, formatRoutes } from './climb.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nf = new Intl.NumberFormat('en-GB');

/** { start, end, prevStart, prevEnd, kind } as ISO dates. */
export function periodRange(period, todayISO) {
  const today = fromISODate(todayISO);
  if (period === 'thisMonth') {
    const s = new Date(today.getFullYear(), today.getMonth(), 1);
    const e = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const ps = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const pe = new Date(today.getFullYear(), today.getMonth(), 0);
    return { kind: 'month', start: toISODate(s), end: toISODate(e), prevStart: toISODate(ps), prevEnd: toISODate(pe) };
  }
  let mon = startOfWeek(today);
  if (period === 'lastWeek') mon = addDays(mon, -7);
  return {
    kind: 'week',
    start: toISODate(mon), end: toISODate(addDays(mon, 6)),
    prevStart: toISODate(addDays(mon, -7)), prevEnd: toISODate(addDays(mon, -1)),
  };
}

export function formatHours(ms) {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

function title(r) {
  const s = fromISODate(r.start), e = fromISODate(r.end);
  if (r.kind === 'month') return `## ${MONTHS_LONG[s.getMonth()]} ${s.getFullYear()}`;
  const left = s.getMonth() === e.getMonth() ? `${s.getDate()}` : `${s.getDate()} ${MONTHS[s.getMonth()]}`;
  return `## Week ${isoWeek(s)} — ${left} to ${e.getDate()} ${MONTHS[e.getMonth()]} ${e.getFullYear()}`;
}

function stats(data, from, to) {
  const inR = (d) => d >= from && d <= to;
  const gym = (data.strength || []).filter((s) => s.endedAt && !s.noCount && inR(s.date));
  const rehab = (data.strength || []).filter((s) => s.endedAt && s.noCount && inR(s.date));
  const climbs = (data.climbs || []).filter((c) => inR(c.date) && !c.draft);
  const swims = (data.swims || []).filter((s) => inR(s.date));
  const weights = (data.weights || []).filter((w) => inR(w.date));
  const best = climbs.map((c) => c.grade).filter(Boolean).sort((a, b) => GRADES.indexOf(b) - GRADES.indexOf(a))[0] || null;
  return {
    gym, climbs, swims, rehab,
    gymMs: gym.reduce((n, s) => n + (s.endedAt - s.startedAt), 0),
    bestGrade: best,
    swimMin: swims.reduce((n, s) => n + (s.durationMin || 0), 0),
    swimM: swims.reduce((n, s) => n + (s.distanceM || 0), 0),
    weightAvg: weights.length ? Math.round((weights.reduce((n, w) => n + w.kg, 0) / weights.length) * 10) / 10 : null,
  };
}

function targetsFor(data, r, settings, climbCount) {
  const planDays = (data.plan || []).filter((d) => d.date >= r.start && d.date <= r.end);
  if (planDays.length) return countPlanned(planDays);
  return r.kind === 'week' ? weekTargets(climbCount, settings.weeklyTargets) : null;
}

/**
 * @param data   { strength, climbs, swims, habits, weights, plan }
 * @param opts   { period, todayISO, settings, exMap: Map, habitLabels: {key: label}, consistency: {pct, since} }
 */
export function buildSummary(data, { period, todayISO, settings, exMap, habitLabels, consistency }) {
  const r = periodRange(period, todayISO);
  const cur = stats(data, r.start, r.end);
  const prev = stats(data, r.prevStart, r.prevEnd);
  const tg = targetsFor(data, r, settings, cur.climbs.length);
  const of = (n, k) => (tg ? `${n}/${tg[k]}` : `${n}`);
  const lines = [title(r)];

  // Plan week(s)
  const inPeriod = (data.plan || []).filter((d) => d.date >= r.start && d.date <= r.end).sort((a, b) => (a.date < b.date ? -1 : 1));
  const parts = [];
  const weeksInPlan = [...new Set(inPeriod.filter((d) => d.week && !d.label).map((d) => d.week))].sort((a, b) => a - b);
  if (weeksInPlan.length === 1) parts.push(`Phase 1 · week ${weeksInPlan[0]}/8`);
  else if (weeksInPlan.length > 1) parts.push(`Phase 1 · weeks ${weeksInPlan[0]}–${weeksInPlan.at(-1)}/8`);
  for (const l of new Set(inPeriod.filter((d) => d.label).map((d) => d.label))) parts.push(l);
  if (parts.length) lines.push(`Plan: ${parts.join(' → ')}`);

  // Gym
  const plural = (n, k) => (n === 1 && !(tg && tg[k] > 1) ? '' : 's');
  const gymLine = [`Gym: ${of(cur.gym.length, 'gym')} session${plural(cur.gym.length, 'gym')}`];
  if (cur.gym.length) gymLine.push(` — ${formatHours(cur.gymMs)} total`);
  gymLine.push(` (prev ${prev.gym.length}${prev.gym.length ? ` · ${formatHours(prev.gymMs)}` : ''})`);
  lines.push(gymLine.join(''));

  // Exercise progression: last sets in the period vs last sets before it
  const seen = [];
  for (const s of [...cur.gym].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const b of s.exercises) if (!seen.includes(b.exerciseId) && b.sets.some((x) => x.completed)) seen.push(b.exerciseId);
  }
  const before = (data.strength || []).filter((s) => s.date < r.start);
  for (const id of seen) {
    const ex = exMap.get(id) || { name: id, equipment: 'machine' };
    const bw = ex.equipment === 'bodyweight';
    const now = formatLast(lastSetsFor(cur.gym, id), bw);
    const was = formatLast(lastSetsFor(before, id), bw);
    lines.push(`  - ${ex.name}: ${was ? `${was} → ${now}` : `${now} (new)`}`);
  }

  if (cur.rehab.length) lines.push(`Tendon (optional): ${cur.rehab.length} session${cur.rehab.length === 1 ? '' : 's'}`);

  // Climbing & swim
  const climbBits = [`Climbing: ${of(cur.climbs.length, 'climbing')} session${plural(cur.climbs.length, 'climbing')}`];
  if (cur.bestGrade) climbBits.push(` — best grade sent ${cur.bestGrade}`);
  climbBits.push(` (prev ${prev.climbs.length}${prev.bestGrade ? ` · ${prev.bestGrade}` : ''})`);
  lines.push(climbBits.join(''));
  // Résistance courte: total per session (routes climbed out of 9), grades
  const res = cur.climbs.filter(isResistance).sort((a, b) => (a.date < b.date ? -1 : 1));
  const resPrev = prev.climbs.filter(isResistance);
  for (const c of res) {
    const g = c.routes.map((r) => r.grade);
    lines.push(`  - Résistance courte ${fromISODate(c.date).getDate()} ${MONTHS[fromISODate(c.date).getMonth()]}: ${formatRoutes(sessionTotal(c))}/${sessionMax(c)} routes (${g.join(', ')})${c.elbowPain != null ? ` · elbow ${c.elbowPain}/10` : ''}${c.elbowPainNext != null ? `, next morning ${c.elbowPainNext}/10` : ''}`);
  }
  if (res.length && resPrev.length) {
    const avg = (l) => l.reduce((n, c) => n + sessionTotal(c), 0) / l.length;
    lines.push(`  - Résistance avg ${formatRoutes(avg(res))} vs prev ${formatRoutes(avg(resPrev))}`);
  }

  const swimBits = [`Swim: ${of(cur.swims.length, 'swim')}`];
  if (cur.swims.length) swimBits.push(` — ${cur.swimMin} min${cur.swimM ? ` · ${nf.format(cur.swimM)} m` : ''}`);
  swimBits.push(` (prev ${prev.swims.length})`);
  lines.push(swimBits.join(''));

  // Weight
  if (cur.weightAvg != null) {
    const d = prev.weightAvg != null ? Math.round((cur.weightAvg - prev.weightAvg) * 10) / 10 : null;
    const delta = d == null ? '' : ` (${d > 0 ? '+' : d < 0 ? '−' : '±'}${formatLoad(Math.abs(d))} vs prev)`;
    lines.push(`Weight: avg ${formatLoad(cur.weightAvg)} kg${delta} · goal ${formatLoad(settings.weightGoal.start)} → ${formatLoad(settings.weightGoal.target)} kg`);
  }

  // Consistency (overall)
  if (consistency?.pct != null) {
    const since = fromISODate(consistency.since);
    lines.push(`Consistency: ${Math.round(consistency.pct * 100)}% since ${since.getDate()} ${MONTHS[since.getMonth()]}`);
  }

  // Habits: days elapsed in the period (up to today)
  const last = r.end < todayISO ? r.end : todayISO;
  const days = Math.max(0, Math.round((fromISODate(last) - fromISODate(r.start)) / 86400000) + 1);
  if (days > 0) {
    const hs = (data.habits || []).filter((h) => h.date >= r.start && h.date <= last);
    lines.push(HABITS.map((k) => `${habitLabels[k]} ${hs.filter((h) => h[k]).length}/${days}`).join(' · '));
  }
  return lines.join('\n');
}
