import React, { useState, useMemo } from 'react';
import { isNA, round1 } from '../lib/theme.js';
import { isInProgress } from '../lib/derive.js';
import { KpiCard } from '../components/Shared.jsx';
import ProjectCard from '../components/ProjectCard.jsx';
import { StatusBadge, Avatar } from '../components/Shared.jsx';
import { initials, fmtDate, byGoLive } from '../lib/derive.js';
import { clientColor } from '../lib/clientColors.js';
import ProjectTimeline from '../components/ProjectTimeline.jsx';
import DeliveryStrip, { DeliveryChips, CODE_CLIENT, useClientDelivery, useDeliveryKpis } from '../components/DeliveryStrip.jsx';
import stadium from '../assets/stadium-sketch.avif';
import { leadership } from '../lib/intel.js';
import { UpdatesCard } from '../components/Updates.jsx';

function MatchesTable({ projects, onOpen, delivery }) {
  const na = <span className="na">NA</span>;
  return (
    <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
      <table className="data-table">
        <thead>
          <tr>
            <th>Project</th>
            <th>Status</th>
            <th className="num">% complete</th>
            <th className="num">Tasks done</th>
            <th className="num">Hours</th>
            <th className="num">Squad</th>
            <th>Deadline</th>
            <th>Go live</th>
            <th className="num">Days left</th>
            <th>Delivery (Tracker)</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => (
            <tr key={p.code} className="row" onClick={() => onOpen(p.code)}>
              <td className="first">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Avatar text={initials(p.client)} color={clientColor(p.code)} />
                  <span style={{ fontWeight: 800 }}>{p.client}</span>
                </div>
              </td>
              <td><StatusBadge label={p.statusLabel} fg={p.statusFg} bg={p.statusBg} /></td>
              <td className="num">
                {isNA(p.progressPct) ? na : (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                    <div style={{ width: 70, height: 6, borderRadius: 4, background: '#F0F1FA', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, p.progressPct)}%`, height: '100%', background: p.statusFg }} />
                    </div>
                    <span>{p.progressPct}%</span>
                  </div>
                )}
              </td>
              <td className="num">{p.taskProgress?.hasTasks ? `${p.taskProgress.done}/${p.taskProgress.total}` : na}</td>
              <td className="num">{round1(p.completed)}</td>
              <td className="num">{p.squadSize}</td>
              <td>{isNA(p.endDate) ? na : fmtDate(p.endDate)}</td>
              <td>{isNA(p.goLiveDate) ? na : fmtDate(p.goLiveDate)}</td>
              <td className="num">{isNA(p.daysLeft) ? na : p.daysLeft}</td>
              <td><DeliveryChips code={p.memberCodes?.find((c) => CODE_CLIENT[c]) || p.code} delivery={delivery} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FILTERS = [
  ['all', 'All'],
  ['upcoming', 'Upcoming'],
  ['progress', 'In progress'],
  ['won', 'Won'],
];
const isWon = (p) => ['won', 'delivered'].includes(p.status);
const isUpcoming = (p) => p.status === 'upcoming';
const FILTER_FN = { all: () => true, upcoming: isUpcoming, progress: isInProgress, won: isWon };

export default function DashboardPage({ projects: groups, portfolio: _p, onOpen, onNavigate }) {
  const projects = groups;
  const portfolio = { count: (st) => projects.filter((p) => (st === 'won' ? isWon(p) : p.status === st)).length };
  const delivery = useClientDelivery();
  const kpi = useDeliveryKpis();
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('cards');
  const ordered = useMemo(() => [...projects].sort(byGoLive), [projects]);
  const visible = ordered.filter(FILTER_FN[filter]);

  return (
    <div>
      <header className="hero">
        <div className="hero-art" aria-hidden="true">
          <img src={stadium} alt="" />
          <div className="hero-art-tint" />
        </div>
        <div style={{ position: 'relative' }}>
          <div className="page-eyebrow">
            <span>🏏</span>
            <span>DAILY MATCH REPORT</span>
          </div>
          <h1 className="hero-title">Fanos Migration League (FML)</h1>
          <div className="hero-meta">{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} · {projects.length} clients tracked · website, Android and iOS shown separately</div>
        </div>
        <div className="hero-actions">
          <div className="pill-solid">Live</div>
        </div>
      </header>

      <section className="kpi-grid kpi-grid--compact">
        <KpiCard label="CLIENTS" value={projects.length} sub="tracked" dot="#2A2AEA" />
        <KpiCard label="WON" value={portfolio.count('won')} sub="delivered on time" dot="#15803D" />
        <KpiCard label="IN PROGRESS" value={projects.filter(isInProgress).length} sub="being worked on" dot="#2A2AEA" />
        <KpiCard label="UPCOMING" value={portfolio.count('upcoming')} sub="not started" dot="#B45309" />
        <KpiCard label="DELIVERED" value={`${kpi.pct}%`} sub={`${kpi.done} of ${kpi.total} tasks`} dot="#15803D" />
        <KpiCard label="OVERDUE" value={kpi.overdue} sub="past end date" dot="#B91C1C" />
        <KpiCard label="BLOCKED" value={kpi.blocked} sub="waiting on others" dot="#B45309" />
        <KpiCard label="NO ASSIGNEE" value={kpi.unassigned} sub="open tasks" dot="#6B7280" />
        <KpiCard label="AWAY TODAY" value={kpi.away.length} sub={kpi.away.map((l) => l.person).join(', ') || 'all available'} dot="#7C3AED" />
      </section>

      <DeliveryStrip onNavigate={onNavigate} />

      <UpdatesCard title="Leadership updates" sub="go-live dates, decisions and the #fanos-migration channel" items={leadership} limit={5} />

      <section className="section" style={{ marginTop: 10 }}>
        <div className="section-head">
          <div>
            <div className="section-head-title">All clients</div>
            <div className="section-head-sub">Next to go live first. Each bar is one platform. Select a card for the website, Android and iOS detail</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'inline-flex', border: '1px solid #E0E0EC', borderRadius: 10, overflow: 'hidden', marginRight: 6 }}>
              {[['cards', 'Cards'], ['table', 'Table']].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setView(k)}
                  style={{ border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, padding: '6px 13px', background: view === k ? '#2A2AEA' : '#FFFFFF', color: view === k ? '#FFFFFF' : '#6B7280' }}
                >
                  {label}
                </button>
              ))}
            </div>
            {FILTERS.map(([k, label]) => (
              <div key={k} className={`filter-pill${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>
                <span>{label}</span>
                <span className="filter-count">{projects.filter(FILTER_FN[k]).length}</span>
              </div>
            ))}
          </div>
        </div>
        {view === 'table' ? (
          <MatchesTable projects={visible} onOpen={onOpen} delivery={delivery} />
        ) : (
          <div className="cards-grid cards-grid--compact" style={{ padding: '18px 22px' }}>
            {visible.map((p) => (
              <ProjectCard key={p.code} project={p} onOpen={onOpen} delivery={delivery} />
            ))}
          </div>
        )}
      </section>

      <ProjectTimeline projects={projects} />
    </div>
  );
}
