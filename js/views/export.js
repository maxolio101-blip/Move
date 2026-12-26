// Copy summary, full backup (Share sheet → Files / iCloud Drive, or download),
// import with preview + explicit confirmation, backup reminder.
import { h } from '../ui/dom.js';
import { t } from '../strings.js';
import { toast, openSheet, closeSheet } from '../ui/shell.js';
import { createStack } from '../ui/stack.js';
import { dumpAll, restoreAll, getAll, getKV, SCHEMA_VERSION } from '../db.js';
import { buildBackup, backupFilename, validateBackup, backupAgeDays } from '../lib/backup.js';
import { buildSummary } from '../lib/summary.js';
import { consistency } from '../lib/scores.js';
import { toISODate, formatDay } from '../lib/date.js';
import { HABITS } from '../lib/model.js';
import { loadSettings, updateSettings, exerciseMap } from '../repo.js';
import { APP_VERSION } from '../version.js';

// ---- Summary ------------------------------------------------------------

export async function summaryText(period) {
  const [strength, climbs, swims, habits, weights, plan, settings, exMap] = await Promise.all([
    getAll('strength'), getAll('climbs'), getAll('swims'), getAll('habits'), getAll('weights'), getAll('plan'),
    loadSettings(), exerciseMap(),
  ]);
  const today = toISODate();
  const data = { strength, climbs: climbs.filter((c) => !c.draft), swims, habits, weights, plan };
  return buildSummary(data, {
    period, todayISO: today, settings, exMap,
    habitLabels: Object.fromEntries(HABITS.map((k) => [k, t(`habits.${k}`)])),
    consistency: consistency({ strength, climbs, swims }, settings.weeklyTargets, today, plan),
  });
}

export function summarySection() {
  let period = 'thisWeek';
  const pre = h('pre', { class: 'summary-preview num', tabindex: '0', 'aria-label': t('export.preview') });
  const refresh = async () => { pre.textContent = await summaryText(period); };

  const seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('export.period') },
    ['thisWeek', 'lastWeek', 'thisMonth'].map((p) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(p === period),
      onclick: (e) => {
        period = p;
        seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
        refresh();
      },
    }, t(`export.${p}`))));

  const copy = async () => {
    try { await navigator.clipboard.writeText(pre.textContent); toast(t('export.copied')); }
    catch { toast(t('export.copyFailed'), 3000); }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try { await navigator.share({ text: pre.textContent }); }
    catch (e) { if (e?.name !== 'AbortError') copy(); }
  };

  refresh();
  return h('div', { class: 'list' }, h('div', { class: 'list__stack' },
    seg, pre,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn--primary', type: 'button', onclick: copy }, t('export.copy')),
      h('button', { class: 'btn btn--secondary', type: 'button', onclick: share }, t('export.share')))));
}

// ---- Backup -------------------------------------------------------------

/** Save a full JSON backup. Returns true when it was handed to the Share sheet or downloaded. */
export async function exportBackup() {
  const previous = (await loadSettings()).lastBackupAt;
  const now = new Date();
  await updateSettings({ lastBackupAt: now.getTime() });       // the backup carries its own date
  const json = JSON.stringify(buildBackup(await dumpAll(), { schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, now }), null, 1);
  const name = backupFilename(now);
  const file = new File([json], name, { type: 'application/json' });

  const download = () => {
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  try {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
      } catch (e) {
        // The tap's permission to open the Share sheet can expire while the data
        // is gathered; downloading still works and lands in Files › Downloads.
        if (e?.name === 'NotAllowedError') download(); else throw e;
      }
    } else {
      download();
    }
    toast(t('backup.done'));
    return true;
  } catch (e) {
    await updateSettings({ lastBackupAt: previous });          // cancelled: nothing was saved
    if (e?.name !== 'AbortError') toast(t('backup.failed'), 3000);
    return false;
  }
}

/** File picker → preview → explicit confirmation → replace everything → reload. */
export function startImport() {
  const input = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    const res = validateBackup(await f.text(), SCHEMA_VERSION);
    if (!res.ok) { toast(t(res.error), 4000); return; }
    openPreview(res, f.name);
  });
  document.body.append(input);
  input.click();
}

function openPreview(res, filename) {
  const c = res.counts;
  const when = res.exportedAt ? new Date(res.exportedAt) : null;
  const row = (label, value) => h('div', { class: 'list__row' }, h('span', { class: 'list__label' }, label), h('span', { class: 'list__value num' }, String(value)));
  const stack = createStack({ onEmpty: closeSheet });

  const confirmBtn = h('button', {
    class: 'btn btn--danger-fill btn--lg btn--block', type: 'button',
    onclick: async () => {
      if (!confirm(t('backup.confirmFinal'))) return;
      confirmBtn.disabled = true;
      try {
        await restoreAll(res.backup.stores);
        toast(t('backup.restored'));
        setTimeout(() => location.reload(), 600);
      } catch {
        confirmBtn.disabled = false;
        toast(t('backup.restoreFailed'), 4000);
      }
    },
  }, t('backup.replace'));

  stack.push({
    title: t('backup.importTitle'),
    leading: { label: t('common.cancel'), onClick: closeSheet },
    render: () => h('div', { class: 'sheet__body' },
      h('p', { class: 'hint' }, filename),
      h('div', { class: 'list' },
        row(t('backup.exportedAt'), when ? `${formatDay(when)} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}` : '—'),
        row(t('backup.cStrength'), c.strength), row(t('backup.cClimbs'), c.climbs), row(t('backup.cSwims'), c.swims),
        row(t('backup.cWeights'), c.weights), row(t('backup.cHabits'), c.habits),
        row(t('backup.cTemplates'), c.templates), row(t('backup.cPlan'), c.plan)),
      h('div', { class: 'card card--warn', role: 'note' }, h('strong', {}, t('backup.warnTitle')), h('p', {}, t('backup.warnBody'))),
      h('button', { class: 'btn btn--secondary btn--block', type: 'button', onclick: () => exportBackup() }, t('backup.saveCurrentFirst')),
      confirmBtn),
  });
  openSheet(stack.el, { label: t('backup.importTitle') });
}

// ---- Reminder -----------------------------------------------------------

/** A card for Today when the last backup is older than 7 days (and there is data to lose). */
export async function backupReminderCard(onDone) {
  const [settings, meta, s, w] = await Promise.all([loadSettings(), getKV('meta'), getAll('strength'), getAll('weights')]);
  if (!s.length && !w.length) return null;
  const days = backupAgeDays(settings.lastBackupAt, meta?.seededAt);
  if (days < 7) return null;
  try { if (sessionStorage.getItem('move.backupSnooze') === toISODate()) return null; } catch { /* ignore */ }

  const card = h('section', { class: 'card card--warn backup-card', role: 'note' },
    h('strong', {}, settings.lastBackupAt ? t('backup.reminderAge').replace('{n}', days) : t('backup.reminderNever')),
    h('p', {}, t('backup.reminderBody')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn--climb', type: 'button', onclick: async () => { if (await exportBackup()) { card.remove(); onDone?.(); } } }, t('backup.now')),
      h('button', {
        class: 'btn btn--secondary', type: 'button',
        onclick: () => { try { sessionStorage.setItem('move.backupSnooze', toISODate()); } catch { /* ignore */ } card.remove(); },
      }, t('backup.later'))));
  return card;
}
