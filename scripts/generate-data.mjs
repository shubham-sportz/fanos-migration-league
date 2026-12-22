// Reads the single source-of-truth workbook (src/data/FML-Data.xlsx) and
// writes src/data/generated.json — the only file the app actually imports.
// generated.json is machine-generated, never hand-edited; runs automatically
// before `dev` and `build` (see package.json). To change any stat on the
// dashboard, edit FML-Data.xlsx and re-run `pnpm dev` / `pnpm build`.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import XLSX from 'xlsx';
import Papa from 'papaparse';
import { DEVELOPER_PLATFORMS, platformSide } from '../src/data/platforms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const workbookPath = path.join(root, 'src/data/FML-Data.xlsx');

if (!fs.existsSync(workbookPath)) {
  console.error(`Missing ${workbookPath} — this is the single source-of-truth workbook. Nothing to generate from.`);
  process.exit(1);
}

// cellDates: true so a cell Excel actually formatted as a date comes back as
// a JS Date, not a numeric serial — dateOrNA() below normalizes either that
// or a plain typed string into a "YYYY-MM-DD" string.
const wb = XLSX.readFile(workbookPath, { cellDates: true });
const sheet = (name) => {
  const ws = wb.Sheets[name];
  return ws ? XLSX.utils.sheet_to_json(ws, { defval: 'NA', raw: true }) : [];
};

const NA = 'NA';
const orNA = (v) => (v === '' || v === undefined || v === null ? NA : v);

// Old CSV-header-style date label ("27-Jul") — kept only so any leftover
// entries in that legacy format still parse; new data should just be typed
// as a real date into the cell.
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseLegacyLabel(label, year = 2026) {
  const m = /^(\d{1,2})-([A-Za-z]{3})$/.exec(String(label).trim());
  if (!m) return null;
  const month = MONTHS[m[2].toLowerCase()];
  if (month === undefined) return null;
  return new Date(year, month, parseInt(m[1], 10));
}
function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
// Normalizes a date cell (JS Date from an Excel date-formatted cell, a
// "YYYY-MM-DD" string, or a legacy "27-Jul" label) into a plain ISO string,
// or NA if it's empty/unparseable — never guesses.
function dateOrNA(v) {
  if (v === '' || v === undefined || v === null || v === 'NA') return NA;
  if (v instanceof Date) return toISO(v);
  const legacy = parseLegacyLabel(v);
  if (legacy) return toISO(legacy);
  return String(v).trim();
}

// --- Capacity: fixed at 8 hours/day (was previously the Config sheet's
// only entry; that sheet has been removed as it never carried anything else). ---
const CAPACITY_HOURS_PER_DAY = 8;

// --- Developers ---
// People removed from the dashboard entirely: dropped from the roster, squads
// and hours, even if the sheet / a Jira sync still carries rows for them.
const EXCLUDED_DEVELOPERS = new Set(['Mohd Aman Qureshi', 'Jigar Patel', 'Juturu Charan Sai', 'Shreyash Patil']);
const developers = {};
sheet('Developers').forEach((r) => {
  if (EXCLUDED_DEVELOPERS.has(r.Name)) return;
  developers[r.Name] = { team: orNA(r.Team), role: orNA(r.Role) };
});
// Platform per person (src/data/platforms.js). Testers / designers without a
// role in the sheet get one so the hours donut buckets them as QA / Design.
Object.entries(DEVELOPER_PLATFORMS).forEach(([name, platform]) => {
  if (!developers[name]) return;
  developers[name].platform = platform;
  if (developers[name].role === NA) {
    if (/tester/i.test(platform)) developers[name].role = 'QA';
    else if (platform === 'Designer') developers[name].role = 'Design';
  }
});
const sideOf = (name) => platformSide(DEVELOPER_PLATFORMS[name]);

// --- Projects (planned + actual effort split) ---
const projects = {};
// Projects kept in the workbook (so Jira sync and history are untouched) but
// not shown anywhere in the dashboard. Remove a code here to bring it back.
const HIDDEN_PROJECTS = new Set(['WRCP', 'PVL', 'ICCMOL']);
sheet('Projects').forEach((r) => {
  if (HIDDEN_PROJECTS.has(r.Code)) return;
  projects[r.Code] = {
    client: orNA(r.Client),
    kind: orNA(r.Kind),
    priority: orNA(r.Priority),
    targetHours: orNA(r.TargetHours),
    startDate: dateOrNA(r.StartDate),
    endDate: dateOrNA(r.EndDate),
    actualEndDate: dateOrNA(r.ActualEndDate),
    goLiveDate: dateOrNA(r.GoLiveDate),
    statusOverride: orNA(r.StatusOverride),
    effortSplit: {
      buildDev: orNA(r.Planned_BuildDev),
      runConfig: orNA(r.Planned_RunConfig),
      runDev: orNA(r.Planned_RunDev),
      design: orNA(r.Planned_Design),
      qa: orNA(r.Planned_QA),
      delivery: orNA(r.Planned_Delivery),
    },
    actualEffortSplit: {
      buildDev: orNA(r.Actual_BuildDev),
      runConfig: orNA(r.Actual_RunConfig),
      runDev: orNA(r.Actual_RunDev),
      design: orNA(r.Actual_Design),
      qa: orNA(r.Actual_QA),
      delivery: orNA(r.Actual_Delivery),
    },
    actualHoursByDeveloper: {},
    hoursSource: {},
    wickets: [],
  };
});

// --- Project splits ---
// One Jira/sheet project can be shown as several cards. DC's tickets cover
// both the website and the apps, so its single "DC" sheet is split by the
// platform tag in each task name into DCW (Website) and DCA (App =
// iOS + Android). The "DC" project itself is replaced by the two. Hours go
// in HoursOverride under the split codes (DCW / DCA) directly.
// App = iOS / Android / [DC App] tickets; everything else (Web, backend, untagged site pages) is the website.
const isDcApp = (r) => /\[(iOS|Android|DC App)\]/i.test(String(r.TaskName));
const SPLITS = {
  DC: {
    DCW: { client: 'DC Website', kind: 'Web', match: (r) => !isDcApp(r) },
    DCA: { client: 'DC App', kind: 'App', match: (r) => isDcApp(r) },
  },
};
// Web / app separation. Each app project has web sibling(s); a ticket and the
// person working on it belong to the side they are on, so web and app work
// never mix. A row is "app" if its title carries an [iOS] / [Android] / [... App]
// tag, otherwise it follows its assignee's platform (see platforms.js);
// unassigned, untagged rows stay where they are.
const PLATFORM_PAIRS = [
  { app: 'KC', web: ['KKR', 'TKR', 'LAKR', 'ADKR'] },
  { app: 'DCA', web: ['DCW'] },
  { app: 'GT', web: ['GTW'] },
];
const APP_TAG = /\[[^\]]*\b(iOS|Android|App)\b[^\]]*\]/i;
const rowSide = (r) => (APP_TAG.test(String(r.TaskName)) ? 'app' : sideOf(r.Developer));
// Web project an app-project row belongs back in: the project code named in its title.
const webHome = (pair, r) =>
  pair.web.length === 1
    ? pair.web[0]
    : pair.web.find((w) => new RegExp(`\\b${w}\\b`, 'i').test(String(r.TaskName)));
const splitSource = {}; // split code -> { sheet, match }
Object.entries(SPLITS).forEach(([source, parts]) => {
  if (!projects[source]) return;
  Object.entries(parts).forEach(([code, { client, kind, match }]) => {
    projects[code] = { ...structuredClone(projects[source]), client, kind };
    splitSource[code] = { sheet: source, match };
  });
  delete projects[source];
});

// --- HoursOverride ---
// `Source` distinguishes hours pulled from a Jira worklog sync ("Jira")
// from hours typed in by hand for work that was never logged against a
// ticket ("Manual"); NA on older rows from before this column existed.
sheet('HoursOverride').forEach((r) => {
  if (!projects[r.ProjectCode] || EXCLUDED_DEVELOPERS.has(r.Developer)) return;
  // App people's hours logged against a web project count on its app project.
  const pair = PLATFORM_PAIRS.find((x) => x.web.includes(r.ProjectCode));
  const code = pair && sideOf(r.Developer) === 'app' && projects[pair.app] ? pair.app : r.ProjectCode;
  const by = projects[code].actualHoursByDeveloper;
  by[r.Developer] = (by[r.Developer] || 0) + (Number(r.Hours) || 0);
  projects[code].hoursSource[r.Developer] = orNA(r.Source);
});

// --- Wickets ---
sheet('Wickets').forEach((r) => {
  if (!projects[r.ProjectCode]) return;
  projects[r.ProjectCode].wickets.push({ title: orNA(r.Title), owner: orNA(r.Owner), impact: orNA(r.Impact) });
});

// --- Per-project sheet (one sheet per project Code, e.g. "WF", "MCFC"):
// merges what used to be three separate sheets (Tasks, TaskTimeline,
// Timesheet) into one log-entry-per-row sheet. Each row is one developer's
// work-log entry against one task on one date, carrying that task's status
// and planned/actual timeline alongside it (repeated across every row for
// the same task — denormalized, but there's only ever one sheet to edit).
//
// From this we still derive the same two things the rest of the app expects:
//  - tasks[code]: the master task checklist, one entry per unique task
//  - timesheet[code]: per-project squad presence + logged date range
// Ticket links follow one fixed pattern across every project (confirmed
// against the Tickets column in Migration Tracker.xlsx) — a TaskID always
// resolves to its Jira ticket at this base URL.
const TICKET_BASE = 'https://sportzinteractive.atlassian.net/browse/';

const tasks = {};
const timesheet = {};
Object.keys(projects).forEach((code) => {
  // Each project sheet is an Excel Table with a couple hundred blank rows
  // left below the real data for future entries — skip those until a
  // developer name is actually filled in.
  // A row counts if it has a developer OR a task name — Jira stories that
  // nobody has picked up yet are real tasks (they affect % complete) even
  // though they have no developer to credit in the squad.
  const hasDev = (r) => r.Developer && r.Developer !== 'NA' && !EXCLUDED_DEVELOPERS.has(r.Developer);
  const src = splitSource[code];
  const isRow = (r) => hasDev(r) || (r.TaskName && r.TaskName !== 'NA');
  const ownRows = (c) => sheet(splitSource[c] ? splitSource[c].sheet : c).filter(isRow).filter((r) => !splitSource[c] || splitSource[c].match(r));
  const pairOf = PLATFORM_PAIRS.find((x) => x.app === code || x.web.includes(code));
  let rows = ownRows(code);
  if (pairOf) {
    if (pairOf.app === code) {
      // app project: keep app rows, plus every web project's app rows; web rows go back to their web project
      rows = rows.filter((r) => rowSide(r) === 'app' || !webHome(pairOf, r) || !projects[webHome(pairOf, r)]);
      pairOf.web.filter((w) => projects[w]).forEach((w) => rows.push(...ownRows(w).filter((r) => rowSide(r) === 'app')));
    } else {
      rows = rows.filter((r) => rowSide(r) !== 'app');
      if (pairOf.app && projects[pairOf.app]) {
        rows.push(...ownRows(pairOf.app).filter((r) => rowSide(r) !== 'app' && webHome(pairOf, r) === code));
      }
    }
  }

  const taskList = [];
  const seen = new Set();
  const p = { developers: {}, squadSize: 0, minDate: null, maxDate: null, taskCount: 0, tasks: [] };

  rows.forEach((r) => {
    // Master checklist: one entry per unique task, keyed by TaskID when
    // present, else by TaskName (mirrors how blank-TaskID rows were already
    // matched back to a task when this workbook still had separate sheets).
    const taskKey = r.TaskID && r.TaskID !== 'NA' ? `id:${r.TaskID}` : `name:${r.TaskName}`;
    if (!seen.has(taskKey)) {
      seen.add(taskKey);
      const id = r.TaskID && r.TaskID !== 'NA' ? r.TaskID : null;
      taskList.push({
        id,
        url: id ? `${TICKET_BASE}${id}` : NA,
        name: r.TaskName,
        developer: orNA(r.Developer),
        status: r.Status,
        // The exact Jira workflow state (e.g. "In QA", "Ready for Prod"),
        // kept separate from `status` above — that stays the coarse
        // done/inprogress/pending bucket the rest of the app's math
        // (% complete, run rate) is built on. NA for tasks with no ticket,
        // or before a Jira sync has ever populated this column.
        jiraStatus: orNA(r.JiraStatus),
        plannedStart: dateOrNA(r['planned start date']),
        plannedEnd: dateOrNA(r['planned end date']),
        actualStart: dateOrNA(r['Actual start date']),
        actualEnd: dateOrNA(r['Actual end date']),
      });
    }

    // Presence marker, not an hours sum — actual hours are read from
    // HoursOverride in loadProjects.js. Leaving this at 0 means "mentioned in
    // the sheet but no hours override supplied yet" rather than dropping the
    // person from the squad entirely.
    if (hasDev(r) && !(r.Developer in p.developers)) p.developers[r.Developer] = 0;
    const dateISO = dateOrNA(r.Date);
    const text = r.TaskID && r.TaskID !== 'NA' ? `${r.TaskName} [${r.TaskID}]` : String(r.TaskName);
    p.tasks.push({ dev: r.Developer, date: dateISO, startDate: dateISO, endDate: dateISO, text, hours: 0 });
    if (dateISO !== NA && (!p.minDate || dateISO < p.minDate)) p.minDate = dateISO;
    if (dateISO !== NA && (!p.maxDate || dateISO > p.maxDate)) p.maxDate = dateISO;
  });

  p.squadSize = Object.keys(p.developers).length;
  p.taskCount = p.tasks.length;

  tasks[code] = taskList;
  timesheet[code] = p;
});

// --- Bugs ---
// Open Bug / Bug Sub-Task tickets (Bugs sheet, filled by the Jira sync). They
// are kept apart from the project task lists so they don't skew % complete;
// the Report page counts them in their own column. A bug that is also a row
// on a project sheet is flagged there instead of being listed twice.
const bugs = {};
const onSheets = new Map();
Object.values(tasks).forEach((l) => l.forEach((t) => t.id && onSheets.set(t.id, t)));
sheet('Bugs').forEach((r) => {
  const id = r.TaskID && r.TaskID !== 'NA' ? String(r.TaskID) : null;
  if (!id || HIDDEN_PROJECTS.has(r.ProjectCode)) return;
  if (onSheets.has(id)) { onSheets.get(id).isBug = true; return; }
  (bugs[r.ProjectCode] ??= []).push({
    id,
    url: `${TICKET_BASE}${id}`,
    name: r.TaskName,
    developer: orNA(r.Developer),
    status: r.Status,
    jiraStatus: orNA(r.JiraStatus),
    type: r.IssueType,
  });
});

// --- Tracker ---
// Tasks per wave / client (src/data/tracker.csv) and client-side blockers
// (src/data/blockers.csv: ID, Category, Dependency / Item, Owner, What It
// Blocks, dates, Status, Latest Update). Edit those files, or paste a fresh
// export over them, and rebuild. Blank Wave / Client cells carry down from the
// row above, as in the sheet. Schedule Health / Days Overdue are not stored:
// the Tracker page works them out from the dates, so they never go stale.
const readCsv = (file) => {
  const full = path.join(root, 'src/data', file);
  return fs.existsSync(full) ? Papa.parse(fs.readFileSync(full, 'utf8'), { header: true, skipEmptyLines: true }).data : [];
};
// "MM-DD-YYYY" typed by hand -> ISO
const isoDate = (v) => String(v ?? '').trim().replace(/^(\d{2})-(\d{2})-(\d{4})$/, '$3-$1-$2');
const tracker = [];
let tWave = '';
let tClient = '';
readCsv('tracker.csv').forEach((r) => {
  const t = (k) => String(r[k] ?? '').trim();
  if (t('Wave') && t('Wave') !== tWave) tClient = '';
  tWave = t('Wave') || tWave;
  tClient = t('Client') || tClient;
  const assignee = t('Assignee');
  const dep = t('Dependencies');
  tracker.push({
    wave: tWave,
    client: tClient,
    item: t('Task') || t('Pending Line Items'),
    platform: t('Platform'),
    dependency: dep,
    dependencyStatus: t('Dependency Status') === 'None' ? '' : t('Dependency Status'),
    assignee: assignee === '???' ? '' : assignee,
    status: t('Status'),
    endDate: isoDate(r['End Date']),
    comments: t('Comments'),
  });
});
const blockers = readCsv('blockers.csv').map((r) => {
  const t = (k) => String(r[k] ?? '').trim();
  return {
    id: t('ID'),
    client: t('Client'),
    category: t('Category'),
    item: t('Dependency / Item'),
    platform: t('Platform'),
    owner: t('Owner'),
    blocks: t('What It Blocks'),
    requestDate: isoDate(r['Request Date']),
    endDate: isoDate(r['End Date']),
    resolutionDate: isoDate(r['Resolution Date']),
    status: t('Status'),
    update: t('Latest Update'),
  };
});

const generated = {
  capacityHoursPerDay: CAPACITY_HOURS_PER_DAY,
  // when the workbook (the Jira-synced source) was last written
  dataAsOf: fs.statSync(path.join(root, 'src/data/FML-Data.xlsx')).mtime.toISOString(),
  developers,
  projects,
  tasks,
  bugs,
  tracker,
  blockers,
  timesheet,
};

const outPath = path.join(root, 'src/data/generated.json');
fs.writeFileSync(outPath, JSON.stringify(generated, null, 2));
console.log(`Generated ${outPath} from FML-Data.xlsx`);
