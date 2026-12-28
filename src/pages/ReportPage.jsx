import React, { useMemo, useState } from 'react';
import { isNA } from '../lib/theme.js';
import { fmtDate } from '../lib/derive.js';
import { SLACK_HANDLES } from '../data/reportAssignments.js';
import { baseName, emptyCounts } from '../lib/reportSummary.js';
import { PLATFORMS, makeRows, makeByDev, makeBreakdown, buildSlack } from '../lib/reportData.js';

const OPEN_COLS = [
  { key: 'todo', label: 'TO DO', color: 'var(--muted)' },
  { key: 'inprogress', label: 'IN PROGRESS', color: 'var(--primary)' },
  { key: 'qa', label: 'QA', color: 'var(--purple)' },
  { key: 'blocked', label: 'BLOCKED', color: 'var(--amber)' },
  { key: 'bug', label: 'BUGS', color: 'var(--red)' },
];
const na = <span className="na">NA</span>;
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
  const [copied, setCopied] = useState(null);
  const [projPlatform, setProjPlatform] = useState('All');
  const byCode = useMemo(() => Object.fromEntries(projects.map((p) => [p.code, p])), [projects]);
  const rows = useMemo(() => makeRows(byCode), [byCode]);
  const byDev = useMemo(() => makeByDev(byCode), [byCode]);
  const breakdownFor = useMemo(() => makeBreakdown(byCode), [byCode]);
  const slack = useMemo(() => Object.fromEntries(['All', ...PLATFORMS.map((p) => p.label)].map((pl) => [pl, buildSlack(pl, rows, byCode)])), [rows, byCode]);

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

  const copyBtn = (which, platform, label, tip, big) => {
    const id = `${platform}:${which}`;
    const on = copied === id;
    return (
      <button key={id} type="button" onClick={() => copySlack(which, platform)} title={tip}
        style={{ border: '1px solid var(--primary)', background: on ? 'var(--primary)' : '#fff', color: on ? '#fff' : 'var(--primary)', borderRadius: 10, padding: big ? '9px 16px' : '6px 14px', fontWeight: 800, fontSize: big ? 13 : 12, cursor: 'pointer', fontFamily: 'inherit' }}>
        {on ? '✓ Copied' : label}
      </button>
    );
  };

  return (
    <div>
      <header style={{ marginBottom: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="page-eyebrow">SLACK UPDATE</div>
          <h1 className="page-title">Slack update</h1>
          <div className="page-sub">Build the status message for Slack. Open Jira tickets per project and platform · nearest go live first. Per-person numbers are on the Team page.</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {copyBtn('byProject', 'All', '📋 Copy by project', 'Copies an in-progress-only summary grouped by project, formatted for Slack', true)}
          {copyBtn('byDeveloper', 'All', '📋 Copy by developer', 'Copies the same numbers grouped by developer, formatted for Slack', true)}
        </div>
        {missingHandles.length > 0 && (
          <div style={{ flexBasis: '100%', fontSize: 12, color: 'var(--amber)', fontWeight: 600 }}>
            No Slack handle yet for: {missingHandles.join(', ')} — written as plain text in the copied message
          </div>
        )}
      </header>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="kpi-head"><span className="dot" style={{ background: 'var(--primary)' }} /><span className="kpi-label">PROJECTS</span></div>
          <div className="kpi-value">{new Set(rows.map((r) => r.project)).size}</div>
          <div className="kpi-sub">in this report</div>
        </div>
        <div className="card">
          <div className="kpi-head"><span className="dot" style={{ background: 'var(--green)' }} /><span className="kpi-label">PEOPLE ASSIGNED</span></div>
          <div className="kpi-value">{devCount}</div>
          <div className="kpi-sub">across web, Android and iOS · see Team</div>
        </div>
        <div className="card">
          <div className="kpi-head"><span className="dot" style={{ background: 'var(--amber)' }} /><span className="kpi-label">ONLY BUGS PENDING</span></div>
          <div className="kpi-value">{withBugsOnly}</div>
          <div className="kpi-sub">DC, ADKR, LAKR, TKR</div>
        </div>
      </section>

      <section className="card" style={{ padding: 0, marginBottom: 18 }}>
        <div style={{ padding: '18px 22px 4px', fontSize: 15, fontWeight: 800 }}>By project</div>
        <div style={{ display: 'flex', gap: 8, padding: '8px 22px 4px', flexWrap: 'wrap', alignItems: 'center' }}>
          {['All', ...PLATFORMS.map((p) => p.label)].map((p) => (
            <div key={p} className={`filter-pill${projPlatform === p ? ' active' : ''}`} onClick={() => setProjPlatform(p)}>
              <span>{p} ({p === 'All' ? rows.length : rows.filter((r) => r.platform === p).length})</span>
            </div>
          ))}
          {projPlatform !== 'All' && (
            <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }}>
              {copyBtn('byProject', projPlatform, `📋 Copy by project — ${projPlatform}`, `Project-wise Slack message for ${projPlatform} only`)}
              {copyBtn('byDeveloper', projPlatform, `📋 Copy by developer — ${projPlatform}`, `Developer-wise Slack message for ${projPlatform} only`)}
            </span>
          )}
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
                  <td key={k.key} className="num" style={{ color: c[k.key] ? k.color : 'var(--muted-3)', fontWeight: bold || c[k.key] ? 700 : 500 }}>{c[k.key] || '–'}</td>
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
                      <tr style={{ background: 'var(--surface-3)' }}>
                        <td className="first" />
                        <td colSpan={5} style={{ color: 'var(--muted)', fontSize: 12 }}>{r.project} — other assignees &amp; unassigned</td>
                        {countCells(bd.rest)}
                      </tr>
                      <tr style={{ background: 'var(--surface-3)' }}>
                        <td className="first" />
                        <td colSpan={5} style={{ fontWeight: 800 }}>{r.project} — total open tickets</td>
                        {countCells(bd.total, true)}
                      </tr>
                    </>
                  )}
                  {/* separator after the last row of each group (a project, or projects sharing dates) */}
                  {shownRows[i + 1]?.group !== r.group && i < shownRows.length - 1 && (
                    <tr aria-hidden="true">
                      <td colSpan={11} style={{ padding: 0, height: 10, background: 'var(--bg-secondary)', borderTop: '1px solid var(--line-2)', borderBottom: '1px solid var(--line-2)' }} />
                    </tr>
                  )}
                </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
