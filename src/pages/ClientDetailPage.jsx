import React, { useMemo } from 'react';
import { isNA } from '../lib/theme.js';
import ProjectDetailPage from './ProjectDetailPage.jsx';
import { laneProject } from '../lib/groups.js';

/* One page per client: an Overview of everything, then a tab for each platform
   (Website, Android app, iOS app) that has tickets. Each tab is a full project
   page for just that platform. The tab is part of the URL: /project/dc/android */
export default function ClientDetailPage({ group, tab, onTab, onBack, onNavigate }) {
  const active = group.lanes.find((l) => l.key === tab) || null;
  const project = useMemo(() => (active ? laneProject(group, active) : group), [group, active]);
  const Tab = ({ k, children, sub, color }) => {
    const on = (active ? active.key : 'overview') === k;
    return (
      <button type="button" onClick={() => onTab(k === 'overview' ? null : k)} style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', border: `1.5px solid ${on ? color : '#E0E0EC'}`, background: on ? '#fff' : '#FAFAFE', borderRadius: 12, padding: '10px 14px', minWidth: 150, boxShadow: on ? '0 2px 8px rgba(30,30,45,.08)' : 'none' }}>
        {children}{sub}
      </button>
    );
  };
  return (
    <div>
      <button className="back-link" onClick={onBack}>← Back to Dashboard</button>
      {group.lanes.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }} role="tablist">
          <Tab k="overview" color="#2A2AEA" sub={<div style={{ fontSize: 11, color: '#6B7280', fontWeight: 600, marginTop: 3 }}>{group.taskProgress.done}/{group.taskProgress.total} tasks · {isNA(group.progressPct) ? 'NA' : `${group.progressPct}%`}</div>}>
            <div style={{ fontSize: 13, fontWeight: 800 }}>Overview</div>
          </Tab>
          {group.lanes.map((l) => (
            <Tab key={l.key} k={l.key} color={l.color} sub={
              <>
                <div style={{ height: 5, borderRadius: 3, background: '#F0F1FA', overflow: 'hidden', marginTop: 6 }}><div style={{ width: `${isNA(l.pct) ? 0 : l.pct}%`, height: '100%', background: l.color }} /></div>
                <div style={{ fontSize: 11, color: '#6B7280', fontWeight: 600, marginTop: 3 }}>{l.progress.done}/{l.progress.total} · {isNA(l.pct) ? 'NA' : `${l.pct}%`}</div>
              </>
            }>
              <div style={{ fontSize: 13, fontWeight: 800 }}>{l.icon} {l.label}</div>
            </Tab>
          ))}
        </div>
      )}
      <ProjectDetailPage key={project.laneKey || 'overview'} project={project} onBack={onBack} onNavigate={onNavigate} hideBack />
    </div>
  );
}
