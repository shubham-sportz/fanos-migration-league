/* Leadership watch: deterministic rules over the live tracker (no AI).
   Adapted from NEXUS W1-W6. Each observation says what kind of claim it makes:
     CONFIRMED_PROBLEM  true of the record itself (a dated item whose date has passed and is still open)
     VERIFY             needs a fact the data does not hold (an action past due with no completion recorded)
     COVERAGE_GAP       the data cannot establish the state (blocked with no committed date, no owner)
   Ranking, no weighted score: time band (3 overdue up to 14 days, 2 due within 3 days, 1 overdue longer, 0 no date),
   then wave impact (Wave 1 > 2 > 3), then days late. */
import { isoToday } from './store.js';

const DAY = 86400000;
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
export const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
const impact = (wave) => ({ 'Wave 1': 2, 'Wave 2': 1 }[wave] || 0);
export const GROUPS = [
  ['unblock', 'Unblock', 'Blockers that are late or have no committed date'],
  ['chase', 'Chase', 'Overdue tasks and actions'],
  ['watch', 'Watch', 'Due within 3 days, or nobody on it'],
];

export function observe({ items, blockers, actions }, today = isoToday()) {
  const out = [];
  const push = (o) => out.push({ ...o, impact: o.wave ? impact(o.wave) : 0 });
  const open = (x) => x.status !== 'Completed';
  const band = (late) => (late > 14 ? 1 : 3);

  items.filter((t) => t.item && open(t)).forEach((t) => {
    const where = `${t.client} · ${t.item}`;
    if (t.endDate && t.endDate < today) {
      const late = daysBetween(t.endDate, today);
      push({ id: `W1:${t.client}|${t.item}`, rule: 'W1', group: 'chase', cls: 'CONFIRMED_PROBLEM', title: where, reason: `End date ${t.endDate} has passed; still ${t.status}.`, owner: t.assignee, wave: t.wave, client: t.client, late, band: band(late), kind: 'task' });
    } else if (t.endDate && daysBetween(today, t.endDate) <= 3) {
      push({ id: `W6:${t.client}|${t.item}`, rule: 'W6', group: 'watch', cls: 'CONFIRMED_PROBLEM', title: where, reason: `Due ${daysBetween(today, t.endDate) === 0 ? 'today' : `in ${daysBetween(today, t.endDate)}d`} (${t.endDate}); ${t.status}.`, owner: t.assignee, wave: t.wave, client: t.client, late: 0, band: 2, kind: 'task' });
    }
    if (!t.assignee) push({ id: `W7:${t.client}|${t.item}`, rule: 'W7', group: 'watch', cls: 'COVERAGE_GAP', title: where, reason: `No assignee, status ${t.status}${t.dependencyStatus && t.dependencyStatus !== 'None' ? ` (${t.dependencyStatus})` : ''}.`, owner: '', wave: t.wave, client: t.client, late: 0, band: 0, kind: 'task' });
  });

  blockers.filter(open).forEach((b) => {
    const where = `${b.client} · ${b.item}`;
    if (b.endDate && b.endDate < today) {
      const late = daysBetween(b.endDate, today);
      push({ id: `W5:${b.id}`, rule: 'W5', group: 'unblock', cls: 'CONFIRMED_PROBLEM', title: where, reason: `Expected ${b.endDate}, still ${b.status}.${b.blocks ? ` Blocks: ${b.blocks}.` : ''}`, owner: b.owner, wave: null, client: b.client, late, band: band(late), kind: 'blocker' });
    } else if (b.status === 'Blocked' && !b.endDate) {
      push({ id: `W2:${b.id}`, rule: 'W2', group: 'unblock', cls: 'COVERAGE_GAP', title: where, reason: `Blocked with no committed date.${b.blocks ? ` Blocks: ${b.blocks}.` : ''}`, owner: b.owner, wave: null, client: b.client, late: 0, band: 0, kind: 'blocker' });
    } else if (b.endDate && daysBetween(today, b.endDate) <= 3) {
      push({ id: `W6:${b.id}`, rule: 'W6', group: 'watch', cls: 'CONFIRMED_PROBLEM', title: where, reason: `Dependency due ${b.endDate}; ${b.status}.`, owner: b.owner, wave: null, client: b.client, late: 0, band: 2, kind: 'blocker' });
    }
  });

  actions.filter((a) => a.status !== 'Done' && a.due && a.due < today).forEach((a) => {
    const late = daysBetween(a.due, today);
    push({ id: `W3:${a.date}${a.id}`, rule: 'W3', group: 'chase', cls: 'VERIFY', title: `${a.owner} · ${a.text}`, reason: `Standup action (${a.date}) was due ${a.due}; no completion recorded.`, owner: a.owner, wave: null, client: a.project, late, band: band(late), kind: 'action' });
  });

  return out.sort((a, b) => b.band - a.band || b.impact - a.impact || b.late - a.late || a.id.localeCompare(b.id));
}
