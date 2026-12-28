// Décharge (28.12–03.01), reprise légère (04–10.01) and Phase 2 (11.01–07.03.2027).
// Source: programme pasted by Max on 21 Dec 2026. Imported once; editable afterwards.
//
// Template exercise fields: sets, reps, repsMax, restSec, load (fallback when no
// history), programLoad (phase-2 start load, see nextSets), group (superset id).
// Plan days carry `label` (shown on Today), `note` (the week's rules) and, in
// phase 2, `loadFrom` / `loadFactor` for programme start loads.

export const PLAN_ID = 'phase2-2027';
export const PHASE2_START = '2027-01-11';

const MAIN = 120, ISO = 90, SS = 45;    // rest: base 2 min, isolation 90 s, 45 s between A and B

export const EXERCISES = [
  // Reprise légère
  { id: 'squat-jump', name: 'Squat jump', equipment: 'bodyweight' },
  { id: 'pompes', name: 'Pompes', equipment: 'bodyweight' },
  { id: 'fente-bulgare-pdc', name: 'Fente bulgare poids du corps (par jambe)', equipment: 'bodyweight' },
  { id: 'pont-fessier-1-jambe', name: 'Pont fessier 1 jambe (par jambe)', equipment: 'bodyweight' },
  { id: 'roller-abdos-genoux', name: 'Roller abdos à genoux', equipment: 'bodyweight' },
  { id: 'gainage-s', name: 'Gainage (s)', equipment: 'bodyweight' },
  { id: 'isometrie-flexion-coude', name: 'Isométrie flexion coude élastique 90° (s)', equipment: 'bodyweight' },
  { id: 'extension-poignet-haltere', name: 'Extension poignet haltère (descente 3 s)', equipment: 'dumbbell' },
  { id: 'flexion-poignet-haltere', name: 'Flexion poignet haltère', equipment: 'dumbbell' },
  { id: 'prono-supination-haltere', name: 'Pronation/supination haltère (par côté)', equipment: 'dumbbell' },
  // Phase 2
  { id: 'rotation-externe-poulie', name: 'Rotation externe poulie', equipment: 'cable' },
  { id: 'extension-triceps-haltere-tete', name: 'Extension triceps haltère derrière la tête, 2 mains', equipment: 'dumbbell' },
  { id: 'curl-inverse-poignets', name: 'Curl inversé poignets', equipment: 'dumbbell' },
  { id: 'hack-squat-smith', name: 'Hack squat Smith machine', equipment: 'barbell' },
  { id: 'leg-extension', name: 'Leg extension', equipment: 'machine' },
  { id: 'hyperextension-45', name: 'Hyperextension 45°', equipment: 'bodyweight' },
  { id: 'extension-mollets-presse', name: 'Extension mollets à la presse (jambes tendues, pause 2 s)', equipment: 'machine' },
  { id: 'ecarte-poulie-vis-a-vis', name: 'Écarté poulie vis-à-vis', equipment: 'cable' },
  // 28–29.12.2026 (update of 28 Dec)
  { id: 'curl-isometrique-90', name: 'Curl isométrique coude 90° (s)', equipment: 'dumbbell' },
  // Tendon (biceps side) progression 28.12 → 10.01 — optional, physio approval
  { id: 'supination-iso-elastique', name: 'Supination isométrique élastique, mi-course (s)', equipment: 'bodyweight' },
  { id: 'supination-lente-elastique', name: 'Supination lente élastique (3 s / 3 s)', equipment: 'bodyweight' },
  { id: 'curl-lent-elastique', name: 'Curl lent élastique, paume vers le haut (3 s / 3 s)', equipment: 'bodyweight' },
];

const ex = (exerciseId, sets, reps, repsMax, restSec, extra = {}) => ({ exerciseId, sets, reps, repsMax, restSec, load: 0, ...extra });
const pl = (programLoad) => ({ programLoad });

// ---- Reprise légère (04–10.01) -------------------------------------------

const CORPS = [
  ex('squat-jump', 3, 8, 8, ISO),
  ex('pompes', 3, 10, 15, ISO),
  ex('fente-bulgare-pdc', 3, 10, 10, ISO),
  ex('pont-fessier-1-jambe', 3, 12, 12, ISO),
  ex('roller-abdos-genoux', 3, 6, 8, ISO),          // sinon : Swap → Gainage (s) 3 × 40
  ex('isometrie-flexion-coude', 5, 30, 45, ISO),    // secondes dans le champ reps
];
const AVANT_BRAS = [
  ex('extension-poignet-haltere', 3, 15, 15, ISO, { load: 5 }),
  ex('flexion-poignet-haltere', 3, 15, 15, ISO, { load: 5 }),
  ex('prono-supination-haltere', 2, 12, 12, ISO, { load: 5 }),
];

// ---- Phase 2 ----------------------------------------------------------------

const UPPER_A = [
  ex('semi-incline-db-press', 3, 8, 10, MAIN, pl(25)),
  ex('tractions-prise-neutre', 3, 6, 10, MAIN),
  ex('developpe-couche-barre', 3, 6, 10, MAIN, pl(55)),
  ex('elevations-laterales-halteres', 3, 12, 15, SS, { programLoad: 12.5, group: 'A' }),
  ex('rotation-externe-poulie', 2, 15, 15, ISO, { group: 'A' }),
  ex('extension-triceps-haltere-tete', 2, 10, 15, SS, { programLoad: 25, group: 'B' }),
  ex('curl-inverse-poignets', 2, 15, 15, ISO, { group: 'B' }),
  ex('curl-marteau-halteres', 2, 12, 12, ISO),       // palier P1 : très léger, RIR 4
];
const LOWER_A = [
  ex('hack-squat-smith', 3, 8, 10, MAIN),
  ex('souleve-de-terre-roumain', 3, 8, 10, MAIN, pl(85)),
  ex('leg-curl-allonge', 3, 10, 15, ISO),
  ex('leg-extension', 2, 12, 15, ISO),
  ex('mollets-debout', 3, 10, 15, ISO, pl(160)),     // jambes tendues, pause 2–3 s en bas
  ex('crunch-poulie-haute', 2, 12, 15, ISO),
];
const LOWER_B = [
  ex('hip-thrust-barre', 3, 8, 12, MAIN, pl(125)),
  ex('presse-a-cuisses', 3, 10, 12, MAIN, pl(143)),
  ex('fente-bulgare-halteres', 2, 8, 10, ISO, pl(40)),
  ex('hyperextension-45', 2, 10, 15, ISO),
  ex('extension-mollets-presse', 2, 12, 15, SS, { group: 'A' }),
  ex('releves-de-jambes-suspendu', 2, 10, 15, ISO, { group: 'A' }),   // sur banc si le coude tire
];
const UPPER_B = [
  ex('developpe-couche-halteres', 3, 8, 12, MAIN, pl(22.5)),
  ex('tirage-horizontal-poulie-unilateral', 3, 10, 12, MAIN, pl(57)),
  ex('ecarte-poulie-vis-a-vis', 2, 12, 15, ISO),
  ex('elevations-laterales-poulie', 3, 12, 15, SS, { programLoad: 7.9, group: 'A' }),
  ex('pec-deck-inverse', 2, 12, 15, ISO, { programLoad: 70, group: 'A' }),
  ex('extension-triceps-derriere-tete-corde', 2, 10, 15, SS, { programLoad: 25, group: 'B' }),
  ex('rotation-externe-poulie', 1, 15, 15, SS, { group: 'B' }),
  ex('curl-inverse-poignets', 1, 15, 15, ISO, { group: 'B' }),
  // Curl marteau : absent au palier P1 (à partir du palier P2).
];

/** S8 décharge: half the sets (rounded up), same exercises. */
const deload = (list) => list.map((e) => ({ ...e, sets: Math.max(1, Math.ceil(e.sets / 2)) }));

export const TEMPLATES = [
  { id: 'p2-upper-a', name: 'Upper A', order: 1, exercises: UPPER_A },
  { id: 'p2-lower-a', name: 'Lower A', order: 2, exercises: LOWER_A },
  { id: 'p2-lower-b', name: 'Lower B', order: 3, exercises: LOWER_B },
  { id: 'p2-upper-b', name: 'Upper B', order: 4, exercises: UPPER_B },
  { id: 'p2r-corps-av', name: 'Corps + avant-bras', order: 5, exercises: [...CORPS, ...AVANT_BRAS] },
  { id: 'p2r-corps', name: 'Corps', order: 6, exercises: CORPS },
  { id: 'p2d-curl-iso', name: 'Curl isométrique', order: 11, exercises: [ex('curl-isometrique-90', 3, 45, 45, 60, { load: 8 })] },
  // Optional tendon work: not counted as gym sessions (noCount), never a target.
  { id: 'p2d-tendon-sup', name: 'Tendon · supination iso', order: 12, noCount: true,
    exercises: [ex('supination-iso-elastique', 3, 30, 45, 60)] },
  { id: 'p2d-tendon-iso', name: 'Tendon · isométrie', order: 13, noCount: true,
    exercises: [ex('curl-isometrique-90', 3, 45, 45, 60, { load: 8 }), ex('supination-iso-elastique', 3, 30, 45, 60)] },
  { id: 'p2d-tendon-lent', name: 'Tendon · lent contrôlé', order: 14, noCount: true,
    exercises: [ex('supination-lente-elastique', 3, 12, 12, 60), ex('curl-lent-elastique', 3, 10, 12, 60)] },
  { id: 'p2-upper-a-s8', name: 'Upper A · décharge', order: 7, exercises: deload(UPPER_A) },
  { id: 'p2-lower-a-s8', name: 'Lower A · décharge', order: 8, exercises: deload(LOWER_A) },
  { id: 'p2-lower-b-s8', name: 'Lower B · décharge', order: 9, exercises: deload(LOWER_B) },
  { id: 'p2-upper-b-s8', name: 'Upper B · décharge', order: 10, exercises: deload(UPPER_B) },
];

// ---- Notes shown on Today -----------------------------------------------------

const ELBOW_P2 = 'Coude : douleur ≤ 2/10 pendant l’effort et pas pire le lendemain, sinon arrêter l’exercice.';
const RULES_P2 = 'RIR 2–3 (dernière série RIR 1 possible, jamais d’échec sur le tirage). Double progression : monter la charge quand toutes les séries atteignent le haut de la fourchette.';
const HAMMER_P1 = 'Curl marteau : palier P1 — lundi seulement, 2 × 12 très léger (RIR 4).';
// Résistance courte (since 26 Dec 2026) replaces the climbing content below.
export const RES_NOTE = 'Résistance courte : échauffement 15–20 min (mobilité, 4–5 voies 5a–6a) · 3 voies différentes au niveau max enchaîné (actuellement 6a+, voire 6b) : chaque voie = 3 montées de suite sans pause, serrer les poings à chaque descente, 10 min de repos entre deux voies · retour au calme 10 min. Coude : arrêter au-delà de 2/10.';
export const RES_NOTE_2 = RES_NOTE.replace('3 voies différentes', '2 voies différentes (décharge)');
export const EASY_NOTE = 'Escalade facile, sans résistance.';
export const RES = (routes = 3) => ({ kind: 'climb', mode: 'resistance', routes, physio: true });
export const PHYSIO = 'Seulement avec l’accord du physio.';
export const ISO_NOTE = 'Pas d’escalade. Curl isométrique, coude à 90°, 8 kg, 3 × 45 s, 1 min de repos — une fois par jour (secondes dans le champ reps).';
const CLIMB_P2_OLD = 'Échauffement 15–20 min (mobilité, 4–5 voies 5a–6a) · Volume 30 min (3–4 voies 6b–6c) · Projet 30–40 min (6c+/7a par sections, 3–5 min de repos) · Retour au calme 10 min. Pas de poutre, d’arquées en force, de jetés ni de dévers raides.';
const WEEK_NOTE = {
  1: 'S1 : charges −10 %, RIR 3.',
  2: 'S2–S4 : charges de départ.', 3: 'S2–S4 : charges de départ.', 4: 'S2–S4 : charges de départ.',
  5: 'S5–S7 : +1 série aux élévations latérales et au développé couché haltères si coude ≤ 1/10 (bouton + Add set).',
  6: 'S5–S7 : +1 série aux élévations latérales et au développé couché haltères si coude ≤ 1/10 (bouton + Add set).',
  7: 'S5–S7 : +1 série aux élévations latérales et au développé couché haltères si coude ≤ 1/10 (bouton + Add set).',
  8: 'S8 : décharge — moitié des séries, RIR 4.',
};

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const S = (templateId) => ({ kind: 'strength', templateId });
const CLIMB = { kind: 'climb' }, SWIM = { kind: 'swim' };

/** Plan days 28.12.2026 → 07.03.2027 (70 days). */
export function planDays() {
  const out = [];
  const day = (date, items, label, note, extra = {}) => out.push({ date: iso(date), planId: PLAN_ID, label, note, items, ...extra });
  const at = (y, m, d) => new Date(y, m - 1, d);

  // Décharge 28.12–03.01
  const lD = 'Décharge';
  const restD = 'Repos. Yoga léger optionnel (pas d’appui en hyperextension du coude).';
  day(at(2026, 12, 28), [S('p2d-curl-iso')], lD, ISO_NOTE);
  day(at(2026, 12, 29), [S('p2d-curl-iso')], lD, ISO_NOTE);
  for (let i = 30; i <= 31; i++) day(at(2026, 12, i), [], lD, restD);
  for (let i = 1; i <= 3; i++) day(at(2027, 1, i), [], lD, restD);

  // Reprise légère 04–10.01
  const lR = 'Reprise légère · RIR 2–3';
  const rulesR = 'RIR 2–3. Douleur coude > 3/10 pendant l’effort ou plus forte le lendemain = retirer l’exercice. Pas de curl marteau ni de curl inversé.';
  const walk = 'Yoga ou marche.';
  day(at(2027, 1, 4), [S('p2r-corps-av')], lR, rulesR);
  day(at(2027, 1, 5), [], lR, walk);
  day(at(2027, 1, 6), [S('p2r-corps')], lR, rulesR);
  day(at(2027, 1, 7), [], lR, walk);
  day(at(2027, 1, 8), [S('p2r-corps-av')], lR, rulesR);
  day(at(2027, 1, 9), [], lR, walk);
  day(at(2027, 1, 10), [], lR, 'Repos.');

  // Phase 2, S1–S8 from 11.01
  for (let w = 1; w <= 8; w++) {
    const mon = at(2027, 1, 11 + (w - 1) * 7);
    const d = (i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
    const label = `Phase 2 · S${w}/8`;
    const s8 = w === 8 ? '-s8' : '';
    const load = w === 1 ? { loadFrom: PHASE2_START, loadFactor: 0.9 } : { loadFrom: '2027-01-18', loadFactor: 1 };
    const base = w === 8 ? `${WEEK_NOTE[8]} ${ELBOW_P2}` : `${WEEK_NOTE[w]} ${RULES_P2} ${ELBOW_P2}`;   // S8: no progression rules
    day(d(0), [S(`p2-upper-a${s8}`)], label, `${base} ${HAMMER_P1}`, load);
    day(d(1), [S(`p2-lower-a${s8}`)], label, base, load);
    day(d(2), [RES(w === 8 ? 2 : 3)], label, `${PHYSIO} ${w === 8 ? RES_NOTE_2 : RES_NOTE}`, load);
    day(d(3), [S(`p2-lower-b${s8}`)], label, base, load);
    day(d(4), [S(`p2-upper-b${s8}`)], label, base, load);
    day(d(5), [SWIM], label, 'Natation 30 min facile.', load);
    day(d(6), [], label, 'Repos · pesée · tour de taille.', load);
  }
  return out.map((d) => withTendon(d) || d);
}

// ---- Tendon progression (optional), 28.12.2026 → 10.01.2027 --------------------

export const TENDON_NOTE = 'Tendon (optionnel) — seulement avec l’accord du physio. Douleur ≤ 3/10 pendant l’effort, pas pire le lendemain matin.';
const RH = (templateId) => ({ kind: 'rehab', templateId, physio: true, optional: true });
/** date → rehab item to add to that plan day. */
export const TENDON_DAYS = {
  '2026-12-28': RH('p2d-tendon-sup'), '2026-12-29': RH('p2d-tendon-sup'),    // + the prescribed isometric curl
  '2026-12-30': RH('p2d-tendon-iso'), '2026-12-31': RH('p2d-tendon-iso'),
  '2027-01-01': RH('p2d-tendon-iso'), '2027-01-02': RH('p2d-tendon-iso'), '2027-01-03': RH('p2d-tendon-iso'),
  '2027-01-05': RH('p2d-tendon-lent'), '2027-01-07': RH('p2d-tendon-lent'), '2027-01-09': RH('p2d-tendon-lent'),
};
/** Add the optional tendon item to a plan day (no-op if it's already there). */
export function withTendon(day) {
  const it = TENDON_DAYS[day.date];
  if (!it || (day.items || []).some((i) => i.kind === 'rehab')) return null;
  return { ...day, items: [...(day.items || []), { ...it }], note: [day.note, TENDON_NOTE].filter(Boolean).join(' ') };
}
