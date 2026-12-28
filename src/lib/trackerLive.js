import generated from '../data/generated.json';
import standupData from '../data/standups.json';
import intel from '../data/intel.json';
import gt from '../data/gt.json';
import { deriveAll } from './derive.js';
import { loadProjects } from '../data/loadProjects.js';
import { buildGroups } from './groups.js';

/* The tracker sheet and blockers sheet are a hand-kept snapshot (most rows were last touched 10-17 Dec). A row is only
   shown as live when something newer backs it up: matching Jira tickets, or a standup / Slack / call line from the
   last WINDOW days that names the client and the item. Everything else is "sheet only": hidden by default. */
const WINDOW_DAYS = 8;
const CLIENT_GROUP = { 'Knight Riders': 'KKR', 'Delhi Capitals': 'DC', 'Gujarat Titans': 'GT', 'Rajasthan Royals': 'RR', FIH: 'FIH', "Durban's Super Giants": 'DSG', 'Manchester Super Giants': 'MSG', 'Punjab Kings': 'PBKS', 'European Athletics': 'EA' };
const PLATFORM_LANES = { Website: ['web'], Android: ['android'], iOS: ['ios'], 'Native Apps': ['android', 'ios', 'app'] };
const ALIAS = {
  'Knight Riders': ['kkr', 'knight', 'knightclub', 'lakr', 'tkr', 'adkr', 'kc'],
  'Delhi Capitals': ['dc', 'delhi'],
  'Gujarat Titans': ['gt', 'gujarat', 'titans'],
  'Rajasthan Royals': ['rr', 'rajasthan'],
  'India Basketball League': ['ibl', 'basketball'],
  "Durban's Super Giants": ['dsg', 'durban'],
  'Manchester Super Giants': ['msg', 'manchester'],
  'Punjab Kings': ['pbks', 'punjab'],
  'Mumbai Indians': ['mi', 'mumbai'],
  'Paarl Royals': ['pal', 'paarl'],
  FIH: ['fih'], 'European Athletics': ['ea', 'athletics'], 'Indian Super League': ['isl'], IPC: ['ipc'], 'Lucknow Super Giants': ['lsg', 'lucknow'],
};
const GENERIC = new Set(['bug', 'bugs', 'fixes', 'fix', 'integration', 'integrations', 'development', 'qa', 'web', 'website', 'ios', 'android', 'native', 'apps', 'app', 'platform', 'for', 'and', 'the', 'data', 'migration', 'analysis', 'dependency', 'plugin', 'fanos', 'pages', 'page', 'static', 'player', 'on', 'of', 'to', 'all', 'platforms']);

const words = (s) => (s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
let cache;
function groups() { return (cache ||= buildGroups(deriveAll(loadProjects()))); }

export function jiraRollup(row, gs = groups()) {
  let code = CLIENT_GROUP[row.client];
  const named = ['TKR', 'LAKR', 'ADKR'].find((c) => new RegExp(`\\b${c}\\b`).test(row.item || ''));
  if (named) code = named;
  const g = code && gs.find((x) => x.code === code);
  if (!g) return null;
  const want = PLATFORM_LANES[row.platform];
  let tasks = (want ? g.lanes.filter((l) => want.includes(l.key)) : g.lanes).flatMap((l) => l.tasks).filter((t) => t.jiraStatus !== 'Rejected');
  // a row is only backed by Jira when tickets are about it: feature rows need tickets that name the feature, plain
  // "Bug Fixes" / "Development" rows take the platform's tickets. QA, dependency and analysis rows get nothing from Jira.
  const key = words(row.item).filter((w) => !GENERIC.has(w) && w.length > 2);
  if (key.length) tasks = tasks.filter((t) => key.some((k) => (t.name || '').toLowerCase().includes(k)));
  else if (!/\b(bug|bugs|development)\b/i.test(row.item || '')) return null;
  if (!tasks.length) return null;
  const done = tasks.filter((t) => t.status === 'done').length;
  const started = tasks.filter((t) => t.status === 'inprogress').length;
  const clar = tasks.filter((t) => t.jiraStatus === 'Need Clarification').length;
  const total = tasks.length;
  const status = done === total ? 'Completed' : started > 0 || done > 0 ? 'In Progress' : clar === total ? 'Blocked' : 'Open';
  return { code, total, done, started, clar, status, pct: Math.round((done / total) * 100) };
}

const iso = (d) => d.toISOString().slice(0, 10);
const cutoff = () => iso(new Date(Date.now() - WINDOW_DAYS * 864e5));

// every recent line of text from standups, the Slack/call feed and the GT daily record, with its date
function recentLines() {
  const from = cutoff();
  const out = [];
  (standupData.standups || []).filter((s) => s.date >= from).forEach((s) => {
    (s.projects || []).forEach((p) => ['summary', 'issues', 'blockers', 'discuss'].forEach((k) => (p[k] || []).forEach((t) => out.push({ date: s.date, text: `${p.project} ${p.client || ''} ${p.topic || ''} ${t}`, src: 'standup' }))));
    (s.actions || []).forEach((a) => out.push({ date: s.date, text: `${a.project || ''} ${a.text || ''}`, src: 'standup' }));
  });
  (intel.feed || []).filter((f) => f.date >= from).forEach((f) => out.push({ date: f.date, text: `${f.project || ''} ${f.text}`, src: f.source }));
  const days = gt.days || gt;
  (Array.isArray(days) ? days : []).filter((d) => d.date >= from).forEach((d) => out.push({ date: d.date, text: `GT ${JSON.stringify(d)}`, src: 'gt' }));
  return out.map((l) => ({ ...l, text: l.text.toLowerCase() }));
}
let linesCache;

export function mentionFor(row) {
  const alias = ALIAS[row.client] || [];
  const key = words(row.item).filter((w) => !GENERIC.has(w) && w.length > 2);
  if (!alias.length || !key.length) return null;
  linesCache ||= recentLines();
  const hit = linesCache.filter((l) => {
    const w = new Set(words(l.text));
    return alias.some((a) => w.has(a)) && key.some((k) => l.text.includes(k));
  }).sort((a, b) => b.date.localeCompare(a.date))[0];
  return hit ? { date: hit.date, src: hit.src } : null;
}

// evidence for one tracker row: { jira, mention } or null when only the sheet knows about it
export function evidenceFor(row) {
  const jira = jiraRollup(row);
  const mention = mentionFor(row);
  return jira || mention ? { jira, mention } : null;
}

// sheet blockers (IBL data-provider list): live when still open and talked about lately, or already resolved
export function blockerEvidence(b) {
  return mentionFor({ client: b.client, item: b.item });
}
export const WINDOW = WINDOW_DAYS;
