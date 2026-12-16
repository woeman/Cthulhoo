import { loadAscentLog } from '../game/storage';
import { h } from './dom';

const guardians = ['The Cathedral Sleeper', 'The Sexton', 'The Hollow Saint', 'The Mourning Veil', 'The False Harbour'];

// An engraved moon lifting out of the water. Take the ink of the surrounding chart.
const tide = `<svg aria-hidden="true" viewBox="0 0 84 58" fill="none" stroke="currentColor" stroke-linecap="round">
  <path d="M24 30a18 18 0 1 1 36 0M20 26a22 22 0 0 1 44 0" stroke-dasharray="1 2" opacity=".7"/>
  <path d="M28 30a14.5 14.5 0 1 1 28 0M29 28a13 13 0 0 1 13-14"/>
  <path d="M44 12c-6 4-7 10-3 15 4 4 11 3 15-1a14 14 0 0 0-12-14Z" fill="currentColor" stroke="none"/>
  <path d="M42 1v5m-14-3 3 6m-14 1 7 6M8 19l12 4M4 27l15 1M56 3l-3 6m14 1-7 6m16 3-12 4m16 4-15 1"/>
  <path d="M2 34q8 2 13-1t11-1 11 1 12-1 12 1 11-1 10 1M9 38l10-1 4-2 8 2 7-1m8 0 8-1 9 2 11-1M16 41l8-1 7 2 5-1m14 0 10-1 8 1M24 45l10 1m18-1 9-1M31 50h6m12 0h5"/>
  <path d="M39 34h8m-10 5h12m-10 4h6m-9 4h11m-7 4h4m-3 4h2" stroke-width="1.6"/>
</svg>`;

/** The daily descent only gets a line after today's escape. The Logbook keeps the full register. */
export function ascentLedger(daily = false): HTMLElement | null {
  const log = loadAscentLog();
  if (!log || (daily && !log.today)) return null;
  const ink = h('span', { class: 'insight-tide', 'aria-hidden': 'true', html: tide });
  if (daily) return h('p', { class: 'insight-day' }, ink, `The Ascent · +${log.today} Insight today`);

  const heading = [
    ink,
    h('span', { class: 'insight-label' }, 'The Ascent',
      h('span', { class: 'insight-today' }, log.today ? `+${log.today} today` : 'No ascent today')),
    h('span', { class: 'insight-total' }, log.total.toLocaleString('en-AU'),
      h('span', { class: 'insight-unit' }, 'Career Insight')),
  ];
  if (!log.recent.length) return h('div', { class: 'insight-log' }, h('div', { class: 'insight-head' }, ...heading));

  const date = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return h('details', { class: 'insight-log' },
    h('summary', { class: 'insight-head' }, ...heading, h('span', { class: 'visually-hidden' }, 'Recent ascents')),
    h('ol', { class: 'insight-list', 'aria-label': 'Recent ascents', role: 'list' },
      ...log.recent.map((win) => h('li', {},
        h('time', { datetime: win.day, title: win.day }, date.format(new Date(win.day + 'T00:00Z'))),
        h('span', {}, guardians[win.chosen]),
        h('span', {}, `+${win.points}`, h('span', { class: 'visually-hidden' }, ' Insight')),
      )),
    ),
  );
}
