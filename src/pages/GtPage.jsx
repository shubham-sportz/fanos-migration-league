import React, { useMemo, useState } from 'react';
import gt from '../data/gt.json';
import { fmtDate } from '../lib/derive.js';
import { Kpi, Pill } from './TrackerPage.jsx';
import { ago, isStale } from '../lib/intel.js';

/* GT (Gujarat Titans) daily tracker. One record per day in src/data/gt.json (never overwritten once the day
   has passed). Hours come from Jira worklogs; "did" lines from standups, Slack and Jira; ETAs are as stated
   in meetings that day. See docs/REFRESH.md > GT. */
const PLATFORMS = [['Web', 'Website', 'var(--primary)'], ['iOS', 'iOS app', 'var(--ink)'], ['Android', 'Android app', 'var(--green)']];
const card = { padding: '18px 22px', marginBottom: 18 };
const hrs = (n) => (n == null ? '–' : `${Math.round(n * 10) / 10}h`);
const sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
const sel = { border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' };

function Eta({ eta }) {
  if (!eta) return <span style={{ color: 'var(--muted-2)' }}>not stated</span>;
  return <span><b>{eta.date ? fmtDate(eta.date) : eta.text}</b>{eta.note && <span style={{ color: 'var(--muted)' }}> · {eta.note}</span>}{eta.source && <span style={{ color: 'var(--muted-2)' }}> ({eta.source})</span>}</span>;
}

function Counts({ c }) {
  if (!c) return <div style={{ fontSize: 12, color: 'var(--muted-2)' }}>Ticket counts were not recorded on this day.</div>;
  const cells = [['To do', c.todo], ['In dev', c.inprogress], ['QA', c.qa], ['Done', c.done], ...(c.rejected ? [['Rejected', c.rejected]] : [])];
  return <div style={{ display: 'flex', gap: 14, fontSize: 12.5 }}>{cells.map(([l, n]) => <span key={l}><b style={{ fontSize: 15 }}>{n ?? '–'}</b> <span style={{ color: 'var(--muted)' }}>{l}</span></span>)}</div>;
}

function Platform({ k, label, color, day }) {
  const people = day.people.filter((p) => p.platform === k);
  const away = (day.leave || []).filter((p) => p.platform === k);
  const blockers = (day.blockers || []).filter((b) => b.platform === k);
  const hours = sum(people, (p) => p.hours);
  return (
    <section className="card" style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div style={{ fontSize: 16, fontWeight: 800 }}><span style={{ color }}>●</span> {label}</div>
        <div style={{ fontSize: 12.5 }}>Finish: <Eta eta={day.eta?.[k.toLowerCase()]} /></div>
      </div>
      <div style={{ margin: '8px 0 6px' }}><Counts c={day.jira?.[k.toLowerCase()]} /></div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>{people.length} working · {away.length} away · {people.some((p) => p.hours != null) ? `${hrs(hours)} logged in Jira` : 'no Jira worklogs'}</div>
      {people.map((p) => (
        <div key={p.name} style={{ padding: '9px 0', borderTop: '1px solid var(--line-soft)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.name}{p.role && <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}> · {p.role}</span>}</div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: p.hours == null ? 'var(--muted-2)' : 'var(--ink)' }} title="Jira worklog hours for the day">{hrs(p.hours)}</div>
          </div>
          {(p.did || []).map((d, i) => <div key={i} style={{ fontSize: 12.5, color: 'var(--ink-2)', marginTop: 2 }}>▸ {d}</div>)}
          {!(p.did || []).length && <div style={{ fontSize: 12, color: 'var(--muted-2)', marginTop: 2 }}>No update recorded.</div>}
          {(p.tickets || []).length > 0 && (
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>
              {p.tickets.map((t) => <a key={t.key} href={`https://sportzinteractive.atlassian.net/browse/${t.key}`} target="_blank" rel="noreferrer" style={{ marginRight: 10 }}>{t.key}{t.hours != null && ` (${hrs(t.hours)})`}</a>)}
            </div>
          )}
        </div>
      ))}
      {!people.length && <div className="na" style={{ marginTop: 6 }}>Nobody recorded on {label.toLowerCase()} this day.</div>}
      {away.map((p) => <div key={p.name} style={{ fontSize: 12.5, padding: '7px 0', borderTop: '1px solid var(--line-soft)', color: 'var(--amber)' }}><b>{p.name}</b> away{p.note && <span style={{ color: 'var(--muted)' }}> · {p.note}</span>}</div>)}
      {blockers.length > 0 && (
        <div style={{ marginTop: 6 }}>
          {blockers.map((b) => <Blocker key={b.id} b={b} />)}
        </div>
      )}
    </section>
  );
}

function Blocker({ b }) {
  return (
    <div style={{ padding: '8px 0', borderTop: '1px solid var(--line-soft)', fontSize: 12.5 }}>
      <div><Pill label="blocker" style={{ color: 'var(--red)', bg: 'var(--tint-red)' }} /> <span style={{ marginLeft: 6 }}>{b.text}</span></div>
      <div style={{ color: 'var(--muted)', marginTop: 3 }}>
        {b.waitingOn && <>Waiting on <b>{b.waitingOn}</b> · </>}raised {fmtDate(b.raised)}{b.eta && <> · expected {b.eta}</>}{b.source && <span style={{ color: 'var(--muted-2)' }}> · {b.source}</span>}
      </div>
    </div>
  );
}

export default function GtPage({ embedded = false }) {
  const days = useMemo(() => [...gt.days].sort((a, b) => b.date.localeCompare(a.date)), []);
  const [date, setDate] = useState(days[0]?.date);
  const day = days.find((d) => d.date === date) || days[0];
  if (!day) return <div className="na">No GT records yet.</div>;
  const i = days.indexOf(day);
  const hours = sum(day.people, (p) => p.hours);
  const shared = (day.blockers || []).filter((b) => !PLATFORMS.some(([k]) => k === b.platform));
  const otherAway = (day.leave || []).filter((l) => !PLATFORMS.some(([k]) => k === l.platform));
  const open = (day.blockers || []).length;
  const hasHours = day.people.some((p) => p.hours != null);

  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        {embedded ? <div style={{ fontSize: 15, fontWeight: 800 }}>GT daily tracker</div> : <><div className="page-eyebrow">GUJARAT TITANS</div><h1 className="page-title">GT tracker</h1></>}
        <div className="page-sub">One record per day for website, iOS and Android: who worked, what they did, hours from Jira, blockers and finish dates. Pick a past day to review it. Data pulled {gt.asOf ? ago(gt.asOf) : 'never'}{isStale(gt.asOf) && <b style={{ color: 'var(--amber)' }}> · may be stale</b>}.</div>
      </header>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
        <button className="filter-pill" disabled={i >= days.length - 1} onClick={() => setDate(days[i + 1].date)}><span>← Earlier</span></button>
        <select value={day.date} onChange={(e) => setDate(e.target.value)} style={sel}>
          {days.map((d) => <option key={d.date} value={d.date}>{fmtDate(d.date)}{d.date === days[0].date ? ' (latest)' : ''}{d.backfilled ? ' · backfilled' : ''}</option>)}
        </select>
        <button className="filter-pill" disabled={i === 0} onClick={() => setDate(days[i - 1].date)}><span>Later →</span></button>
        {day.backfilled && <span style={{ fontSize: 12, color: 'var(--amber)', fontWeight: 700 }}>Backfilled from standups, Slack and Jira worklogs; Jira ticket counts were not captured for this day.</span>}
      </div>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="WORKING ON GT" value={day.people.length} sub={`${PLATFORMS.map(([k]) => `${day.people.filter((p) => p.platform === k).length} ${k}`).join(' · ')}${day.people.some((p) => !PLATFORMS.some(([k]) => k === p.platform)) ? ' · others' : ''}`} dot="var(--primary)" />
        <Kpi label="AWAY" value={(day.leave || []).length} sub={(day.leave || []).map((l) => l.name).join(', ') || 'nobody on leave'} dot="var(--purple)" />
        <Kpi label="HOURS LOGGED" value={hasHours ? hrs(hours) : '–'} sub={hasHours ? 'Jira worklogs that day' : 'no worklogs found'} dot="var(--green)" />
        <Kpi label="OPEN BLOCKERS" value={open} sub={open ? 'see below' : 'none recorded'} dot="var(--red)" />
      </section>

      <section className="card" style={card}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>When will it finish?</div>
        <div style={{ fontSize: 12.5, marginTop: 8, lineHeight: 1.7 }}>
          <div><b>Overall:</b> <Eta eta={day.eta?.overall} /></div>
          {PLATFORMS.map(([k, label]) => <div key={k}><b>{label}:</b> <Eta eta={day.eta?.[k.toLowerCase()]} /></div>)}
        </div>
        {(day.notes || []).length > 0 && <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-2)' }}>{day.notes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
      </section>

      {PLATFORMS.map(([k, label, color]) => <Platform key={k} k={k} label={label} color={color} day={day} />)}

      {(day.people.some((p) => !PLATFORMS.some(([k]) => k === p.platform)) || shared.length > 0 || otherAway.length > 0) && (
        <section className="card" style={card}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Shared and other</div>
          {day.people.filter((p) => !PLATFORMS.some(([k]) => k === p.platform)).map((p) => (
            <div key={p.name} style={{ padding: '9px 0', borderTop: '1px solid var(--line-soft)' }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.name} <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}>· {p.platform}{p.role ? ` · ${p.role}` : ''}</span><span style={{ float: 'right', fontSize: 12.5 }}>{hrs(p.hours)}</span></div>
              {(p.did || []).map((d, n) => <div key={n} style={{ fontSize: 12.5, color: 'var(--ink-2)', marginTop: 2 }}>▸ {d}</div>)}
            </div>
          ))}
          {otherAway.map((p) => <div key={p.name} style={{ fontSize: 12.5, padding: '7px 0', borderTop: '1px solid var(--line-soft)', color: 'var(--amber)' }}><b>{p.name}</b> away{p.note && <span style={{ color: 'var(--muted)' }}> · {p.note}</span>}</div>)}
          {shared.map((b) => <Blocker key={b.id} b={b} />)}
        </section>
      )}

      <section className="card" style={card}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>All days</div>
        <table className="data-table" style={{ width: '100%', marginTop: 8 }}>
          <thead><tr><th>Day</th><th className="num">People</th><th className="num">Away</th><th className="num">Hours</th><th className="num">Blockers</th><th className="num">Open tickets</th><th>Overall finish</th></tr></thead>
          <tbody>
            {days.map((d) => {
              const open = ['web', 'ios', 'android'].map((p) => d.jira?.[p]).filter(Boolean);
              return (
                <tr key={d.date} onClick={() => setDate(d.date)} style={{ cursor: 'pointer', background: d.date === day.date ? 'var(--tint-blue)' : undefined }}>
                  <td>{fmtDate(d.date)}{d.backfilled && <span style={{ color: 'var(--muted-2)' }}> · backfilled</span>}</td>
                  <td className="num">{d.people.length}</td><td className="num">{(d.leave || []).length}</td>
                  <td className="num">{d.people.some((p) => p.hours != null) ? hrs(sum(d.people, (p) => p.hours)) : '–'}</td>
                  <td className="num">{(d.blockers || []).length}</td>
                  <td className="num">{open.length ? sum(open, (c) => (c.todo || 0) + (c.inprogress || 0) + (c.qa || 0)) : '–'}</td>
                  <td>{d.eta?.overall?.date ? fmtDate(d.eta.overall.date) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
