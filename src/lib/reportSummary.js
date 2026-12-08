// Ticket breakdown behind the Report page's Slack message. Pure functions with
// no React or data imports, so the same code runs in the browser and in
// scripts/check-report.mjs (which verifies it against every fresh sync).

const isNA = (v) => v === null || v === undefined || v === '' || v === 'NA';

// "Ayush (bugs only)" -> "Ayush"
export const baseName = (s) => s.replace(/\s*\(.*\)\s*$/, '').trim();

// Report names are often short ("Ankush", "Amey Surve"); workbook names are
// whatever Jira/Developers has ("Ankush Yadav", "Amey"). Same person if one
// is the other, or its leading word(s).
export const sameDev = (a, b) => {
  if (isNA(a) || isNA(b)) return false;
  const x = String(a).toLowerCase();
  const y = String(b).toLowerCase();
  return x === y || x.startsWith(y + ' ') || y.startsWith(x + ' ');
};

// The workbook has no "Blocked" Jira status; tickets waiting on an answer or
// parked are what counts as blocked.
export const isBlocked = (t) => /block|hold|need clarification/i.test(t.jiraStatus || '');

// QA = In QA / Ready for QA; counted apart from "in progress".
export const isQA = (t) => /\bqa\b/i.test(t.jiraStatus || '');

// Bug / Bug Sub-Task tickets get their own column, whatever their status.
export const isBug = (t) => !!t.isBug || /^bug/i.test(t.type || '');

export const emptyCounts = () => ({ todo: 0, inprogress: 0, qa: 0, blocked: 0, bug: 0 });
export const sumCounts = (list) =>
  list.reduce((a, c) => ({ todo: a.todo + c.todo, inprogress: a.inprogress + c.inprogress, qa: a.qa + c.qa, blocked: a.blocked + c.blocked, bug: a.bug + c.bug }), emptyCounts());

// Done tickets (and any status that isn't pending/inprogress) aren't counted.
export function addTicket(counts, t) {
  if (t.status !== 'pending' && t.status !== 'inprogress') return;
  if (isBug(t)) counts.bug++;
  else if (t.status === 'pending') counts.todo++;
  else if (t.status === 'inprogress') (isBlocked(t) ? counts.blocked++ : isQA(t) ? counts.qa++ : counts.inprogress++);
}

const sumOf = (c) => c.todo + c.inprogress + c.qa + c.blocked + c.bug;

const PLATFORM_KEYS = [['web', 'Web'], ['android', 'Android'], ['ios', 'iOS']];

/**
 * One project's table. Every open ticket of the project lands in exactly one
 * row — a listed developer (first match wins), else "Other assignees", else
 * "Unassigned" — and `total` is the sum of the rows, so the table can't
 * disagree with its own totals however the data changes.
 *
 * cfg: a REPORT_ROWS entry. tasksFor(code): that project sheet's task list.
 * isHidden(name): people whose tickets are left out of everything (see
 * HIDDEN_PLATFORM). platformFor(name): the label shown for other assignees.
 */
export function makeOtherLookup(platforms, hiddenRe) {
  const entries = Object.entries(platforms);
  const norm = (n) => String(n).replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  const platformFor = (name) => entries.find(([k]) => sameDev(norm(k), norm(name)))?.[1] || null;
  const isHidden = (name) => hiddenRe.test(platformFor(name) || '');
  return { platformFor, isHidden };
}

export function projectBreakdown(cfg, tasksFor, { isHidden = () => false, platformFor = () => null } = {}) {
  const codes = [...new Set([cfg.code, ...Object.values(cfg.codes || {})])];
  const taken = new Set();
  const rows = [];
  PLATFORM_KEYS.forEach(([key, label]) =>
    (cfg[key] || []).forEach((raw) => {
      const counts = emptyCounts();
      const person = baseName(raw);
      (tasksFor((cfg.codes && cfg.codes[key]) || cfg.code) || []).forEach((t) => {
        if (taken.has(t) || !sameDev(t.developer, person)) return;
        taken.add(t);
        addTicket(counts, t);
      });
      rows.push({ name: raw, platform: label, counts });
    })
  );
  const others = emptyCounts(); // all other assignees combined
  const otherByName = {}; // ...and the same, per person
  const unassigned = emptyCounts();
  codes.forEach((code) =>
    (tasksFor(code) || []).forEach((t) => {
      if (taken.has(t) || (!isNA(t.developer) && isHidden(t.developer))) return;
      if (isNA(t.developer)) return addTicket(unassigned, t);
      addTicket(others, t);
      addTicket((otherByName[t.developer] ??= emptyCounts()), t);
    })
  );
  // Biggest workload first; people whose tickets are all done are dropped.
  const otherRows = Object.entries(otherByName)
    .map(([name, counts]) => ({ name, counts, platform: platformFor(name) || '' }))
    .filter((r) => r.counts.todo + r.counts.inprogress + r.counts.qa + r.counts.blocked + r.counts.bug > 0)
    .sort((a, b) => sumOf(b.counts) - sumOf(a.counts) || a.name.localeCompare(b.name));
  const total = sumCounts([...rows.map((r) => r.counts), others, unassigned]);
  return { rows, others, otherRows, unassigned, total, codes };
}
