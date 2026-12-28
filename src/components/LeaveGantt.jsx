import React, { useMemo, useState } from 'react';
import { fmtDate } from '../lib/derive.js';

/* Leave calendar in the same layout as the Team resource plan: one row per person, working days across
   (weekends left out), a blue line for today, weeks labelled on top. Bars are leave / holiday / training. */
const KIND = { Leave: '#F59E0B', Holiday: '#34A853', Training: '#5B5BF0', 'Other work': 'var(--muted-2)' };
const LABEL = 210;
const CELL = 26;
const GROUPS = ['Web', 'Android', 'iOS', 'Web tester', 'App tester', 'Designer', 'Other'];
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const same = (a, b) => {
  const [f1, r1 = ''] = a.toLowerCase().split(/\s+/);
  const [f2, r2 = ''] = b.toLowerCase().split(/\s+/);
  return f1 === f2 && (!r1 || !r2 || r1[0] === r2[0]);
};

export default function LeaveGantt({ people, leave, today }) {
  const [everyone, setEveryone] = useState(false);
  const model = useMemo(() => {
    const first = parse(today); first.setDate(first.getDate() - 7);
    const ends = leave.map((l) => l.to).filter((t) => t >= today);
    const lastEnd = ends.length ? parse(ends.reduce((a, b) => (a > b ? a : b))) : parse(today);
    const last = new Date(Math.max(lastEnd.getTime(), parse(today).getTime() + 28 * 864e5));
    last.setDate(last.getDate() + 3);
    const cap = parse(today); cap.setDate(cap.getDate() + 120);
    const stop = last > cap ? cap : last;
    const days = [];
    for (const d = new Date(first); d <= stop; d.setDate(d.getDate() + 1)) days.push(isoOf(d));
    const idx = (iso) => { const i = days.findIndex((d) => d >= iso); return i < 0 ? days.length : i; };
    const rows = people.map((p) => ({ name: p.name, platform: p.platform || '', bars: [] }));
    leave.forEach((l) => {
      let r = rows.find((x) => same(x.name, l.person));
      if (!r) { r = { name: l.person, platform: '', bars: [] }; rows.push(r); }
      const s = idx(l.from);
      const nx = days.findIndex((d) => d > l.to);
      const e = nx < 0 ? days.length : nx;
      if (e > s) r.bars.push({ s, e, l });
    });
    rows.forEach((r) => { r.away = r.bars.some((b) => b.l.from <= today && b.l.to >= today); r.next = r.bars.find((b) => b.l.from > today); });
    rows.sort((a, b) => (b.away - a.away) || (b.bars.length - a.bars.length) || (GROUPS.indexOf(a.platform) - GROUPS.indexOf(b.platform)) || a.name.localeCompare(b.name));
    return { days, rows, todayIdx: idx(today) };
  }, [people, leave, today]);

  const { days, rows, todayIdx } = model;
  const withLeave = rows.filter((r) => r.bars.length);
  const shown = everyone ? rows : withLeave;
  const width = days.length * CELL;
  const weeks = [];
  days.forEach((d, i) => { if (parse(d).getDay() === 1 || (!i && !days.slice(1, 4).some((x) => parse(x).getDay() === 1))) weeks.push([i, d]); });
  const wk = (d) => { const g = parse(d).getDay(); return g === 0 || g === 6; };

  return (
    <div className="card" style={{ padding: 0, marginBottom: 18 }}>
      <div style={{ padding: '16px 22px 8px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Leave calendar</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3, maxWidth: 640 }}>Who is away and when, in the same layout as the Tracker resource plan. Saturdays and Sundays are shaded red; the blue line is today. Leave comes from Slack and from what you record here.</div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start', fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>
          {Object.entries(KIND).map(([k, c]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: c }} />{k}</span>)}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: '#F3D5DA' }} />Sat / Sun</span>
          <label style={{ fontWeight: 600 }}><input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /> Show everyone</label>
        </div>
      </div>
      <div style={{ overflowX: 'auto', padding: '4px 22px 18px' }}>
        <div style={{ minWidth: LABEL + width }}>
          <div style={{ display: 'flex', height: 42 }}>
            <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, fontSize: 11, fontWeight: 800, color: 'var(--muted)', alignSelf: 'flex-end' }}>PERSON · availability</div>
            <div style={{ position: 'relative', width }}>
              {weeks.map(([i, d]) => <span key={d} style={{ position: 'absolute', left: i * CELL, top: 0, fontSize: 10.5, fontWeight: 800, color: 'var(--ink-2)', whiteSpace: 'nowrap', zIndex: 1 }}>{fmtDate(d)}</span>)}
              {days.map((d, i) => <span key={d} title={fmtDate(d)} style={{ position: 'absolute', left: i * CELL, top: 17, width: CELL, height: 21, textAlign: 'center', fontSize: 10, lineHeight: '10px', paddingTop: 1, fontWeight: wk(d) ? 800 : 600, color: i === todayIdx ? 'var(--primary)' : wk(d) ? 'var(--red)' : 'var(--muted-2)', background: wk(d) ? 'var(--tint-red)' : 'transparent', borderRadius: 4 }}>{'SMTWTFS'[parse(d).getDay()]}<br />{+d.slice(8)}</span>)}
            </div>
          </div>
          {shown.map((r) => (
            <div key={r.name} style={{ display: 'flex', borderTop: '1px solid var(--surface-2)' }}>
              <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, padding: '8px 10px 8px 0' }}>
                <div style={{ fontSize: 12.5, fontWeight: 800 }}>{r.name} {r.platform && <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted-2)' }}>· {r.platform}</span>}</div>
                <div style={{ fontSize: 11, fontWeight: 600, color: r.away ? 'var(--amber)' : 'var(--muted)' }}>{r.away ? 'Away today' : r.next ? `Next away ${fmtDate(r.next.l.from)}` : r.bars.length ? 'Back at work' : 'Available'}</div>
              </div>
              <div style={{ position: 'relative', width, height: 44 }}>
                {days.map((d, i) => wk(d) && <i key={d} style={{ position: 'absolute', left: i * CELL, width: CELL, top: 0, bottom: 0, background: 'var(--weekend)', opacity: 0.7 }} />)}
                <div style={{ position: 'absolute', left: todayIdx * CELL, top: 0, bottom: 0, borderLeft: '2px solid var(--primary)', opacity: 0.5 }} />
                {r.bars.map((b, i) => {
                  const w = (b.e - b.s) * CELL - 2;
                  const text = `${b.l.kind || 'Leave'} · ${fmtDate(b.l.from)}${b.l.to !== b.l.from ? ` – ${fmtDate(b.l.to)}` : ''}`;
                  return (
                    <span key={i} title={`${r.name}: ${text}${b.l.note ? `\n${b.l.note}` : ''}`} style={{ position: 'absolute', left: b.s * CELL, width: w, minWidth: 6, top: 9, height: 26, borderRadius: 6, background: KIND[b.l.kind] || KIND.Leave, opacity: b.l.to < today ? 0.5 : 0.95, color: '#fff', fontSize: 10.5, fontWeight: 800, padding: '0 6px', lineHeight: '26px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                      {w > text.length * 5.6 ? text : w > 70 ? (b.l.kind || 'Leave') : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
          {shown.length === 0 && <div className="na" style={{ padding: 14 }}>No leave in this view.</div>}
        </div>
      </div>
    </div>
  );
}
