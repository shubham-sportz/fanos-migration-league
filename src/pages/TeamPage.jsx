import React, { useMemo, useRef, useState } from 'react';
import { Kpi, Pill, STATUS } from './TrackerPage.jsx';
import { Legend, BarSeg } from '../components/Shared.jsx';
import { fmtDate } from '../lib/derive.js';
import { DEVELOPER_PLATFORMS } from '../data/platforms.js';
import { addRecord, exportBackup, importBackup, isoToday, removeRecord, useLive, useWorkspace } from '../lib/store.js';
import { daysBetween } from '../lib/watch.js';
import { PLATFORMS, makeByDev, makeRows, buildSlack, norm } from '../lib/reportData.js';
import { sameDev } from '../lib/reportSummary.js';

const split = (s) => (s || '').split(/[,/&]| and /).map((x) => x.trim()).filter(Boolean);
const inp = { border: '1px solid #E0E0EC', borderRadius: 8, padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit', background: '#fff' };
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
    const get = (n) => { if (!m.has(n)) m.set(n, { name: n, tasks: [], blockers: [], actions: [] }); return m.get(n); };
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

  const unassigned = items.filter((t) => t.item && t.status !== 'Completed' && !t.assignee);
  const awayNow = ws.leave.filter((l) => l.from <= today && l.to >= today).map((l) => ({ name: l.person })); // same count as Today and Dashboard
  const max = Math.max(1, ...people.map((p) => p.openT.length));

  return (
    <div>
      <header style={{ marginBottom: 22 }}>
        <div className="page-eyebrow">PEOPLE</div>
        <h1 className="page-title">Team</h1>
        <div className="page-sub">Each card shows two counts: Tracker tasks (migration plan, updates with every edit) and Jira tickets (open tickets per project, from the Jira sync). Availability is the leave you record here, plus the latest standup note.</div>
      </header>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="PEOPLE WITH OPEN WORK" value={people.filter((p) => p.openT.length || p.jiraOpen).length} sub={`${people.length} people known`} dot="#2A2AEA" />
        <Kpi label="AWAY TODAY" value={awayNow.length} sub={awayNow.map((p) => p.name).join(', ') || 'everyone available'} dot="#B45309" />
        <Kpi label="OVERLOADED" value={people.filter((p) => p.late.length > 0).length} sub="people with overdue tasks" dot="#B91C1C" />
        <Kpi label="UNASSIGNED" value={unassigned.length} sub="open tasks with nobody on them" dot="#6B7280" />
      </section>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Record availability</div>
        <div style={{ fontSize: 12, color: '#6B7280', marginTop: 3 }}>Dates and a kind only; there is deliberately no reason field.</div>
        <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (f.person && f.from && f.to >= f.from) { addRecord('leave', f); setF({ ...f, person: '' }); } }}>
          <input list="people" placeholder="Person" value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} style={inp} />
          <datalist id="people">{people.map((p) => <option key={p.name} value={p.name} />)}</datalist>
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} style={inp}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          <input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} style={inp} />
          <input type="date" value={f.to} min={f.from} onChange={(e) => setF({ ...f, to: e.target.value })} style={inp} />
          <button className="filter-pill active" type="submit"><span>Add</span></button>
        </form>
        {ws.leave.length > 0 && (
          <div style={{ marginTop: 10 }}>
            {[...ws.leave].sort((a, b) => a.from.localeCompare(b.from)).map((l) => (
              <div key={l.id} style={{ display: 'flex', gap: 10, fontSize: 12.5, padding: '5px 0', borderTop: '1px solid #F4F5FB', opacity: l.to < today ? 0.5 : 1 }}>
                <b style={{ minWidth: 130 }}>{l.person}</b><span style={{ flex: 1 }}>{l.kind} · {fmtDate(l.from)}{l.to !== l.from && ` – ${fmtDate(l.to)}`}</span>
                {l.fromFeed ? <span style={{ color: '#9CA3AF' }} title={l.note || ''}>from Slack</span> : <a href="#" onClick={(e) => { e.preventDefault(); removeRecord('leave', l.id); }} style={{ color: '#B91C1C' }}>remove</a>}
              </div>
            ))}
          </div>
        )}
      </section>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 800 }}>Workload bar <span style={{ fontWeight: 600, color: '#6B7280' }}>(Tracker tasks, longer bar = more open tasks)</span></div>
        <Legend items={['Blocked', 'In Progress', 'Open'].map((s) => ({ label: s, color: STATUS[s].color }))} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(380px, 100%), 1fr))', gap: 16, marginBottom: 18 }}>
        {people.map((p) => (
          <div key={p.name} className="card" style={{ padding: '16px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 14.5, fontWeight: 800 }}>{p.name}{p.platform && <span style={{ fontWeight: 600, color: '#6B7280', fontSize: 12 }}> · {p.platform}</span>}</div>
              {p.away ? <Pill label={`Away · ${p.away.kind}`} style={{ color: '#B45309', bg: '#FDF4E5' }} /> : p.upcoming[0] ? <Pill label={`${p.upcoming[0].kind} ${fmtDate(p.upcoming[0].from)}`} style={{ color: '#6B7280', bg: '#F3F4F6' }} /> : <Pill label="Available" style={{ color: '#15803D', bg: '#E9F7EF' }} />}
            </div>
            <div style={{ fontSize: 10.5, letterSpacing: 0.8, fontWeight: 800, color: '#6B7280', marginTop: 10 }}>TRACKER TASKS</div>
            <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', background: '#F0F1FA', margin: '10px 0 6px', width: `${Math.max(8, (p.openT.length / max) * 100)}%` }}>
              {['Blocked', 'In Progress', 'Open'].map((s) => {
                const rows = p.openT.filter((t) => t.status === s);
                return <BarSeg key={s} heading={`${p.name} · open tasks`} label={s} color={STATUS[s].color} count={rows.length} total={p.openT.length} lines={rows.map((t) => `${t.client} — ${t.item}`)} style={{ flex: rows.length, opacity: 0.85 }} />;
              })}
            </div>
            <div style={{ fontSize: 12.5, color: '#6B7280' }}>
              <b style={{ color: '#111827' }}>{p.openT.length}</b> open · {p.by('In Progress')} in progress · {p.by('Blocked')} blocked
              {p.late.length > 0 && <b style={{ color: '#B91C1C' }}> · {p.late.length} overdue</b>}
              {p.blockers.length > 0 && <> · owns {p.blockers.length} blocker{p.blockers.length > 1 ? 's' : ''}</>}
            </div>
            <div style={{ fontSize: 10.5, letterSpacing: 0.8, fontWeight: 800, color: '#6B7280', marginTop: 10 }}>JIRA TICKETS</div>
            <div style={{ fontSize: 12.5, color: '#6B7280', marginTop: 2 }}>
              {p.jiraOpen ? <><b style={{ color: '#111827' }}>{p.jiraOpen}</b> open · {p.jc.pending} to do · {p.jc.inprogress} in progress · {p.jc.qa} QA{p.jc.bug > 0 && <b style={{ color: '#B91C1C' }}> · {p.jc.bug} bugs</b>}</> : <span style={{ color: '#9CA3AF' }}>No open tickets</span>}
            </div>
            {p.jira.filter((r) => r.counts.pending + r.counts.inprogress + r.counts.qa + r.counts.bug > 0).map((r) => (
              <div key={r.project + r.platform} style={{ fontSize: 11.5, color: '#6B7280', display: 'flex', gap: 6, marginTop: 2 }}>
                <b style={{ color: r.color, minWidth: 44 }}>{r.project}</b><span>{r.platform}</span>
                <span style={{ marginLeft: 'auto' }}>{r.counts.pending} to do · {r.counts.inprogress} in prog · {r.counts.qa} QA{r.counts.bug ? ` · ${r.counts.bug} bugs` : ''}</span>
              </div>
            ))}
            {p.block && (
              <button type="button" className="filter-pill" style={{ marginTop: 8 }} onClick={async () => { try { await navigator.clipboard.writeText(p.block); } catch { const t = document.createElement('textarea'); t.value = p.block; document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); } setCopiedName(p.name); setTimeout(() => setCopiedName(null), 2000); }}>
                <span>{copiedName === p.name ? '✓ Copied' : '📋 Copy Slack update'}</span>
              </button>
            )}
            {p.next && <div style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>Next due: {p.next.client} · {p.next.item} ({daysBetween(today, p.next.endDate)}d)</div>}
            {p.standup && <div style={{ fontSize: 12, marginTop: 8, padding: '6px 8px', background: '#F7F8FD', borderRadius: 8 }}>Standup {fmtDate(standups[0].date)}: {p.standup}</div>}
            {p.actions.map((a) => <div key={a.date + a.id} style={{ fontSize: 12, marginTop: 4 }}>▸ {a.text}{a.due && <span style={{ color: a.due < today ? '#B91C1C' : '#6B7280', fontWeight: 700 }}> · due {fmtDate(a.due)}</span>}</div>)}
            {p.openT.length > 0 && (
              <>
                <a href="#" onClick={(e) => { e.preventDefault(); setOpen(open === p.name ? null : p.name); }} style={{ fontSize: 12, display: 'inline-block', marginTop: 8 }}>{open === p.name ? 'Hide tickets' : `Show ${p.openT.length} tasks`}</a>
                {open === p.name && p.openT.map((t) => (
                  <div key={t.client + t.item} style={{ display: 'flex', gap: 6, fontSize: 12, padding: '4px 0', borderTop: '1px solid #F4F5FB', alignItems: 'center' }}>
                    <span style={{ flex: 1 }}>{t.client} · {t.item}</span>
                    <Pill label={t.status} style={STATUS[t.status]} />
                    <span style={{ color: t.endDate && t.endDate < today ? '#B91C1C' : '#6B7280', minWidth: 52, textAlign: 'right' }}>{t.endDate ? fmtDate(t.endDate) : '–'}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        ))}
      </div>

      <section className="card" style={{ padding: '14px 22px', marginBottom: 18, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 13.5, fontWeight: 800 }}>Backup</div>
          <div style={{ fontSize: 12, color: '#6B7280' }}>Your tracker edits, change log and leave records live in this browser. Download a copy to keep or move them.</div>
        </div>
        <button className="filter-pill active" onClick={download}><span>Download backup</span></button>
        <button className="filter-pill" onClick={() => file.current.click()}><span>Restore from file</span></button>
        <input ref={file} type="file" accept="application/json" onChange={restore} style={{ display: 'none' }} />
        {msg && <span style={{ fontSize: 12.5, fontWeight: 600 }}>{msg}</span>}
      </section>
    </div>
  );
}
