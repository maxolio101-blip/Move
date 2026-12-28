// Run: node tests/lib.test.mjs   (Node 22+, no npm needed)
import assert from 'node:assert/strict';
import { toISODate, fromISODate, startOfWeek, weekDates, isoWeek, formatDay, formatNumeric, formatDuration } from '../js/lib/date.js';
import { withDefaults, incrementFor, DEFAULT_SETTINGS } from '../js/lib/model.js';

const d = new Date(2026, 10, 2, 23, 30);          // Mon 2 Nov 2026, late evening
assert.equal(toISODate(d), '2026-11-02');
assert.equal(fromISODate('2026-02-30'), null);
assert.equal(toISODate(fromISODate('2026-11-08')), '2026-11-08');
assert.equal(toISODate(startOfWeek(new Date(2026, 10, 8))), '2026-11-02');   // Sunday → Monday
assert.deepEqual(weekDates(new Date(2026, 10, 4)), ['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-07','2026-11-08']);
assert.equal(isoWeek(new Date(2026, 10, 2)), 45);
assert.equal(isoWeek(new Date(2027, 0, 1)), 53);     // 1 Jan 2027 belongs to W53 of 2026
assert.equal(formatDay(d), 'Mon 2 Nov 2026');
assert.equal(formatNumeric(d), '02.11.2026');
assert.equal(formatDuration(65_000), '1:05');
assert.equal(formatDuration(7_505_000), '2:05:05');

const s = withDefaults({ weightGoal: { target: 80 }, increments: { dumbbell: 1 } });
assert.deepEqual(s.weightGoal, { start: 75.5, target: 80 });
assert.equal(s.restTimerSec, 90);
assert.equal(s.increments.dumbbell, 1);
assert.equal(s.increments.barbell, 2.5);
assert.equal(incrementFor({ equipment: 'machine' }, null), 5);
assert.equal(incrementFor({ equipment: 'dumbbell', increment: 1.25 }, null), 1.25);
assert.equal(DEFAULT_SETTINGS.weeklyTargets.gym, 4);
console.log('All lib tests passed');

// ---- Phase 2: week ------------------------------------------------------
import { weekTargets, summarizeWeek } from '../js/lib/week.js';

const wt = DEFAULT_SETTINGS.weeklyTargets;
assert.deepEqual(weekTargets(0, wt), { gym: 4, climbing: 1, swim: 1 });
assert.deepEqual(weekTargets(1, wt), { gym: 4, climbing: 1, swim: 1 });
assert.deepEqual(weekTargets(2, wt), { gym: 3, climbing: 2, swim: 1 });

const dates = weekDates(new Date(2026, 10, 4));
const sum = summarizeWeek(dates, {
  strength: [{ date: '2026-11-02', endedAt: 1 }, { date: '2026-11-03', endedAt: null }],   // unfinished ignored
  climbs: [{ date: '2026-11-03' }, { date: '2026-11-04' }],
  swims: [],
  habits: [{ date: '2026-11-02', yogaAM: true, creatine: true }],
}, withDefaults(null), '2026-11-04');
assert.deepEqual(sum.done, { gym: 1, climbing: 2, swim: 0 });
assert.equal(sum.targets.gym, 3);
assert.equal(sum.days[0].habitsDone, 2);
assert.equal(sum.days[5].isFuture, true);
console.log('Phase 2 tests passed');

// ---- Phase 3: workout ---------------------------------------------------
import * as W from '../js/lib/workout.js';
import { SEED_TEMPLATES } from '../js/lib/model.js';

assert.equal(W.parseLoad('17,5'), 17.5);
assert.equal(W.parseLoad(' 20 '), 20);
assert.equal(W.parseLoad('-2'), null);
assert.equal(W.parseLoad('abc'), null);
assert.equal(W.parseReps('12'), 12);
assert.equal(W.parseReps('1.5'), null);
assert.equal(W.stepLoad(17.5, 2, 1), 19.5);
assert.equal(W.stepLoad(1, 2.5, -1), 0);
assert.equal(W.stepLoad(10, 1.25, 1), 11.25);
assert.equal(W.stepReps(0, -1), 0);
assert.equal(W.formatLoad(17.5), '17.5');
assert.equal(W.formatLoad(20), '20');

const upper = SEED_TEMPLATES[0];
const s1 = W.buildSession({ id: 's1', template: upper, sessions: [], now: 1000, date: '2026-11-02' });
assert.equal(s1.exercises.length, 6);
assert.deepEqual(s1.exercises[1].sets[0], { reps: 12, load: 17.5, completed: false });
assert.equal(s1.exercises[0].sets.length, 3);

// finish s1 with progress on the press, partial fly
s1.exercises[1].sets = [{ reps: 12, load: 17.5, completed: true }, { reps: 10, load: 20, completed: true }, { reps: 8, load: 20, completed: false }];
s1.exercises[3].sets = [{ reps: 13, load: 48, completed: true }, { reps: 16, load: 48, completed: true }, { reps: 16, load: 48, completed: true }];
s1.endedAt = 2000;

// next session pre-fills from the last completed sets, set by set
const s2 = W.buildSession({ id: 's2', template: upper, sessions: [s1], now: 3000, date: '2026-11-05' });
assert.deepEqual(s2.exercises[1].sets.map((s) => [s.reps, s.load]), [[12, 17.5], [10, 20], [10, 20]]);
assert.deepEqual(s2.exercises[3].sets.map((s) => s.reps), [13, 16, 16]);
assert.deepEqual(s2.exercises[0].sets[0], { reps: 5, load: 0, completed: false });   // no history → template

// an unfinished session never feeds the pre-fill
const draft = { ...s1, id: 'd', endedAt: null, startedAt: 9999 };
assert.equal(W.lastSetsFor([s1, draft], 'machine-fly').length, 3);

// swap + undo
const swapped = W.swapBlock(s2.exercises[4], 'barbell-curl', [s1]);
assert.equal(swapped.exerciseId, 'barbell-curl');
assert.equal(swapped.substitutedFrom, 'db-curl');
assert.equal(swapped.sets.length, 3);
assert.equal(swapped.sets[0].load, 0);
const back = W.swapBlock(swapped, 'db-curl', [s1]);
assert.equal(back.exerciseId, 'db-curl');
assert.equal(back.substitutedFrom, null);

// add / remove sets
assert.equal(W.addSet(s2.exercises[0]).sets.length, 4);
assert.equal(W.removeSet({ sets: [{ reps: 1, load: 0 }] }).sets.length, 1);

// rest + stats + increases
assert.equal(W.restRemaining(10_000, 9_001), 1);
assert.equal(W.restRemaining(null, 5), null);
s2.exercises[1].sets[0] = { reps: 10, load: 22, completed: true };
s2.endedAt = 3000 + 47 * 60_000;
assert.deepEqual(W.sessionStats(s2), { durationMs: 47 * 60_000, completedSets: 1, totalSets: 18 });
assert.deepEqual(W.loadIncreases(s2, [s1, s2]), [{ exerciseId: 'semi-incline-db-press', from: 20, to: 22 }]);
assert.equal(W.firstOpenBlock(s2), 0);
assert.equal(W.flattenSets(s2).length, 18);
assert.deepEqual(W.moveItem([1, 2, 3], 2, 0), [3, 1, 2]);
assert.equal(W.slugify('Goblet Squat (KB)'), 'goblet-squat-kb');
console.log('Phase 3 tests passed');

// ---- 0.4: scores, propagation, last line, habits ------------------------
import { consistency, currentWeight, goalProgress } from '../js/lib/scores.js';
import { HABITS, GRADES } from '../js/lib/model.js';

assert.deepEqual(HABITS, ['yogaAM', 'meditationAM', 'creatine', 'whey', 'collagen', 'dogWalk']);
assert.equal(GRADES[0], '4'); assert.equal(GRADES.at(-1), '8c'); assert.ok(GRADES.includes('6b+'));

// consistency: started Mon 2 Nov, today Wed 4 Nov → expected = 6 × 3/7
const T4 = withDefaults(null).weeklyTargets;
assert.deepEqual(consistency({}, T4, '2026-11-04'), { pct: null, since: null, done: 0, expected: 0 });
let c4 = consistency({ strength: [{ date: '2026-11-02', endedAt: 1 }, { date: '2026-11-03', endedAt: null }] }, T4, '2026-11-04');
assert.equal(c4.since, '2026-11-02'); assert.equal(c4.done, 1);
assert.ok(Math.abs(c4.expected - 18 / 7) < 1e-9);
assert.ok(Math.abs(c4.pct - 7 / 18) < 1e-9);
// full week 1 perfect (4 gym, 1 climb, 1 swim), Monday of week 2 nothing → still high, capped ≤ 100 %
const wk1 = { strength: ['02', '03', '05', '06', '07'].map((d) => ({ date: `2026-11-${d}`, endedAt: 1 })), climbs: [{ date: '2026-11-04' }], swims: [{ date: '2026-11-07' }] };
const c9 = consistency(wk1, T4, '2026-11-09');
assert.equal(c9.done, 6);                       // 5th gym session capped at the target of 4
assert.ok(Math.abs(c9.expected - (6 + 6 / 7)) < 1e-9);
assert.ok(c9.pct > 0.87 && c9.pct <= 1);
// 2 climbs → gym target 3
const c2 = consistency({ strength: ['02', '03', '05'].map((d) => ({ date: `2026-11-${d}`, endedAt: 1 })), climbs: [{ date: '2026-11-04' }, { date: '2026-11-06' }], swims: [{ date: '2026-11-07' }] }, T4, '2026-11-08');
assert.equal(c2.pct, 1);

// weight
const ws = [{ date: '2026-10-20', kg: 74 }, { date: '2026-11-01', kg: 75.4 }, { date: '2026-11-03', kg: 75.5 }, { date: '2026-11-05', kg: 76.2 }];
assert.deepEqual(currentWeight(ws, '2026-11-05').kg, 75.7);
assert.equal(currentWeight(ws, '2026-11-05').count, 3);
assert.equal(currentWeight(ws, '2026-10-25').kg, 74);           // nothing in 7 days → latest
assert.equal(currentWeight([], '2026-11-05'), null);
const G = { start: 75.5, target: 79 };
assert.equal(goalProgress(75.5, G), 0);
assert.ok(Math.abs(goalProgress(77.25, G) - 0.5) < 1e-9);
assert.equal(goalProgress(80, G), 1);
assert.equal(goalProgress(74, G), 0);
assert.equal(goalProgress(null, G), null);

// propagation: editing set 1 updates later uncompleted sets only
const blk = { sets: [{ reps: 12, load: 20, completed: false }, { reps: 12, load: 17.5, completed: true }, { reps: 10, load: 17.5, completed: false }] };
const pb = W.propagate(blk, 0, 'load', 20);
assert.deepEqual(pb.sets.map((s) => s.load), [20, 17.5, 20]);
assert.deepEqual(W.propagate(blk, 2, 'reps', 8).sets.map((s) => s.reps), [12, 12, 10]);   // last set: nothing after it
assert.equal(W.removeBlock({ exercises: [1, 2, 3] }, 1).exercises.join(), '1,3');

// "Last:" text
assert.equal(W.formatLast([{ reps: 12, load: 17.5 }, { reps: 12, load: 17.5 }, { reps: 12, load: 17.5 }]), '3×12 · 17.5 kg');
assert.equal(W.formatLast([{ reps: 13, load: 48 }, { reps: 16, load: 48 }, { reps: 16, load: 48 }]), '13/16/16 · 48 kg');
assert.equal(W.formatLast([{ reps: 12, load: 17.5 }, { reps: 10, load: 20 }]), '12×17.5 · 10×20 kg');
assert.equal(W.formatLast([{ reps: 5, load: 0 }, { reps: 5, load: 0 }], true), '2×5 · BW');
assert.equal(W.formatLast([]), null);
console.log('0.4 tests passed');

// ---- 0.5: plan ------------------------------------------------------------
import { planDays, TEMPLATES, EXERCISES } from '../js/data/phase1.js';
import { countPlanned, remainingPlanned, plannedTemplateId } from '../js/lib/plan.js';

const pd = planDays();
assert.equal(pd.length, 56);
assert.equal(pd[0].date, '2026-11-02'); assert.equal(pd.at(-1).date, '2026-12-27');
assert.deepEqual(pd.slice(0, 7).map((d) => d.items.map((i) => i.templateId || i.kind).join() || 'rest'),
  ['rest', 'p1-lower-a', 'climb', 'rest', 'p1-full-body', 'swim', 'rest']);
assert.deepEqual(pd.slice(7, 14).map((d) => d.items.map((i) => i.templateId || i.kind).join() || 'rest'),
  ['p1-upper-a', 'p1-lower-a', 'climb', 'p1-upper-b', 'p1-lower-b', 'swim', 'rest']);
assert.deepEqual(countPlanned(pd.slice(0, 7)), { gym: 2, climbing: 1, swim: 1 });
assert.deepEqual(countPlanned(pd.slice(7, 14)), { gym: 4, climbing: 1, swim: 1 });
const exIds = new Set(EXERCISES.map((e) => e.id));
for (const tp of TEMPLATES) for (const e of tp.exercises) assert.ok(exIds.has(e.exerciseId), e.exerciseId);
assert.equal(TEMPLATES.find((x) => x.id === 'p1-full-body').exercises.reduce((n, e) => n + e.sets, 0), 14);

assert.deepEqual(remainingPlanned([{ kind: 'strength', templateId: 'x' }], { gym: 1 }), []);
assert.equal(remainingPlanned([{ kind: 'climb' }], { gym: 1 }).length, 1);
assert.equal(plannedTemplateId(pd[1]), 'p1-lower-a');

// week targets from the plan: week 1 = 2 gym in Move
const wk1Sum = summarizeWeek(pd.slice(0, 7).map((d) => d.date), {}, withDefaults(null), '2026-11-03', pd);
assert.deepEqual(wk1Sum.targets, { gym: 2, climbing: 1, swim: 1 });
assert.equal(wk1Sum.fromPlan, true);

// consistency with plan: first session Tue 3 (Lower A day) → 100 %; skipping Thursday (rest) isn't a miss
const P = (list) => list.map(([d]) => ({ date: d, endedAt: 1 }));
let cp = consistency({ strength: P([['2026-11-03']]) }, T4, '2026-11-03', pd);
assert.equal(cp.pct, 1);
cp = consistency({ strength: P([['2026-11-03']]), climbs: [{ date: '2026-11-04' }] }, T4, '2026-11-06', pd);
assert.equal(cp.expected, 2);              // Tue gym + Wed climb due; Thu rest; Fri not done yet
assert.equal(cp.pct, 1);
cp = consistency({ strength: P([['2026-11-03']]), climbs: [{ date: '2026-11-04' }] }, T4, '2026-11-07', pd);
assert.equal(cp.expected, 3);              // Friday full body now missed
assert.ok(Math.abs(cp.pct - 2 / 3) < 1e-9);
const fb = TEMPLATES.find((x) => x.id === 'p1-full-body');
const sFB = W.buildSession({ id: 'f', template: fb, sessions: [], now: 1, date: '2026-11-06' });
assert.deepEqual(sFB.exercises[0].target, { sets: 3, reps: 10, repsMax: 12, restSec: 120 });
assert.equal(W.formatTarget(sFB.exercises[0].target), '3 × 10–12 · 2 min');
assert.equal(W.formatTarget({ sets: 2, reps: 12, repsMax: 15, restSec: 90 }), '2 × 12–15 · 90 s');
console.log('0.5 tests passed');

// ---- 0.6: summary & backup -------------------------------------------------
import { buildSummary, periodRange, formatHours } from '../js/lib/summary.js';
import { validateBackup, buildBackup, backupFilename, backupAgeDays } from '../js/lib/backup.js';

assert.deepEqual(periodRange('thisWeek', '2026-12-10'), { kind: 'week', start: '2026-12-07', end: '2026-12-13', prevStart: '2026-11-30', prevEnd: '2026-12-06' });
assert.equal(periodRange('lastWeek', '2026-12-10').start, '2026-11-30');
assert.deepEqual(periodRange('thisMonth', '2026-12-10'), { kind: 'month', start: '2026-12-01', end: '2026-12-31', prevStart: '2026-11-01', prevEnd: '2026-11-30' });
assert.equal(formatHours(125 * 60000), '2h05'); assert.equal(formatHours(44 * 60000), '44 min');

const exMapS = new Map(EXERCISES.map((e) => [e.id, e]));
const mk = (id, date, start, mins, blocks) => ({ id, date, startedAt: start, endedAt: start + mins * 60000, templateName: 'x',
  exercises: blocks.map(([exerciseId, sets]) => ({ exerciseId, sets: sets.map(([reps, load]) => ({ reps, load, completed: true })) })) });
const dataS = {
  strength: [
    mk('a', '2026-12-01', Date.UTC(2026, 11, 1), 40, [['semi-incline-db-press', [[10, 17.5], [10, 17.5], [10, 17.5]]]]),
    mk('b', '2026-12-07', Date.UTC(2026, 11, 7), 45, [['semi-incline-db-press', [[8, 20], [8, 20], [8, 20]]], ['tractions-prise-neutre', [[6, 0], [6, 0]]]]),
    mk('c', '2026-12-08', Date.UTC(2026, 11, 8), 40, [['hack-squat', [[10, 60], [9, 60]]]]),
  ],
  climbs: [{ date: '2026-12-09', grade: '6b+', durationMin: 90 }, { date: '2026-12-02', grade: '6b' }],
  swims: [],
  habits: [{ date: '2026-12-07', yogaAM: true, creatine: true }, { date: '2026-12-08', creatine: true }],
  weights: [{ date: '2026-12-01', kg: 75.8 }, { date: '2026-12-08', kg: 76.1 }],
  plan: pd,
};
const md = buildSummary(dataS, {
  period: 'thisWeek', todayISO: '2026-12-10', settings: withDefaults(null), exMap: exMapS,
  habitLabels: { yogaAM: 'Yoga', meditationAM: 'Meditation', creatine: 'Creatine', whey: 'Whey', collagen: 'Collagen', dogWalk: 'Dog walk' },
  consistency: { pct: 0.92, since: '2026-11-03' },
});
const L = md.split('\n');
assert.equal(L[0], '## Week 50 — 7 to 13 Dec 2026');
assert.equal(L[1], 'Plan: Phase 1 · week 6/8');
assert.equal(L[2], 'Gym: 2/4 sessions — 1h25 total (prev 1 · 40 min)');
assert.equal(L[3], '  - Développé semi-incliné haltères: 3×10 · 17.5 kg → 3×8 · 20 kg');
assert.equal(L[4], '  - Tractions prise neutre (assistées si besoin): 2×6 · BW (new)');
assert.equal(L[5], '  - Hack squat: 10/9 · 60 kg (new)');
assert.equal(L[6], 'Climbing: 1/1 session — best grade sent 6b+ (prev 1 · 6b)');
assert.equal(L[7], 'Swim: 0/1 (prev 0)');
assert.equal(L[8], 'Weight: avg 76.1 kg (+0.3 vs prev) · goal 75.5 → 79 kg');
assert.equal(L[9], 'Consistency: 92% since 3 Nov');
assert.equal(L[10], 'Yoga 1/4 · Meditation 0/4 · Creatine 2/4 · Whey 0/4 · Collagen 0/4 · Dog walk 0/4');
const mdM = buildSummary(dataS, { period: 'thisMonth', todayISO: '2026-12-10', settings: withDefaults(null), exMap: exMapS, habitLabels: {}, consistency: null });
assert.equal(mdM.split('\n')[0], '## December 2026');
assert.equal(mdM.split('\n')[1], 'Plan: Phase 1 · weeks 5–8/8');

// backup
const bk = buildBackup({ kv: [{ key: 'settings', value: { a: 1 } }], strength: dataS.strength, plan: pd }, { schemaVersion: 3, appVersion: '0.6.0', now: new Date('2026-12-10T15:00:00Z') });
const vb = validateBackup(JSON.stringify(bk), 3);
assert.equal(vb.ok, true); assert.equal(vb.counts.strength, 3); assert.equal(vb.counts.plan, 56);
assert.deepEqual(vb.backup, bk);                                   // JSON round trip is lossless
assert.equal(validateBackup('{oops', 3).error, 'backup.errJson');
assert.equal(validateBackup('{"app":"other","stores":{}}', 3).error, 'backup.errNotMove');
assert.equal(validateBackup(JSON.stringify({ ...bk, schemaVersion: 9 }), 3).error, 'backup.errNewer');
assert.equal(validateBackup(JSON.stringify({ ...bk, stores: { evil: [] } }), 3).error, 'backup.errNotMove');
assert.equal(backupFilename(new Date(2026, 11, 10)), 'move-backup-2026-12-10.json');
assert.equal(backupAgeDays(null, Date.UTC(2026, 11, 1), Date.UTC(2026, 11, 10)), 9);
assert.equal(backupAgeDays(Date.UTC(2026, 11, 9), 0, Date.UTC(2026, 11, 10)), 1);
console.log('0.6 tests passed');

// ---- 0.7: increase next time, hammer curl, Thu/Fri swap -------------------
import { swapThuFri, replaceInTemplate } from '../js/lib/plan.js';

// increase flag → next session +1 increment, bottom of the rep range
const press = { exerciseId: 'semi-incline-db-press', sets: 3, reps: 8, repsMax: 10, restSec: 120, load: 0 };
const prevS = { id: 'p', date: '2026-12-07', startedAt: 1, endedAt: 2, exercises: [{ exerciseId: 'semi-incline-db-press', increaseNext: true,
  sets: [{ reps: 10, load: 17.5, completed: true }, { reps: 10, load: 17.5, completed: true }, { reps: 9, load: 17.5, completed: true }] }] };
const nx = W.buildSession({ id: 'n', template: { id: 't', name: 'T', exercises: [press] }, sessions: [prevS], now: 3, date: '2026-12-10', incrementOf: () => 2 });
assert.deepEqual(nx.exercises[0].sets.map((x) => [x.reps, x.load]), [[8, 19.5], [8, 19.5], [8, 19.5]]);
assert.deepEqual(nx.exercises[0].bumped, { from: 17.5, to: 19.5 });
assert.equal(nx.exercises[0].increaseNext, false);
// without the flag: same as before
const nx2 = W.buildSession({ id: 'n', template: { id: 't', name: 'T', exercises: [press] }, sessions: [{ ...prevS, exercises: [{ ...prevS.exercises[0], increaseNext: false }] }], now: 3, date: '2026-12-10', incrementOf: () => 2 });
assert.deepEqual(nx2.exercises[0].sets.map((x) => [x.reps, x.load]), [[10, 17.5], [10, 17.5], [9, 17.5]]);
assert.equal(nx2.exercises[0].bumped, null);
// old sessions (no flag field) still work
assert.equal(W.lastBlockFor([prevS], 'semi-incline-db-press').increaseNext, true);
assert.equal(W.lastBlockFor([], 'x'), null);

// hammer curl replaces curl barre in Upper B, keeps sets/reps/rest
const oldUB = { id: 'p1-upper-b', exercises: [{ exerciseId: 'developpe-couche-halteres', sets: 3 }, { exerciseId: 'curl-barre', sets: 2, reps: 8, repsMax: 12, restSec: 90, load: 0 }] };
const newUB = replaceInTemplate(oldUB, 'curl-barre', 'curl-marteau-halteres');
assert.deepEqual(newUB.exercises[1], { exerciseId: 'curl-marteau-halteres', sets: 2, reps: 8, repsMax: 12, restSec: 90, load: 0 });
assert.equal(replaceInTemplate(newUB, 'curl-barre', 'curl-marteau-halteres'), null);       // idempotent
assert.ok(TEMPLATES.find((x) => x.id === 'p1-upper-b').exercises.some((e) => e.exerciseId === 'curl-marteau-halteres'));

// Thu/Fri swap on an OLD plan (before 0.7): from today, skipping edited days and a Thursday already trained
const oldPlan = pd.map((d) => {
  const [y, m, dd] = d.date.split('-').map(Number); const wd = new Date(y, m - 1, dd).getDay();
  if (d.week > 1 && wd === 4) return { ...d, items: [{ kind: 'strength', templateId: 'p1-upper-b' }] };
  if (d.week > 1 && wd === 5) return { ...d, items: [{ kind: 'strength', templateId: 'p1-lower-b' }] };
  return d;
});
let sw = swapThuFri(oldPlan, '2026-12-10');
assert.deepEqual(sw.map((d) => `${d.date}:${d.items[0].templateId}`),
  ['2026-12-10:p1-lower-b', '2026-12-11:p1-upper-b', '2026-12-17:p1-lower-b', '2026-12-18:p1-upper-b', '2026-12-24:p1-lower-b', '2026-12-25:p1-upper-b']);
sw = swapThuFri(oldPlan, '2026-12-10', ['2026-12-10']);           // Upper B already done today → this week untouched
assert.equal(sw[0].date, '2026-12-17');
const edited = oldPlan.map((d) => (d.date === '2026-12-24' ? { ...d, editedAt: 1 } : d));
assert.equal(swapThuFri(edited, '2026-12-10').length, 4);            // user-edited week left alone
assert.equal(swapThuFri(pd, '2026-12-14').length, 0);                // new plans are already swapped from week 7
assert.equal(plannedTemplateId(pd.find((d) => d.date === '2026-12-10')), 'p1-upper-b');
assert.equal(plannedTemplateId(pd.find((d) => d.date === '2026-12-17')), 'p1-lower-b-2');
console.log('0.7 tests passed');

// ---- 0.7.1: swap starts next week; restore this week on phones that ran 0.7.0
import { restoreDays } from '../js/lib/plan.js';
assert.deepEqual(swapThuFri(oldPlan, '2026-12-14').map((d) => d.date), ['2026-12-17', '2026-12-18', '2026-12-24', '2026-12-25']);
const after070 = oldPlan.map((d) => (d.date === '2026-12-10' ? { ...d, items: [{ kind: 'strength', templateId: 'p1-lower-b' }] }
  : d.date === '2026-12-11' ? { ...d, items: [{ kind: 'strength', templateId: 'p1-upper-b' }] } : d));
const R = { '2026-12-10': 'p1-upper-b', '2026-12-11': 'p1-lower-b' };
assert.deepEqual(restoreDays(after070, R).map((d) => `${d.date}:${d.items[0].templateId}`), ['2026-12-10:p1-upper-b', '2026-12-11:p1-lower-b']);
assert.equal(restoreDays(oldPlan, R).length, 0);                                       // already right
assert.equal(restoreDays(after070.map((d) => (d.date === '2026-12-11' ? { ...d, editedAt: 1 } : d)), R).length, 1);   // respects edits
console.log('0.7.1 tests passed');

// ---- 0.8: superset, Lower B v2 from 14 Dec --------------------------------
import { retargetTemplate } from '../js/lib/plan.js';
const LB2 = TEMPLATES.find((x) => x.id === 'p1-lower-b-2');
assert.deepEqual(LB2.exercises.map((e) => e.exerciseId),
  ['hip-thrust-barre', 'presse-a-cuisses', 'leg-curl-allonge', 'releves-de-jambes-suspendu', 'fente-bulgare-halteres', 'mollets-debout']);
const oldLB = TEMPLATES.find((x) => x.id === 'p1-lower-b');
// sets/reps unchanged for the exercises kept from the old Lower B
for (const e of LB2.exercises.filter((x) => x.exerciseId !== 'mollets-debout')) {
  const o = oldLB.exercises.find((x) => x.exerciseId === e.exerciseId);
  assert.deepEqual([e.sets, e.reps, e.repsMax], [o.sets, o.reps, o.repsMax], e.exerciseId);
}
const ssS = W.buildSession({ id: 's', template: LB2, sessions: [], now: 1, date: '2026-12-17' });
assert.equal(W.supersetInfo(ssS.exercises, 0), null);
assert.deepEqual(W.supersetInfo(ssS.exercises, 4), { group: 'A', pos: 0, size: 2, members: [4, 5] });
assert.equal(W.restAfter(ssS.exercises, 4, 90), 0);                 // fentes → straight to calves
assert.equal(W.restAfter(ssS.exercises, 5, 90), 90);                // 90 s after the pair
assert.equal(W.restAfter(ssS.exercises, 0, 90), 120);               // normal exercise keeps its rest
assert.deepEqual(W.nextInSuperset(ssS.exercises, 4, 0), { bi: 5, si: 0 });   // A1 set 1 → A2 set 1
assert.deepEqual(W.nextInSuperset(ssS.exercises, 5, 0), { bi: 4, si: 1 });   // A2 set 1 → A1 set 2
assert.equal(W.nextInSuperset(ssS.exercises, 5, 1), null);                   // last set of the pair
assert.equal(W.nextInSuperset(ssS.exercises, 0, 0), null);
assert.equal(W.formatTarget({ ...ssS.exercises[4].target, restSec: null }), '2 × 8–10');
// a lone group member (partner removed) behaves like a normal exercise
const lone = ssS.exercises.slice(0, 5);
assert.equal(W.supersetInfo(lone, 4), null);
assert.equal(W.restAfter(lone, 4, 90), 90);

// retarget: old installs point Lower B at v2 from 14 Dec only
const planOld = oldPlan;     // pre-0.7 shape, Lower B = p1-lower-b everywhere
const rt = retargetTemplate(swapThuFri(planOld, '2026-12-14').length ? planOld : planOld, 'p1-lower-b', 'p1-lower-b-2', '2026-12-14');
assert.ok(rt.every((d) => d.date >= '2026-12-14'));
assert.ok(rt.length > 0 && rt.every((d) => d.items[0].templateId === 'p1-lower-b-2'));
assert.equal(retargetTemplate(planOld.map((d) => (d.date === '2026-12-18' ? { ...d, editedAt: 1 } : d)), 'p1-lower-b', 'p1-lower-b-2', '2026-12-14').some((d) => d.date === '2026-12-18'), false);
console.log('0.8 tests passed');

// ---- 0.8.1: curl marteau in Upper A ----------------------------------------
const UA = TEMPLATES.find((x) => x.id === 'p1-upper-a');
assert.deepEqual(UA.exercises.at(-1), { exerciseId: 'curl-marteau-halteres', sets: 2, reps: 10, repsMax: 12, restSec: 90, load: 0 });
assert.ok(!TEMPLATES.some((tp) => tp.exercises.some((e) => e.exerciseId === 'curl-incline-halteres' || e.exerciseId === 'curl-barre')));
console.log('0.8.1 tests passed');

// ---- 0.9: décharge, reprise, phase 2 ---------------------------------------
import * as P2 from '../js/data/phase2.js';
const p2 = P2.planDays();
assert.equal(p2.length, 70);
assert.equal(p2[0].date, '2026-12-28'); assert.equal(p2.at(-1).date, '2027-03-07');
assert.ok(!p2.some((d) => pd.some((x) => x.date === d.date)));                 // no overlap with phase 1
const kinds = (from, n) => p2.slice(from, from + n).map((d) => d.items.filter((i) => i.kind !== 'rehab').map((i) => i.templateId || i.kind).join() || 'rest');   // optional tendon work ignored
assert.deepEqual(kinds(0, 7), ['p2d-curl-iso', 'p2d-curl-iso', 'rest', 'rest', 'rest', 'rest', 'rest']);   // update of 28.12
assert.deepEqual(kinds(7, 7), ['p2r-corps-av', 'rest', 'p2r-corps', 'rest', 'p2r-corps-av', 'rest', 'rest']);
assert.deepEqual(kinds(14, 7), ['p2-upper-a', 'p2-lower-a', 'climb', 'p2-lower-b', 'p2-upper-b', 'swim', 'rest']);
assert.deepEqual(kinds(63, 7), ['p2-upper-a-s8', 'p2-lower-a-s8', 'climb', 'p2-lower-b-s8', 'p2-upper-b-s8', 'swim', 'rest']);
assert.equal(p2[14].label, 'Phase 2 · S1/8'); assert.equal(p2[14].loadFactor, 0.9);
assert.equal(p2[21].loadFrom, '2027-01-18'); assert.equal(p2[21].loadFactor, 1);
const exIds2 = new Set([...EXERCISES, ...P2.EXERCISES].map((e) => e.id));
for (const tp of P2.TEMPLATES) for (const e of tp.exercises) assert.ok(exIds2.has(e.exerciseId), `${tp.id}: ${e.exerciseId}`);
const T2 = Object.fromEntries(P2.TEMPLATES.map((x) => [x.id, x]));
assert.equal(T2['p2-upper-b'].exercises.some((e) => e.exerciseId === 'curl-marteau-halteres'), false);   // palier P1
assert.deepEqual(T2['p2-upper-a'].exercises.at(-1), { exerciseId: 'curl-marteau-halteres', sets: 2, reps: 12, repsMax: 12, restSec: 90, load: 0 });
assert.ok(!T2['p2r-corps-av'].exercises.some((e) => /curl/.test(e.exerciseId)));                          // reprise: no curls
assert.deepEqual(T2['p2-upper-b-s8'].exercises.map((e) => e.sets), [2, 2, 1, 2, 1, 1, 1, 1]);              // half the sets
// supersets: two pairs in Upper A, 3-member B in Upper B, 45 s between, 90 s after
const sA = W.buildSession({ id: 'a', template: T2['p2-upper-a'], sessions: [], now: 1, date: '2027-01-11' });
assert.deepEqual(W.supersetInfo(sA.exercises, 3).members, [3, 4]);
assert.deepEqual(W.supersetInfo(sA.exercises, 5).members, [5, 6]);
assert.equal(W.restAfter(sA.exercises, 3, 90), 45); assert.equal(W.restAfter(sA.exercises, 4, 90), 90);
const sB = W.buildSession({ id: 'b', template: T2['p2-upper-b'], sessions: [], now: 1, date: '2027-01-15' });
assert.deepEqual(W.supersetInfo(sB.exercises, 5).members, [5, 6, 7]);
assert.deepEqual(W.nextInSuperset(sB.exercises, 5, 0), { bi: 6, si: 0 });
assert.deepEqual(W.nextInSuperset(sB.exercises, 7, 0), { bi: 5, si: 1 });
assert.equal(W.nextInSuperset(sB.exercises, 5, 1), null);                     // partners have 1 set only
assert.equal(W.restAfter(sB.exercises, 6, 90), 45); assert.equal(W.restAfter(sB.exercises, 7, 90), 90);
// phase-1 Lower B superset (fentes restSec 0) still goes straight on
assert.equal(W.restAfter(ssS.exercises, 4, 90), 0);

// programme start loads: S1 −10 % rounded to the step, S2 exact, then history
const inc2 = (id) => ({ 'semi-incline-db-press': 2, 'developpe-couche-barre': 2.5, 'elevations-laterales-halteres': 2, 'extension-triceps-haltere-tete': 2 }[id] || 2.5);
const p2s1 = W.buildSession({ id: 'p2s1', template: T2['p2-upper-a'], sessions: [prevS], now: 5, date: '2027-01-11', incrementOf: inc2, loadPlan: { loadFrom: '2027-01-11', loadFactor: 0.9 } });
assert.deepEqual(p2s1.exercises.map((b) => b.sets[0].load), [22, 0, 50, 12, 0, 22, 0, 0]);   // 25 × 0.9 = 22.5 → 22 (step 2)
assert.deepEqual(p2s1.exercises[0].programStart, { load: 22, factor: 0.9 });
assert.equal(p2s1.exercises[0].sets[0].reps, 8);
assert.equal(p2s1.exercises[1].programStart, null);                              // no programme load (PDC)
p2s1.endedAt = 6; p2s1.exercises.forEach((b) => b.sets.forEach((x) => { x.completed = true; }));
const p2s2 = W.buildSession({ id: 'p2s2', template: T2['p2-upper-a'], sessions: [prevS, p2s1], now: 7, date: '2027-01-18', incrementOf: inc2, loadPlan: { loadFrom: '2027-01-18', loadFactor: 1 } });
assert.deepEqual(p2s2.exercises.map((b) => b.sets[0].load), [25, 0, 55, 12.5, 0, 25, 0, 0]);
p2s2.endedAt = 8; p2s2.exercises.forEach((b) => b.sets.forEach((x) => { x.completed = true; x.load += 0; }));
p2s2.exercises[0].sets.forEach((x) => { x.load = 24; x.reps = 10; });
const p2s3 = W.buildSession({ id: 'p2s3', template: T2['p2-upper-a'], sessions: [prevS, p2s1, p2s2], now: 9, date: '2027-01-25', incrementOf: inc2, loadPlan: { loadFrom: '2027-01-18', loadFactor: 1 } });
assert.deepEqual(p2s3.exercises[0].sets.map((x) => [x.reps, x.load]), [[10, 24], [10, 24], [10, 24]]);       // own values from now on
assert.equal(p2s3.exercises[0].programStart, null);
assert.equal(W.buildSession({ id: 'x', template: T2['p2-upper-b'], sessions: [], now: 1, date: '2027-01-15', incrementOf: () => 2.5, loadPlan: { loadFrom: '2027-01-18', loadFactor: 1 } }).exercises[3].sets[0].load, 7.9);

// summary label
const mdP2 = buildSummary({ plan: p2 }, { period: 'thisWeek', todayISO: '2027-01-13', settings: withDefaults(null), exMap: new Map(), habitLabels: {}, consistency: null });
assert.equal(mdP2.split('\n')[1], 'Plan: Phase 2 · S1/8');
console.log('0.9 tests passed');

// ---- 0.10: Résistance courte ---------------------------------------------
import * as CL from '../js/lib/climb.js';
const p2b = P2.planDays();
const climbDays = p2b.filter((d) => d.items.some((i) => i.kind === 'climb'));
assert.deepEqual(climbDays.map((d) => `${d.date.slice(5)}:${d.items[0].mode}${d.items[0].routes ? d.items[0].routes : ''}`),
  ['01-13:resistance3', '01-20:resistance3', '01-27:resistance3', '02-03:resistance3', '02-10:resistance3', '02-17:resistance3', '02-24:resistance3', '03-03:resistance2']);
assert.ok(!p2b.some((d) => d.date >= '2027-01-04' && d.date <= '2027-01-10' && d.items.some((i) => i.kind === 'climb')));
assert.match(p2b.find((d) => d.date === '2027-03-03').note, /2 voies/);

const rs = CL.newResistance({ id: 'r1', date: '2027-01-13', routes: 3, now: 1, lastGrades: ['6a+', '6a+', '6b'] });
assert.deepEqual(rs.routes.map((r) => r.grade), ['6a+', '6a+', '6b']);
assert.equal(rs.draft, true);
rs.routes[0].climbs = [100, 50, 20];
assert.equal(CL.routeTotal(rs.routes[0]), 1.7);                      // the spec's example
assert.equal(CL.routeComplete(rs.routes[0]), true);
assert.equal(CL.firstOpenRoute(rs), 1);
rs.routes[1].climbs = [100, 70, 40]; rs.routes[2].climbs = [80, 30, 10];
assert.equal(CL.sessionTotal(rs), 5); assert.equal(CL.sessionMax(rs), 9);
assert.equal(CL.bestSent(rs), '6a+');                                  // 6b never at 100 %
assert.equal(CL.formatRoutes(1.7), '1.7'); assert.equal(CL.formatRoutes(3), '3');
assert.equal(CL.sessionMax(CL.newResistance({ id: 'x', date: 'd', routes: 2, now: 1 })), 6);
// drafts are excluded from counts; finished ones count as a climb
const legacy = { id: 'q', date: '2027-01-06', location: 'indoor', grade: '6b' };
assert.deepEqual(CL.doneClimbs([legacy, rs]).map((c) => c.id), ['q']);
const rsDone = { ...rs, draft: false, endedAt: 2, elbowPain: 1 };
assert.equal(CL.resistanceSeries([legacy, rsDone])[0].total, 5);
assert.deepEqual(CL.routesAtGrade([rsDone], '6a+').map((r) => r.total), [1.7, 2.1]);
assert.deepEqual(CL.gradesUsed([rsDone]), ['6a+', '6b']);
assert.deepEqual(CL.lastGrades([legacy, rsDone]), ['6a+', '6a+', '6b']);
assert.equal(consistency({ climbs: [rs] }, T4, '2027-01-13').pct, null);                       // draft ignored
assert.equal(summarizeWeek(weekDates(new Date(2027, 0, 13)), { climbs: [rs, rsDone] }, withDefaults(null), '2027-01-13').done.climbing, 1);
const mdR = buildSummary({ climbs: [rsDone], plan: p2b }, { period: 'thisWeek', todayISO: '2027-01-14', settings: withDefaults(null), exMap: new Map(), habitLabels: {}, consistency: null });
assert.ok(mdR.includes('  - Résistance courte 13 Jan: 5/9 routes (6a+, 6a+, 6b) · elbow 1/10'), mdR);
console.log('0.10 tests passed');

// ---- 0.11: update of 28.12 ---------------------------------------------------
import { moveSessions, cancelSessions } from '../js/lib/plan.js';
const p2c = P2.planDays();
const T2c = Object.fromEntries(P2.TEMPLATES.map((x) => [x.id, x]));
assert.deepEqual(T2c['p2d-curl-iso'].exercises, [{ exerciseId: 'curl-isometrique-90', sets: 3, reps: 45, repsMax: 45, restSec: 60, load: 8 }]);
assert.ok(!p2c.some((d) => d.date >= '2026-12-28' && d.date <= '2027-01-12' && d.items.some((i) => i.kind === 'climb')));
const resDays = p2c.filter((d) => d.items.some((i) => i.mode === 'resistance'));
assert.equal(resDays.length, 8);
assert.ok(resDays.every((d) => d.items[0].physio && d.note.startsWith('Seulement avec l’accord du physio.')));
// start loads, S8 deload included
const pl2 = (id, ex) => T2c[id].exercises.find((e) => e.exerciseId === ex).programLoad;
for (const sfx of ['', '-s8']) {
  assert.equal(pl2(`p2-upper-a${sfx}`, 'semi-incline-db-press'), 25);
  assert.equal(pl2(`p2-lower-b${sfx}`, 'hip-thrust-barre'), 125);
  assert.equal(pl2(`p2-lower-b${sfx}`, 'presse-a-cuisses'), 143);
  assert.equal(pl2(`p2-upper-b${sfx}`, 'extension-triceps-derriere-tete-corde'), 25);
}
const lbS1 = W.buildSession({ id: 'l', template: T2c['p2-lower-b'], sessions: [], now: 1, date: '2027-01-14', incrementOf: (id) => ({ 'hip-thrust-barre': 2.5, 'presse-a-cuisses': 5 }[id] || 2), loadPlan: { loadFrom: '2027-01-11', loadFactor: 0.9 } });
assert.deepEqual(lbS1.exercises.slice(0, 2).map((b) => b.sets[0].load), [112.5, 130]);   // 125×0.9=112.5 ; 143×0.9=128.7 → 130 (step 5)
// next-morning pain
const rsY = { id: 'y', kind: 'resistance', date: '2027-01-13', draft: false, elbowPain: 1, routes: [] };
assert.equal(CL.pendingMorningPain([rsY], '2027-01-14').id, 'y');
assert.equal(CL.pendingMorningPain([{ ...rsY, elbowPainNext: 2 }], '2027-01-14'), null);
assert.equal(CL.pendingMorningPain([rsY], '2027-01-13'), null);            // same day: not yet
assert.equal(CL.pendingMorningPain([rsY], '2027-01-16'), null);            // too old
assert.equal(CL.pendingMorningPain([{ ...rsY, draft: true }], '2027-01-14'), null);
// reschedule / cancel
const wed = p2c.find((d) => d.date === '2027-01-20');
const thu = p2c.find((d) => d.date === '2027-01-21');
const [src, dst] = moveSessions(wed, thu, '2027-01-21', 5);
assert.deepEqual(src.items, []); assert.equal(src.movedTo, '2027-01-21'); assert.equal(src.editedAt, 5);
assert.deepEqual(dst.items.map((i) => i.templateId || i.mode), ['p2-lower-b', 'resistance']);
assert.equal(dst.items[1].physio, true); assert.equal(dst.items[1].movedFrom, '2027-01-20');
const [, toRest] = moveSessions(wed, p2c.find((d) => d.date === '2027-01-24'), '2027-01-24', 5);
assert.equal(toRest.note, wed.note);                                       // empty target takes the moved note
assert.deepEqual(moveSessions(wed, thu, '2027-01-20'), []);                // same day: nothing
const cx = cancelSessions(wed, 7);
assert.deepEqual(cx.items, []); assert.equal(cx.cancelled[0].mode, 'resistance'); assert.equal(cx.editedAt, 7);
assert.equal(cancelSessions({ date: 'x', items: [] }), null);
const mdN = buildSummary({ climbs: [{ ...rsDone, elbowPainNext: 2 }], plan: p2c }, { period: 'thisWeek', todayISO: '2027-01-14', settings: withDefaults(null), exMap: new Map(), habitLabels: {}, consistency: null });
assert.ok(mdN.includes('elbow 1/10, next morning 2/10'), mdN);
console.log('0.11 tests passed');

// ---- 0.12: optional tendon progression --------------------------------------
const p2t = P2.planDays();
const T2t = Object.fromEntries(P2.TEMPLATES.map((x) => [x.id, x]));
const rehabDays = p2t.filter((d) => d.items.some((i) => i.kind === 'rehab'));
assert.equal(rehabDays.length, 10);
assert.ok(rehabDays.every((d) => d.date >= '2026-12-28' && d.date <= '2027-01-10' && d.note.includes('seulement avec l’accord du physio')));
assert.deepEqual(p2t.find((d) => d.date === '2026-12-28').items.map((i) => i.templateId), ['p2d-curl-iso', 'p2d-tendon-sup']);   // prescribed curl kept, once
assert.ok(!rehabDays.some((d) => d.items.some((i) => i.kind === 'climb')));
// never a target, never counted
assert.deepEqual(countPlanned(p2t.slice(0, 7)), { gym: 2, climbing: 0, swim: 0 });
const tS = W.buildSession({ id: 't', template: T2t['p2d-tendon-iso'], sessions: [], now: 1, date: '2026-12-30' });
assert.equal(tS.noCount, true); tS.endedAt = 2;
const wkT = summarizeWeek(weekDates(new Date(2026, 11, 30)), { strength: [tS] }, withDefaults(null), '2026-12-30', p2t);
assert.equal(wkT.done.gym, 0); assert.equal(wkT.days[2].rehab, 1);
assert.deepEqual(remainingPlanned(p2t.find((d) => d.date === '2026-12-30').items, wkT.days[2]), []);           // matched by template
assert.equal(remainingPlanned(p2t.find((d) => d.date === '2026-12-28').items, { gym: 1, templates: [] }).length, 1);   // curl iso done, tendon left
assert.equal(consistency({ strength: [tS] }, T4, '2026-12-31', p2t).pct, null);
assert.ok(T2t['p2d-tendon-lent'].exercises.every((e) => e.restSec === 60));
assert.equal(P2.withTendon(p2t[0]), null);                                    // idempotent
console.log('0.12 tests passed');
