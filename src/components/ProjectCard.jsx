import React from 'react';
import { isNA } from '../lib/theme.js';
import { initials, fmtDate } from '../lib/derive.js';
import { clientColor } from '../lib/clientColors.js';
import { DeliveryChips, CODE_CLIENT } from './DeliveryStrip.jsx';
import { StatusBadge, Avatar } from './Shared.jsx';
import { projectBrief, briefLine } from '../lib/brief.js';
import { isoToday } from '../lib/store.js';

// People currently on the project = distinct developers with a ticket that is
// not done (from the task checklist). Squad size elsewhere counts everyone who ever logged time.
export const activeSquad = (p) => new Set((p.taskList || []).filter((t) => t.developer && t.developer !== 'NA' && t.status !== 'done').map((t) => t.developer)).size;

const Stat = ({ label, children }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 9.5, letterSpacing: 0.8, color: 'var(--muted)', fontWeight: 700 }}>{label}</div>
    <div style={{ fontSize: 13, fontWeight: 800, marginTop: 1, whiteSpace: 'nowrap' }}>{children}</div>
  </div>
);

export default function ProjectCard({ project: p, onOpen, delivery = {} }) {
  const isWon = p.status === 'won';
  const active = activeSquad(p);
  const tp = p.taskProgress;
  const lanes = p.lanes || [];
  const barColor = p.status === 'critical' ? 'var(--red)' : p.status === 'atRisk' ? 'var(--amber)' : isWon ? 'var(--green)' : 'var(--primary)';
  const pct = isNA(p.progressPct) ? null : Math.min(100, p.progressPct);
  const brief = isWon ? null : projectBrief(p, { today: isoToday() });
  const hc = brief && { red: 'var(--red)', amber: 'var(--amber)', green: 'var(--green)' }[brief.health];

  return (
    <div className={`project-card${isWon ? ' project-card--won' : ''}`} onClick={() => onOpen(p.code)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar text={initials(p.client)} color={clientColor(p.code)} />
        <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 800, letterSpacing: -0.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{isWon && '🏆 '}{p.client}</div>
        <StatusBadge label={p.statusLabel} fg={p.statusFg} bg={p.statusBg} />
      </div>

      <div style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12 }}>
          <span style={{ fontWeight: 800, fontSize: 18, fontFamily: "'Barlow Condensed', sans-serif" }}>{pct === null ? <span className="na">NA</span> : `${p.progressPct}%`} <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', fontFamily: 'inherit' }}>overall</span></span>
          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>{tp?.hasTasks ? `${tp.done} of ${tp.total} tasks done` : 'no task list yet'}</span>
        </div>
        {lanes.length > 0 ? (
          <div style={{ display: 'grid', gap: 7, marginTop: 8 }}>
            {lanes.map((l) => {
              const lp = isNA(l.pct) ? 0 : Math.min(100, l.pct);
              return (
                <div key={l.key} title={`${l.label}: ${l.progress.done} done · ${l.progress.inProgress} in progress · ${l.progress.pending} to do`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: 'var(--ink-2)' }}>
                    <span>{l.icon} {l.short}</span>
                    <span style={{ color: 'var(--muted)' }}>{l.progress.done}/{l.progress.total} · <b style={{ color: 'var(--ink)' }}>{isNA(l.pct) ? 'NA' : `${l.pct}%`}</b></span>
                  </div>
                  <div style={{ height: 6, borderRadius: 4, background: 'var(--surface-2)', overflow: 'hidden', marginTop: 2 }}>
                    <div style={{ width: `${lp}%`, height: '100%', background: isWon ? 'var(--green)' : l.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ height: 6, borderRadius: 4, background: 'var(--surface-2)', overflow: 'hidden', marginTop: 6 }}>
            {pct !== null && <div style={{ width: `${pct}%`, height: '100%', background: barColor }} />}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12 }}>
        <Stat label="ACTIVE SQUAD">{active} <span style={{ color: 'var(--muted-2)', fontWeight: 600, fontSize: 11 }}>{active === 1 ? 'person' : 'people'}</span></Stat>
        <Stat label="DAYS LEFT">{isNA(p.daysLeft) ? <span className="na">NA</span> : p.daysLeft}</Stat>
        <Stat label="DEADLINE">{isNA(p.endDate) ? <span className="na">NA</span> : fmtDate(p.endDate)}</Stat>
      </div>

      {brief && brief.concerns.length > 0 && (
        <div title={brief.concerns.map((c) => c.text).join('\n')} style={{ marginTop: 10, fontSize: 11.5, fontWeight: 600, color: hc, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{briefLine(brief)}</div>
      )}

      <div style={{ marginTop: 'auto', paddingTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', minHeight: 22 }}>
        <DeliveryChips code={p.memberCodes?.find((c) => delivery && CODE_CLIENT[c]) || p.code} delivery={delivery} />
        {!isNA(p.goLiveDate) && <span className="badge" style={{ background: 'var(--tint-blue)', color: 'var(--primary)' }}>Go live {fmtDate(p.goLiveDate)}</span>}
        {!isNA(p.actualEndDate) && <span className="badge" style={{ background: p.deliveryVarianceDays > 0 ? 'var(--tint-amber)' : 'var(--tint-green)', color: p.deliveryVarianceDays > 0 ? 'var(--amber)' : 'var(--green)' }}>✓ {fmtDate(p.actualEndDate)} · {p.deliveryVarianceLabel}</span>}
      </div>
    </div>
  );
}
