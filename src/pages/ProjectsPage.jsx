import React, { useMemo, useState } from 'react';
import { useLive, isoToday } from '../lib/store.js';
import { projectRows } from '../lib/briefing.js';
import { fmtDate } from '../lib/derive.js';

/* Projects: one line per client with a colour (red = act, amber = watch, green = fine) and the single reason why.
   Everything else is one click away: the client page for detail, the full dashboard for the bigger picture. */
const COL = { red: ['var(--red)', 'var(--tint-red)', 'Needs action'], amber: ['var(--amber)', 'var(--tint-amber)', 'Watch'], green: ['var(--green)', 'var(--tint-green)', 'On track'] };
const bigBtn = { border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', borderRadius: 10, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };
const smallBtn = { border: '1px solid var(--line)', background: 'var(--surface-2)', color: 'var(--ink-2)', borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };

function Row({ r, onOpen }) {
  const [more, setMore] = useState(false);
  const [fg] = COL[r.health];
  const concerns = r.brief.concerns.filter((c) => c.level !== 'low').slice(0, 5);
  return (
    <div style={{ borderTop: '1px solid var(--line-soft)', padding: '12px 0' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '14px minmax(150px, 220px) 1fr 130px 150px auto', gap: 14, alignItems: 'center' }}>
        <span style={{ width: 12, height: 12, borderRadius: 6, background: fg }} />
        <div style={{ fontSize: 14, fontWeight: 800 }}>{r.name}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.4 }}>{r.line}{r.by && <span style={{ color: 'var(--muted-2)' }}> · raised by {r.by}</span>}</div>
        <div>
          <div style={{ height: 6, borderRadius: 3, background: 'var(--surface-2)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, r.pct || 0)}%`, height: '100%', background: 'var(--primary)' }} /></div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3, fontWeight: 600 }}>{r.pct != null ? `${r.pct}% done` : 'no tickets'}</div>
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: r.left != null && r.left < 0 ? 'var(--red)' : 'var(--ink-2)' }}>
          {r.target ? fmtDate(r.target) : 'no date'}
          <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>{r.left == null ? '' : r.left < 0 ? `${-r.left}d past` : `${r.left}d left`}</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {concerns.length > 1 && <button style={{ ...smallBtn, background: 'transparent' }} onClick={() => setMore(!more)}>{more ? 'Less' : `Why (${concerns.length})`}</button>}
          <button style={smallBtn} onClick={() => onOpen(r.code)}>Open</button>
        </div>
      </div>
      {more && <ul style={{ margin: '10px 0 0 28px', paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.55 }}>{concerns.map((c, i) => <li key={i}>{c.text}{c.by && <span style={{ color: 'var(--muted-2)' }}> · raised by {c.by}</span>}</li>)}</ul>}
    </div>
  );
}

export default function ProjectsPage({ groups, onOpen, onNavigate }) {
  const { items } = useLive();
  const today = isoToday();
  const rows = useMemo(() => projectRows(groups, items, today), [groups, items, today]);
  const [showGreen, setShowGreen] = useState(false);
  const by = (h) => rows.filter((r) => r.health === h);
  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        <div className="page-eyebrow">PROJECTS</div>
        <h1 className="page-title">How is each client doing?</h1>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 6 }}>{by('red').length} need action, {by('amber').length} to watch, {by('green').length} on track. Red and amber are shown with the one reason that matters; open a client for the rest.</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <button style={bigBtn} onClick={() => onNavigate('overview')}>🗺️ Bigger picture: full dashboard</button>
          <button style={bigBtn} onClick={() => onNavigate('tracker')}>📊 Timeline &amp; tracker</button>
        </div>
      </header>
      {['red', 'amber', 'green'].map((h) => {
        const list = by(h);
        if (!list.length) return null;
        const [fg, bg, label] = COL[h];
        const collapsed = h === 'green' && !showGreen;
        return (
          <section key={h} className="card" style={{ padding: '16px 22px', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.6, color: fg, background: bg, borderRadius: 6, padding: '3px 9px' }}>{label.toUpperCase()}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>{list.length} project{list.length > 1 ? 's' : ''}</span>
              {h === 'green' && <button style={{ ...smallBtn, marginLeft: 'auto' }} onClick={() => setShowGreen(!showGreen)}>{showGreen ? 'Hide' : 'Show'}</button>}
            </div>
            {!collapsed && list.map((r) => <Row key={r.code} r={r} onOpen={onOpen} />)}
          </section>
        );
      })}
    </div>
  );
}
