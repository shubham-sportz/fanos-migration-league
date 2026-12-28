/* Project brief: one plain-language status picture per project, computed (never typed) from data we already keep:
   Jira statuses (workbook), latest standups, Slack/Granola feed, tracker, questions, follow-ups, Jira "waiting" list.
   So it is as fresh as the last /refresh. Used by the project page and the dashboard cards. */
import intel from '../data/intel.json';
import standups from '../data/standups.json';
import questions from '../data/questions.json';
import followups from '../data/followups.json';
import { matches } from './log.js';

const FAMILY = { DCW: 'DC', DCA: 'DC' };
const DAY = 864e5;
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);
const isNA = (v) => v == null || v === 'NA' || v === '';
const JIRA = {
  blocked: ['Blocked', 'Need Clarification'],
  todo: ['To Do'],
  dev: ['Ready for Dev', 'In Dev'],
  review: ['Code Review'],
  qa: ['Ready for QA', 'In QA'],
  prod: ['Ready for Prod'],
  done: ['Done'],
  rejected: ['Rejected'],
};
const FALLBACK = { done: 'done', inprogress: 'dev', pending: 'todo' };
const bucket = (t) => {
  if (!isNA(t.jiraStatus)) for (const k in JIRA) if (JIRA[k].includes(t.jiraStatus)) return k;
  return FALLBACK[t.status] || 'todo';
};
const names = (list) => {
  const m = {};
  list.forEach((t) => { if (!isNA(t.developer)) m[t.developer] = (m[t.developer] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} (${c})`);
};

export function projectBrief(p, { today, trackerItems = [], client } = {}) {
  const code = FAMILY[p.code] || p.code;
  const tasks = p.taskList || [];
  const by = {};
  Object.keys(JIRA).forEach((k) => (by[k] = []));
  tasks.forEach((t) => by[bucket(t)].push(t));
  const n = (k) => by[k].length;
  const live = tasks.length - n('rejected');
  const finished = n('done') + n('prod');
  const inFlight = n('dev') + n('review') + n('qa');

  // tracker rows for this client (deliverables with dates)
  const mine = trackerItems.filter((t) => t.item && client && t.client === client);
  const open = mine.filter((t) => t.status !== 'Completed');
  const overdue = open.filter((t) => t.endDate && t.endDate < today).sort((a, b) => a.endDate.localeCompare(b.endDate));
  const inProgressRows = open.filter((t) => t.status !== 'Blocked' && !overdue.includes(t)).sort((a, b) => (a.endDate || '9').localeCompare(b.endDate || '9'));
  const blockedRows = open.filter((t) => t.status === 'Blocked');

  // latest standup mention per platform
  const latest = {};
  [...standups.standups].sort((a, b) => b.date.localeCompare(a.date)).forEach((s) => {
    const e = (s.projects || []).find((x) => matches(x.project, code));
    if (e && !latest[s.platform]) latest[s.platform] = { date: s.date, platform: s.platform, ...e };
  });
  const standupNotes = Object.values(latest).sort((a, b) => b.date.localeCompare(a.date));

  const feed = intel.feed.filter((f) => matches(f.project, code));
  const blockers = feed.filter((f) => f.kind === 'blocker' && !f.closed);
  const waiting = (intel.waiting || []).filter((w) => matches(w.project, code));
  const missing = (intel.missing || []).filter((m) => matches(m.project, code));
  const untracked = Object.entries(intel.untracked?.byProject || {}).filter(([k]) => matches(k, code)).flatMap(([, pl]) => Object.entries(pl).map(([platform, v]) => ({ platform, ...v })));
  const untrackedCount = untracked.reduce((a, x) => a + x.count, 0);
  const openQs = questions.items.filter((q) => !q.resolved && matches(q.project, code));
  const fus = (followups.items || []).filter((f) => matches(f.project, code));
  const issues = standupNotes.filter((s) => days(s.date, today) <= 4).flatMap((s) => (s.issues || []).map((t) => ({ text: t, date: s.date, platform: s.platform })));

  const target = !isNA(p.goLiveDate) ? p.goLiveDate : !isNA(p.endDate) ? p.endDate : null;
  const left = target ? days(today, target) : null;
  const remaining = live - finished;

  // ---- concerns: things that threaten the date or need a decision ----
  const concerns = [];
  const add = (level, text, by) => concerns.push({ level, text, by });
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const who = (a, n = 3) => { const u = uniq(a); return u.length > n ? `${u.slice(0, n).join(', ')} +${u.length - n}` : u.join(', '); };
  if (target && left < 0 && remaining > 0) add('high', `Target date ${target} has passed with ${remaining} tickets still open.`, 'dashboard (workbook dates and Jira)');
  else if (target && left <= 7 && remaining > 0 && live) {
    const pct = Math.round((finished / live) * 100);
    if (pct < 60) add('high', `Only ${pct}% of tickets are finished and the target date is ${left} day${left === 1 ? '' : 's'} away.`, 'dashboard (workbook dates and Jira)');
  }
  if (blockers.length) add('high', `${blockers.length} open blocker${blockers.length > 1 ? 's' : ''} raised in Slack and calls.`, who(blockers.flatMap((f) => f.people || [])) || 'Slack and calls');
  if (n('blocked')) add('high', `${n('blocked')} Jira ticket${n('blocked') > 1 ? 's are' : ' is'} Blocked or Need Clarification.`, 'Jira');
  if (overdue.length) add('med', `${overdue.length} tracker item${overdue.length > 1 ? 's are' : ' is'} past the end date (oldest: ${overdue[0].item}, due ${overdue[0].endDate}).`, 'tracker');
  if (blockedRows.length) add('med', `${blockedRows.length} tracker item${blockedRows.length > 1 ? 's are' : ' is'} marked Blocked.`, 'tracker');
  issues.forEach((i) => add('med', `${i.text} (${i.platform} standup, ${i.date})`, `${i.platform} standup, ${i.date}`));
  const sure = missing.filter((m) => !m.unconfirmed);
  if (sure.length) add('med', `${sure.length} ticket item${sure.length > 1 ? 's are' : ' is'} missing in Jira: ${sure.map((m) => m.platform).join(', ')} (see the missing tickets list).`, who(sure.map((m) => m.raisedBy)));
  if (untrackedCount) add('med', `${untrackedCount} Jira ticket${untrackedCount > 1 ? 's are' : ' is'} not in the dashboard workbook yet (${untracked.map((x) => `${x.platform} ${x.count}`).join(', ')}), so progress here is understated.`, 'Jira scan');
  if (openQs.length) add('med', `${openQs.length} open question${openQs.length > 1 ? 's' : ''} on this project (see the Questions page).`, who(openQs.map((q) => q.askedBy)) || 'Questions page');
  if (n('rejected')) add('low', `${n('rejected')} ticket${n('rejected') > 1 ? 's were' : ' was'} rejected in Jira.`, 'Jira');
  if (!target) add('low', 'No go-live or deadline date is set for this project.', 'dashboard');
  if (!tasks.length) add('low', 'No Jira tickets are mapped to this project, so completion % is unknown.', 'dashboard');
  const w = waiting.filter((x) => x.since).length;
  if (waiting.length) add('low', `${waiting.length} ticket${waiting.length > 1 ? 's are' : ' is'} waiting on someone else${w ? '' : ''}.`, 'Jira');
  const order = { high: 0, med: 1, low: 2 };
  concerns.sort((a, b) => order[a.level] - order[b.level]);

  const health = concerns.some((c) => c.level === 'high') ? 'red' : concerns.some((c) => c.level === 'med') ? 'amber' : 'green';

  // ---- headline ----
  const bits = [];
  if (live) bits.push(`${finished} of ${live} tickets are finished (${Math.round((finished / live) * 100)}%)`);
  if (inFlight) bits.push(`${inFlight} are in development, review or QA`);
  if (n('todo')) bits.push(`${n('todo')} have not started`);
  if (n('blocked')) bits.push(`${n('blocked')} are blocked`);
  let headline = bits.length ? `${bits.join(', ')}.` : 'No ticket data for this project yet.';
  if (target) headline += left < 0 ? ` The target date ${target} has passed.` : ` Target ${target}, ${left} day${left === 1 ? '' : 's'} away.`;

  return {
    health, headline, target, left, live, finished, remaining,
    counts: Object.fromEntries(Object.keys(JIRA).map((k) => [k, n(k)])),
    people: { dev: names([...by.dev, ...by.review, ...by.qa]), todo: names(by.todo) },
    doneTickets: [...by.done, ...by.prod],
    inFlightTickets: [...by.dev, ...by.review, ...by.qa],
    todoTickets: by.todo,
    blockedTickets: by.blocked,
    inProgressRows, overdue, blockedRows,
    standupNotes, blockers, waiting, missing, untracked, openQs, fus, concerns,
  };
}

/** One line for cards / lists. */
export const briefLine = (b) => (b.concerns[0] ? b.concerns[0].text : b.headline);
