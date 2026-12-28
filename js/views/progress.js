// Progress tab — "Résistance courte": total climbed per session (with the
// grades), and route by route at one grade to compare like with like.
// Inline SVG, one series in the climbing colour; tap a bar for its details;
// a table view under each chart.
import { h } from '../ui/dom.js';
import { t } from '../strings.js';
import { getAllClimbs } from '../repo.js';
import { fromISODate } from '../lib/date.js';
import { resistanceSeries, routesAtGrade, gradesUsed, formatRoutes } from '../lib/climb.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  kids.flat().forEach((k) => el.append(k instanceof Node ? k : document.createTextNode(String(k))));
  return el;
};
const dm = (iso) => { const d = fromISODate(iso); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`; };
const gradesLabel = (g) => (g.every((x) => x === g[0]) ? `${g[0]} ×${g.length}` : g.join(' · '));

let selectedGrade = null;

export async function renderProgress() {
  const body = document.getElementById('progress-body');
  const climbs = await getAllClimbs();
  const series = resistanceSeries(climbs);
  if (!series.length) {
    body.replaceChildren(h('div', { class: 'empty' }, t('prog.empty')));
    return;
  }
  const grades = gradesUsed(climbs);
  if (!grades.includes(selectedGrade)) selectedGrade = grades.includes('6a+') ? '6a+' : grades[0];
  body.replaceChildren(totalsCard(series), gradeCard(climbs, grades));
}

/**
 * Bar chart: one bar per item, value 0..max on a single axis.
 * items: [{ key, value, max, label, sub, detail }]
 */
function barChart(items, yMax, ariaLabel, onSelect) {
  const W = 340, H = 210, L = 30, R = 8, T = 16, B = 44;
  const pw = W - L - R, ph = H - T - B;
  const n = items.length;
  const slot = pw / Math.max(n, 1);
  const bw = Math.min(28, slot * 0.6);
  const y = (v) => T + ph - (v / yMax) * ph;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': ariaLabel });

  // grid + axis labels (recessive)
  const step = yMax <= 3 ? 1 : 3;
  for (let v = 0; v <= yMax; v += step) {
    svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? 'chart__base' : 'chart__grid' }));
    svg.append(s('text', { x: L - 6, y: y(v) + 4, class: 'chart__tick', 'text-anchor': 'end' }, String(v)));
  }

  items.forEach((it, i) => {
    const cx = L + slot * i + slot / 2;
    const g = s('g', { class: 'chart__bar', tabindex: '0', role: 'button', 'aria-label': it.detail });
    // max available for this item (2-route sessions: 6) as a faint track
    if (it.max < yMax) g.append(s('rect', { x: cx - bw / 2, y: y(it.max), width: bw, height: ph - (y(it.max) - T), rx: 4, class: 'chart__track' }));
    const top = y(it.value), hgt = Math.max(0, T + ph - top);
    // rounded top only: path with 4px radius at the data end
    const r = Math.min(4, hgt / 2, bw / 2);
    const x0 = cx - bw / 2, x1 = cx + bw / 2, yb = T + ph;
    if (hgt > 0) g.append(s('path', { d: `M${x0},${yb} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${yb} Z`, class: 'chart__fill' }));
    g.append(s('rect', { x: L + slot * i, y: T, width: slot, height: ph + B, class: 'chart__hit' }));    // big hit target
    g.append(s('text', { x: cx, y: yb + 15, class: 'chart__tick', 'text-anchor': 'middle' }, it.label));
    if (it.sub) g.append(s('text', { x: cx, y: yb + 29, class: 'chart__tick chart__tick--sub', 'text-anchor': 'middle' }, it.sub));
    const pick = () => { svg.querySelectorAll('.chart__bar').forEach((b) => b.classList.toggle('is-active', b === g)); onSelect(it); };
    g.addEventListener('click', pick);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    svg.append(g);
  });
  // direct label on the latest bar only
  const last = items[n - 1];
  if (last) svg.append(s('text', { x: L + slot * (n - 1) + slot / 2, y: y(last.value) - 5, class: 'chart__value', 'text-anchor': 'middle' }, formatRoutes(last.value)));
  return svg;
}

function totalsCard(series) {
  const recent = series.slice(-10);
  const readout = h('p', { class: 'chart-readout num', 'aria-live': 'polite' });
  const show = (it) => { readout.textContent = it.detail; };
  const items = recent.map((x) => ({
    key: x.id, value: x.total, max: x.max, label: dm(x.date),
    sub: x.grades.every((g) => g === x.grades[0]) ? x.grades[0] : x.grades.length > 1 ? `${x.grades[0]}…` : x.grades[0],
    detail: `${dm(x.date)} · ${formatRoutes(x.total)} / ${x.max} ${t('prog.routes')} · ${gradesLabel(x.grades)}${x.elbowPain != null ? ` · ${t('prog.elbow')} ${x.elbowPain}/10` : ''}${x.elbowPainNext != null ? ` → ${x.elbowPainNext}/10 ${t('prog.nextDay')}` : ''}`,
  }));
  show(items[items.length - 1]);
  const table = h('details', { class: 'chart-table' },
    h('summary', {}, t('prog.table')),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, t('prog.date')), h('th', {}, t('prog.total')), h('th', {}, t('prog.grades')), h('th', {}, t('prog.elbow')), h('th', {}, t('prog.nextDay')))),
      h('tbody', {}, [...series].reverse().map((x) => h('tr', {},
        h('td', { class: 'num' }, dm(x.date)), h('td', { class: 'num' }, `${formatRoutes(x.total)} / ${x.max}`),
        h('td', { class: 'num' }, gradesLabel(x.grades)), h('td', { class: 'num' }, x.elbowPain != null ? `${x.elbowPain}/10` : '—'),
        h('td', { class: 'num' }, x.elbowPainNext != null ? `${x.elbowPainNext}/10` : '—'))))));
  return h('section', { class: 'card' },
    h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, t('prog.resTitle')), h('span', { class: 'card__meta' }, t('prog.perSession'))),
    readout,
    barChart(items, 9, t('prog.resTitle'), show),
    table);
}

function gradeCard(climbs, grades) {
  const readout = h('p', { class: 'chart-readout num', 'aria-live': 'polite' });
  const chartBox = h('div', {});
  const paint = () => {
    const routes = routesAtGrade(climbs, selectedGrade).slice(-12);
    const items = routes.map((r, i) => ({
      key: i, value: r.total, max: 3, label: dm(r.date), sub: null,
      detail: `${dm(r.date)} · ${selectedGrade} · ${formatRoutes(r.total)} / 3 · ${r.climbs.map((p) => `${p ?? 0} %`).join(' / ')}`,
    }));
    readout.textContent = items.length ? items[items.length - 1].detail : '';
    chartBox.replaceChildren(barChart(items, 3, `${t('prog.atGrade')} ${selectedGrade}`, (it) => { readout.textContent = it.detail; }));
  };
  const chips = h('div', { class: 'grade-chips', role: 'radiogroup', 'aria-label': t('prog.atGrade') },
    grades.map((g) => h('button', {
      type: 'button', role: 'radio', class: 'choice', 'aria-checked': String(g === selectedGrade),
      onclick: (e) => {
        selectedGrade = g;
        chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
        paint();
      },
    }, g)));
  paint();
  return h('section', { class: 'card' },
    h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, t('prog.atGrade')), h('span', { class: 'card__meta' }, t('prog.perRoute'))),
    chips, readout, chartBox);
}
