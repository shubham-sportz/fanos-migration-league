import React, { useMemo, useState } from 'react';
import generated from '../data/generated.json';
import { isNA } from '../lib/theme.js';
import { DEVELOPER_PLATFORMS, platformSide } from '../data/platforms.js';
import { fmtDate } from '../lib/derive.js';
import { REPORT_ROWS, SLACK_HANDLES, SLACK_CC, OTHER_PLATFORMS, HIDDEN_PLATFORM, REASSIGN } from '../data/reportAssignments.js';
import { baseName, sameDev, isBlocked, isQA, isBug, projectBreakdown, makeOtherLookup, sumCounts, emptyCounts } from '../lib/reportSummary.js';

const PLATFORMS = [
  { key: 'web', label: 'Web', color: '#2A2AEA' },
  { key: 'android', label: 'Android', color: '#15803D' },
  { key: 'ios', label: 'iOS', color: '#B45309' },
];

const OPEN_COLS = [
  { key: 'todo', label: 'TO DO', color: '#6B7280' },
  { key: 'inprogress', label: 'IN PROGRESS', color: '#2A2AEA' },
  { key: 'qa', label: 'QA', color: '#7C3AED' },
  { key: 'blocked', label: 'BLOCKED', color: '#B45309' },
  { key: 'bug', label: 'BUGS', color: '#B91C1C' },
];
const na = <span className="na">NA</span>;
const STATUS_COLS = [
  { key: 'done', label: 'DONE', color: '#15803D' },
  { key: 'inprogress', label: 'IN PROGRESS', color: '#2A2AEA' },
  { key: 'qa', label: 'QA', color: '#7C3AED' },
  { key: 'bug', label: 'BUGS', color: '#B91C1C' },
  { key: 'pending', label: 'TO DO', color: '#6B7280' },
];

function Names({ list, color }) {
  if (!list.length) return na;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {list.map((n) => (
        <span key={n} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
          <span style={{ width: 6, height: 6, borderRadius: 3, background: color, flex: '0 0 6px' }} />
          {n}
        </span>
      ))}
    </div>
  );
}

const dateCell = (d) => (isNA(d) ? na : <span>{fmtDate(d)}</span>);

export default function ReportPage({ projects }) {
  const [tab, setTab] = useState('project');
  const [copied, setCopied] = useState(null);
  const [platformTab, setPlatformTab] = useState('All');
  const [projPlatform, setProjPlatform] = useState('All');
  const byCode = useMemo(() => Object.fromEntries(projects.map((p) => [p.code, p])), [projects]);

  // One row per project per platform that has people on it, nearest
  // go-live first (end date when there's no go-live yet, NA last).
  const rows = useMemo(() => {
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
  }, [byCode]);

  // Inverted view: developer -> platform/project assignments, with the count
  // of tickets assigned to them in that project, by status.
  const byDev = useMemo(() => {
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
  }, [byCode]);

  // Ticket counts per project (same maths as the Slack message): listed
  // developers per platform, then everyone else, then the project total.
  const breakdownFor = useMemo(() => {
    const lookup = makeOtherLookup(OTHER_PLATFORMS, HIDDEN_PLATFORM);
    const tasksFor = (code) => [...(byCode[code]?.taskList || []), ...(generated.bugs?.[code] || [])];
    return Object.fromEntries(REPORT_ROWS.map((r) => {
      const b = projectBreakdown(r, tasksFor, lookup);
      const byPlatform = {};
      b.rows.forEach((x) => (byPlatform[x.platform] = sumCounts([byPlatform[x.platform] || emptyCounts(), x.counts])));
      return [r.project, { byPlatform, rest: sumCounts([b.others, b.unassigned]), total: b.total }];
    }));
  }, [byCode]);

  // Slack-ready summary: in-progress projects only, one block per project
  // (nearest go-live first), one line per developer, separator after each
  // project. Slack mrkdwn: *bold*, _italics_, • bullets.
  // `platform` = 'All' for the whole report, or Web / Android / iOS to scope the
  // message to that platform: only its listed people, and only the tickets of
  // the project that platform works in (web and app are separate projects).
  const buildSlack = (platform) => {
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
    people.forEach((p) => {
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
    });
    devOut.push('', `cc: ${SLACK_CC.join(' ')}`);
    return { byProject: byProjectText, byDeveloper: devOut.join('\n') };
  };
  const slack = useMemo(
    () => Object.fromEntries(['All', ...PLATFORMS.map((p) => p.label)].map((pl) => [pl, buildSlack(pl)])),
    [rows, byCode]
  );

  const copySlack = async (which, platform = 'All') => {
    const text = slack[platform][which];
    const id = `${platform}:${which}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const missingHandles = useMemo(() => {
    const names = new Set();
    rows.forEach((r) => r.people.forEach((n) => names.add(baseName(n))));
    return [...names].filter((n) => !SLACK_HANDLES[n]).sort();
  }, [rows]);

  const withBugsOnly = new Set(rows.filter((r) => /bugs/i.test(r.note)).map((r) => r.project)).size;
  const shownRows = projPlatform === 'All' ? rows : rows.filter((r) => r.platform === projPlatform);
  const devCount = byDev.length;
  // Platform filter for the By developer tab (a person on several platforms
  // keeps only the rows of the chosen one).
  const platformCount = (p) => byDev.filter(([, l]) => p === 'All' || l.some((a) => a.platform === p)).length;
  const shownDevs = byDev
    .map(([name, list]) => [name, platformTab === 'All' ? list : list.filter((a) => a.platform === platformTab)])
    .filter(([, list]) => list.length);

  return (
    <div>
      <header style={{ marginBottom: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div>
        <div className="page-eyebrow">SUMMARY REPORT</div>
        <h1 className="page-title">Report</h1>
        <div className="page-sub">Who is working on which project across Web, Android and iOS, with our end date and the go live date · nearest go live first</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['byProject', '📋 Copy by project', 'Copies an in-progress-only summary grouped by project, formatted for Slack'], ['byDeveloper', '📋 Copy by developer', 'Copies the same numbers grouped by developer, formatted for Slack']].map(([which, label, tip]) => (
            <button
              key={which}
              type="button"
              onClick={() => copySlack(which)}
              title={tip}
              style={{ border: '1px solid #2A2AEA', background: copied === `All:${which}` ? '#2A2AEA' : '#fff', color: copied === `All:${which}` ? '#fff' : '#2A2AEA', borderRadius: 10, padding: '9px 16px', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              {copied === `All:${which}` ? '✓ Copied' : label}
            </button>
          ))}
        </div>
        {missingHandles.length > 0 && (
          <div style={{ flexBasis: '100%', fontSize: 12, color: '#B45309', fontWeight: 600 }}>
            No Slack handle yet for: {missingHandles.join(', ')} — written as plain text in the copied message
          </div>
        )}
      </header>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="kpi-head"><span className="dot" style={{ background: '#2A2AEA' }} /><span className="kpi-label">PROJECTS</span></div>
          <div className="kpi-value">{new Set(rows.map((r) => r.project)).size}</div>
          <div className="kpi-sub">in this report</div>
        </div>
        <div className="card">
          <div className="kpi-head"><span className="dot" style={{ background: '#15803D' }} /><span className="kpi-label">PEOPLE ASSIGNED</span></div>
          <div className="kpi-value">{devCount}</div>
          <div className="kpi-sub">across web, Android and iOS</div>
        </div>
        <div className="card">
          <div className="kpi-head"><span className="dot" style={{ background: '#B45309' }} /><span className="kpi-label">ONLY BUGS PENDING</span></div>
          <div className="kpi-value">{withBugsOnly}</div>
          <div className="kpi-sub">DC, ADKR, LAKR, TKR</div>
        </div>
      </section>

      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {[['project', 'By project'], ['developer', 'By developer']].map(([k, label]) => (
          <div key={k} className={`filter-pill${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>
            <span>{label}</span>
          </div>
        ))}
      </div>

      {tab === 'project' && (
      <section className="card" style={{ padding: 0, marginBottom: 18 }}>
        <div style={{ padding: '18px 22px 4px', fontSize: 15, fontWeight: 800 }}>By project</div>
        <div style={{ display: 'flex', gap: 8, padding: '8px 22px 4px' }}>
          {['All', ...PLATFORMS.map((p) => p.label)].map((p) => (
            <div key={p} className={`filter-pill${projPlatform === p ? ' active' : ''}`} onClick={() => setProjPlatform(p)}>
              <span>{p} ({p === 'All' ? rows.length : rows.filter((r) => r.platform === p).length})</span>
            </div>
          ))}
          {(() => { if (projPlatform === 'All') return null; const pl = projPlatform; const id = `${pl}:byProject`; return (
            <button type="button" onClick={() => copySlack('byProject', pl)} title={`Copies the project-wise Slack message for ${pl} only`}
              style={{ marginLeft: 'auto', border: '1px solid #2A2AEA', background: copied === id ? '#2A2AEA' : '#fff', color: copied === id ? '#fff' : '#2A2AEA', borderRadius: 10, padding: '6px 14px', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
              {copied === id ? '✓ Copied' : `📋 Copy Slack — ${pl}`}
            </button>); })()}
        </div>
        <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Platform</th>
                <th>Developers</th>
                <th>Our end date</th>
                <th>Go live date</th>
                <th>Status</th>
                {OPEN_COLS.map((c) => <th key={c.key} className="num">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {shownRows.map((r, i) => {
                const bd = breakdownFor[r.project];
                const lastOfProject = projPlatform === 'All' && shownRows[i + 1]?.project !== r.project;
                const countCells = (c, bold) => OPEN_COLS.map((k) => (
                  <td key={k.key} className="num" style={{ color: c[k.key] ? k.color : '#C4C7D0', fontWeight: bold || c[k.key] ? 700 : 500 }}>{c[k.key] || '–'}</td>
                ));
                return (
                <React.Fragment key={r.project + r.platform}>
                  <tr style={{ verticalAlign: 'top' }}>
                    <td className="first" style={{ fontWeight: 800 }}>{r.project}</td>
                    <td><span className="pill" style={{ color: r.color, borderColor: r.color }}>{r.platform}</span></td>
                    <td><Names list={r.people} color={r.color} /></td>
                    <td>{dateCell(r.endDate)}</td>
                    <td>{dateCell(r.goLiveDate)}</td>
                    <td>{r.note || na}</td>
                    {countCells(bd.byPlatform[r.platform] || emptyCounts())}
                  </tr>
                  {lastOfProject && (
                    <>
                      <tr style={{ background: '#FAFAFD' }}>
                        <td className="first" />
                        <td colSpan={5} style={{ color: '#6B7280', fontSize: 12 }}>{r.project} — other assignees &amp; unassigned</td>
                        {countCells(bd.rest)}
                      </tr>
                      <tr style={{ background: '#FAFAFD' }}>
                        <td className="first" />
                        <td colSpan={5} style={{ fontWeight: 800 }}>{r.project} — total open tickets</td>
                        {countCells(bd.total, true)}
                      </tr>
                    </>
                  )}
                  {/* separator after the last row of each group (a project, or projects sharing dates) */}
                  {shownRows[i + 1]?.group !== r.group && i < shownRows.length - 1 && (
                    <tr aria-hidden="true">
                      <td colSpan={11} style={{ padding: 0, height: 10, background: '#F6F7FF', borderTop: '1px solid #E8E8F2', borderBottom: '1px solid #E8E8F2' }} />
                    </tr>
                  )}
                </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      )}

      {tab === 'developer' && (
      <section className="card" style={{ padding: 0 }}>
        <div style={{ padding: '18px 22px 4px', fontSize: 15, fontWeight: 800 }}>By developer</div>
        <div style={{ display: 'flex', gap: 8, padding: '8px 22px 4px' }}>
          {['All', ...PLATFORMS.map((p) => p.label)].map((p) => (
            <div key={p} className={`filter-pill${platformTab === p ? ' active' : ''}`} onClick={() => setPlatformTab(p)}>
              <span>{p} ({platformCount(p)})</span>
            </div>
          ))}
          {(() => { if (platformTab === 'All') return null; const pl = platformTab; const id = `${pl}:byDeveloper`; return (
            <button type="button" onClick={() => copySlack('byDeveloper', pl)} title={`Copies the developer-wise Slack message for ${pl} only`}
              style={{ marginLeft: 'auto', border: '1px solid #2A2AEA', background: copied === id ? '#2A2AEA' : '#fff', color: copied === id ? '#fff' : '#2A2AEA', borderRadius: 10, padding: '6px 14px', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
              {copied === id ? '✓ Copied' : `📋 Copy Slack — ${pl}`}
            </button>); })()}
        </div>
        <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th>Developer</th>
                <th>Project</th>
                <th>Platform</th>
                <th>OUR END DATE</th>
                {STATUS_COLS.map((c) => <th key={c.key} className="num">{c.label}</th>)}
                <th className="num">TICKETS</th>
              </tr>
            </thead>
            <tbody>
              {shownDevs.map(([name, list], di) =>
                list.map((a, i) => {
                  const jiraTip = Object.entries(a.jira).map(([k, v]) => `${k}: ${v}`).join('\n');
                  return (
                    <tr key={name + a.project + a.platform} style={i === 0 && di > 0 ? { borderTop: '1px solid #E8E8F2' } : undefined}>
                      <td className="first" style={{ fontWeight: 800 }}>{i === 0 ? name : ''}</td>
                      <td style={{ fontWeight: 700 }}>{a.project}</td>
                      <td><span className="pill" style={{ color: a.color, borderColor: a.color }}>{a.platform}</span></td>
                      <td>{dateCell(a.endDate)}</td>
                      {STATUS_COLS.map((c) => (
                        <td key={c.key} className="num" title={jiraTip || undefined} style={{ color: a.counts[c.key] ? c.color : '#C4C7D0', fontWeight: a.counts[c.key] ? 700 : 500 }}>
                          {a.counts[c.key] || '–'}
                        </td>
                      ))}
                      <td className="num" style={{ fontWeight: 800 }}>{a.total || '–'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}
    </div>
  );
}
