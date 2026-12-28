// Pure strength-workout logic. No DOM, no storage.
//
// Session shape (stored in the `strength` store):
// {
//   id, date: 'YYYY-MM-DD', templateId, templateName,
//   startedAt, endedAt: null | ms,
//   restEndsAt: null | ms, restTotal: seconds,
//   exercises: [{
//     key,                      // stable id of this block within the session
//     exerciseId,               // what was actually done
//     substitutedFrom: null | exerciseId,   // set when swapped for this session only
//     sets: [{ reps, load, completed }]
//   }]
// }
// Sets are grouped per exercise block (instead of one flat SetEntry list) so
// a swap applies to the whole block and the order of exercises is explicit.
// `flattenSets()` gives the spec's SetEntry view (exercise, setIndex, …).

export const round2 = (n) => Math.round(n * 100) / 100;

/** Accepts '17.5', '17,5', ' 20 ' → number ≥ 0, or null. */
export function parseLoad(raw) {
  const s = String(raw ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = round2(Number(s));
  return n <= 1000 ? n : null;
}

export function parseReps(raw) {
  const s = String(raw ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n <= 999 ? n : null;
}

export const stepLoad = (load, inc, dir) => Math.max(0, round2((load || 0) + dir * (inc || 0)));
export const stepReps = (reps, dir) => Math.max(0, (reps || 0) + dir);

/** '17.5' / '20' / '0' (no trailing zeros). */
export const formatLoad = (n) => String(round2(n || 0));

const finished = (s) => s && s.endedAt;

/**
 * The most recent finished session block for `exerciseId` that has at least one
 * completed set: { sets: [{reps, load}], increaseNext }. null if none.
 */
export function lastBlockFor(sessions, exerciseId, excludeId = null) {
  const sorted = [...(sessions || [])].filter((s) => finished(s) && s.id !== excludeId)
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const s of sorted) {
    const blocks = s.exercises.filter((b) => b.exerciseId === exerciseId);
    const sets = blocks.flatMap((b) => b.sets.filter((x) => x.completed));
    if (sets.length) {
      return { sets: sets.map(({ reps, load }) => ({ reps, load })), increaseNext: blocks.some((b) => b.increaseNext) };
    }
  }
  return null;
}

/** The completed sets of the most recent finished session with this exercise ([] if none). */
export const lastSetsFor = (sessions, exerciseId, excludeId = null) => lastBlockFor(sessions, exerciseId, excludeId)?.sets || [];

/**
 * Build `count` sets: values from the last session (set by set; extra sets
 * copy the last one), otherwise the template targets.
 */
export function prefillSets(count, target, last) {
  return Array.from({ length: Math.max(1, count) }, (_, i) => {
    const src = last.length ? last[Math.min(i, last.length - 1)] : target;
    return { reps: src.reps ?? 0, load: src.load ?? 0, completed: false };
  });
}

/**
 * Sets for a new block. When the last session was flagged "increase next time",
 * every set starts at the last best load + one increment, back at the bottom of
 * the rep range (the programme's rule: heavier, then build reps up again).
 */
export function nextSets(te, last, inc, programStart = null) {
  // Phase-2 programme start load (−10 % in S1), rounded to the exercise's step.
  if (programStart && te.programLoad > 0) {
    const raw = te.programLoad * (programStart.factor ?? 1);
    const load = programStart.factor === 1 || !(inc > 0) ? round2(raw) : round2(Math.round(raw / inc) * inc);
    return {
      sets: Array.from({ length: Math.max(1, te.sets) }, () => ({ reps: te.reps, load, completed: false })),
      bumped: null,
      programStart: { load, factor: programStart.factor ?? 1 },
    };
  }
  if (last?.increaseNext && inc > 0) {
    const from = maxLoadOf(last.sets);
    const to = round2(from + inc);
    const reps = te.reps ?? last.sets[0].reps;
    return {
      sets: Array.from({ length: Math.max(1, te.sets) }, () => ({ reps, load: to, completed: false })),
      bumped: { from, to },
      programStart: null,
    };
  }
  return { sets: prefillSets(te.sets, { reps: te.reps, load: te.load }, last?.sets || []), bumped: null, programStart: null };
}

const maxLoadOf = (sets) => sets.reduce((m, s) => Math.max(m, s.load || 0), 0);

/** True if a finished session dated ≥ `fromISO` has a completed set of this exercise. */
export function doneSince(sessions, exerciseId, fromISO) {
  return (sessions || []).some((s) => finished(s) && s.date >= fromISO
    && s.exercises.some((b) => b.exerciseId === exerciseId && b.sets.some((x) => x.completed)));
}

/**
 * loadPlan: { loadFrom, loadFactor } from the plan (phase 2). An exercise with a
 * programLoad starts at it (× factor) until it has been done since loadFrom.
 */
export function buildSession({ id, template, sessions, now, date, incrementOf = () => 0, loadPlan = null }) {
  return {
    id,
    date,
    templateId: template.id,
    templateName: template.name,
    noCount: template.noCount || undefined,     // optional rehab sessions: not a gym session
    startedAt: now,
    endedAt: null,
    restEndsAt: null,
    restTotal: 0,
    exercises: template.exercises.map((te, i) => {
      const start = loadPlan?.loadFrom && te.programLoad > 0 && !doneSince(sessions, te.exerciseId, loadPlan.loadFrom)
        ? { factor: loadPlan.loadFactor ?? 1 } : null;
      const next = nextSets(te, lastBlockFor(sessions, te.exerciseId), incrementOf(te.exerciseId), start);
      return {
        key: `${i}-${te.exerciseId}`,
        exerciseId: te.exerciseId,
        substitutedFrom: null,
        target: { sets: te.sets, reps: te.reps, repsMax: te.repsMax ?? null, restSec: te.restSec ?? null },
        group: te.group || null,          // superset id, shared by the paired exercises
        increaseNext: false,
        bumped: next.bumped,
        programStart: next.programStart || null,
        sets: next.sets,
      };
    }),
  };
}

/** Swap a block's exercise for this session only. Keeps the number of sets and reps. */
export function swapBlock(block, newExerciseId, sessions) {
  const original = block.substitutedFrom || block.exerciseId;
  if (newExerciseId === original) {
    return { ...block, exerciseId: original, substitutedFrom: null, increaseNext: false };
  }
  const last = lastSetsFor(sessions, newExerciseId);
  const sets = block.sets.map((s, i) => {
    const src = last.length ? last[Math.min(i, last.length - 1)] : { reps: s.reps, load: 0 };
    return { reps: src.reps, load: src.load, completed: false };
  });
  return { ...block, exerciseId: newExerciseId, substitutedFrom: original, sets, increaseNext: false, bumped: null };
}

export function addSet(block) {
  const last = block.sets[block.sets.length - 1] || { reps: 0, load: 0 };
  return { ...block, sets: [...block.sets, { reps: last.reps, load: last.load, completed: false }] };
}

export function removeSet(block) {
  return block.sets.length > 1 ? { ...block, sets: block.sets.slice(0, -1) } : block;
}

// ---- Timers (timestamp based: correct after iOS suspends the app) --------

export const elapsed = (startedAt, now) => Math.max(0, now - startedAt);
export const restRemaining = (restEndsAt, now) => (restEndsAt ? Math.ceil((restEndsAt - now) / 1000) : null);

// ---- Summary -------------------------------------------------------------

export function sessionStats(session, now = session.endedAt) {
  const sets = session.exercises.flatMap((b) => b.sets);
  return {
    durationMs: elapsed(session.startedAt, now ?? session.startedAt),
    completedSets: sets.filter((s) => s.completed).length,
    totalSets: sets.length,
  };
}

const maxLoad = (sets) => sets.reduce((m, s) => Math.max(m, s.load || 0), 0);

/** Exercises whose best completed load beat the previous session's best. */
export function loadIncreases(session, sessions) {
  const out = [];
  const seen = new Set();
  for (const b of session.exercises) {
    if (seen.has(b.exerciseId)) continue;
    seen.add(b.exerciseId);
    const done = session.exercises.filter((x) => x.exerciseId === b.exerciseId).flatMap((x) => x.sets.filter((s) => s.completed));
    if (!done.length) continue;
    const prev = lastSetsFor(sessions, b.exerciseId, session.id);
    if (!prev.length) continue;
    const from = maxLoad(prev), to = maxLoad(done);
    if (to > from) out.push({ exerciseId: b.exerciseId, from, to });
  }
  return out;
}

/** Spec's flat SetEntry view. */
export function flattenSets(session) {
  return session.exercises.flatMap((b) => b.sets.map((s, i) => ({
    exercise: b.exerciseId, setIndex: i, reps: s.reps, load: s.load,
    completed: s.completed, substitutedFrom: b.substitutedFrom || undefined,
  })));
}

/** Index of the first block that still has an uncompleted set (for resuming). */
export function firstOpenBlock(session) {
  const i = session.exercises.findIndex((b) => b.sets.some((s) => !s.completed));
  return i < 0 ? session.exercises.length - 1 : i;
}

// ---- Templates -----------------------------------------------------------

export function moveItem(list, from, to) {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [it] = copy.splice(from, 1);
  copy.splice(to, 0, it);
  return copy;
}

export const slugify = (name) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'exercise';

/** After editing set `si`, copy `field` to every later set that isn't completed yet. */
export function propagate(block, si, field, value) {
  return {
    ...block,
    sets: block.sets.map((s, i) => (i > si && !s.completed ? { ...s, [field]: value } : s)),
  };
}

/** Remove a whole exercise from this session only. */
export function removeBlock(session, bi) {
  return { ...session, exercises: session.exercises.filter((_, i) => i !== bi) };
}

/** 'Last: 3×12 · 17.5 kg' style text; '12×17.5 · 10×20 kg' when sets differ. null if no history. */
export function formatLast(sets, isBodyweight = false) {
  if (!sets?.length) return null;
  const same = sets.every((s) => s.reps === sets[0].reps && s.load === sets[0].load);
  const kg = (l) => (isBodyweight && !l ? 'BW' : `${formatLoad(l)} kg`);
  if (same) return `${sets.length}×${sets[0].reps} · ${kg(sets[0].load)}`;
  const sameLoad = sets.every((s) => s.load === sets[0].load);
  if (sameLoad) return `${sets.map((s) => s.reps).join('/')} · ${kg(sets[0].load)}`;
  return sets.map((s) => `${s.reps}×${isBodyweight && !s.load ? 'BW' : formatLoad(s.load)}`).join(' · ') + (sets.some((s) => s.load) ? ' kg' : '');
}

/** 120 → '2 min', 90 → '90 s'. */
export const formatRest = (sec) => (sec % 60 === 0 ? `${sec / 60} min` : `${sec} s`);

/** '3 × 8–10 · 2 min' from a block target; null if none. */
export function formatTarget(target) {
  if (!target) return null;
  const reps = target.repsMax && target.repsMax !== target.reps ? `${target.reps}–${target.repsMax}` : `${target.reps}`;
  const rest = target.restSec ? formatRest(target.restSec) : null;
  return [`${target.sets} × ${reps}`, rest].filter(Boolean).join(' · ');
}

// ---- Supersets ---------------------------------------------------------------
// Exercises sharing a `group` form a superset, done in alternation:
// A1 set 1 → A2 set 1 → (rest) → A1 set 2 → A2 set 2 → (rest).

/** { group, pos, size, members } for the block at `bi`, or null if it isn't in a superset of 2+. */
export function supersetInfo(exercises, bi) {
  const g = exercises[bi]?.group;
  if (!g) return null;
  const members = exercises.map((b, i) => (b.group === g ? i : -1)).filter((i) => i >= 0);
  if (members.length < 2) return null;
  return { group: g, pos: members.indexOf(bi), size: members.length, members };
}

/**
 * Rest after a completed set. Inside a superset: the exercise's own rest
 * (45 s in phase 2, 0 = straight on); after the last exercise: the pair's rest.
 */
export function restAfter(exercises, bi, defaultSec) {
  const ss = supersetInfo(exercises, bi);
  if (ss && ss.pos < ss.size - 1) return exercises[bi]?.target?.restSec > 0 ? exercises[bi].target.restSec : 0;
  const sec = exercises[bi]?.target?.restSec;
  return sec > 0 ? sec : defaultSec;
}

/** Where to go after completing set `si` of block `bi` in a superset: { bi, si } or null. */
export function nextInSuperset(exercises, bi, si) {
  const ss = supersetInfo(exercises, bi);
  if (!ss) return null;
  if (ss.pos < ss.size - 1) {
    const nb = ss.members[ss.pos + 1];
    return si < exercises[nb].sets.length ? { bi: nb, si } : null;
  }
  const first = ss.members[0];
  return si + 1 < exercises[first].sets.length ? { bi: first, si: si + 1 } : null;
}
