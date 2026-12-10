// Settings: summary & backup, weight goal, weekly targets, workout defaults,
// weight increments, theme, storage, about.
import { h } from '../ui/dom.js';
import { t } from '../strings.js';
import { getKV, storageEstimate } from '../db.js';
import { updateSettings } from '../repo.js';
import { parseLoad, parseReps, formatLoad } from '../lib/workout.js';
import { toast } from '../ui/shell.js';
import { withDefaults, EQUIPMENT } from '../lib/model.js';
import { applyTheme } from '../ui/theme.js';
import { formatDay } from '../lib/date.js';
import { APP_VERSION } from '../version.js';
import { summarySection, exportBackup, startImport } from './export.js';

export async function renderSettings({ standalone, onThemeChange, onGoalChange }) {
  const body = document.getElementById('settings-body');
  const settings = withDefaults(await getKV('settings'));
  const meta = (await getKV('meta')) || {};
  const est = await storageEstimate();
  const rerender = () => renderSettings({ standalone, onThemeChange, onGoalChange });
  const current = async () => withDefaults(await getKV('settings'));

  const row = (label, value) => h('div', { class: 'list__row' },
    h('span', { class: 'list__label' }, label),
    h('span', { class: 'list__value num' }, value));

  /** Inline numeric input bound to a settings path. */
  const numberRow = ({ id, label, value, parse, fmt, min, max, mode = 'decimal', save }) => {
    const input = h('input', { class: 'input input--inline num', id, inputmode: mode, autocomplete: 'off', enterkeyhint: 'done', value: fmt(value) });
    input.addEventListener('focus', () => setTimeout(() => input.select(), 0));
    input.addEventListener('change', async () => {
      const v = parse(input.value);
      if (v == null || v < min || v > max) { input.value = fmt(value); toast(t('settings.invalid')); return; }
      value = v;
      input.value = fmt(v);
      await save(v, await current());
      toast(t('settings.saved'));
    });
    return h('div', { class: 'list__row' }, h('label', { class: 'list__label', for: id }, label), input);
  };

  // -- Backup --
  const last = settings.lastBackupAt ? new Date(settings.lastBackupAt) : null;
  const backupList = h('div', { class: 'list' },
    row(t('backup.last'), last ? formatDay(last) : t('backup.never')),
    h('div', { class: 'list__stack' },
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn btn--primary', type: 'button', onclick: async () => { if (await exportBackup()) rerender(); } }, t('backup.full')),
        h('button', { class: 'btn btn--secondary', type: 'button', onclick: startImport }, t('backup.import'))),
      h('p', { class: 'hint' }, t('backup.hint'))));

  // -- Weight goal --
  const goalRow = (key, label) => numberRow({
    id: `goal-${key}`, label, value: settings.weightGoal[key], parse: parseLoad, fmt: formatLoad, min: 20, max: 300,
    save: async (v, cur) => { await updateSettings({ weightGoal: { ...cur.weightGoal, [key]: v } }); onGoalChange?.(); },
  });

  // -- Weekly targets (used for weeks without a plan) --
  const targetRow = (key, label) => numberRow({
    id: `tg-${key}`, label, value: settings.weeklyTargets[key], parse: parseReps, fmt: String, min: 0, max: 14, mode: 'numeric',
    save: async (v, cur) => { await updateSettings({ weeklyTargets: { ...cur.weeklyTargets, [key]: v } }); onGoalChange?.(); },
  });

  // -- Rest timer default (stepper, 15 s steps) --
  let rest = settings.restTimerSec;
  const restOut = h('span', { class: 'stepper__value num', role: 'status', 'aria-live': 'polite' });
  const paintRest = () => { restOut.textContent = rest % 60 ? `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}` : `${rest / 60} min`; };
  paintRest();
  const stepRest = (d) => async () => {
    rest = Math.max(30, Math.min(300, rest + d)); paintRest();
    await updateSettings({ restTimerSec: rest });
  };
  const restRow = h('div', { class: 'list__row' },
    h('span', { class: 'list__label' }, t('settings.restDefault')),
    h('div', { class: 'stepper stepper--compact', role: 'group', 'aria-label': t('settings.restDefault') },
      h('button', { class: 'stepper__btn', type: 'button', 'aria-label': '− 15 s', onclick: stepRest(-15) }, '−'),
      restOut,
      h('button', { class: 'stepper__btn', type: 'button', 'aria-label': '+ 15 s', onclick: stepRest(15) }, '+')));

  // -- Increments per equipment --
  const incRow = (eq) => numberRow({
    id: `inc-${eq}`, label: t(`equipment.${eq}`), value: settings.increments[eq], parse: parseLoad, fmt: (v) => `${formatLoad(v)}`, min: 0.25, max: 50,
    save: async (v, cur) => { await updateSettings({ increments: { ...cur.increments, [eq]: v } }); },
  });

  // -- Theme --
  const seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('settings.theme') },
    ['system', 'light', 'dark'].map((mode) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(settings.theme === mode),
      onclick: async (e) => {
        seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
        applyTheme(mode);
        await updateSettings({ theme: mode });
        onThemeChange?.();
      },
    }, t(`settings.theme${mode[0].toUpperCase()}${mode.slice(1)}`))));

  const persisted = meta.persisted === true ? t('settings.granted')
    : meta.persisted === false ? t('settings.notGranted') : t('settings.unknown');
  const used = est?.usage != null ? `${(est.usage / 1024).toFixed(0)} KB` : '—';

  body.replaceChildren(
    h('h2', { class: 'section-label' }, t('export.title')),
    summarySection(),

    h('h2', { class: 'section-label' }, t('backup.title')),
    backupList,

    h('h2', { class: 'section-label' }, t('settings.goal')),
    h('div', { class: 'list' }, goalRow('start', t('settings.goalStart')), goalRow('target', t('settings.goalTarget'))),

    h('h2', { class: 'section-label' }, t('settings.targets')),
    h('div', { class: 'list' },
      targetRow('gym', t('settings.tGym')),
      targetRow('gymWithTwoClimbs', t('settings.tGym2')),
      targetRow('climbing', t('settings.tClimb')),
      targetRow('swim', t('settings.tSwim'))),
    h('p', { class: 'hint section-hint' }, t('settings.targetsHint')),

    h('h2', { class: 'section-label' }, t('settings.workout')),
    h('div', { class: 'list' }, restRow),
    h('h2', { class: 'section-label' }, t('settings.increments')),
    h('div', { class: 'list' }, EQUIPMENT.map(incRow)),
    h('p', { class: 'hint section-hint' }, t('settings.incrementsHint')),

    h('h2', { class: 'section-label' }, t('settings.appearance')),
    h('div', { class: 'list' }, h('div', { class: 'list__stack' }, seg)),

    h('h2', { class: 'section-label' }, t('settings.storage')),
    h('div', { class: 'list' }, row(t('settings.persistent'), persisted), row(t('settings.used'), used)),

    h('h2', { class: 'section-label' }, t('settings.about')),
    h('div', { class: 'list' },
      row(t('settings.version'), APP_VERSION),
      row(t('settings.mode'), standalone ? t('settings.modeStandalone') : t('settings.modeBrowser'))),
  );
}
