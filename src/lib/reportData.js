import generated from '../data/generated.json';
import { isNA } from './theme.js';
import { DEVELOPER_PLATFORMS, platformSide } from '../data/platforms.js';
import { fmtDate } from './derive.js';
import { REPORT_ROWS, SLACK_HANDLES, SLACK_CC, OTHER_PLATFORMS, HIDDEN_PLATFORM, REASSIGN } from '../data/reportAssignments.js';
import { baseName, sameDev, isBlocked, isQA, isBug, projectBreakdown, makeOtherLookup, sumCounts, emptyCounts } from './reportSummary.js';

/* Everything the Report (Slack update) and Team pages derive from the Jira
   workbook: who works on what, open-ticket counts, and the Slack messages. */
export const PLATFORMS = [
  { key: 'web', label: 'Web', color: 'var(--primary)' },
  { key: 'android', label: 'Android', color: 'var(--green)' },
  { key: 'ios', label: 'iOS', color: 'var(--amber)' },
];
export const norm = (n) => baseName(n).replace(/\./g, ' ').replace(/\s+/g, ' ').trim();

// One row per project per platform that has people on it, nearest go-live first.
export function makeRows(byCode) {
    const out = [];
    REPORT_ROWS.forEach((r, order) =>
      PLATFORMS.forEach(({ key, label, color }) => {
        if (!r[key].length) return;
        const rec = byCode[(r.codes && r.codes[key]) || r.code];
        const pick = (field) => (!isNA(rec?.[field]) ? rec[field] : r.fallback?.[field] ?? 'NA');
        const endDate = pick('endDate');
        const goLiveDate = pick('goLiveDate');
        const sortDate = !isNA(goLiveDate) ? goLiveDate : endDate;
        out.push({ project: r.project, group: r.group || r.project, groupOrder: REPORT_ROWS.findIndex((x) => (x.group || x.project) === (r.group || r.project)), platform: label, color, people: r[key], note: r.note, endDate, goLiveDate, sortDate, order, pIdx: PLATFORMS.findIndex((p) => p.key === key) });
      })
    );
    return out.sort((a, b) => {
      const an = isNA(a.sortDate), bn = isNA(b.sortDate);
      if (an !== bn) return an ? 1 : -1;
      if (!an && a.sortDate !== b.sortDate) return a.sortDate < b.sortDate ? -1 : 1;
      return a.groupOrder - b.groupOrder || a.order - b.order || a.pIdx - b.pIdx;
    });
}

// developer -> platform/project assignments with ticket counts by status.
export function makeByDev(byCode) {
    const m = {};
    REPORT_ROWS.forEach((r) =>
      PLATFORMS.forEach(({ key, label, color }) =>
        r[key].forEach((raw) => {
          const name = baseName(raw);
          const rec = byCode[(r.codes && r.codes[key]) || r.code];
          const endDate = !isNA(rec?.endDate) ? rec.endDate : r.fallback?.endDate ?? 'NA';
          const tickets = [...(rec?.taskList || []), ...(generated.bugs?.[rec?.code] || [])].filter((t) => sameDev(t.developer, name));
          const counts = { done: 0, inprogress: 0, qa: 0, bug: 0, pending: 0 };
          const jira = {};
          tickets.forEach((t) => {
            const k = t.status !== 'done' && isBug(t) ? 'bug' : t.status === 'inprogress' && !isBlocked(t) && isQA(t) ? 'qa' : t.status;
            counts[k] = (counts[k] || 0) + 1;
            if (!isNA(t.jiraStatus)) jira[t.jiraStatus] = (jira[t.jiraStatus] || 0) + 1;
          });
          (m[name] ??= []).push({ project: r.project, platform: label, color, bugsOnly: /bug/i.test(raw), endDate, total: tickets.length, counts, jira });
        })
      )
    );
    return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0]));
}

// Ticket counts per project (same maths as the Slack message).
export function makeBreakdown(byCode) {
    const lookup = makeOtherLookup(OTHER_PLATFORMS, HIDDEN_PLATFORM);
    const tasksFor = (code) => [...(byCode[code]?.taskList || []), ...(generated.bugs?.[code] || [])];
    return Object.fromEntries(REPORT_ROWS.map((r) => {
      const b = projectBreakdown(r, tasksFor, lookup);
      const byPlatform = {};
      b.rows.forEach((x) => (byPlatform[x.platform] = sumCounts([byPlatform[x.platform] || emptyCounts(), x.counts])));
      return [r.project, { byPlatform, rest: sumCounts([b.others, b.unassigned]), total: b.total }];
    }));
}

// platform = 'All', or Web / Android / iOS. Returns the project-wise and
// developer-wise messages, plus each person's own block (personBlocks, keyed
// by normalised name) for copying a single person's update.
export function buildSlack(platform, rows, byCode) {
    const live = rows.filter((r) => !/development done|waiting for client|delivered|live$/i.test(r.note || '') && (platform === 'All' || r.platform === platform));
    const projects = [...new Set(live.map((r) => r.project))];
    const tasksFor = (code) => [...(byCode[code]?.taskList || []), ...(generated.bugs?.[code] || [])];
    // "Ayush" -> "@Ayush Shah"; unknown names stay plain.
    // Loose match: workbook names come as "Abhijit.Howal", "Siddharth", "Jayesh Karale".
    const norm = (n) => baseName(n).replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
    const handleKeys = Object.keys(SLACK_HANDLES);
    const slackName = (n) => {
      const key = handleKeys.find((k) => sameDev(norm(k), norm(n)));
      return key ? SLACK_HANDLES[key] : n;
    };
    const open = (c) => c.todo + c.inprogress + c.qa + c.blocked + c.bug > 0;
    const isReassign = (n) => REASSIGN.some((k) => sameDev(norm(k), norm(n)));
    const REASSIGN_NOTE = 'Reassign these tickets';
    // Show the fuller of the workbook name and the handle ("Siddharth" ->
    // "Siddharth Nagaokar", but keep "Ajinkya Sonar" over "@Ajinkya").
    const plain = (n) => {
      const h = slackName(n).replace(/^@/, '');
      const w = norm(n);
      return h.length >= w.length ? h : w;
    };
    const today = fmtDate(new Date().toISOString().slice(0, 10));
    const SEP = '──────────────';
    const lookup = makeOtherLookup(OTHER_PLATFORMS, HIDDEN_PLATFORM);
    const scopedBreakdown = (cfg) => {
      if (platform === 'All') return projectBreakdown(cfg, tasksFor, lookup);
      const key = PLATFORMS.find((x) => x.label === platform).key;
      const otherPeople = PLATFORMS.filter((x) => x.key !== key).flatMap((x) => cfg[x.key]).map(baseName);
      const scoped = { ...cfg, code: (cfg.codes && cfg.codes[key]) || cfg.code, codes: {}, web: [], android: [], ios: [], [key]: cfg[key] };
      return projectBreakdown(scoped, tasksFor, {
        ...lookup,
        isHidden: (n) => {
          if (lookup.isHidden(n) || otherPeople.some((o) => sameDev(o, n))) return true;
          // Someone whose platform is a different one (a web tester in an app message, an iOS dev in the Android one) stays out.
          const label = lookup.platformFor(n) || DEVELOPER_PLATFORMS[Object.keys(DEVELOPER_PLATFORMS).find((k) => sameDev(k, n))] || '';
          const side = platformSide(label);
          return platform === 'Web' ? side === 'app' : side === 'web' || label === (platform === 'Android' ? 'iOS' : 'Android');
        },
      });
    };
    const breakdowns = Object.fromEntries(projects.map((proj) => [proj, scopedBreakdown(REPORT_ROWS.find((x) => x.project === proj))]));
    const scope = platform === 'All' ? '' : ` · ${platform}`;
    // Tag everyone in the tables: listed developers, then other assignees
    // who have a Slack handle (others without one are left out of the tag line).
    const listed = live.flatMap((r) => r.people.map(slackName));
    const others = projects.flatMap((proj) => breakdowns[proj].otherRows.map((r) => slackName(r.name))).filter((h) => h.startsWith('@'));
    const everyone = [...new Set([...listed, ...others])];
    const out = [`*Project status report${scope} — ${today}*`, `_In-progress projects: ${projects.length}_`, everyone.join(' '), '', SEP];
    projects.forEach((proj) => {
      const pr = live.filter((r) => r.project === proj);
      const end = pr[0].endDate;
      const b = breakdowns[proj];
      const fmtCounts = (c, sep) =>
        [['To do 📝', c.todo], ['In progress 🔄', c.inprogress], ['QA 🧪', c.qa], ['Blocked 🚫', c.blocked], ['Bugs 🐞', c.bug]].map(([l, n]) => `${l}${sep}${n}`).join(' | ');
      out.push(`*${proj}*${isNA(end) ? '' : ` — End ${fmtDate(end)}`}`);
      if (pr[0].note) out.push(`_${pr[0].note}_`);
      out.push(fmtCounts(b.total, ': '));
      // Slack has no table syntax, so the table is a monospaced code block
      // with padded columns. Headers are plain text: emoji aren't one
      // monospace cell wide and would knock the columns out of line.
      // "Note" column only for projects where something needs reassigning.
      const needNote = b.otherRows.some((r) => isReassign(r.name));
      const cells = (label, platform, c, note = '') => {
        const row = [label, platform, String(c.todo), String(c.inprogress), String(c.qa), String(c.blocked), String(c.bug)];
        return needNote ? [...row, note] : row;
      };
      const header = needNote ? ['Developer', 'Platform', 'To do', 'In progress', 'QA', 'Blocked', 'Bugs', 'Note'] : ['Developer', 'Platform', 'To do', 'In progress', 'QA', 'Blocked', 'Bugs'];
      // Rows with 0 / 0 / 0 are left out of the table.
      const body = b.rows.filter((r) => open(r.counts)).map((r) => cells(slackName(r.name).replace(/^@/, ''), r.platform, r.counts));
      b.otherRows.forEach((r) => body.push(cells(plain(r.name), r.platform, r.counts, isReassign(r.name) ? REASSIGN_NOTE : '')));
      if (open(b.unassigned)) body.push(cells('Unassigned', '-', b.unassigned));
      const totalRow = cells('Total', '', b.total);
      const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length), totalRow[i].length));
      const fmtRow = (row) => row.map((cell, i) => (i < 2 || i === 7 ? cell.padEnd(widths[i]) : cell.padStart(widths[i]))).join(' | ').trimEnd();
      const line = widths.map((w) => '-'.repeat(w)).join('-+-');
      out.push('```', fmtRow(header), line, ...body.map(fmtRow), line, fmtRow(totalRow), '```');
      out.push(SEP);
    });
    out.push('', `cc: ${SLACK_CC.join(' ')}`);
    const byProjectText = out.join('\n');

    // ---- Same numbers, grouped by developer ----
    // One person can appear in several projects (and as a listed developer in
    // one and an "other assignee" in another), so merge by loose name match.
    const people = [];
    const addPerson = (name, platform, proj, end, counts) => {
      if (!open(counts)) return;
      let p = people.find((x) => (name === 'Unassigned' || x.name === 'Unassigned' ? x.name === name : sameDev(norm(x.name), norm(name))));
      if (!p) people.push((p = { name, rows: [] }));
      if (norm(name).length > norm(p.name).length) p.name = name;
      p.rows.push({ proj, platform, end, counts });
    };
    projects.forEach((proj) => {
      const b = breakdowns[proj];
      const end = live.find((r) => r.project === proj).endDate;
      b.rows.forEach((r) => addPerson(baseName(r.name), r.platform, proj, end, r.counts));
      b.otherRows.forEach((r) => addPerson(r.name, r.platform, proj, end, r.counts));
      addPerson('Unassigned', '-', proj, end, b.unassigned);
    });
    const totalOf = (p) => p.rows.reduce((n, r) => n + r.counts.todo + r.counts.inprogress + r.counts.qa + r.counts.blocked + r.counts.bug, 0);
    people.sort((a, b) => (a.name === 'Unassigned') - (b.name === 'Unassigned') || totalOf(b) - totalOf(a) || a.name.localeCompare(b.name));

    const devOut = [`*Developer-wise status report${scope} — ${today}*`, `_Developers with open tickets: ${people.filter((p) => p.name !== 'Unassigned').length}_`, everyone.join(' '), '', SEP];
    // Platform goes next to the name (not in the table) so it isn't repeated on every row.
    const dHeader = ['Project', 'End date', 'To do', 'In progress', 'QA', 'Blocked', 'Bugs'];
    const personBlocks = {};
    people.forEach((p) => {
      const start = devOut.length;
      const unassigned = p.name === 'Unassigned';
      const handle = slackName(p.name);
      const title = unassigned ? 'Unassigned' : handle.startsWith('@') ? handle : plain(p.name);
      const platforms = [...new Set(p.rows.map((r) => r.platform).filter((x) => x && x !== '-'))];
      devOut.push(`*${title}*${platforms.length ? ` — ${platforms.join(', ')}` : ''}${!unassigned && isReassign(p.name) ? ` — ⚠️ ${REASSIGN_NOTE}` : ''}`);
      const dBody = p.rows.map((r) => [r.proj, isNA(r.end) ? 'NA' : fmtDate(r.end), String(r.counts.todo), String(r.counts.inprogress), String(r.counts.qa), String(r.counts.blocked), String(r.counts.bug)]);
      const sum = p.rows.reduce((a, r) => ({ todo: a.todo + r.counts.todo, inprogress: a.inprogress + r.counts.inprogress, qa: a.qa + r.counts.qa, blocked: a.blocked + r.counts.blocked, bug: a.bug + r.counts.bug }), { todo: 0, inprogress: 0, qa: 0, blocked: 0, bug: 0 });
      const dTotal = ['Total', '', String(sum.todo), String(sum.inprogress), String(sum.qa), String(sum.blocked), String(sum.bug)];
      const w = dHeader.map((h, i) => Math.max(h.length, ...dBody.map((row) => row[i].length), dTotal[i].length));
      const fr = (row) => row.map((cell, i) => (i < 2 ? cell.padEnd(w[i]) : cell.padStart(w[i]))).join(' | ');
      const ln = w.map((x) => '-'.repeat(x)).join('-+-');
      devOut.push('```', fr(dHeader), ln, ...dBody.map(fr), ln, fr(dTotal), '```', SEP);
      personBlocks[norm(p.name)] = [`*Developer-wise status report${scope} — ${today}*`, ...devOut.slice(start, -1), '', `cc: ${SLACK_CC.join(' ')}`].join('\n');
    });
    devOut.push('', `cc: ${SLACK_CC.join(' ')}`);
    return { byProject: byProjectText, byDeveloper: devOut.join('\n'), personBlocks };
}
