/* Daily log: one view per day (and project) built from data we already keep, plus leave history (log.json).
   Carry-forward is computed, not copied: an open question / blocker shows on every later day until it is closed. */
import thirdParty from '../data/thirdPartyLeave.json';
import log from '../data/log.json';
import intel from '../data/intel.json';
import questions from '../data/questions.json';
import standups from '../data/standups.json';
import gt from '../data/gt.json';
import generated from '../data/generated.json';

const FAMILY = { DCW: 'DC', DCA: 'DC' };
export const PROJECTS = [...new Set(Object.keys(generated.projects || {}).map((c) => FAMILY[c] || c))].sort();
const tok = (s) => (s || '').split(/[\s/,&+]+/).filter(Boolean).map((c) => FAMILY[c] || c);
export const matches = (project, filter) => !filter || tok(project).includes(filter);
export const DAY = 864e5;
export const addDays = (iso, n) => new Date(new Date(iso + 'T00:00:00Z').getTime() + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);

const first = (n) => (n || '').trim().split(/\s+/)[0].toLowerCase();
const leaveAll = (() => {
  const m = new Map(); // same person + start date = same leave, even if the name is written differently
  [...(log.leave || []), ...(intel.leave || []), ...(thirdParty.leave || [])].forEach((l) => { const k = `${first(l.person)}|${l.from}`; if (!m.has(k) || (l.to || '') > (m.get(k).to || '')) m.set(k, l); });
  return [...m.values()];
})();

const weekdays = (from, to) => { let n = 0; for (let d = from; d <= to; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) n++; } return n; };
/** Everyone's leave, oldest first by person: [{person, entries:[{from,to,days,note}], total}]. Past leave is never dropped (log.json is append-only). */
export function leaveHistory() {
  const rows = leaveAll.map((l) => ({ person: l.person, from: l.from, to: l.to || l.from, note: l.note || '' }));
  (gt.days || []).forEach((d) => (d.leave || []).forEach((l) => { if (!rows.some((r) => first(r.person) === first(l.name) && r.from <= d.date && r.to >= d.date)) rows.push({ person: l.name, from: d.date, to: d.date, note: l.note || '' }); }));
  const by = new Map();
  rows.forEach((r) => { const k = first(r.person); const e = by.get(k) || { person: r.person, entries: [] }; if (r.person.length > e.person.length) e.person = r.person; e.entries.push({ ...r, days: weekdays(r.from, r.to) }); by.set(k, e); });
  return [...by.values()].map((e) => ({ ...e, entries: e.entries.sort((a, b) => b.from.localeCompare(a.from)), total: e.entries.reduce((a, x) => a + x.days, 0) })).sort((a, b) => b.total - a.total || a.person.localeCompare(b.person));
}

export function dayData(date, project) {
  const away = leaveAll.filter((l) => l.from <= date && l.to >= date).map((l) => ({ ...l, project: l.project || null }));
  (gt.days || []).filter((d) => d.date === date).forEach((d) => (d.leave || []).forEach((l) => { const ex = away.find((a) => first(a.person) === first(l.name)); if (ex) ex.project = ex.project || 'GT'; else away.push({ person: l.name, note: l.note, project: 'GT', platform: l.platform }); }));
  const openQs = questions.items
    .filter((q) => q.askedOn <= date && (!q.resolved || q.resolved.date > date) && matches(q.project, project))
    .map((q) => ({ ...q, ageDays: daysBetween(q.askedOn, date) }));
  const resolvedToday = questions.items.filter((q) => q.resolved?.date === date && matches(q.project, project));
  const feed = intel.feed.filter((f) => matches(f.project, project));
  const blockers = feed.filter((f) => f.kind === 'blocker' && f.date <= date && (!f.closed || f.closed > date)).map((f) => ({ ...f, ageDays: daysBetween(f.date, date) }));
  const updates = feed.filter((f) => f.date === date && f.kind !== 'blocker');
  const raised = feed.filter((f) => f.date === date && f.kind === 'blocker');
  const standup = standups.standups.filter((s) => s.date === date).map((s) => ({
    id: s.id, platform: s.platform, title: s.title,
    projects: (s.projects || []).filter((p) => matches(p.project, project)),
    people: project ? [] : s.people || [],
  })).filter((s) => s.projects.length || s.people.length);
  const gtDay = (!project || project === 'GT') ? (gt.days || []).find((d) => d.date === date) : null;
  return { away, openQs, resolvedToday, blockers, updates, raised, standup, gtDay };
}

export function allDays(today) {
  const dates = new Set([today]);
  intel.feed.forEach((f) => f.date && dates.add(f.date));
  standups.standups.forEach((s) => dates.add(s.date));
  questions.items.forEach((q) => { dates.add(q.askedOn); if (q.resolved) dates.add(q.resolved.date); });
  (gt.days || []).forEach((d) => dates.add(d.date));
  return [...dates].filter((d) => d <= today).sort().reverse();
}
