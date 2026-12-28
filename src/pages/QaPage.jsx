import React, { useMemo } from 'react';
import { qaModel, QA, isoWeekend } from '../lib/qaCapacity.js';
import { isoToday } from '../lib/store.js';
import { fmtDate } from '../lib/derive.js';

const CELL = 26, LABEL = 190;
const STATUS = { 'In Progress': 'var(--primary)', Completed: 'var(--muted-2)', 'Not Started': 'var(--amber)' };
const shade = (n, rows) => (n === 0 ? null : n > 1 ? 'var(--red)' : rows[0].status === 'Completed' ? 'var(--muted-2)' : 'var(--green)');

export default function QaPage() {
  const today = isoToday();
  const m = useMemo(() => qaModel(today), [today]);
  const stale = QA.source.asOf < today;
  const todayIdx = m.days.findIndex((d) => d >= today);
  const noOne = m.demand.filter((d) => d.queue.total > 0 && d.staffed.length === 0);
  const over = m.people.filter((p) => p.doubled);
  const free = m.people.filter((p) => p.upcoming && p.free === p.upcoming);
  const todo = [
    ...(noOne.length ? [`${noOne.length} projects have tickets waiting for QA and nobody booked from ${fmtDate(today)}: ${noOne.slice(0, 6).map((d) => `${d.code} (${d.queue.total})`).join(', ')}${noOne.length > 6 ? ` and ${noOne.length - 6} more` : ''}.`] : []),
    ...over.map((p) => `${p.name} is booked on two projects at once for ${p.doubled} day${p.doubled > 1 ? 's' : ''}.`),
    ...m.people.filter((p) => p.onDone).map((p) => `${p.name} is still booked on a completed project for ${p.onDone} day${p.onDone > 1 ? 's' : ''}. Free this time up?`),
  ];
  const width = m.days.length * CELL;

  return (
    <div>
      <header style={{ marginBottom: 20 }}>
        <h1 className="page-title">Is there enough QA?</h1>
        <p className="page-sub">Who is booked on what, set against the tickets waiting for QA in Jira. Bookings come from the QA capacity sheet (snapshot of {fmtDate(QA.source.asOf)}).{' '}
          <a href={QA.source.url} target="_blank" rel="noreferrer">Open the sheet</a></p>
      </header>

      {stale && <div className="card" style={{ padding: '10px 16px', marginBottom: 14, background: 'var(--tint-amber)', fontSize: 12.5, fontWeight: 600 }}>The sheet snapshot is from {fmtDate(QA.source.asOf)}. Run /refresh to pull the latest bookings.</div>}

      <div className="card" style={{ padding: '16px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Look at these</div>
        {todo.length ? <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, fontWeight: 600 }}>{todo.map((t, i) => <li key={i}>{t}</li>)}</ul> : <div className="na">Nothing stands out.</div>}
        {free.length > 0 && <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, marginTop: 8 }}>Not booked on anything from today on: {free.map((p) => p.name).join(', ')}. Not booked can mean free, or not planned yet; the sheet does not say which.</div>}
      </div>

      <div className="card" style={{ padding: 0, marginBottom: 18 }}>
        <div style={{ padding: '16px 22px 6px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Tickets waiting for QA vs people booked</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>Jira: Ready for QA + In QA, from the workbook</div>
        </div>
        <div style={{ overflowX: 'auto', padding: '0 22px 16px' }}>
          <table className="data-table" style={{ minWidth: 560 }}>
            <thead><tr><th>Project</th><th>Ready for QA</th><th>In QA</th><th>QA booked from today</th></tr></thead>
            <tbody>
              {m.demand.map((d) => (
                <tr key={d.code}>
                  <td style={{ fontWeight: 800 }}>{d.code}</td>
                  <td>{d.queue.ready}</td>
                  <td>{d.queue.inQa}</td>
                  <td>{d.staffed.length ? d.staffed.join(', ') : <span style={{ color: d.queue.total ? 'var(--red)' : 'var(--muted)', fontWeight: 700 }}>{d.queue.total ? 'Nobody booked' : d.planned ? 'Nobody booked' : 'Not in the sheet'}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ padding: 0, marginBottom: 18 }}>
        <div style={{ padding: '16px 22px 8px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800 }}>Who is booked when</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3 }}>One row per tester. Green is booked on a live project, grey is booked on a completed project, red is two projects at once. Weekends are shaded.</div>
          </div>
        </div>
        <div style={{ overflowX: 'auto', padding: '4px 22px 18px' }}>
          <div style={{ minWidth: LABEL + width }}>
            <div style={{ display: 'flex', height: 38 }}>
              <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, fontSize: 11, fontWeight: 800, color: 'var(--muted)', alignSelf: 'flex-end' }}>TESTER</div>
              <div style={{ position: 'relative', width }}>
                {m.days.map((d, i) => <span key={d} title={fmtDate(d)} style={{ position: 'absolute', left: i * CELL, top: 14, width: CELL, textAlign: 'center', fontSize: 10, lineHeight: '10px', fontWeight: isoWeekend(d) ? 800 : 600, color: i === todayIdx ? 'var(--primary)' : isoWeekend(d) ? 'var(--red)' : 'var(--muted-2)' }}>{+d.slice(8) === 1 || !i ? fmtDate(d).split(' ')[1] || '' : ''}<br />{+d.slice(8)}</span>)}
              </div>
            </div>
            {m.people.map((p) => (
              <div key={p.name} style={{ display: 'flex', borderTop: '1px solid var(--surface-2)' }}>
                <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, padding: '8px 10px 8px 0' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800 }}>{p.name}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>{p.todayRows.length ? `Today: ${p.todayRows.join(', ')}` : p.lastBooked ? `Booked until ${fmtDate(p.lastBooked)}` : 'No bookings in this window'}</div>
                </div>
                <div style={{ position: 'relative', width, height: 40 }}>
                  {m.days.map((d, i) => {
                    const rows = p.byDay[d];
                    const c = rows.length ? shade(rows.length, rows) : null;
                    return (
                      <i key={d} title={rows.length ? `${p.name} · ${fmtDate(d)}\n${rows.map((r) => r.project).join('\n')}` : `${p.name} · ${fmtDate(d)} · not booked`} style={{ position: 'absolute', left: i * CELL, width: CELL - 2, top: 7, height: 26, borderRadius: 5, background: c || (isoWeekend(d) ? 'var(--weekend)' : 'var(--surface-2)'), opacity: c ? 0.9 : 0.7 }} />
                    );
                  })}
                  {todayIdx >= 0 && <div style={{ position: 'absolute', left: todayIdx * CELL - 1, top: 0, bottom: 0, borderLeft: '2px solid var(--primary)', opacity: 0.5 }} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: '16px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Projects in the sheet</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: 560 }}>
            <thead><tr><th>Project</th><th>Status</th><th>Testers</th><th>Booked days in window</th></tr></thead>
            <tbody>
              {QA.rows.map((r) => (
                <tr key={r.project}>
                  <td style={{ fontWeight: 700 }}>{r.project}</td>
                  <td><span style={{ color: STATUS[r.status], fontWeight: 800 }}>{r.status}</span></td>
                  <td>{r.members.join(', ')}</td>
                  <td>{r.booked.length ? `${r.booked.filter((d) => !isoWeekend(d)).length} (to ${fmtDate(r.booked[r.booked.length - 1])})` : <span style={{ color: 'var(--muted)' }}>none booked</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600, marginTop: 10 }}>{QA.source.note}</div>
      </div>
    </div>
  );
}
