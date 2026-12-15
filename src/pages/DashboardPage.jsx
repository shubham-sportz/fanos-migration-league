import React, { useState, useMemo } from 'react';
import { isNA, round1 } from '../lib/theme.js';
import { isInProgress } from '../lib/derive.js';
import { KpiCard } from '../components/Shared.jsx';
import ProjectCard from '../components/ProjectCard.jsx';
import { StatusBadge, Avatar } from '../components/Shared.jsx';
import { initials, fmtDate, byGoLive } from '../lib/derive.js';
import { clientColor } from '../lib/clientColors.js';
import InningsSplit from '../components/InningsSplit.jsx';
import ProjectTimeline from '../components/ProjectTimeline.jsx';
import stadium from '../assets/stadium-sketch.avif';

function MatchesTable({ projects, onOpen }) {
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

export default function DashboardPage({ projects, portfolio, onOpen }) {
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('cards');
  const ordered = useMemo(() => [...projects].sort(byGoLive), [projects]);
  const visible = ordered.filter(FILTER_FN[filter]);
  // Each developer's hours, summed across every project, so the
  // aggregate team split reflects the whole portfolio
  // rather than just one match.
  const aggregatedSquad = Object.values(
    projects.reduce((byName, p) => {
      p.squad.forEach((m) => {
        if (!byName[m.name]) byName[m.name] = { name: m.name, team: m.team, role: m.role, platform: m.platform, loggedHours: 0 };
        byName[m.name].loggedHours = round1(byName[m.name].loggedHours + m.loggedHours);
      });
      return byName;
    }, {})
  );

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
          <div className="hero-meta">24 August 2026 · {projects.length} live matches tracked from the delivery timesheet</div>
        </div>
        <div className="hero-actions">
          <div className="pill-solid">Live scoreboard</div>
        </div>
      </header>

      <section className="kpi-grid">
        <KpiCard label="PROJECTS IN PLAY" value={projects.length} sub="tracked in the timesheet" dot="#2A2AEA" />
        <KpiCard label="WON" value={portfolio.count('won')} sub="delivered on or before the deadline" dot="#2A2AEA" />
        <KpiCard label="IN PROGRESS" value={projects.filter(isInProgress).length} sub="actively being worked on" dot="#2A2AEA" />
        <KpiCard label="UPCOMING" value={portfolio.count('upcoming')} sub="not yet started" dot="#B45309" />
        <KpiCard
          label="EXPECTED vs ACTUAL"
          value={portfolio.completedHrs.toLocaleString()}
          unit={isNA(portfolio.targetHrs) ? 'hours' : `/ ${portfolio.targetHrs.toLocaleString()} hours`}
          sub={isNA(portfolio.remainingHrs) ? 'target hours pending for some matches' : `${portfolio.remainingHrs.toLocaleString()} hours remaining to plan`}
          dot="#9698F7"
        />
      </section>

      <section className="section" style={{ marginTop: 10 }}>
        <div className="section-head">
          <div>
            <div className="section-head-title">All Matches</div>
            <div className="section-head-sub">Next to go live first — select a card to open the match scorecard</div>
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
          <MatchesTable projects={visible} onOpen={onOpen} />
        ) : (
          <div className="cards-grid" style={{ padding: '18px 22px' }}>
            {visible.map((p) => (
              <ProjectCard key={p.code} project={p} onOpen={onOpen} />
            ))}
          </div>
        )}
      </section>

      <InningsSplit
        squad={aggregatedSquad}
        title="🏏 All Matches Innings Split "
        subtitle="Total hours across all matches, grouped by assigned team"
      />

      <ProjectTimeline projects={projects} />
    </div>
  );
}
