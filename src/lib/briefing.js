/* The "what should I do today" briefing. Everything here is computed from data we already keep (no AI, nothing sent):
   project briefs (Jira, standups, feed), open blockers, questions we owe, past-due actions, leave and leadership decisions.
   Output is deliberately short: a few things that matter, a few things worth knowing, and links to the detail. */
import { projectBrief } from './brief.js';
import { raisedBlockers, leadership, waitingTickets, missingTickets, ago, generatedAt } from './intel.js';
import questions from '../data/questions.json';
import { CODE_CLIENT } from '../components/DeliveryStrip.jsx';

const DAY = 864e5;
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);
const clip = (t, n = 150) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const RANK = { red: 0, amber: 1, green: 2 };

/** One row per client: health (red / amber / green), one line of why, progress and go-live. Won projects are left out. */
export function projectRows(groups, items, today) {
  return groups.filter((g) => g.status !== 'won').map((g) => {
    const client = g.memberCodes?.map((c) => CODE_CLIENT[c]).find(Boolean) || CODE_CLIENT[g.code];
    const brief = projectBrief(g, { today, trackerItems: items, client });
    let top = brief.concerns.find((c) => c.level === 'high') || brief.concerns.find((c) => c.level === 'med');
    // stricter than the project page's own colour: red only when the date is really at risk or several things are open
    const cs = brief.concerns;
    const dateRisk = cs.some((c) => /^Target date .* has passed|^Only \d+% of tickets/.test(c.text));
    const blocked = brief.counts?.blocked || 0;
    const behind = brief.left != null && brief.left >= 0 && brief.left <= 30 && brief.live > 0 && brief.finished / brief.live < 0.3;
    const health = dateRisk || behind || brief.blockers.length >= 2 || (blocked >= 5 && blocked >= 0.1 * brief.live) ? 'red' : cs.some((c) => c.level === 'high') || cs.filter((c) => c.level === 'med').length >= 3 ? 'amber' : 'green';
    if (behind && !dateRisk) top = { text: `Only ${Math.round((brief.finished / brief.live) * 100)}% of tickets are finished and the target date ${brief.target} is ${brief.left} days away.`, by: null };
    return { code: g.code, name: g.client, group: g, brief, health, line: top ? top.text : brief.headline, by: people(top?.by), pct: g.progressPct, target: brief.target, left: brief.left };
  }).sort((a, b) => RANK[a.health] - RANK[b.health] || (a.left ?? 999) - (b.left ?? 999));
}

const people = (b) => (b && !/^(dashboard|Jira|tracker|Questions page)/i.test(b) ? b : null);
const chase = (who, project, text) => `Hi ${who || 'team'}, quick check on ${project || 'this'}: ${text} Can you share an update or an ETA today?`;

export function buildBriefing({ groups, items, actions, leave, today, qdone = {} }) {
  const rows = projectRows(groups, items, today);
  const important = [];
  const perProject = {};
  const add = (it) => {
    const k = it.project || it.id;
    if (it.project && (perProject[k] = (perProject[k] || 0) + 1) > 2) return;
    important.push(it);
  };

  // 1. projects that are red, nearest go-live first
  rows.filter((r) => r.health === 'red').forEach((r) => {
    const c = { text: r.line, by: r.by };
    add({ id: `p:${r.code}`, kind: 'Project at risk', tone: 'red', project: r.code, title: r.name, why: c.text, by: c.by, detail: r.brief.concerns.slice(0, 6).map((x) => x.text), score: 100 + (r.left != null && r.left < 21 ? 40 - r.left : 0), copy: chase(null, r.name, c.text) });
  });
  // 2. open blockers raised in Slack / calls, oldest first
  raisedBlockers.filter((f) => !f.closed && !/^RESOLVED/i.test(f.text)).forEach((f) => {
    const age = days(f.date, today);
    add({ id: `b:${f.id}`, kind: 'Blocker', tone: 'red', project: f.project, title: clip(f.text, 120), why: `Open for ${age} day${age === 1 ? '' : 's'}${f.people?.length ? ` · ${f.people.join(', ')}` : ''}`, by: f.people?.[0], detail: [f.text], score: 80 + Math.min(age, 20), copy: chase(f.people?.[0], f.project, f.text) });
  });
  // 3. questions people asked us that are still unanswered
  questions.items.filter((q) => !q.resolved && q.kind === 'asked' && !qdone[q.id]).forEach((q) => {
    const age = days(q.askedOn, today);
    add({ id: `q:${q.id}`, kind: 'You owe an answer', tone: 'amber', project: null, title: q.question, why: `${q.askedBy ? `${q.askedBy} asked` : 'Asked'} ${age} day${age === 1 ? '' : 's'} ago${q.project ? ` · ${q.project}` : ''}`, by: q.askedBy, detail: [q.answerSummary].filter(Boolean), score: 70 + Math.min(age, 15), copy: q.draft, nav: { view: 'questions', tab: 'asked' } });
  });
  // 4. past-due action items, as one item
  const late = actions.filter((a) => a.status !== 'Done' && a.due && a.due < today).sort((a, b) => a.due.localeCompare(b.due));
  if (late.length) important.push({ id: 'actions', kind: 'Action items', tone: 'amber', title: `${late.length} action item${late.length > 1 ? 's are' : ' is'} past due`, why: `Oldest: ${late[0].owner} · ${clip(late[0].text, 90)}`, detail: late.slice(0, 8).map((a) => `${a.owner}: ${a.text} (due ${a.due})`), score: 60 + Math.min(late.length, 10), nav: { view: 'questions', tab: 'actions' } });
  important.sort((a, b) => b.score - a.score);

  // things worth knowing
  const know = [];
  const away = leave.filter((l) => l.from <= today && l.to >= today).map((l) => l.person);
  const soon = leave.filter((l) => l.from > today && days(today, l.from) <= 7).map((l) => `${l.person} (${l.from.slice(5)})`);
  if (away.length || soon.length) know.push({ id: 'away', text: `${away.length ? `Away today: ${[...new Set(away)].join(', ')}.` : 'Nobody is away today.'}${soon.length ? ` Away this week: ${soon.join(', ')}.` : ''}` });
  rows.filter((r) => r.target && r.left != null && r.left >= 0 && r.left <= 30).sort((a, b) => a.left - b.left).slice(0, 3)
    .forEach((r) => know.push({ id: `gl:${r.code}`, text: `${r.name} target ${r.target} is ${r.left} day${r.left === 1 ? '' : 's'} away, ${r.pct != null ? `${r.pct}% done` : 'progress unknown'}.` }));
  leadership.filter((f) => days(f.date, today) <= 4).slice(0, 2).forEach((f) => know.push({ id: `l:${f.id}`, text: `Decision: ${clip(f.text, 170)}` }));
  const wait = waitingTickets.length, miss = missingTickets.filter((m) => !m.unconfirmed).length;
  if (wait || miss) know.push({ id: 'jira', text: `${wait} Jira tickets are waiting on someone${miss ? `; ${miss} ticket${miss > 1 ? 's are' : ' is'} still to be created` : ''}.` });
  know.push({ id: 'fresh', text: `Data refreshed ${ago(generatedAt)} from Jira, Slack, calls and mail.` });

  const red = rows.filter((r) => r.health === 'red').length;
  const amber = rows.filter((r) => r.health === 'amber').length;
  const next = rows.filter((r) => r.target && r.left != null && r.left >= 0).sort((a, b) => a.left - b.left)[0];
  const headline = `${red} of ${rows.length} projects are at risk${amber ? `, ${amber} need watching` : ''}.${next ? ` Next go-live: ${next.name} in ${next.left} days.` : ''}`;
  return { headline, important, know, rows, red, amber };
}
