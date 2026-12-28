import React, { useMemo, useRef, useState } from 'react';
import { Kpi, Pill, STATUS } from './TrackerPage.jsx';
import { Legend, BarSeg } from '../components/Shared.jsx';
import LeaveGantt from '../components/LeaveGantt.jsx';
import { fmtDate } from '../lib/derive.js';
import { DEVELOPER_PLATFORMS } from '../data/platforms.js';
import { addRecord, exportBackup, importBackup, isoToday, removeRecord, useLive, useWorkspace } from '../lib/store.js';
import { daysBetween } from '../lib/watch.js';
import { PLATFORMS, makeByDev, makeRows, buildSlack, norm } from '../lib/reportData.js';
import { sameDev } from '../lib/reportSummary.js';

const split = (s) => (s || '').split(/[,/&]| and /).map((x) => x.trim()).filter(Boolean);
const inp = { border: '1px solid var(--line)', borderRadius: 8, padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' };
const KINDS = ['Leave', 'Holiday', 'Other work', 'Training'];

// Same person across the Tracker ("David B", "Mayur K") and Jira/Report ("David Benjamin", "Mayur")
const same = (a, b) => {
  if (sameDev(a, b)) return true;
  const [f1, r1 = ''] = a.toLowerCase().split(/\s+/);
  const [f2, r2 = ''] = b.toLowerCase().split(/\s+/);
  return f1 === f2 && ((r1.length === 1 && r2.startsWith(r1)) || (r2.length === 1 && r1.startsWith(r2)));
};

// platform labels are keyed by full workbook name; the tracker uses short names ("Mayur K"), so match first name + initial
function platformOf(name) {
  const [first, rest = ''] = name.toLowerCase().split(/\s+/);
  const hit = Object.keys(DEVELOPER_PLATFORMS).find((k) => {
    const [f, ...r] = k.toLowerCase().split(/\s+/);
    return f === first && (!rest || r.some((x) => x.startsWith(rest[0])));
  });
  return hit ? DEVELOPER_PLATFORMS[hit] : '';
}

export default function TeamPage({ projects = [] }) {
  const { items, blockers, standups, actions } = useLive();
  const ws = useWorkspace(); // committed leave (Slack) + leave recorded in this browser
  const today = isoToday();
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState('all');
  const file = useRef(null);
  const [msg, setMsg] = useState('');
  const [copiedName, setCopiedName] = useState(null);
  // Jira side (Report data): open tickets per person per project, and each person's ready-to-paste Slack block
  const byCode = useMemo(() => Object.fromEntries(projects.map((p) => [p.code, p])), [projects]);
  const byDev = useMemo(() => makeByDev(byCode), [byCode]);
  const blocks = useMemo(() => buildSlack('All', makeRows(byCode), byCode).personBlocks, [byCode]);
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' })); a.download = `fml-backup-${today}.json`; a.click(); };
  const restore = async (e) => { const f = e.target.files[0]; if (!f) return; try { importBackup(await f.text()); setMsg('Backup restored.'); } catch (err) { setMsg(`Restore failed: ${err.message}`); } e.target.value = ''; };
  const [f, setF] = useState({ person: '', kind: 'Leave', from: today, to: today });

  const people = useMemo(() => {
    const m = new Map();
    // the tracker says "David B", Jira says "David Benjamin", a standup says "David": one person
    const first = (x) => x.toLowerCase().split(/\s+/)[0];
    const get = (n) => {
      const keys = [...m.keys()];
      const k = keys.find((x) => same(x, n)) || (!/\s/.test(n.trim()) && keys.filter((x) => first(x) === first(n)).length === 1 ? keys.find((x) => first(x) === first(n)) : null) || (keys.filter((x) => !/\s/.test(x.trim()) && first(x) === first(n)).length === 1 ? keys.find((x) => !/\s/.test(x.trim()) && first(x) === first(n)) : null);
      if (k) { const e = m.get(k); if (n.length > k.length) { m.delete(k); e.name = n; m.set(n, e); } return e; }
      m.set(n, { name: n, tasks: [], blockers: [], actions: [] });
      return m.get(n);
    };
    items.filter((t) => t.item).forEach((t) => split(t.assignee).forEach((n) => get(n).tasks.push(t)));
    blockers.forEach((b) => split(b.owner).forEach((n) => get(n).blockers.push(b)));
    actions.filter((a) => a.status !== 'Done').forEach((a) => split(a.owner).forEach((n) => get(n).actions.push(a)));
    byDev.forEach(([name]) => { if (![...m.keys()].some((k) => same(norm(k), norm(name)))) get(name); });
    const latest = standups[0];
    standups.filter((s) => s.date === latest?.date).flatMap((s) => s.people).forEach((p) => { const e = get(p.name); e.standup = e.standup ? `${e.standup} ${p.update}` : p.update; });
    return [...m.values()].map((p) => {
      const openT = p.tasks.filter((t) => t.status !== 'Completed');
      const late = openT.filter((t) => t.endDate && t.endDate < today);
      const next = openT.filter((t) => t.endDate && t.endDate >= today).sort((a, b) => a.endDate.localeCompare(b.endDate))[0];
      const away = ws.leave.find((l) => same(l.person, p.name) && l.from <= today && l.to >= today);
      const upcoming = ws.leave.filter((l) => same(l.person, p.name) && l.from > today);
      // Jira tickets: every Report entry that is the same person
      const jira = byDev.filter(([n]) => same(norm(n), norm(p.name))).flatMap(([, list]) => list);
      const jc = jira.reduce((a, r) => ({ pending: a.pending + r.counts.pending, inprogress: a.inprogress + r.counts.inprogress, qa: a.qa + r.counts.qa, bug: a.bug + r.counts.bug }), { pending: 0, inprogress: 0, qa: 0, bug: 0 });
      const jiraOpen = jc.pending + jc.inprogress + jc.qa + jc.bug;
      const blockKey = Object.keys(blocks).find((k) => same(k, norm(p.name)) || same(norm(p.name), k));
      return { ...p, openT, late, next, away, upcoming, jira, jc, jiraOpen, block: blockKey ? blocks[blockKey] : null, platform: platformOf(p.name) || jira[0]?.platform || '', by: (s) => openT.filter((t) => t.status === s).length };
    }).sort((a, b) => (b.openT.length + b.jiraOpen) - (a.openT.length + a.jiraOpen));
  }, [items, blockers, actions, standups, ws.leave, today, byDev, blocks]);

  const TABS = [['all', 'All', null], ['web', 'Website', ['Web', 'Web tester']], ['android', 'Android', ['Android', 'App tester']], ['ios', 'iOS', ['iOS', 'App tester']]];
  const inTab = (p, k) => { const t = TABS.find((x) => x[0] === k); return !t[2] || t[2].includes(p.platform); };
  const everyone = people;
  const shown = people.filter((p) => inTab(p, tab));
  const unassigned = items.filter((t) => t.item && t.status !== 'Completed' && !t.assignee);
  const awayNow = ws.leave.filter((l) => l.from <= today && l.to >= today).map((l) => ({ name: l.person })); // same count as Today and Dashboard
  const max = Math.max(1, ...shown.map((p) => p.openT.length));

  const personCard = (p) => (
          <div key={p.name} className="card" style={{ padding: '16px 18px', margin: '0 0 10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 14.5, fontWeight: 800 }}>{p.name}{p.platform && <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}> · {p.platform}</span>}</div>
              {p.away ? <Pill label={`Away · ${p.away.kind}`} style={{ color: 'var(--amber)', bg: 'var(--tint-amber)' }} /> : p.upcoming[0] ? <Pill label={`${p.upcoming[0].kind} ${fmtDate(p.upcoming[0].from)}`} style={{ color: 'var(--muted)', bg: 'var(--tint-gray)' }} /> : <Pill label="Available" style={{ color: 'var(--green)', bg: 'var(--tint-green)' }} />}
            </div>
            <div style={{ fontSize: 10.5, letterSpacing: 0.8, fontWeight: 800, color: 'var(--muted)', marginTop: 10 }}>TRACKER TASKS</div>
            <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', background: 'var(--surface-2)', margin: '10px 0 6px', width: `${Math.max(8, (p.openT.length / max) * 100)}%` }}>
              {['Blocked', 'In Progress', 'Open'].map((s) => {
                const rows = p.openT.filter((t) => t.status === s);
                return <BarSeg key={s} heading={`${p.name} · open tasks`} label={s} color={STATUS[s].color} count={rows.length} total={p.openT.length} lines={rows.map((t) => `${t.client} — ${t.item}`)} style={{ flex: rows.length, opacity: 0.85 }} />;
              })}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              <b style={{ color: 'var(--ink)' }}>{p.openT.length}</b> open · {p.by('In Progress')} in progress · {p.by('Blocked')} blocked
              {p.late.length > 0 && <b style={{ color: 'var(--red)' }}> · {p.late.length} overdue</b>}
              {p.blockers.length > 0 && <> · owns {p.blockers.length} blocker{p.blockers.length > 1 ? 's' : ''}</>}
            </div>
            <div style={{ fontSize: 10.5, letterSpacing: 0.8, fontWeight: 800, color: 'var(--muted)', marginTop: 10 }}>JIRA TICKETS</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
              {p.jiraOpen ? <><b style={{ color: 'var(--ink)' }}>{p.jiraOpen}</b> open · {p.jc.pending} to do · {p.jc.inprogress} in progress · {p.jc.qa} QA{p.jc.bug > 0 && <b style={{ color: 'var(--red)' }}> · {p.jc.bug} bugs</b>}</> : <span style={{ color: 'var(--muted-2)' }}>No open tickets</span>}
            </div>
            {p.jira.filter((r) => r.counts.pending + r.counts.inprogress + r.counts.qa + r.counts.bug > 0).map((r) => (
              <div key={r.project + r.platform} style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', gap: 6, marginTop: 2 }}>
                <b style={{ color: r.color, minWidth: 44 }}>{r.project}</b><span>{r.platform}</span>
                <span style={{ marginLeft: 'auto' }}>{r.counts.pending} to do · {r.counts.inprogress} in prog · {r.counts.qa} QA{r.counts.bug ? ` · ${r.counts.bug} bugs` : ''}</span>
              </div>
            ))}
            {p.block && (
              <button type="button" className="filter-pill" style={{ marginTop: 8 }} onClick={async () => { try { await navigator.clipboard.writeText(p.block); } catch { const t = document.createElement('textarea'); t.value = p.block; document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); } setCopiedName(p.name); setTimeout(() => setCopiedName(null), 2000); }}>
                <span>{copiedName === p.name ? '✓ Copied' : '📋 Copy Slack update'}</span>
              </button>
            )}
            {p.next && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Next due: {p.next.client} · {p.next.item} ({daysBetween(today, p.next.endDate)}d)</div>}
            {p.standup && <div style={{ fontSize: 12, marginTop: 8, padding: '6px 8px', background: 'var(--surface-3)', borderRadius: 8 }}>Standup {fmtDate(standups[0].date)}: {p.standup}</div>}
            {p.actions.map((a) => <div key={a.date + a.id} style={{ fontSize: 12, marginTop: 4 }}>▸ {a.text}{a.due && <span style={{ color: a.due < today ? 'var(--red)' : 'var(--muted)', fontWeight: 700 }}> · due {fmtDate(a.due)}</span>}</div>)}
            {p.openT.length > 0 && (
              <>
                <a href="#" onClick={(e) => { e.preventDefault(); setOpen(open === p.name ? null : p.name); }} style={{ fontSize: 12, display: 'inline-block', marginTop: 8 }}>{open === p.name ? 'Hide tickets' : `Show ${p.openT.length} tasks`}</a>
                {open === p.name && p.openT.map((t) => (
                  <div key={t.client + t.item} style={{ display: 'flex', gap: 6, fontSize: 12, padding: '4px 0', borderTop: '1px solid var(--line-soft)', alignItems: 'center' }}>
                    <span style={{ flex: 1 }}>{t.client} · {t.item}</span>
                    <Pill label={t.status} style={STATUS[t.status]} />
                    <span style={{ color: t.endDate && t.endDate < today ? 'var(--red)' : 'var(--muted)', minWidth: 52, textAlign: 'right' }}>{t.endDate ? fmtDate(t.endDate) : '–'}</span>
                  </div>
                ))}
              </>
            )}
          </div>
  );
  const bigBtn = { border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', borderRadius: 10, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };
  const smallBtn = { border: '1px solid var(--line)', background: 'var(--surface-2)', color: 'var(--ink-2)', borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };
  const copyBlock = async (p) => { try { await navigator.clipboard.writeText(p.block); } catch { const t = document.createElement('textarea'); t.value = p.block; document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); } setCopiedName(p.name); setTimeout(() => setCopiedName(null), 1500); };

  // who needs a look: overdue tracker work, a heavy Jira load, or away with work still open
  const HEAVY = 12; // tickets in progress or in QA at once
  const attention = shown.map((p) => {
    const why = [];
    const inflight = p.jc.inprogress + p.jc.qa;
    if (p.away && (inflight || p.late.length)) why.push(`Away today with ${inflight || p.late.length} ticket${(inflight || p.late.length) > 1 ? 's' : ''} in flight: who covers?`);
    if (p.late.length >= 2) why.push(`${p.late.length} tracker tasks are past the end date`);
    if (inflight >= HEAVY) why.push(`${inflight} tickets in progress or QA at once${p.jc.bug ? `, plus ${p.jc.bug} open bugs` : ''}`);
    return { p, why, score: (p.away && (inflight || p.late.length) ? 3 : 0) + p.late.length + (inflight >= HEAVY ? 2 : 0) };
  }).filter((x) => x.why.length).sort((a, b) => b.score - a.score);
  const free = shown.filter((p) => !p.away && !p.openT.length && !p.jiraOpen && ['Web', 'Android', 'iOS'].includes(p.platform));
  const awayList = shown.filter((p) => p.away);
  const [showAll, setShowAll] = useState(false);
  const [detail, setDetail] = useState(null);
  const tableRows = showAll ? shown : shown.slice(0, 10);

  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        <div className="page-eyebrow">PEOPLE</div>
        <h1 className="page-title">Who is free, busy or away?</h1>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 6 }}>
          {awayList.length} away today, {attention.length} need a look, {free.length} free. Pick a platform to narrow it down.
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          {TABS.map(([k, l]) => <div key={k} className={`filter-pill${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}><span>{l} ({everyone.filter((p) => inTab(p, k)).length})</span></div>)}
        </div>
      </header>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Needs a look <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· {attention.length} of {shown.length}</span></div>
        {attention.slice(0, 5).map(({ p, why }) => (
          <div key={p.name} style={{ borderTop: '1px solid var(--line-soft)', padding: '12px 0', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 800 }}>{p.name}{p.platform && <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}> · {p.platform}</span>}</div>
              {why.map((w, i) => <div key={i} style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 2 }}>{w}</div>)}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {p.block && <button style={smallBtn} onClick={() => copyBlock(p)}>{copiedName === p.name ? '✓ Copied' : 'Copy Slack update'}</button>}
              <button style={{ ...smallBtn, background: 'transparent' }} onClick={() => setDetail(detail === p.name ? null : p.name)}>{detail === p.name ? 'Hide' : 'Detail'}</button>
            </div>
          </div>
        ))}
        {attention.length === 0 && <div className="na" style={{ marginTop: 10 }}>Nobody stands out right now.</div>}
        {attention.slice(0, 5).map(({ p }) => detail === p.name && <div key={'d' + p.name} style={{ marginTop: 8 }}>{personCard(p)}</div>)}
        {attention.length > 5 && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>+ {attention.length - 5} more are in the full list below.</div>}
      </section>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Good to know</div>
        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6, color: 'var(--ink-2)' }}>
          <li>{awayList.length ? `Away today: ${awayList.map((p) => p.name).join(', ')}.` : 'Everyone is available today.'}</li>
          {free.length > 0 && <li>Free to take work: {free.map((p) => `${p.name} (${p.platform})`).join(', ')}.</li>}
          {unassigned.length > 0 && <li>{unassigned.length} open tracker task{unassigned.length > 1 ? 's have' : ' has'} nobody on {unassigned.length > 1 ? 'them' : 'it'}.</li>}
        </ul>
      </section>

      <LeaveGantt people={shown.map((p) => ({ name: p.name, platform: p.platform }))} leave={ws.leave.filter((l) => tab === 'all' || shown.some((p) => same(p.name, l.person)))} today={today} />

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Everyone <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· busiest first</span></div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ marginTop: 8, minWidth: 640 }}>
            <thead><tr><th>Person</th><th>Platform</th><th>Today</th><th className="num">Open Jira</th><th className="num">In progress</th><th className="num">Overdue</th><th /></tr></thead>
            <tbody>
              {tableRows.map((p) => (
                <React.Fragment key={p.name}>
                  <tr>
                    <td className="first" style={{ fontWeight: 800 }}>{p.name}</td>
                    <td>{p.platform || <span style={{ color: 'var(--muted-3)' }}>–</span>}</td>
                    <td>{p.away ? <Pill label={`Away · ${p.away.kind}`} style={{ color: 'var(--amber)', bg: 'var(--tint-amber)' }} /> : <Pill label="Available" style={{ color: 'var(--green)', bg: 'var(--tint-green)' }} />}</td>
                    <td className="num">{p.jiraOpen || <span style={{ color: 'var(--muted-3)' }}>0</span>}</td>
                    <td className="num">{p.jc.inprogress || <span style={{ color: 'var(--muted-3)' }}>0</span>}</td>
                    <td className="num" style={{ color: p.late.length ? 'var(--red)' : undefined, fontWeight: p.late.length ? 800 : 400 }}>{p.late.length || <span style={{ color: 'var(--muted-3)' }}>0</span>}</td>
                    <td style={{ textAlign: 'right' }}><button style={{ ...smallBtn, background: 'transparent' }} onClick={() => setDetail(detail === 'r:' + p.name ? null : 'r:' + p.name)}>{detail === 'r:' + p.name ? 'Hide' : 'Detail'}</button></td>
                  </tr>
                  {detail === 'r:' + p.name && <tr><td colSpan={7} style={{ padding: '8px 0' }}>{personCard(p)}</td></tr>}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length > 10 && <button style={{ ...smallBtn, marginTop: 10 }} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${shown.length}`}</button>}
        {shown.length === 0 && <div className="na" style={{ marginTop: 10 }}>No one on this platform.</div>}
      </section>

      <details style={{ marginBottom: 18 }}>
        <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Record leave, remove records, backup</summary>
        <div style={{ marginTop: 12 }}>
      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Record availability</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>Dates and a kind only; there is deliberately no reason field.</div>
        <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (f.person && f.from && f.to >= f.from) { addRecord('leave', f); setF({ ...f, person: '' }); } }}>
          <input list="people" placeholder="Person" value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} style={inp} />
          <datalist id="people">{people.map((p) => <option key={p.name} value={p.name} />)}</datalist>
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} style={inp}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          <input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} style={inp} />
          <input type="date" value={f.to} min={f.from} onChange={(e) => setF({ ...f, to: e.target.value })} style={inp} />
          <button className="filter-pill active" type="submit"><span>Add</span></button>
        </form>
        {ws.leave.length > 0 && (
          <details style={{ marginTop: 10 }}>
            <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: 'var(--muted)' }}>All leave records ({ws.leave.length}), remove ones you added</summary>
            {[...ws.leave].sort((a, b) => a.from.localeCompare(b.from)).map((l) => (
              <div key={l.id} style={{ display: 'flex', gap: 10, fontSize: 12.5, padding: '5px 0', borderTop: '1px solid var(--line-soft)', opacity: l.to < today ? 0.5 : 1 }}>
                <b style={{ minWidth: 130 }}>{l.person}</b><span style={{ flex: 1 }}>{l.kind} · {fmtDate(l.from)}{l.to !== l.from && ` – ${fmtDate(l.to)}`}</span>
                {l.fromFeed ? <span style={{ color: 'var(--muted-2)' }} title={l.note || ''}>from Slack</span> : <a href="#" onClick={(e) => { e.preventDefault(); removeRecord('leave', l.id); }} style={{ color: 'var(--red)' }}>remove</a>}
              </div>
            ))}
          </details>
        )}
      </section>

      <section className="card" style={{ padding: '14px 22px', marginBottom: 18, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 13.5, fontWeight: 800 }}>Backup</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Your tracker edits, change log and leave records live in this browser. Download a copy to keep or move them.</div>
        </div>
        <button className="filter-pill active" onClick={download}><span>Download backup</span></button>
        <button className="filter-pill" onClick={() => file.current.click()}><span>Restore from file</span></button>
        <input ref={file} type="file" accept="application/json" onChange={restore} style={{ display: 'none' }} />
        {msg && <span style={{ fontSize: 12.5, fontWeight: 600 }}>{msg}</span>}
      </section>
        </div>
      </details>
    </div>
  );
}
