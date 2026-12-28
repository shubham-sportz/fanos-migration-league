import React, { useMemo, useState } from 'react';
import { isNA } from '../lib/theme.js';
import ProjectDetailPage from './ProjectDetailPage.jsx';
import { laneProject, filterGroup } from '../lib/groups.js';
import { phaseOf, hasPhases, phaseLabel } from '../lib/phases.js';

/* One page per client: an Overview of everything, then a tab for each platform
   (Website, Android app, iOS app) that has tickets. Each tab is a full project
   page for just that platform. The tab is part of the URL: /project/dc/android */
export default function ClientDetailPage({ group: fullGroup, tab, onTab, onBack, onNavigate }) {
  // Clients that plan in phases (GT) get a phase filter that applies to the whole page except the daily tracker.
  const phases = useMemo(() => (hasPhases(fullGroup.taskList) ? [...new Set(fullGroup.taskList.map((t) => phaseOf(t)?.phase ?? 0))].sort((a, b) => (a || 99) - (b || 99)) : []), [fullGroup]);
  const [phase, setPhase] = useState('all');
  const [section, setSection] = useState('overview');
  const group = useMemo(() => (phase === 'all' ? fullGroup : filterGroup(fullGroup, (t) => String(phaseOf(t)?.phase ?? 0) === phase)), [fullGroup, phase]);
  const active = group.lanes.find((l) => l.key === tab) || null;
  const project = useMemo(() => (active ? laneProject(group, active) : group), [group, active]);
  const Tab = ({ k, children, sub, color }) => {
    const on = (active ? active.key : 'overview') === k;
    return (
      <button type="button" onClick={() => onTab(k === 'overview' ? null : k)} style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', border: `1.5px solid ${on ? color : 'var(--line)'}`, background: on ? '#fff' : 'var(--surface-3)', borderRadius: 12, padding: '10px 14px', minWidth: 150, boxShadow: on ? '0 2px 8px rgba(30,30,45,.08)' : 'none' }}>
        {children}{sub}
      </button>
    );
  };
  return (
    <div>
      <button className="back-link" onClick={onBack}>← Back to Dashboard</button>
      {phases.length > 0 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <span style={{ fontSize: 11, letterSpacing: 0.8, fontWeight: 800, color: 'var(--muted)' }}>PHASE</span>
          {[['all', 'All phases'], ...phases.map((ph) => [String(ph), phaseLabel(ph)])].map(([k, label]) => (
            <div key={k} className={`filter-pill${phase === k ? ' active' : ''}`} onClick={() => setPhase(k)}><span>{label}</span></div>
          ))}
          {phase !== 'all' && <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>Everything below is for {phaseLabel(+phase)} only, except the daily tracker.</span>}
        </div>
      )}
      {group.lanes.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }} role="tablist">
          <Tab k="overview" color="var(--primary)" sub={<div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, marginTop: 3 }}>{group.taskProgress.done}/{group.taskProgress.total} tasks · {isNA(group.progressPct) ? 'NA' : `${group.progressPct}%`}</div>}>
            <div style={{ fontSize: 13, fontWeight: 800 }}>Overview</div>
          </Tab>
          {group.lanes.map((l) => (
            <Tab key={l.key} k={l.key} color={l.color} sub={
              <>
                <div style={{ height: 5, borderRadius: 3, background: 'var(--surface-2)', overflow: 'hidden', marginTop: 6 }}><div style={{ width: `${isNA(l.pct) ? 0 : l.pct}%`, height: '100%', background: l.color }} /></div>
                <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, marginTop: 3 }}>{l.progress.done}/{l.progress.total} · {isNA(l.pct) ? 'NA' : `${l.pct}%`}</div>
              </>
            }>
              <div style={{ fontSize: 13, fontWeight: 800 }}>{l.icon} {l.label}</div>
            </Tab>
          ))}
        </div>
      )}
      <ProjectDetailPage key={(project.laneKey || 'overview') + phase} project={project} onBack={onBack} onNavigate={onNavigate} hideBack phaseFilter={phase} section={section} onSection={setSection} />
    </div>
  );
}
