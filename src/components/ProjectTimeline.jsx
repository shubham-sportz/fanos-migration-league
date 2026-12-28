import React, { useEffect, useRef } from 'react';
import { isNA } from '../lib/theme.js';
import { fmtDate, byGoLive } from '../lib/derive.js';

// Same look as Tracker -> Timeline: card, week gridlines, a "Today" marker,
// one row per project, status-coloured bars. Here each bar is the planned
// start -> end window, the filled part is task progress, and the diamond is
// the go-live date.
const DAY = 86400000;
const toMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const todayMs = toMs(new Date().toISOString().slice(0, 10));
const LABEL = 250;

export default function ProjectTimeline({ projects }) {
  const scroller = useRef(null);
  const rows = projects.filter((p) => !isNA(p.startDate) && !isNA(p.endDate)).sort(byGoLive);
  const unscheduled = projects.filter((p) => isNA(p.startDate) || isNA(p.endDate));

  const ends = rows.flatMap((p) => [toMs(p.endDate), isNA(p.goLiveDate) ? 0 : toMs(p.goLiveDate)]);
  const min = Math.min(todayMs, ...rows.map((p) => toMs(p.startDate))) - 2 * DAY;
  const max = Math.max(todayMs, ...ends) + 3 * DAY;
  const span = max - min || DAY;
  const pct = (ms) => ((ms - min) / span) * 100;
  const ticks = [];
  for (let ms = min - (((min / DAY) % 7) * DAY) + 7 * DAY; ms < max; ms += 7 * DAY) ticks.push(ms);

  const grid = (
    <>
      {ticks.map((ms) => <div key={ms} style={{ position: 'absolute', left: `${pct(ms)}%`, top: 0, bottom: 0, borderLeft: '1px solid var(--surface-2)' }} />)}
      <div style={{ position: 'absolute', left: `${pct(todayMs)}%`, top: 0, bottom: 0, borderLeft: '2px solid var(--primary)', opacity: 0.55 }} />
    </>
  );
  // give every week ~76px so date labels never collide; the card scrolls sideways when wider
  const chartWidth = LABEL + Math.max(720, Math.ceil(span / (7 * DAY)) * 76);
  // always open scrolled to today (just right of the pinned names)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const x = 22 + LABEL + (chartWidth - LABEL) * (pct(todayMs) / 100);
    el.scrollLeft = Math.max(0, x - LABEL - 60);
  }, [chartWidth, min, span]);
  const statuses = [...new Map(rows.map((p) => [p.statusFg, p.statusLabel.split(' · ')[0]])).entries()].map(([color, label]) => [label, color]);

  return (
    <div className="card" style={{ padding: 0, marginTop: 16 }}>
      <div style={{ padding: '16px 22px 6px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Planned timeline</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3 }}>
            Planned start to end for each project, next to go live first. The filled part is task progress · {rows.length} scheduled, {unscheduled.length} without dates
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>
          {statuses.map(([label, color]) => <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: color }} />{label}</span>)}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 8, height: 8, background: 'var(--surface)', border: '2px solid var(--muted)', transform: 'rotate(45deg)' }} />Go live</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 2, height: 12, background: 'var(--primary)' }} />Today</span>
        </div>
      </div>
      {rows.length === 0 ? <div className="na" style={{ padding: 22 }}>No project has both a start and an end date yet.</div> : (
        <div ref={scroller} style={{ overflowX: 'auto', padding: '4px 0 18px', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ minWidth: chartWidth + 44, padding: '0 22px', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', height: 26 }}>
              <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 3, boxShadow: '6px 0 6px -6px rgba(30,30,45,.18)' }} />
              <div style={{ position: 'relative', flex: 1, height: 26 }}>
                {ticks.map((ms) => (
                  <span key={ms} style={{ position: 'absolute', left: `${pct(ms)}%`, transform: 'translateX(-50%)', fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                    {fmtDate(new Date(ms).toISOString().slice(0, 10))}
                  </span>
                ))}
                <span style={{ position: 'absolute', left: `${pct(todayMs)}%`, top: 12, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 800, color: '#fff', background: 'var(--primary)', borderRadius: 5, padding: '1px 6px' }}>Today</span>
              </div>
            </div>
            {rows.map((p) => {
              const s = toMs(p.startDate), e = toMs(p.endDate);
              const w = Math.max(0.6, pct(e) - pct(s));
              const prog = isNA(p.progressPct) ? 0 : Math.min(100, p.progressPct);
              const tip = `${p.client === 'NA' ? p.code : p.client}\n${p.statusLabel}${isNA(p.progressPct) ? '' : ` · ${p.progressPct}% done`}\n${fmtDate(p.startDate)} → ${fmtDate(p.endDate)}${isNA(p.goLiveDate) ? '' : `\nGo live ${fmtDate(p.goLiveDate)}`}`;
              return (
                <div key={p.code} title={tip} style={{ display: 'flex', alignItems: 'center', height: 30, borderBottom: '1px solid var(--line-soft)' }}>
                  <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, paddingRight: 10, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 3, boxShadow: '6px 0 6px -6px rgba(30,30,45,.18)', borderBottom: '1px solid var(--line-soft)', height: '100%' }}>
                    <span style={{ width: 7, height: 7, borderRadius: 4, background: p.statusFg, flex: '0 0 7px' }} />
                    <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.client === 'NA' ? p.code : p.client}</span>
                    <span style={{ fontSize: 10.5, color: 'var(--muted-2)', whiteSpace: 'nowrap', marginLeft: 'auto' }}>{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</span>
                  </div>
                  <div style={{ position: 'relative', flex: 1, height: '100%' }}>
                    {grid}
                    <div style={{ position: 'absolute', left: `${pct(s)}%`, width: `${w}%`, top: 8, height: 14, borderRadius: 4, background: p.statusFg, opacity: 0.28, minWidth: 6 }} />
                    {prog > 0 && <div style={{ position: 'absolute', left: `${pct(s)}%`, width: `${(w * prog) / 100}%`, top: 8, height: 14, borderRadius: 4, background: p.statusFg, opacity: 0.9 }} />}
                    {!isNA(p.goLiveDate) && (
                      <span style={{ position: 'absolute', left: `${pct(toMs(p.goLiveDate))}%`, top: 9, width: 10, height: 10, background: 'var(--surface)', border: `2.5px solid ${p.statusFg}`, transform: 'translateX(-50%) rotate(45deg)', marginTop: 2 }} />
                    )}
                  </div>
                </div>
              );
            })}
            {unscheduled.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 12.5, fontWeight: 800, background: 'var(--bg-secondary)', borderRadius: 8, padding: '6px 8px' }}>
                  Not scheduled yet <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 11 }}>· no start or end date · {unscheduled.length} projects</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '8px' }}>
                  {unscheduled.map((p) => <span key={p.code} className="badge" style={{ background: 'var(--tint-gray)', color: 'var(--muted)' }}>{p.client === 'NA' ? p.code : p.client}</span>)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
