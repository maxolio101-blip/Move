// "Résistance courte" climbing session: per route a grade and 3 climbs (% of
// the route, step 10), 10-min timer between routes, elbow pain at the end.
// Every tap is saved; the session survives the app being closed.
import { h } from '../ui/dom.js';
import { t } from '../strings.js';
import { openSheet, closeSheet, toast, setSheetDismissible } from '../ui/shell.js';
import { createStack } from '../ui/stack.js';
import { uid } from '../db.js';
import { toISODate, fromISODate, addDays, formatDay, formatDuration } from '../lib/date.js';
import { GRADES } from '../lib/model.js';
import {
  PCTS, REST_BETWEEN_ROUTES, ELBOW_STOP_ABOVE, newResistance, routeTotal, sessionTotal, sessionMax,
  routeComplete, formatRoutes, bestSent, firstOpenRoute, lastGrades, pendingMorningPain,
} from '../lib/climb.js';
import { getAllClimbs, getClimb, saveClimb, getActiveClimbId, setActiveClimbId } from '../repo.js';
import { unlockAudio, beep, keepAwake } from '../ui/sound.js';
import { restRemaining } from '../lib/workout.js';

let onChangeCb = () => {};
export function setResistanceChangeHandler(fn) { onChangeCb = fn; }

/** Start a new session (routes from the plan) or resume the one in progress. */
export async function startOrResumeResistance({ routes = 3, physio = false } = {}) {
  const activeId = await getActiveClimbId();
  let session = activeId ? await getClimb(activeId) : null;
  if (!session || !session.draft) {
    session = { ...newResistance({ id: uid(), date: toISODate(), routes, now: Date.now(), lastGrades: lastGrades(await getAllClimbs()) }), physio };
    await saveClimb(session);
    await setActiveClimbId(session.id);
    onChangeCb();
  }
  const stack = createStack({ onEmpty: closeSheet });
  stack.push(sessionView(stack, session));
  openSheet(stack.el, { label: t('res.title'), dismissible: false, onClose: () => onChangeCb() });
  setSheetDismissible(false);
}

function sessionView(stack, session) {
  let ticker = null;
  let wasRunning = false;
  const root = h('div', { class: 'workout res' });
  const persist = () => saveClimb(structuredClone(session)).catch(() => toast(t('wk.saveError')));
  const totalEl = h('span', { class: 'res-total__value num' });
  const routesEl = h('div', { class: 'wk-blocks' });

  // -- rest bar (10 min between routes) --
  const restLabel = h('span', { class: 'rest__label' });
  const restValue = h('span', { class: 'rest__value num' });
  const restFill = h('span', { class: 'rest__fill' });
  const adj = (d) => () => {
    if (!session.restEndsAt) return;
    session.restEndsAt = Math.max(Date.now(), session.restEndsAt + d * 1000);
    session.restTotal = Math.max(60, (session.restTotal || REST_BETWEEN_ROUTES) + d);
    persist(); tick();
  };
  const restEl = h('div', { class: 'rest', role: 'timer', hidden: true },
    h('span', { class: 'rest__track', 'aria-hidden': 'true' }, restFill),
    h('button', { class: 'rest__btn', type: 'button', onclick: adj(-60), 'aria-label': t('res.minus1') }, '−1′'),
    h('div', { class: 'rest__center' }, restLabel, restValue),
    h('button', { class: 'rest__btn', type: 'button', onclick: adj(60), 'aria-label': t('res.plus1') }, '+1′'),
    h('button', { class: 'rest__btn rest__btn--skip', type: 'button', 'aria-label': t('wk.restSkip'), onclick: () => { session.restEndsAt = null; persist(); tick(); } }, '✕'));

  function tick() {
    const now = Date.now();
    if (!session.restEndsAt) { restEl.hidden = true; wasRunning = false; return; }
    const left = restRemaining(session.restEndsAt, now);
    if (left <= 0 && now - session.restEndsAt > 120000) { session.restEndsAt = null; persist(); restEl.hidden = true; return; }
    restEl.hidden = false;
    const done = left <= 0;
    restEl.classList.toggle('is-done', done);
    restLabel.textContent = done ? t('res.nextRoute') : t('res.restRoutes');
    restValue.textContent = done ? t('wk.go') : formatDuration(left * 1000);
    restFill.style.transform = `scaleX(${done ? 1 : Math.max(0, Math.min(1, left / (session.restTotal || REST_BETWEEN_ROUTES)))})`;
    if (done && wasRunning) beep();
    wasRunning = !done;
  }

  function paintTotal() {
    totalEl.textContent = `${formatRoutes(sessionTotal(session))} / ${sessionMax(session)}`;
  }

  // -- one route --
  function renderRoute(ri) {
    const route = session.routes[ri];
    const tot = h('span', { class: 'res-route__total num' }, `${formatRoutes(routeTotal(route))} / 3`);
    const grade = h('select', { class: 'input select num res-grade', 'aria-label': `${t('res.route')} ${ri + 1} — ${t('res.grade')}` },
      GRADES.map((g) => h('option', { value: g, selected: route.grade === g || null }, g)));
    grade.addEventListener('change', () => { route.grade = grade.value; persist(); });

    const climbRow = (ci) => {
      const out = h('span', { class: 'res-climb__value num' }, route.climbs[ci] == null ? '—' : `${route.climbs[ci]} %`);
      const grid = h('div', { class: 'pct-grid', role: 'radiogroup', 'aria-label': `${t('res.route')} ${ri + 1}, ${t('res.climb')} ${ci + 1}` },
        PCTS.map((p) => h('button', {
          type: 'button', role: 'radio', class: 'pct', 'aria-checked': String(route.climbs[ci] === p),
          onclick: (e) => {
            unlockAudio();
            const wasComplete = routeComplete(route);
            route.climbs[ci] = p;
            grid.querySelectorAll('.pct').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
            out.textContent = `${p} %`;
            tot.textContent = `${formatRoutes(routeTotal(route))} / 3`;
            paintTotal();
            // Route just completed, and it isn't the last one: 10-min timer.
            if (!wasComplete && routeComplete(route) && ri < session.routes.length - 1) {
              session.restEndsAt = Date.now() + REST_BETWEEN_ROUTES * 1000;
              session.restTotal = REST_BETWEEN_ROUTES;
              setTimeout(() => routesEl.querySelector(`[data-route="${ri + 1}"]`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 250);
            }
            persist(); tick();
          },
        }, String(p))));
      return h('div', { class: 'res-climb' },
        h('div', { class: 'res-climb__head' }, h('span', { class: 'res-climb__label' }, `${t('res.climb')} ${ci + 1}`), out),
        grid);
    };

    return h('section', { class: 'block', 'data-route': ri, 'aria-labelledby': `rt-${ri}` },
      h('header', { class: 'block__head' },
        h('div', { class: 'block__titles' },
          h('h3', { class: 'block__name', id: `rt-${ri}` }, `${t('res.route')} ${ri + 1}`),
          h('p', { class: 'block__sub' }, t('res.routeHint'))),
        tot),
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, t('res.grade')), grade),
      [0, 1, 2].map(climbRow));
  }

  // -- elbow pain at the end --
  function painCard() {
    const warn = h('p', { class: 'res-warn', role: 'alert', hidden: !(session.elbowPain > ELBOW_STOP_ABOVE) }, t('res.painStop'));
    const grid = h('div', { class: 'pain-grid', role: 'radiogroup', 'aria-label': t('res.pain') },
      Array.from({ length: 11 }, (_, n) => h('button', {
        type: 'button', role: 'radio', class: `pct${n > ELBOW_STOP_ABOVE ? ' pct--warn' : ''}`, 'aria-checked': String(session.elbowPain === n),
        onclick: (e) => {
          session.elbowPain = n;
          grid.querySelectorAll('.pct').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
          warn.hidden = !(n > ELBOW_STOP_ABOVE);
          persist();
        },
      }, String(n))));
    return h('section', { class: 'card' },
      h('h3', { class: 'card__title' }, t('res.pain')),
      grid, warn);
  }

  async function finish() {
    if (session.elbowPain == null && !confirm(t('res.noPain'))) return;
    if (!confirm(t('res.finishConfirm'))) return;
    session.draft = false;
    session.endedAt = Date.now();
    session.restEndsAt = null;
    session.grade = bestSent(session);
    await saveClimb(structuredClone(session));
    await setActiveClimbId(null);
    stop();
    keepAwake(false);
    toast(`${t('res.saved')} · ${formatRoutes(sessionTotal(session))} / ${sessionMax(session)}`);
    closeSheet();
  }

  async function discard() {
    if (!confirm(t('res.discardConfirm'))) return;
    const { del } = await import('../db.js');
    await del('climbs', session.id);
    await setActiveClimbId(null);
    stop(); keepAwake(false);
    closeSheet();
    toast(t('wk.discarded'));
  }

  const start = () => { stop(); tick(); ticker = setInterval(tick, 500); keepAwake(true); };
  const stop = () => { clearInterval(ticker); ticker = null; };

  root.append(...[
    session.physio && h('p', { class: 'physio-badge', role: 'note' }, t('res.physio')),
    h('div', { class: 'res-total' }, h('span', { class: 'wk-timer__label' }, t('res.total')), totalEl),
    h('p', { class: 'plan-card__hint' }, t('res.warmup')),
    routesEl,
    painCard(),
    h('p', { class: 'plan-card__hint' }, t('res.cooldown')),
    h('button', { class: 'btn btn--danger btn--block', type: 'button', onclick: discard }, t('res.discard')),
    restEl].filter(Boolean));

  return {
    title: session.routes.length === 3 ? t('res.title') : `${t('res.title')} · ${session.routes.length} ${t('res.routes')}`,
    leading: { label: t('wk.hide'), onClick: () => { stop(); keepAwake(false); closeSheet(); } },
    trailing: { label: t('wk.finish'), strong: true, onClick: finish },
    onShow: () => {
      routesEl.replaceChildren(...session.routes.map((_, i) => renderRoute(i)));
      paintTotal();
      start();
      const open = firstOpenRoute(session);
      if (open > 0) requestAnimationFrame(() => routesEl.querySelector(`[data-route="${open}"]`)?.scrollIntoView({ block: 'start' }));
    },
    render: () => root,
  };
}

/** Today card: elbow pain the morning after a Résistance courte session. */
export async function morningPainCard(onDone) {
  const today = toISODate();
  const s = pendingMorningPain(await getAllClimbs(), today);
  if (!s) return null;
  const warn = h('p', { class: 'res-warn', role: 'alert', hidden: true }, t('res.morningStop'));
  const grid = h('div', { class: 'pain-grid', role: 'radiogroup', 'aria-label': t('res.morning') },
    Array.from({ length: 11 }, (_, n) => h('button', {
      type: 'button', role: 'radio', class: `pct${n > ELBOW_STOP_ABOVE ? ' pct--warn' : ''}`, 'aria-checked': 'false',
      onclick: async (e) => {
        grid.querySelectorAll('.pct').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
        await saveClimb({ ...s, elbowPainNext: n });
        warn.hidden = !(n > ELBOW_STOP_ABOVE);
        toast(`${t('res.morningSaved')} · ${n}/10`);
        if (n <= ELBOW_STOP_ABOVE) setTimeout(() => onDone?.(), 900);
      },
    }, String(n))));
  return h('section', { class: 'card card--warn', 'aria-label': t('res.morning') },
    h('strong', {}, t('res.morning')),
    h('p', {}, `${t('res.after')} ${formatDay(fromISODate(s.date), false)}${s.elbowPain != null ? ` (${t('res.evening')} ${s.elbowPain}/10)` : ''}`),
    grid, warn);
}
