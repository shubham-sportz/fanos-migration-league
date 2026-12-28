import React, { useMemo, useState } from 'react';
import { fmtDate } from '../lib/derive.js';
import { DEVELOPER_PLATFORMS } from '../data/platforms.js';
import { isoToday, useWorkspace } from '../lib/store.js';

/* Team resource Gantt: one row per person, their open tracker items as bars,
   gaps where nothing is booked, leave greyed out. Saturdays and Sundays are shaded.
   A bar runs from today to the item's end date; an overdue item shows as a
   red bar from its end date to today. Items with no end date are counted in
   the row label but cannot be placed on the time axis. */
const BAR = { Completed: '#34A853', 'In Progress': '#5B5BF0', Open: 'var(--muted-2)', Blocked: '#F59E0B' };
const OVERDUE = 'var(--red)';
const LABEL = 210;
const CELL = 26;
const LANE = 24;
const MAX_LANES = 3;
const split = (s) => (s || '').split(/[,/&]| and /).map((x) => x.trim()).filter((x) => x && x.toUpperCase() !== 'NA');
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

function platformOf(name) {
  const [first, rest = ''] = name.toLowerCase().split(/\s+/);
  const hit = Object.keys(DEVELOPER_PLATFORMS).find((k) => {
    const [f, ...r] = k.toLowerCase().split(/\s+/);
    return f === first && (!rest || r.some((x) => x.startsWith(rest[0])));
  });
  return hit ? DEVELOPER_PLATFORMS[hit] : 'Other';
}
// "Mayur K" (tracker) and "Mayur" (Slack leave) are the same person
const same = (a, b) => {
  const [f1, r1 = ''] = a.toLowerCase().split(/\s+/);
  const [f2, r2 = ''] = b.toLowerCase().split(/\s+/);
  return f1 === f2 && (!r1 || !r2 || r1[0] === r2[0]);
};
const GROUPS = ['Web', 'Android', 'iOS', 'Web tester', 'App tester', 'Designer', 'Other'];

export default function ResourceGantt({ tasks }) {
  const ws = useWorkspace();
  const today = isoToday();
  const [openRow, setOpenRow] = useState(new Set());
  const [group, setGroup] = useState('All');

  const model = useMemo(() => {
    const open = tasks.filter((t) => t.item && t.status !== 'Completed');
    const ends = open.map((t) => t.endDate).filter(Boolean);
    const first = parse(today);
    first.setDate(first.getDate() - 3);
    const lastEnd = ends.length ? parse(ends.reduce((a, b) => (a > b ? a : b))) : parse(today);
    const last = new Date(Math.max(lastEnd.getTime(), parse(today).getTime() + 14 * 864e5));
    last.setDate(last.getDate() + 3);
    const cap = parse(today);
    cap.setDate(cap.getDate() + 84);
    const stop = last > cap ? cap : last;
    const days = [];
    for (const d = new Date(first); d <= stop; d.setDate(d.getDate() + 1)) days.push(isoOf(d));
    const idx = (iso) => { const i = days.findIndex((d) => d >= iso); return i < 0 ? days.length : i; };

    const m = new Map();
    const get = (n) => { if (!m.has(n)) m.set(n, { name: n, bars: [], undated: 0, platform: n === 'Unassigned' ? '' : platformOf(n) }); return m.get(n); };
    open.forEach((t) => {
      const names = split(t.assignee);
      (names.length ? names : ['Unassigned']).forEach((n) => {
        const p = get(n);
        if (!t.endDate) { p.undated++; return; }
        const overdue = t.endDate < today;
        let s = overdue ? idx(t.endDate) : idx(today);
        let e = overdue ? idx(today) + 1 : idx(t.endDate) + 1;
        if (e <= 0) return;
        s = Math.max(0, s);
        e = Math.min(days.length, Math.max(e, s + 1));
        p.bars.push({ s, e, t, overdue });
      });
    });
    // leave from Slack + this browser, matched by first name
    const people = [...m.values()].map((p) => ({ ...p, leave: ws.leave.filter((l) => p.name !== 'Unassigned' && same(p.name, l.person)) }));
    people.forEach((p) => {
      const L = [];
      [...p.bars].sort((a, b) => a.s - b.s).forEach((b) => { let k = L.findIndex((x) => x <= b.s); if (k < 0) k = L.length; L[k] = b.e; b.lane = k; });
      p.lanes = Math.max(1, L.length);
      p.last = p.bars.length ? Math.max(...p.bars.map((b) => b.e)) : 0;
    });
    people.sort((a, b) => (a.name === 'Unassigned' ? -1 : b.name === 'Unassigned' ? 1 : GROUPS.indexOf(a.platform) - GROUPS.indexOf(b.platform) || b.bars.length - a.bars.length || a.name.localeCompare(b.name)));
    return { days, people, todayIdx: idx(today), idx };
  }, [tasks, ws.leave, today]);

  const { days, people, todayIdx, idx } = model;
  const shown = people.filter((p) => group === 'All' || p.platform === group || (group === 'Unassigned' && p.name === 'Unassigned'));
  const free = people.filter((p) => p.name !== 'Unassigned' && !p.bars.length && !p.undated);
  const groups = [...new Set(people.map((p) => p.platform).filter(Boolean))].sort((a, b) => GROUPS.indexOf(a) - GROUPS.indexOf(b));
  const width = days.length * CELL;
  const wkDay = (d) => { const g = parse(d).getDay(); return g === 0 || g === 6; };
  const gridLines = <>{days.map((d, i) => wkDay(d) && <i key={d} style={{ position: 'absolute', left: i * CELL, width: CELL, top: 0, bottom: 0, background: 'var(--weekend)', opacity: 0.7 }} />)}<div style={{ position: 'absolute', left: `${todayIdx * CELL}px`, top: 0, bottom: 0, borderLeft: '2px solid var(--primary)', opacity: 0.5 }} /></>;
  const toggle = (n) => setOpenRow((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const endLabel = (i) => fmtDate(days[Math.min(days.length - 1, Math.max(0, i - 1))]);

  // week labels
  const weeks = [];
  days.forEach((d, i) => { if (parse(d).getDay() === 1 || (!i && !days.slice(1, 4).some((x) => parse(x).getDay() === 1))) weeks.push([i, d]); });
  const wk = (d) => { const g = parse(d).getDay(); return g === 0 || g === 6; };

  return (
    <div className="card" style={{ padding: 0, marginBottom: 18 }}>
      <div style={{ padding: '16px 22px 8px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Team resource plan</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3, maxWidth: 640 }}>
            Who is booked on what, and when. Bars run from today to each item&apos;s end date (red = already past it). Dashed gaps mean nothing booked; grey days are leave. Click a name to list their items. Items without an end date are counted but not drawn.
          </div>
          {free.length > 0 && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--amber)', marginTop: 6 }}>Nothing booked: {free.map((p) => p.name).join(', ')}</div>}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start', fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>
          {['In Progress', 'Open', 'Blocked'].map((s) => <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: BAR[s] }} />{s}</span>)}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: OVERDUE }} />Overdue</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 12, height: 10, borderRadius: 3, border: '1.5px dashed var(--muted-2)' }} />Nothing booked</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--line)' }} />Leave</span>
          <select value={group} onChange={(e) => setGroup(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '4px 8px', fontSize: 12, fontFamily: 'inherit' }}>
            <option value="All">Everyone</option>
            {groups.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
      </div>
      <div style={{ overflowX: 'auto', padding: '4px 22px 18px' }}>
        <div style={{ minWidth: LABEL + width }}>
          <div style={{ display: 'flex', height: 42 }}>
            <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, fontSize: 11, fontWeight: 800, color: 'var(--muted)', alignSelf: 'flex-end' }}>PERSON · booked until</div>
            <div style={{ position: 'relative', width }}>
              {weeks.map(([i, d]) => <span key={d} style={{ position: 'absolute', left: i * CELL, top: 0, fontSize: 10.5, fontWeight: 800, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{fmtDate(d)}</span>)}
              {days.map((d, i) => <span key={d} title={fmtDate(d)} style={{ position: 'absolute', left: i * CELL, top: 17, width: CELL, height: 21, textAlign: 'center', fontSize: 10, lineHeight: '10px', paddingTop: 1, fontWeight: wk(d) ? 800 : 600, color: i === todayIdx ? 'var(--primary)' : wk(d) ? 'var(--red)' : 'var(--muted-2)', background: wk(d) ? 'var(--tint-red)' : 'transparent', borderRadius: 4 }}>{'SMTWTFS'[parse(d).getDay()]}<br />{+d.slice(8)}</span>)}
            </div>
          </div>
          {shown.map((p) => {
            const isOpen = openRow.has(p.name);
            const lanes = isOpen ? p.lanes : Math.min(p.lanes, MAX_LANES);
            const hidden = p.bars.filter((b) => b.lane >= lanes).length;
            const h = Math.max(52, lanes * LANE + 16);
            const un = p.name === 'Unassigned';
            const gaps = [];
            if (!un) {
              let x = Math.max(todayIdx, 0);
              if (!p.bars.length) gaps.push([x, days.length]);
              else { x = Math.max(...p.bars.map((b) => b.e)); if (days.length - x >= 2) gaps.push([x, days.length]); }
            }
            const overdueN = p.bars.filter((b) => b.overdue).length;
            return (
              <div key={p.name} style={{ borderTop: '1px solid var(--surface-2)' }}>
                <div style={{ display: 'flex' }}>
                  <button onClick={() => toggle(p.name)} aria-expanded={isOpen} style={{ width: LABEL, flex: `0 0 ${LABEL}px`, textAlign: 'left', border: 0, background: 'transparent', padding: '8px 10px 8px 0', cursor: 'pointer', fontFamily: 'inherit' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: un ? 'var(--red)' : 'var(--ink)' }}>{p.name} {p.platform && <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted-2)' }}>· {p.platform}</span>}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>
                      {p.bars.length ? `Booked to ${endLabel(p.last)}` : p.undated ? 'No dates set' : 'Nothing booked'}
                      {' · '}{p.bars.length + p.undated} open{overdueN ? <span style={{ color: 'var(--red)' }}> · {overdueN} overdue</span> : null}
                    </div>
                    {(p.undated > 0 || hidden > 0) && <div style={{ fontSize: 10.5, color: 'var(--muted-2)', fontWeight: 600 }}>{p.undated > 0 && `${p.undated} without a date`}{p.undated > 0 && hidden > 0 && ' · '}{hidden > 0 && `+${hidden} more, click to show`}</div>}
                  </button>
                  <div style={{ position: 'relative', width, minHeight: h }}>
                    {gridLines}
                    {p.leave.flatMap((l) => {
                      const a = idx(l.from || '0000'), z = idx(l.to || '9999');
                      return days.map((d, i) => (i >= a && i <= z && (l.to ? d <= l.to : true) ? <i key={l.id + d} title={`${l.person}: ${l.kind}${l.note ? ' · ' + l.note : ''}`} style={{ position: 'absolute', left: i * CELL, width: CELL, top: 0, bottom: 0, background: 'var(--surface-2)' }} /> : null));
                    })}
                    {gaps.map(([s, e], i) => <span key={i} style={{ position: 'absolute', left: s * CELL, width: (e - s) * CELL - 2, top: (h - 26) / 2, height: 26, border: '1.5px dashed var(--line)', borderRadius: 6, color: 'var(--muted-2)', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', paddingLeft: 8, whiteSpace: 'nowrap', overflow: 'hidden' }}>{e - s > 4 ? 'Nothing booked' : ''}</span>)}
                    {p.bars.filter((b) => b.lane < lanes).map((b, i) => {
                      const w = (b.e - b.s) * CELL - 2;
                      const label = `${b.t.client} · ${b.t.item}`;
                      return (
                        <span key={i} title={`${label}\n${b.t.status} · ${b.t.assignee || 'Unassigned'}\nEnd ${fmtDate(b.t.endDate)}${b.overdue ? ' (overdue)' : ''}`} style={{ position: 'absolute', left: b.s * CELL, width: w, minWidth: 6, top: 8 + b.lane * LANE, height: LANE - 4, borderRadius: 5, background: b.overdue ? OVERDUE : BAR[b.t.status] || BAR.Open, color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '0 6px', lineHeight: `${LANE - 4}px`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: 0.92 }}>
                          {w > label.length * 5.2 ? label : w > b.t.item.length * 5.2 ? b.t.item : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
                {isOpen && (
                  <ul style={{ margin: '0 0 10px 0', padding: '8px 14px 8px 28px', background: 'var(--surface-3)', borderRadius: 8, fontSize: 12, lineHeight: 1.6 }}>
                    {tasks.filter((t) => t.item && t.status !== 'Completed' && (un ? !split(t.assignee).length : split(t.assignee).some((n) => n === p.name))).sort((a, b) => (a.endDate || '9').localeCompare(b.endDate || '9')).map((t, i) => (
                      <li key={i}><b>{t.client}</b> · {t.item} <span style={{ color: 'var(--muted)' }}>— {t.status}{t.endDate ? `, ends ${fmtDate(t.endDate)}${t.endDate < today ? ' (overdue)' : ''}` : ', no end date'}</span></li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
