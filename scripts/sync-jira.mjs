// Pulls the latest ticket data from Jira (REST API) into src/data/FML-Data.xlsx.
// Runs unattended from .github/workflows/sync-jira.yml, or by hand:
//
//   JIRA_BASE_URL=https://<site>.atlassian.net JIRA_EMAIL=you@x.com \
//   JIRA_API_TOKEN=xxxx node scripts/sync-jira.mjs [--dry-run]
//
// What it updates (everything else in the workbook is left alone):
//   - every project-sheet row that has a Jira TaskID: Status, JiraStatus,
//     Actual end date (once done) and, for open tickets, Developer
//   - HoursOverride: the "Jira" rows are rebuilt from worklogs ("Manual" rows kept)
//   - Bugs sheet: all open Bug / Bug Sub-Task tickets (Report page's Bugs column)
//   - new stories / epics / tasks created in the last NEW_DAYS days whose title
//     starts with a project sheet's code, e.g. "[KC] ...", appended as rows
//
// Run `node scripts/generate-data.mjs` first: the Bugs sheet maps a bug to its
// project via the parent ticket's row in generated.json.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workbookPath = path.join(root, 'src/data/FML-Data.xlsx');
const generatedPath = path.join(root, 'src/data/generated.json');
const DRY = process.argv.includes('--dry-run');
const NEW_DAYS = 14;
const BUG_TYPES = '(Bug, "Bug Sub-Task")';
// Sheets that aren't one-per-project.
const NON_PROJECT = new Set(['Developers', 'Projects', 'HoursOverride', 'Wickets', 'Bugs']);
// Sheets whose finished status was set by hand ("100% complete") and must not
// be reopened by Jira.
const KEEP_DONE = new Set(['SO', 'MCFC']);

const { JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
if (!JIRA_BASE_URL || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('Set JIRA_BASE_URL, JIRA_EMAIL and JIRA_API_TOKEN.');
  process.exit(1);
}
const base = JIRA_BASE_URL.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

async function jira(pathname, { method = 'GET', body } = {}) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(base + pathname, {
      method,
      headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    if (!res.ok) throw new Error(`Jira ${method} ${pathname} -> ${res.status} ${await res.text()}`);
    return res.json();
  }
  throw new Error(`Jira ${pathname}: gave up after retries`);
}

const FIELDS = ['summary', 'status', 'assignee', 'parent', 'issuetype', 'worklog', 'resolutiondate', 'created'];

async function search(jql, fields = FIELDS) {
  const out = [];
  let nextPageToken;
  do {
    const data = await jira('/rest/api/3/search/jql', { method: 'POST', body: { jql, fields, maxResults: 100, nextPageToken } });
    out.push(...data.issues);
    nextPageToken = data.nextPageToken;
  } while (nextPageToken);
  return out;
}

// The search response caps worklogs at 20 per issue; fetch the rest.
async function fullWorklogs(issue) {
  const w = issue.fields.worklog;
  if (!w || (w.worklogs || []).length >= (w.total || 0)) return w?.worklogs || [];
  const data = await jira(`/rest/api/3/issue/${issue.key}/worklog?maxResults=5000`);
  return data.worklogs;
}

const clean = (s) => (s || '').replace(/\s+SI\d+$/, '').trim();
const firstWord = (s) => s.toLowerCase().split(/[\s.]+/)[0];
const statusOf = (i) => ({ new: 'pending', indeterminate: 'inprogress', done: 'done' })[i.fields.status.statusCategory.key] || 'pending';
const idOf = (cell) => String(cell && cell.text ? cell.text : cell ?? '');
const link = (key) => ({ text: key, hyperlink: `${base}/browse/${key}` });

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(workbookPath);

const devNames = [];
wb.getWorksheet('Developers').eachRow((r, i) => i > 1 && devNames.push(String(r.getCell(1).value)));
const mapDev = (display) => {
  const c = clean(display);
  if (!c) return 'NA';
  return devNames.find((n) => n.toLowerCase() === c.toLowerCase()) || devNames.find((n) => firstWord(n) === firstWord(c)) || c;
};

// ---- 1. existing rows ------------------------------------------------------
const projectSheets = wb.worksheets.filter((w) => !NON_PROJECT.has(w.name));
const rowsByKey = new Map(); // key -> [{ sheet, row }]
projectSheets.forEach((ws) =>
  ws.eachRow((row, i) => {
    if (i === 1) return;
    const id = idOf(row.getCell(4).value);
    if (/^[A-Z]+-\d+$/.test(id)) (rowsByKey.get(id) || rowsByKey.set(id, []).get(id)).push({ sheet: ws.name, row });
  })
);
const keys = [...rowsByKey.keys()];
console.log(`Workbook has ${keys.length} Jira tickets across ${projectSheets.length} sheets`);

const issues = new Map();
for (let i = 0; i < keys.length; i += 100) {
  const chunk = keys.slice(i, i + 100);
  (await search(`key in (${chunk.join(',')}) ORDER BY key ASC`)).forEach((is) => issues.set(is.key, is));
}
const missing = keys.filter((k) => !issues.has(k));
if (missing.length) console.warn(`Not found in Jira (deleted or no access): ${missing.join(', ')}`);

const stats = { status: 0, jiraStatus: 0, developer: 0, actualEnd: 0, added: 0 };
for (const [key, hits] of rowsByKey) {
  const is = issues.get(key);
  if (!is) continue;
  const st = statusOf(is);
  const js = is.fields.status.name;
  const dev = is.fields.assignee ? mapDev(is.fields.assignee.displayName) : 'NA';
  for (const { sheet, row } of hits) {
    const oldStatus = row.getCell(7).value;
    if (oldStatus !== st && !(KEEP_DONE.has(sheet) && oldStatus === 'done')) { row.getCell(7).value = st; stats.status++; }
    if (row.getCell(13).value !== js) { row.getCell(13).value = js; stats.jiraStatus++; }
    // Done tickets keep the developer who built them; Jira's assignee drifts to QA.
    if (st !== 'done' && row.getCell(2).value !== dev) { row.getCell(2).value = dev; stats.developer++; }
    const end = row.getCell(12).value;
    if (st === 'done' && (end == null || end === 'NA') && is.fields.resolutiondate) {
      row.getCell(12).value = is.fields.resolutiondate.slice(0, 10);
      stats.actualEnd++;
    }
  }
}

// ---- 2. new tickets --------------------------------------------------------
const sheetNames = new Set(projectSheets.map((w) => w.name));
const recent = await search(`project = ${keys[0].split('-')[0]} AND issuetype in standardIssueTypes() AND created >= -${NEW_DAYS}d ORDER BY key ASC`);
const unmatched = [];
for (const is of recent) {
  if (rowsByKey.has(is.key)) continue;
  const code = (/^\[([A-Za-z0-9]+)\]/.exec(is.fields.summary) || [])[1]?.toUpperCase();
  if (!code || !sheetNames.has(code)) { unmatched.push(`${is.key} ${is.fields.summary}`); continue; }
  const ws = wb.getWorksheet(code);
  const today = new Date().toISOString().slice(0, 10);
  ws.addRow([today, is.fields.assignee ? mapDev(is.fields.assignee.displayName) : 'NA', code, link(is.key), is.fields.summary, 'NA', statusOf(is), 'NA', 'NA', 'NA', 'NA', 'NA', is.fields.status.name]);
  rowsByKey.set(is.key, [{ sheet: code }]);
  issues.set(is.key, is);
  stats.added++;
  console.log(`+ ${code} ${is.key} ${is.fields.summary}`);
}
if (unmatched.length) console.log(`New tickets without a matching project sheet (left out):\n  ${unmatched.join('\n  ')}`);

// ---- 3. hours from worklogs ------------------------------------------------
const hours = {};
for (const [key, hits] of rowsByKey) {
  const is = issues.get(key);
  if (!is || !(is.fields.worklog?.total > 0)) continue;
  let { sheet } = hits[0];
  if (sheet === 'DC') sheet = /\[(Android|iOS|App)\]/i.test(is.fields.summary) ? 'DCA' : 'DCW';
  for (const w of await fullWorklogs(is)) {
    const k = `${sheet}|${mapDev(w.author.displayName)}`;
    hours[k] = (hours[k] || 0) + w.timeSpentSeconds / 3600;
  }
}
const ho = wb.getWorksheet('HoursOverride');
const order = [];
const manual = [];
ho.eachRow((r, i) => {
  if (i === 1) return;
  const p = r.getCell(1).value;
  if (!order.includes(p)) order.push(p);
  if (r.getCell(4).value === 'Manual') manual.push(r.values.slice(1));
});
const rank = (k) => { const i = order.indexOf(k.split('|')[0]); return i < 0 ? 999 : i; };
const hourKeys = Object.keys(hours).filter((k) => hours[k] > 0.005).sort((a, b) => rank(a) - rank(b));
for (let i = ho.rowCount; i > 1; i--) ho.spliceRows(i, 1);
hourKeys.forEach((k) => {
  const [project, developer] = k.split('|');
  ho.addRow([project, developer, Math.round(hours[k] * 100) / 100, 'Jira']);
});
manual.forEach((m) => ho.addRow(m));

// ---- 4. bugs ---------------------------------------------------------------
let sheetOf = {};
if (fs.existsSync(generatedPath)) {
  const g = JSON.parse(fs.readFileSync(generatedPath, 'utf8'));
  for (const [code, list] of Object.entries(g.tasks)) list.forEach((t) => t.id && (sheetOf[t.id] = code));
}
const bugs = await search(`issuetype in ${BUG_TYPES} AND statusCategory != Done ORDER BY key ASC`);
let bws = wb.getWorksheet('Bugs');
if (bws) wb.removeWorksheet(bws.id);
bws = wb.addWorksheet('Bugs');
bws.addRow(['TaskID', 'ProjectCode', 'Developer', 'Status', 'JiraStatus', 'TaskName', 'ParentID', 'IssueType']);
for (const b of bugs) {
  const parent = b.fields.parent?.key;
  const prefix = (/^\[([A-Z]+)/.exec(b.fields.summary) || /^(SO|DC)\s*-/.exec(b.fields.summary) || [])[1];
  const code = sheetOf[parent] || (prefix === 'DC' ? 'DCW' : prefix) || 'NA';
  bws.addRow([link(b.key), code, b.fields.assignee ? mapDev(b.fields.assignee.displayName) : 'NA', statusOf(b), b.fields.status.name, b.fields.summary, parent || 'NA', b.fields.issuetype.name]);
}

console.log('Changes:', stats, `| hour rows: ${hourKeys.length} | open bugs: ${bugs.length}`);
if (DRY) {
  console.log('--dry-run: workbook not written');
} else {
  await wb.xlsx.writeFile(workbookPath);
  console.log(`Wrote ${workbookPath}`);
}
