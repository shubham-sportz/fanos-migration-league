import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { isNA } from '../lib/theme.js';

export function NAValue({ value, suffix = '' }) {
  if (isNA(value)) return <span className="na">NA</span>;
  return <>{value}{suffix}</>;
}

export function StatusBadge({ label, fg, bg }) {
  return (
    <span className="badge" style={{ background: bg, color: fg }}>
      <span className="badge-dot" style={{ background: fg }} />
      {label}
    </span>
  );
}

export function KpiCard({ label, value, unit, sub, dot }) {
  return (
    <div className="card">
      <div className="kpi-head">
        <span className="dot" style={{ background: dot }} />
        <span className="kpi-label">{label}</span>
      </div>
      <div className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit"> {unit}</span> : null}
      </div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

export function ProgressBar({ pct, color, thick = false }) {
  if (isNA(pct)) {
    return <div className={`progress-track${thick ? ' thick' : ''}`} />;
  }
  return (
    <div className={`progress-track${thick ? ' thick' : ''}`}>
      <div className="progress-fill" style={{ width: `${Math.min(100, pct)}%`, background: color }} />
    </div>
  );
}

export function CircularProgress({ pct, color, size = 88, thickness = 10 }) {
  const hasPct = !isNA(pct);
  const clamped = hasPct ? Math.min(100, Math.max(0, pct)) : 0;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: `0 0 ${size}px` }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={thickness} />
        {hasPct && clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
          />
        )}
      </svg>
      <div style={{ position: 'absolute', inset: thickness, background: 'var(--surface)', borderRadius: '50%', display: 'grid', placeContent: 'center', textAlign: 'center' }}>
        {hasPct ? (
          <div className="num" style={{ fontSize: size * 0.24, fontWeight: 700, lineHeight: 1 }}>{clamped}%</div>
        ) : (
          <span className="na" style={{ fontSize: size * 0.14 }}>NA</span>
        )}
      </div>
    </div>
  );
}

export function Avatar({ text, round = false, color }) {
  const style = color ? { background: `color-mix(in srgb, ${color} 14%, transparent)`, color } : undefined;
  return (
    <div className={`avatar${round ? ' avatar-round' : ''}`} style={style}>
      {text}
    </div>
  );
}

// Total logged hours broken down by where they went — Dev Team squad hours
// (from the project's per-developer timesheet split) plus Design/QA/Delivery
// specialist hours (Actual_* columns in the Projects sheet). Rendered as a
// donut (mirrors the Effort Breakdown ring on the detail page) rather than
// bars, since this is a part-of-whole breakdown, not a planned-vs-actual pace.
const TOTAL_HOURS_SEGMENTS = [
  ['dev', 'Dev Team', 'var(--primary)'],
  ['design', 'Design', 'var(--purple)'],
  ['qa', 'QA', '#14B8A6'],
  ['delivery', 'Delivery', 'var(--green)'],
];

// A squad member's individual discipline (e.g. QA, Design) takes priority
// over the generic Dev Team bucket — someone testing full-time shouldn't
// have their hours read as generic build/run work just because they're on
// the dev roster.
const ROLE_TO_BUCKET = { qa: 'qa', design: 'design', delivery: 'delivery' };

export function TotalHoursDonut({ squad, actualEffortSplit, compact = false, size, hole, bordered = true }) {
  const values = (squad || []).reduce(
    (acc, m) => {
      const roleBucket = !isNA(m.role) && ROLE_TO_BUCKET[m.role.toLowerCase()];
      if (roleBucket) acc[roleBucket] += m.loggedHours;
      else acc.dev += m.loggedHours;
      return acc;
    },
    {
      dev: 0,
      design: isNA(actualEffortSplit?.design) ? 0 : actualEffortSplit.design,
      qa: isNA(actualEffortSplit?.qa) ? 0 : actualEffortSplit.qa,
      delivery: isNA(actualEffortSplit?.delivery) ? 0 : actualEffortSplit.delivery,
    }
  );
  const total = Object.values(values).reduce((s, v) => s + v, 0);
  if (total <= 0) {
    return (
      <div className="na" style={bordered ? { marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--surface-2)' } : undefined}>
        NA — no hours yet
      </div>
    );
  }

  let acc = 0;
  const stops = TOTAL_HOURS_SEGMENTS.filter(([k]) => values[k] > 0).map(([k, , color]) => {
    const from = acc;
    acc += (values[k] / total) * 100;
    return `${color} ${from.toFixed(2)}% ${acc.toFixed(2)}%`;
  });
  const gradient = `conic-gradient(${stops.join(', ')})`;

  const ringSize = size ?? (compact ? 130 : 180);
  const ringHole = hole ?? (compact ? 19 : 27);

  return (
    <div style={{ ...(bordered ? { marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--surface-2)' } : {}), display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: compact ? 14 : 22 }}>
      <div style={{ position: 'relative', width: ringSize, height: ringSize, flex: `0 0 ${ringSize}px`, borderRadius: '50%', background: gradient }}>
        <div style={{ position: 'absolute', inset: ringHole, background: 'var(--surface)', borderRadius: '50%', display: 'grid', placeContent: 'center', textAlign: 'center' }}>
          <div className="num" style={{ fontSize: ringSize * 0.226, fontWeight: 700, lineHeight: 1 }}>{Math.round(total * 100) / 100}</div>
          <div style={{ fontSize: ringSize * 0.073, letterSpacing: 0.8, color: 'var(--muted)', fontWeight: 700 }}>HOURS</div>
        </div>
      </div>
      <div style={{ width: 200, display: 'flex', flexDirection: 'column', gap: compact ? 4 : 7 }}>
        {TOTAL_HOURS_SEGMENTS.filter(([k]) => values[k] > 0).map(([k, label, color]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 9.5, letterSpacing: 0.8, color: 'var(--muted)', fontWeight: 700 }}>
              <span style={{ width: 7, height: 7, borderRadius: 2, background: color, flex: '0 0 auto' }} />
              {label.toUpperCase()}
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>{Math.round(values[k] * 100) / 100}h</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Colour key for any status-coloured bar: [{ label, color, count? }]. */
export function Legend({ items, style }) {
  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', ...style }}>
      {items.map((i) => (
        <span key={i.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <i style={{ width: 10, height: 10, borderRadius: 3, background: i.color, display: 'inline-block' }} />
          {i.label}
          {i.count !== undefined && <b style={{ color: 'var(--text)' }}>{i.count}</b>}
        </span>
      ))}
    </div>
  );
}

// A bar segment with a styled hover card: category + count in the segment's own colour.
export function BarSeg({ color, label, count, total, heading, lines = [], style, children }) {
  const [pos, setPos] = useState(null);
  const move = (e) => {
    const w = 260;
    const x = Math.min(e.clientX + 14, window.innerWidth - w - 8);
    const below = e.clientY < 200;
    setPos({ x: Math.max(8, x), y: below ? e.clientY + 18 : e.clientY - 14, below });
  };
  const pct = total ? Math.round((count / total) * 100) : null;
  return (
    <div onMouseEnter={move} onMouseMove={move} onMouseLeave={() => setPos(null)} style={{ background: color, ...style }}>
      {children}
      {pos && createPortal(
        <div style={{
          position: 'fixed', left: pos.x, top: pos.y, transform: pos.below ? 'none' : 'translateY(-100%)', width: 260, zIndex: 9999,
          pointerEvents: 'none', background: 'var(--surface)', borderRadius: 10, borderLeft: `4px solid ${color}`,
          boxShadow: '0 8px 28px rgba(17,24,39,.18), 0 0 0 1px rgba(17,24,39,.06)', padding: '10px 12px 10px 12px', fontSize: 12,
        }}>
          {heading && <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 0.8, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 4 }}>{heading}</div>}
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 13, color: 'var(--ink)' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: color }} />{label}
            </span>
            <span style={{ fontWeight: 800, fontSize: 18, color }}>{count}{total != null && <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}> / {total}{pct != null ? ` · ${pct}%` : ''}</span>}</span>
          </div>
          {lines.length > 0 && (
            <div style={{ marginTop: 7, paddingTop: 7, borderTop: '1px solid var(--surface-2)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
              {lines.slice(0, 6).map((l, i) => <div key={i} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>• {l}</div>)}
              {lines.length > 6 && <div style={{ color: 'var(--muted)' }}>+ {lines.length - 6} more</div>}
            </div>
          )}
        </div>, document.body)}
    </div>
  );
}
