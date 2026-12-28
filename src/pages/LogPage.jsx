import React, { useMemo, useState } from 'react';
import { fmtDate } from '../lib/derive.js';
import { Kpi, Pill } from './TrackerPage.jsx';
import { isoToday } from '../lib/store.js';
import { leadership } from '../lib/intel.js';
import { UpdatesCard } from '../components/Updates.jsx';
import { PROJECTS, allDays, dayData, leaveHistory } from '../lib/log.js';

/* Daily log for every project: leave, discussions, standup notes, and anything still open carried forward from
   earlier days (questions nobody has answered, blockers not closed). Past days are read-only history. */
const card = { padding: '16px 20px', marginBottom: 16 };
const sel = { border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' };
const h = { fontSize: 15, fontWeight: 800, marginBottom: 8 };
const row = { padding: '8px 0', borderTop: '1px solid var(--line-soft)', fontSize: 13 };
const age = (n) => (n <= 0 ? 'today' : n === 1 ? '1 day open' : `${n} days open`);
const ageColor = (n) => (n >= 3 ? 'var(--red)' : n >= 1 ? 'var(--amber)' : 'var(--muted)');

function LeaveHistory() {
  const [open, setOpen] = useState('');
  const [q, setQ] = useState('');
  const hist = useMemo(() => leaveHistory(), []);
  const rows = hist.filter((p) => !q || p.person.toLowerCase().includes(q.toLowerCase()));
  const since = hist.flatMap((p) => p.entries).map((e) => e.from).sort()[0];
  return (
    <section className="card" style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ ...h, marginBottom: 0 }}>Leave history <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· everyone, since {since ? fmtDate(since) : 'now'} · working days, weekends excluded · never deleted</span></div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person" style={{ ...sel, marginLeft: 'auto' }} />
      </div>
      <table className="data-table" style={{ width: '100%' }}>
        <thead><tr><th>Person</th><th className="num">Leaves</th><th className="num">Working days</th><th>Latest</th></tr></thead>
        <tbody>
          {rows.map((p) => (
            <React.Fragment key={p.person}>
              <tr onClick={() => setOpen(open === p.person ? '' : p.person)} style={{ cursor: 'pointer' }}>
                <td style={{ fontWeight: 700 }}>{open === p.person ? '▾' : '▸'} {p.person}</td>
                <td className="num">{p.entries.length}</td><td className="num">{p.total}</td>
                <td style={{ fontSize: 12, color: 'var(--muted)' }}>{fmtDate(p.entries[0].from)}{p.entries[0].to !== p.entries[0].from ? ` to ${fmtDate(p.entries[0].to)}` : ''}</td>
              </tr>
              {open === p.person && p.entries.map((e) => (
                <tr key={e.from + e.to} style={{ background: 'var(--surface-3)' }}>
                  <td style={{ paddingLeft: 28, fontSize: 12.5 }}>{fmtDate(e.from)}{e.to !== e.from ? ` to ${fmtDate(e.to)}` : ''}</td>
                  <td />
                  <td className="num">{e.days}</td>
                  <td style={{ fontSize: 12, color: 'var(--muted)' }}>{e.note}</td>
                </tr>
              ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function LogPage({ onNavigate }) {
  const today = isoToday();
  const days = useMemo(() => allDays(today), [today]);
  const [date, setDate] = useState(days[0]);
  const [project, setProject] = useState('');
  const d = useMemo(() => dayData(date, project), [date, project]);
  const i = days.indexOf(date);
  const summaries = useMemo(() => days.map((x) => ({ x, v: dayData(x, project) })), [days, project]);

  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        <div className="page-eyebrow">DAILY LOG</div>
        <h1 className="page-title">Day by day, every project</h1>
        <div className="page-sub">Leave, what was discussed, and everything still open from earlier days. Questions and blockers carry forward automatically until they are answered or closed. Pick a past day to review it.</div>
      </header>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
        <button className="filter-pill" disabled={i >= days.length - 1} onClick={() => setDate(days[i + 1])}><span>← Earlier</span></button>
        <select value={date} onChange={(e) => setDate(e.target.value)} style={sel}>
          {days.map((x) => <option key={x} value={x}>{fmtDate(x)}{x === today ? ' (today)' : ''}</option>)}
        </select>
        <button className="filter-pill" disabled={i <= 0} onClick={() => setDate(days[i - 1])}><span>Later →</span></button>
        <select value={project} onChange={(e) => setProject(e.target.value)} style={{ ...sel, marginLeft: 8 }}>
          <option value="">All projects</option>{PROJECTS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 18 }}>
        <Kpi label="AWAY" value={d.away.length} sub={d.away.map((l) => l.person).join(', ') || 'nobody on leave'} dot="var(--purple)" />
        <Kpi label="OPEN QUESTIONS" value={d.openQs.length} sub={`${d.openQs.filter((q) => q.ageDays >= 1).length} carried from earlier days`} dot="var(--amber)" />
        <Kpi label="OPEN BLOCKERS" value={d.blockers.length} sub={`${d.raised.length} raised this day`} dot="var(--red)" />
        <Kpi label="ANSWERED THIS DAY" value={d.resolvedToday.length} sub={d.resolvedToday.map((q) => q.askedBy || q.to[0]).join(', ') || 'none'} dot="var(--green)" />
      </div>

      <section className="card" style={card}>
        <div style={h}>Away</div>
        {d.away.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted-2)' }}>Nobody recorded on leave.</div>}
        {d.away.map((l, k) => (
          <div key={k} style={{ ...row, borderTop: k ? row.borderTop : 'none' }}>
            <b>{l.person}</b>{l.project && <> <Pill label={l.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} /></>}
            <span style={{ color: 'var(--muted)' }}> {l.from ? `${fmtDate(l.from)} to ${fmtDate(l.to)}` : ''}{l.note ? ` · ${l.note}` : ''}</span>
          </div>
        ))}
      </section>

      <section className="card" style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={h}>Still open (carried forward)</div>
          <button className="filter-pill" onClick={() => onNavigate?.('questions')}><span>Open Questions page</span></button>
        </div>
        {d.openQs.length + d.blockers.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted-2)' }}>Nothing open on this day.</div>}
        {d.blockers.map((b) => (
          <div key={b.id} style={row}>
            <Pill label="blocker" style={{ color: 'var(--red)', bg: 'var(--tint-red)' }} /> {b.project && <Pill label={b.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} />} <span style={{ marginLeft: 6 }}>{b.text}</span>
            <div style={{ fontSize: 12, color: ageColor(b.ageDays), marginTop: 3 }}>Raised {fmtDate(b.date)} · {age(b.ageDays)}{b.people?.length ? ` · ${b.people.join(', ')}` : ''}</div>
          </div>
        ))}
        {d.openQs.map((q) => (
          <div key={q.id} style={row}>
            <Pill label={q.kind === 'ask' ? 'we need to ask' : 'needs our answer'} style={{ color: 'var(--amber)', bg: 'var(--tint-amber)' }} /> {q.platform && <Pill label={q.platform === 'All' ? 'All' : q.platform} style={{ color: 'var(--ink-2)', bg: 'var(--tint-gray)' }} />} {q.project && <Pill label={q.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} />} <span style={{ marginLeft: 6 }}>{q.question}</span>
            <div style={{ fontSize: 12, color: ageColor(q.ageDays), marginTop: 3 }}>Raised {fmtDate(q.askedOn)}{q.askedBy ? ` by ${q.askedBy}` : ''} · {age(q.ageDays)} · to {q.to.join(', ')}</div>
          </div>
        ))}
      </section>

      <section className="card" style={card}>
        <div style={h}>Discussed this day</div>
        {d.standup.length + d.updates.length + d.raised.length + d.resolvedToday.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted-2)' }}>No discussion recorded for this day.</div>}
        {d.standup.map((s) => (
          <div key={s.id} style={row}>
            <b>{s.title}</b> <span style={{ color: 'var(--muted-2)' }}>({s.platform})</span>
            {s.projects.map((p, k) => (
              <div key={k} style={{ marginTop: 6 }}>
                <Pill label={p.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} /> <span style={{ fontWeight: 600 }}>{p.topic}</span>
                <ul style={{ margin: '4px 0 0 18px', padding: 0, color: 'var(--ink-2)', fontSize: 12.5 }}>{(p.summary || []).map((t, j) => <li key={j}>{t}</li>)}</ul>
              </div>
            ))}
          </div>
        ))}
        {[...d.raised, ...d.updates].map((f) => (
          <div key={f.id} style={row}>
            <Pill label={f.source} style={{ color: 'var(--muted)', bg: 'var(--tint-gray)' }} /> {f.project && <Pill label={f.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} />} {f.kind === 'blocker' && <Pill label="blocker" style={{ color: 'var(--red)', bg: 'var(--tint-red)' }} />} <span style={{ marginLeft: 6 }}>{f.text}</span>
          </div>
        ))}
        {d.resolvedToday.map((q) => (
          <div key={q.id} style={row}>
            <Pill label="answered" style={{ color: 'var(--green)', bg: 'var(--tint-green)' }} /> <span style={{ marginLeft: 6 }}><b>{q.question}</b> {q.resolved.by ? `(${q.resolved.by})` : ''}: {q.resolved.answer}</span>
          </div>
        ))}
        {d.gtDay && <div style={{ ...row, color: 'var(--muted)' }}>GT details for this day (people, hours, ETAs): see the GT tracker.</div>}
      </section>

      <UpdatesCard title="Leadership updates" sub="go-live dates, decisions and the #fanos-migration channel" items={leadership} limit={8} />

      <LeaveHistory />

      <section className="card" style={card}>
        <div style={h}>All days{project ? ` · ${project}` : ''}</div>
        <table className="data-table" style={{ width: '100%' }}>
          <thead><tr><th>Day</th><th className="num">Away</th><th className="num">Open questions</th><th className="num">Open blockers</th><th className="num">Discussed</th><th className="num">Answered</th></tr></thead>
          <tbody>
            {summaries.map(({ x, v }) => (
              <tr key={x} onClick={() => setDate(x)} style={{ cursor: 'pointer', background: x === date ? 'var(--tint-blue)' : undefined }}>
                <td>{fmtDate(x)}</td><td className="num">{v.away.length}</td><td className="num">{v.openQs.length}</td><td className="num">{v.blockers.length}</td>
                <td className="num">{v.standup.reduce((a, s) => a + s.projects.length, 0) + v.updates.length + v.raised.length}</td><td className="num">{v.resolvedToday.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
