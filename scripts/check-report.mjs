// Verifies the Report page's ticket numbers against the freshly generated
// data (src/data/generated.json). Runs after generate-data in `dev`/`build`
// (see package.json) and on demand: `pnpm check:report`.
//
// Hard failures (exit 1) — the numbers would be wrong:
//   * a project's table total != the sum of its rows
//   * a project's table total != an independent recount of its open tickets
//   * a ticket counted in more than one row
// Tickets of people on a hidden platform (HIDDEN_PLATFORM, e.g. Gaming) are
// excluded from both sides of the comparison.
// Warnings — the report is still consistent, but something needs a look:
//   * a project in the report has no sheet in the workbook (MSG, LSG, ...)
//   * a listed developer matches no ticket in their project
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { REPORT_ROWS, OTHER_PLATFORMS, HIDDEN_PLATFORM } from '../src/data/reportAssignments.js';
import { projectBreakdown, baseName, makeOtherLookup } from '../src/lib/reportSummary.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const generated = JSON.parse(fs.readFileSync(path.join(root, 'src/data/generated.json'), 'utf8'));
const tasksFor = (code) => [...(generated.tasks[code] || []), ...(generated.bugs?.[code] || [])];

const lookup = makeOtherLookup(OTHER_PLATFORMS, HIDDEN_PLATFORM);
const errors = [];
const warnings = [];
const fmt = (c) => `${c.todo}/${c.inprogress}/${c.qa}/${c.blocked}/${c.bug}`;

REPORT_ROWS.forEach((cfg) => {
  const b = projectBreakdown(cfg, tasksFor, lookup);
  const missing = b.codes.filter((c) => !(c in generated.tasks));
  if (missing.length) warnings.push(`${cfg.project}: no sheet for ${missing.join(', ')} in the workbook — counts are 0`);

  const sum = b.rows.reduce((a, r) => ({ todo: a.todo + r.counts.todo, inprogress: a.inprogress + r.counts.inprogress, qa: a.qa + r.counts.qa, blocked: a.blocked + r.counts.blocked, bug: a.bug + r.counts.bug }), { todo: 0, inprogress: 0, qa: 0, blocked: 0, bug: 0 });
  ['todo', 'inprogress', 'qa', 'blocked', 'bug'].forEach((k) => (sum[k] += b.others[k] + b.unassigned[k]));
  // Recount straight from the sheets with its own loop (not the shared helpers).
  const raw = { todo: 0, inprogress: 0, qa: 0, blocked: 0, bug: 0 };
  b.codes.forEach((code) =>
    tasksFor(code).forEach((t) => {
      if (t.developer && t.developer !== 'NA' && HIDDEN_PLATFORM.test(lookup.platformFor(t.developer) || '')) return; // hidden platform
      if ((t.status === 'pending' || t.status === 'inprogress') && (t.isBug || /^bug/i.test(t.type || ''))) { raw.bug++; return; }
      if (t.status === 'pending') raw.todo++;
      else if (t.status === 'inprogress') raw[/block|hold|need clarification/i.test(t.jiraStatus || '') ? 'blocked' : /\b(in|ready for) qa\b/i.test(t.jiraStatus || '') ? 'qa' : 'inprogress']++;
    })
  );
  if (fmt(sum) !== fmt(b.total)) errors.push(`${cfg.project}: rows add up to ${fmt(sum)} but total says ${fmt(b.total)}`);
  if (fmt(raw) !== fmt(b.total)) errors.push(`${cfg.project}: total ${fmt(b.total)} != recount of open tickets ${fmt(raw)}`);

  b.rows.forEach((r) => {
    const n = r.counts.todo + r.counts.inprogress + r.counts.qa + r.counts.blocked + r.counts.bug;
    if (!n) warnings.push(`${cfg.project}: ${baseName(r.name)} (${r.platform}) has no open tickets in the workbook`);
  });
  console.log(`${cfg.project.padEnd(5)} to do/in progress/qa/blocked/bugs ${fmt(b.total).padEnd(10)} listed devs ${fmt(sumOf(b.rows))}  other ${fmt(b.others)}  unassigned ${fmt(b.unassigned)}`);
});

function sumOf(rows) {
  return rows.reduce((a, r) => ({ todo: a.todo + r.counts.todo, inprogress: a.inprogress + r.counts.inprogress, qa: a.qa + r.counts.qa, blocked: a.blocked + r.counts.blocked, bug: a.bug + r.counts.bug }), { todo: 0, inprogress: 0, qa: 0, blocked: 0, bug: 0 });
}

if (warnings.length) console.log('\nWarnings:\n' + warnings.map((w) => '  - ' + w).join('\n'));
if (errors.length) {
  console.error('\nReport check FAILED:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log('\nReport check passed: every project table adds up to its totals.');
