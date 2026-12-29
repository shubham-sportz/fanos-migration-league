import { isNA, NA, STATUS_META } from './theme.js';
import { computeTaskProgress } from './derive.js';
import { DEVELOPER_PLATFORMS } from '../data/platforms.js';

/* One entry per client. A client can hold several projects in the workbook
   (a website project and an app project); the dashboard and the detail page
   show them as one, split into Website / Android / iOS lanes.

   web / app name the member project codes. Anything not listed here is its own
   client with a single member. */
export const GROUP_DEFS = [
  { code: 'DC', name: 'Delhi Capitals', web: ['DCW'], app: ['DCA'] },
  { code: 'KKR', name: 'Kolkata Knight Riders', web: ['KKR'], app: ['KC'] },
  { code: 'GT', name: 'Gujarat Titans', web: ['GTW'], app: ['GT'] },
];
const NAMES = { TKR: 'Trinbago Knight Riders', LAKR: 'LA Knight Riders', ADKR: 'Abu Dhabi Knight Riders', RR: 'Rajasthan Royals', FIH: 'FIH', EA: 'European Athletics', DSG: "Durban's Super Giants", MSG: 'Manchester Super Giants', PBKS: 'Punjab Kings', WF: 'Washington Freedom', SO: 'Seattle Orcas', MCFC: 'Mumbai City FC', PAL: 'Paarl Royals', IBL: 'India Basketball League' };

export const LANES = {
  web: { label: 'Website', short: 'Web', icon: '🌐', color: 'var(--primary)' },
  android: { label: 'Android app', short: 'Android', icon: '🤖', color: '#16A34A' },
  ios: { label: 'iOS app', short: 'iOS', icon: '', color: 'var(--ink)' },
  app: { label: 'App (shared)', short: 'App', icon: '📱', color: '#F97316' },
};
const LANE_ORDER = ['web', 'android', 'ios', 'app'];
const APP_TAG = /\[[^\]]*\b(iOS|Android)\b[^\]]*\]/i;

function platformOfDeveloper(name) {
  if (!name || isNA(name)) return '';
  const exact = DEVELOPER_PLATFORMS[name];
  if (exact) return exact;
  const [first, rest = ''] = name.toLowerCase().split(/\s+/);
  const hit = Object.keys(DEVELOPER_PLATFORMS).find((k) => {
    const [f, ...r] = k.toLowerCase().split(/\s+/);
    return f === first && (!rest || r.some((x) => x.startsWith(rest[0])));
  });
  return hit ? DEVELOPER_PLATFORMS[hit] : '';
}

/** Which lane a ticket belongs to: [Webview] in the title (website), [iOS] / [Android] in the title, else the assignee's platform, else the member's own side. */
export function laneOf(task, side) {
  if (/web[\s-]?view/i.test(String(task.name || ''))) return 'web'; // webview pages are website work
  const m = String(task.name || '').match(APP_TAG);
  if (m) return m[1].toLowerCase() === 'ios' ? 'ios' : 'android';
  const plat = platformOfDeveloper(task.developer);
  if (plat === 'Android') return 'android';
  if (plat === 'iOS') return 'ios';
  if (plat === 'Web' || plat === 'Web tester') return side === 'app' ? 'app' : 'web';
  return side === 'app' ? 'app' : 'web';
}

const SEVERITY = ['critical', 'atRisk', 'onTrack', 'inprogress', 'testing', 'upcoming', 'onHold', 'pending', 'late', 'delivered', 'won'];
const maxDate = (list) => list.filter((d) => !isNA(d)).sort().pop() || NA;
const minDate = (list) => list.filter((d) => !isNA(d)).sort()[0] || NA;
const sideOfKind = (kind) => (String(kind).trim() === 'App' ? 'app' : 'web');

function makeLane(key, member, tasks) {
  const progress = computeTaskProgress(tasks);
  return { key, ...LANES[key], project: member, tasks, progress, pct: progress.hasTasks ? progress.pct : NA };
}

/** Build one group per client from the derived per-project records. */
export function buildGroups(projects) {
  const byCode = Object.fromEntries(projects.map((p) => [p.code, p]));
  const used = new Set();
  const defs = GROUP_DEFS.map((d) => ({ code: d.code, name: d.name, members: [...d.web.map((c) => [c, 'web']), ...d.app.map((c) => [c, 'app'])].filter(([c]) => byCode[c]) }));
  defs.forEach((d) => d.members.forEach(([c]) => used.add(c)));
  projects.filter((p) => !used.has(p.code)).forEach((p) => defs.push({ code: p.code, name: NAMES[p.code] || (p.client !== 'NA' ? p.client : p.code), members: [[p.code, sideOfKind(p.kind)]] }));

  return defs.filter((d) => d.members.length).map((d) => {
    const members = d.members.map(([c, side]) => ({ p: byCode[c], side }));
    const laneTasks = { web: [], android: [], ios: [], app: [] };
    const laneProject = {};
    const laneBugs = { web: [], android: [], ios: [], app: [] };
    members.forEach(({ p, side }) => {
      (p.taskList || []).forEach((t) => {
        // a Web + App project has both kinds of ticket; an app project's untagged tickets stay "App"
        const lane = laneOf(t, side === 'app' ? 'app' : String(p.kind).includes('App') && String(p.kind).includes('Web') ? 'web' : side);
        laneTasks[lane].push(t);
        laneProject[lane] = laneProject[lane] || p;
      });
    });
    members.forEach(({ p, side }) => {
      (p.bugList || []).forEach((t) => laneBugs[laneOf(t, side === 'app' ? 'app' : String(p.kind).includes('App') && String(p.kind).includes('Web') ? 'web' : side)].push(t));
    });
    const lanes = LANE_ORDER.filter((k) => laneTasks[k].length).map((k) => ({ ...makeLane(k, laneProject[k], laneTasks[k]), bugs: laneBugs[k] }));
    const primary = (members.find((m) => m.side === 'web') || members[0]).p;
    const ps = members.map((m) => m.p);
    const sev = SEVERITY.find((s) => ps.some((p) => p.status === s)) || primary.status;
    const stat = ps.find((p) => p.status === sev) || primary;
    const taskList = ps.flatMap((p) => p.taskList || []);
    const taskProgress = computeTaskProgress(taskList);
    const bugList = ps.flatMap((p) => p.bugList || []);
    const squadMap = new Map();
    ps.forEach((p) => (p.squad || []).forEach((m) => { const e = squadMap.get(m.name); squadMap.set(m.name, e ? { ...e, loggedHours: (e.loggedHours || 0) + (m.loggedHours || 0) } : { ...m }); }));
    const sum = (f) => ps.reduce((s, p) => s + (isNA(p[f]) ? 0 : p[f]), 0);
    const endDate = maxDate(ps.map((p) => p.endDate));
    return {
      ...primary,
      isGroup: true,
      code: d.code,
      memberCodes: ps.map((p) => p.code),
      members: ps,
      client: d.name,
      kind: lanes.length > 1 ? 'Web + App' : primary.kind,
      lanes,
      status: sev,
      statusLabel: stat.statusLabel || STATUS_META[sev]?.label,
      statusFg: stat.statusFg,
      statusBg: stat.statusBg,
      startDate: minDate(ps.map((p) => p.startDate)),
      endDate,
      goLiveDate: maxDate(ps.map((p) => p.goLiveDate)),
      actualEndDate: ps.every((p) => !isNA(p.actualEndDate)) ? maxDate(ps.map((p) => p.actualEndDate)) : NA,
      daysLeft: ps.map((p) => p.daysLeft).filter((x) => !isNA(x)).sort((a, b) => b - a)[0] ?? NA,
      taskList,
      bugList,
      taskProgress,
      progressPct: taskProgress.hasTasks ? taskProgress.pct : primary.progressPct,
      squad: [...squadMap.values()],
      squadSize: squadMap.size,
      completed: sum('completed'),
      totalLoggedHours: sum('totalLoggedHours'),
      targetHours: ps.every((p) => !isNA(p.targetHours)) ? sum('targetHours') : NA,
    };
  });
}

/** Every project code (and the group's own code) mapped to its group code, for old links and search. */
export function groupCodeOf(groups, code) {
  const c = String(code || '').toUpperCase();
  return groups.find((g) => g.code === c || g.memberCodes.includes(c))?.code || null;
}

/** A lane as a project-shaped record, so the existing detail sections can render just that lane. */
export function laneProject(group, lane) {
  const names = new Set(lane.tasks.map((t) => t.developer).filter((d) => d && !isNA(d)));
  const squad = (group.squad || []).filter((m) => names.has(m.name));
  return { ...group, ...lane.project, code: group.code, client: `${group.client} · ${lane.label}`, taskList: lane.tasks, bugList: lane.bugs || [], taskProgress: lane.progress, progressPct: lane.pct, squad, squadSize: squad.length, isLane: true, laneKey: lane.key };
}

/** The same group with only the tickets that pass `keep`: lanes, task list, progress and squad all follow. */
export function filterGroup(group, keep) {
  const lanes = group.lanes
    .map((l) => ({ ...makeLane(l.key, l.project, l.tasks.filter(keep)), bugs: (l.bugs || []).filter(keep) }))
    .filter((l) => l.tasks.length);
  const taskList = group.taskList.filter(keep);
  const bugList = (group.bugList || []).filter(keep);
  const taskProgress = computeTaskProgress(taskList);
  const names = new Set(taskList.map((t) => t.developer).filter((d) => d && !isNA(d)));
  const squad = (group.squad || []).filter((m) => names.has(m.name));
  return { ...group, lanes, taskList, bugList, taskProgress, progressPct: taskProgress.hasTasks ? taskProgress.pct : group.progressPct, squad, squadSize: squad.length };
}
