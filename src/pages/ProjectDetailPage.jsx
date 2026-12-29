import React, { useMemo, useState } from 'react';
import { isNA, NA } from '../lib/theme.js';
import { fmtDate, computeTaskProgress } from '../lib/derive.js';
import { StatusBadge, KpiCard, Legend, BarSeg } from '../components/Shared.jsx';
import { activeSquad } from '../components/ProjectCard.jsx';
import { CODE_CLIENT } from '../components/DeliveryStrip.jsx';
import { isoToday, useLive } from '../lib/store.js';
import InningsSplit from '../components/InningsSplit.jsx';
import { forProject } from '../lib/intel.js';
import { UpdatesCard } from '../components/Updates.jsx';
import ProjectSummary from '../components/ProjectSummary.jsx';
import GtPage from './GtPage.jsx';
import TaskTip from '../components/TaskTip.jsx';
import { laneOf } from '../lib/groups.js';
import { phaseOf, hasPhases, phaseBreakdown, phaseLabel, isWebview } from '../lib/phases.js';

// Ticket status groups, in display order: blocked first, then to do, in dev,
// and on through review / QA to delivered. Each group has one color used for
// its tab, count and every badge in the list. Matching is by exact Jira
// status text; tickets with no Jira status fall back to the coarse bucket.
const STATUS_GROUPS = [
  { key: 'blocked', label: 'Blocked', jira: ['Blocked', 'Need Clarification'], fg: 'var(--red)', bg: 'var(--tint-red)' },
  { key: 'todo', label: 'To Do', jira: ['To Do'], fg: '#4B5563', bg: 'var(--tint-gray)' },
  { key: 'dev', label: 'In Dev', jira: ['Ready for Dev', 'In Dev'], fg: '#1D4ED8', bg: 'var(--tint-blue)' },
  { key: 'review', label: 'Code Review', jira: ['Code Review'], fg: 'var(--purple)', bg: 'var(--tint-purple)' },
  { key: 'qa', label: 'QA', jira: ['Ready for QA', 'In QA'], fg: 'var(--amber)', bg: 'var(--tint-amber)' },
  { key: 'prod', label: 'Ready for Prod', jira: ['Ready for Prod'], fg: '#0F766E', bg: '#E6F6F4' },
  { key: 'done', label: 'Done', jira: ['Done'], fg: 'var(--green)', bg: 'var(--tint-green)' },
  { key: 'rejected', label: 'Rejected', jira: ['Rejected'], fg: 'var(--muted-2)', bg: 'var(--tint-gray)' },
];
const FALLBACK_GROUP = { done: 'done', inprogress: 'dev', pending: 'todo' };
const groupIndexOf = (t) => {
  const byJira = !isNA(t.jiraStatus) ? STATUS_GROUPS.findIndex((g) => g.jira.includes(t.jiraStatus)) : -1;
  if (byJira >= 0) return byJira;
  return STATUS_GROUPS.findIndex((g) => g.key === (FALLBACK_GROUP[t.status] || 'todo'));
};

function ChecklistSection({ title = 'Task Checklist', subtitle, taskProgress, taskList }) {
  const [query, setQuery] = useState('');
  const [developer, setDeveloper] = useState('all');
  const [tab, setTab] = useState('all');
  const [phase, setPhase] = useState('all');

  const developers = useMemo(
    () => [...new Set(taskList.map((t) => t.developer).filter((d) => !isNA(d)))].sort((a, b) => a.localeCompare(b)),
    [taskList]
  );

  if (!taskProgress.hasTasks && taskList.length === 0) {
    return (
      <section className="section" style={{ marginTop: 16 }}>
        <div className="section-head"><div className="section-head-title">Task Checklist</div></div>
        <div className="na" style={{ padding: 22 }}>NA — add this project's tasks (with a pending/inprogress/done status) to the Tasks sheet in FML-Data.xlsx to drive completion %</div>
      </section>
    );
  }
  // Stable sort by status group so blocked tickets come first, then to do,
  // in dev, and so on (original sheet order is kept within a group).
  const sorted = taskList
    .map((t, i) => ({ t, i, g: groupIndexOf(t) }))
    .sort((a, b) => a.g - b.g || a.i - b.i);
  const bugs = taskList.filter((t) => t.extraBug);
  const bugCount = bugs.length;
  const bugByPlatform = ['Web', 'iOS', 'Android', 'Other'].map((k) => [k, bugs.filter((t) => platformOf(t) === k).length]).filter(([, n]) => n);
  const bugByStatus = STATUS_GROUPS.map((gr, gi) => [gr.label, bugs.filter((t) => groupIndexOf(t) === gi).length, gr.fg]).filter(([, n]) => n);
  const tabCounts = STATUS_GROUPS.map((g, gi) => sorted.filter((x) => x.g === gi).length);
  const phased = hasPhases(taskList) ? [...new Set(taskList.map((t) => phaseOf(t)?.phase ?? 0))].sort((a, b) => (a || 99) - (b || 99)) : [];
  const q = query.trim().toLowerCase();
  const filtered = sorted.filter(({ t, g }) => {
    if (tab === 'bugs') return !!t.extraBug;
    if (tab !== 'all' && STATUS_GROUPS[g].key !== tab) return false;
    if (developer !== 'all' && t.developer !== developer) return false;
    if (phase !== 'all' && String(phaseOf(t)?.phase ?? 0) !== phase) return false;
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || (t.id && t.id.toLowerCase().includes(q));
  });

  const inputStyle = {
    fontSize: 12.5, fontWeight: 600, padding: '7px 12px', borderRadius: 10,
    border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--text)', outline: 'none',
  };

  return (
    <section className="section" style={{ marginTop: 16 }}>
      <div className="section-head" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="section-head-title">{title}</div>
          <div className="section-head-sub">
            {taskProgress.done} done · {taskProgress.inProgress} in progress · {taskProgress.pending} pending · {taskProgress.total} total{subtitle}
            {taskList.some((t) => t.extraBug) && <> · <b style={{ color: 'var(--red)' }}>{taskList.filter((t) => t.extraBug).length} bugs</b> listed, not in the %</>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks…"
            style={{ ...inputStyle, width: 180 }}
          />
          {phased.length > 1 && (
            <select value={phase} onChange={(e) => setPhase(e.target.value)} style={{ ...inputStyle, width: 130 }}>
              <option value="all">All phases</option>
              {phased.map((ph) => <option key={ph} value={String(ph)}>{phaseLabel(ph)}</option>)}
            </select>
          )}
          <select value={developer} onChange={(e) => setDeveloper(e.target.value)} style={{ ...inputStyle, width: 150 }}>
            <option value="all">All players</option>
            {developers.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '12px 22px', borderBottom: '1px solid var(--surface-2)' }}>
        {[{ key: 'all', label: 'All', fg: 'var(--text)', bg: 'var(--tint-blue)', count: sorted.length }, ...(bugCount ? [{ key: 'bugs', label: 'Bugs', fg: 'var(--red)', bg: 'var(--tint-red)', count: bugCount }] : []), ...STATUS_GROUPS.map((g, gi) => ({ ...g, count: tabCounts[gi] })).filter((g) => g.count > 0)].map((g) => {
          const active = tab === g.key;
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setTab(g.key)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontFamily: 'inherit',
                fontSize: 12, fontWeight: 700, padding: '6px 12px', borderRadius: 999,
                border: `1px solid ${active ? g.fg : 'var(--line)'}`, background: active ? g.bg : 'var(--surface)', color: active ? g.fg : 'var(--muted)',
              }}
            >
              {g.key !== 'all' && <span style={{ width: 8, height: 8, borderRadius: '50%', background: g.fg }} />}
              {g.label}
              <span style={{ fontWeight: 800 }}>{g.count}</span>
            </button>
          );
        })}
      </div>
      {bugCount > 0 && (
        <div style={{ padding: '8px 22px', fontSize: 12, color: 'var(--muted)', fontWeight: 600, borderBottom: '1px solid var(--surface-2)', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <span><b style={{ color: 'var(--red)' }}>{bugCount} bugs</b> by platform: {bugByPlatform.map(([k, n]) => `${k} ${n}`).join(' · ')}</span>
          <span>by status: {bugByStatus.map(([k, n]) => `${k} ${n}`).join(' · ')}</span>
        </div>
      )}
      {filtered.length === 0 ? (
        <div className="na" style={{ padding: 22 }}>No tasks match your search/filter.</div>
      ) : (
        <div className="checklist-grid">
          {filtered.map(({ t, g }, i) => {
            const s = STATUS_GROUPS[g];
            const statusLabel = !isNA(t.jiraStatus) ? t.jiraStatus : s.label;
            return (
              <TaskTip
                key={t.id || `${t.name}-${i}`}
                task={t}
                group={s}
                style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 8px', padding: '10px 16px', background: 'var(--surface)', borderLeft: `4px solid ${s.fg}`, alignContent: 'flex-start' }}
              >
                <span className="badge" style={{ background: s.bg, color: s.fg, flex: '0 0 auto' }}>
                  <span className="badge-dot" style={{ background: s.fg }} />
                  {statusLabel}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 600, order: 5, flex: '1 0 100%', minWidth: 0, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {t.extraBug && <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--red)', background: 'var(--tint-red)', borderRadius: 6, padding: '1px 6px', marginRight: 6 }}>BUG</span>}{t.name} {t.id && <span style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'underline' }}>{t.id}</span>}
                </span>
                {phaseOf(t) && (
                  <span title={`Epic ${phaseOf(t).epicKey}`} style={{ fontSize: 10.5, fontWeight: 800, ...(isWebview(t) ? { color: '#BE185D', background: 'var(--tint-pink)', border: '1px solid #FBCFE8' } : { color: phaseOf(t).phase === 1 ? 'var(--primary)' : 'var(--purple)', background: phaseOf(t).phase === 1 ? 'var(--tint-blue)' : 'var(--tint-purple)' }), borderRadius: 8, padding: '3px 8px', flex: '0 0 auto', whiteSpace: 'nowrap' }}>
                    P{phaseOf(t).phase} · {phaseOf(t).epic}
                  </span>
                )}
                {!isNA(t.developer) && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', background: 'var(--tint-gray)', borderRadius: 8, padding: '3px 8px', flex: '0 0 auto', whiteSpace: 'nowrap' }}>
                    {t.developer}
                  </span>
                )}
              </TaskTip>
            );
          })}
        </div>
      )}
    </section>
  );
}

// Platform of a ticket, from the tag in its title ([Web] / [iOS] / [Android]).
const platformOf = (t) => {
  const m = /\[(Web|Webview|iOS|Android)\]/i.exec(t.name || '') || (t.extraBug ? /(?:^|[\s\[:-])(Web|iOS|Android)\b/i.exec(t.name || '') : null);
  if (!m) {
    // a bug with no platform in its title: use the assignee's platform
    const lane = t.extraBug ? laneOf(t, 'web') : null;
    return lane === 'ios' ? 'iOS' : lane === 'android' ? 'Android' : lane === 'web' ? 'Web' : 'Other';
  }
  const v = m[1].toLowerCase();
  return v === 'ios' ? 'iOS' : v === 'android' ? 'Android' : 'Web';
};
const PLATFORM_ORDER = ['Web', 'iOS', 'Android', 'Other'];

// One checklist for a web-only project; for a project with app tickets
// (kind contains "App") a separate section per platform: Web, iOS, Android.
function TaskChecklist({ taskProgress, taskList, bugList = [], kind }) {
  const hasApp = typeof kind === 'string' && /app/i.test(kind);
  if (!taskProgress.hasTasks || !hasApp) {
    return <ChecklistSection taskProgress={taskProgress} taskList={[...taskList, ...bugList]} subtitle={` — drives the ${taskProgress.pct}% complete above`} />;
  }
  const byPlatform = {};
  [...taskList, ...bugList].forEach((t) => (byPlatform[platformOf(t)] = byPlatform[platformOf(t)] || []).push(t));
  const platforms = PLATFORM_ORDER.filter((k) => byPlatform[k]);
  return (
    <>
      {platforms.map((k) => {
        const list = byPlatform[k];
        const tp = computeTaskProgress(list.filter((t) => !t.extraBug));
        return <ChecklistSection key={k} title={k === 'Other' ? 'Other tasks' : `${k} Tasks`} taskProgress={tp} taskList={list} subtitle={tp.hasTasks ? ` — ${tp.pct}% complete` : ''} />;
      })}
    </>
  );
}


// Stacked bar of where every ticket sits, from the Jira status groups above.
function StatusMix({ taskList, bare = false }) {
  const counts = STATUS_GROUPS.map((g, gi) => ({ ...g, n: taskList.filter((t) => groupIndexOf(t) === gi).length })).filter((g) => g.n > 0);
  const total = counts.reduce((s, g) => s + g.n, 0);
  if (!total) return null;
  return (
    <div className={bare ? undefined : 'card'} style={bare ? { marginTop: 14 } : { padding: '16px 20px', marginTop: 14 }}>
      <div style={{ fontSize: 13.5, fontWeight: 800 }}>Where the tickets are</div>
      <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', marginTop: 10, background: 'var(--surface-2)' }}>
        {counts.map((g) => <BarSeg key={g.key} heading="Jira tickets" label={g.label} color={g.fg} count={g.n} total={total} style={{ flex: g.n }} />)}
      </div>
      <Legend style={{ marginTop: 10, fontSize: 12 }} items={counts.map((g) => ({ label: g.label, color: g.fg, count: g.n }))} />
    </div>
  );
}

// Late / blocked items for this project's client, from the Tracker.
function TrackerPanel({ code, onTracker }) {
  const { items } = useLive();
  const client = CODE_CLIENT[code];
  if (!client) return null;
  const today = isoToday();
  const mine = items.filter((t) => t.item && t.client === client);
  const done = mine.filter((t) => t.status === 'Completed').length;
  const hot = mine.filter((t) => t.status !== 'Completed' && ((t.endDate && t.endDate < today) || t.status === 'Blocked'))
    .sort((a, b) => (a.endDate || '9').localeCompare(b.endDate || '9'));
  return (
    <div className="card" style={{ padding: '16px 20px', marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13.5, fontWeight: 800 }}>Delivery tracker · {client} <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}>{done}/{mine.length} done · {hot.length} need attention</span></div>
        <a href="#" onClick={(e) => { e.preventDefault(); onTracker(); }} style={{ fontSize: 12.5, fontWeight: 700 }}>Open Tracker →</a>
      </div>
      {hot.slice(0, 6).map((t) => (
        <div key={t.item} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid var(--line-soft)', fontSize: 12.5 }}>
          <span style={{ flex: 1, fontWeight: 600 }}>{t.item}</span>
          <span style={{ color: 'var(--muted)' }}>{t.assignee || 'Unassigned'}</span>
          <span style={{ color: t.status === 'Blocked' ? 'var(--amber)' : 'var(--red)', fontWeight: 800, minWidth: 70, textAlign: 'right' }}>{t.status === 'Blocked' ? 'Blocked' : 'Overdue'}</span>
        </div>
      ))}
      {hot.length === 0 && <div className="na" style={{ marginTop: 8 }}>Nothing late or blocked.</div>}
    </div>
  );
}


const PHASE_COLOR = { 1: 'var(--primary)', 2: 'var(--purple)', 0: 'var(--muted-2)' };
/** Progress per delivery phase (Jira epics "Phase 1 - ...", "Phase 2 - ..."), plus the overall figure. */
function PhaseProgress({ taskList, overall, overallPct }) {
  const [open, setOpen] = useState(null);
  const [closed, setClosed] = useState(true);
  if (!hasPhases(taskList)) return null;
  const phases = phaseBreakdown(taskList);
  const single = phases.length === 1; // a phase is selected: show just that phase (epics stay hidden until clicked)
  const shownOpen = single ? (closed ? null : phases[0].phase) : open;
  const bar = (pct, color, h = 8) => (
    <div style={{ height: h, borderRadius: 6, background: 'var(--surface-2)', overflow: 'hidden' }}><div style={{ width: `${isNA(pct) ? 0 : pct}%`, height: '100%', background: color }} /></div>
  );
  return (
    <section className="card" style={{ padding: '16px 20px', marginBottom: 14 }}>
      <div style={{ fontSize: 14, fontWeight: 800 }}>{single ? `${phases[0].label} progress` : 'Progress by phase'} <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}>· from the Jira epics{' · click a phase to show or hide its epics'}</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${single ? 1 : phases.length + 1}, minmax(0, 1fr))`, gap: 14, marginTop: 12 }}>
        {!single && <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--surface-3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}><span>Overall</span><span>{isNA(overallPct) ? 'NA' : `${overallPct}%`}</span></div>
          <div style={{ marginTop: 6 }}>{bar(overallPct, 'var(--green)')}</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600, marginTop: 6 }}>{overall.done}/{overall.total} done · {overall.inProgress} in progress</div>
        </div>}
        {phases.map((ph) => (
          <button key={ph.phase} type="button" onClick={() => (single ? setClosed(!closed) : setOpen(open === ph.phase ? null : ph.phase))} style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', padding: '10px 12px', borderRadius: 10, background: 'var(--surface)', border: `1.5px solid ${shownOpen === ph.phase ? PHASE_COLOR[ph.phase] : 'var(--line)'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}><span style={{ color: PHASE_COLOR[ph.phase] }}>{ph.label}</span><span>{isNA(ph.progress.pct) ? 'NA' : `${ph.progress.pct}%`}</span></div>
            <div style={{ marginTop: 6 }}>{bar(ph.progress.pct, PHASE_COLOR[ph.phase])}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600, marginTop: 6 }}>{ph.progress.done}/{ph.progress.total} done · {ph.progress.inProgress} in progress · {ph.epics.length} epics</div>
          </button>
        ))}
      </div>
      {shownOpen !== null && (
        <div style={{ marginTop: 12, display: 'grid', gap: 7 }}>
          {phases.find((x) => x.phase === shownOpen)?.epics.map((e) => (
            <div key={e.name} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
              <span style={{ flex: '0 0 210px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.key}>{e.name}</span>
              <div style={{ flex: 1 }}>{bar(e.progress.pct, PHASE_COLOR[shownOpen], 6)}</div>
              <span style={{ flex: '0 0 120px', textAlign: 'right', color: 'var(--muted)', fontWeight: 600 }}>{e.progress.done}/{e.progress.total} · {isNA(e.progress.pct) ? 'NA' : `${e.progress.pct}%`}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Section tabs inside a project page, so one screen shows one topic. */
function SectionNav({ section, onSection, items }) {
  return (
    <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--line)', marginBottom: 16, overflowX: 'auto' }}>
      {items.map(([k, label, n]) => {
        const on = section === k;
        return (
          <button key={k} type="button" role="tab" aria-selected={on} onClick={() => onSection(k)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, padding: '10px 14px', color: on ? 'var(--primary)' : 'var(--muted)', borderBottom: `3px solid ${on ? 'var(--primary)' : 'transparent'}`, marginBottom: -1, whiteSpace: 'nowrap' }}>
            {label}{n != null && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 800, color: on ? 'var(--primary)' : 'var(--muted-2)', background: on ? 'var(--tint-blue)' : 'var(--tint-gray)', borderRadius: 999, padding: '1px 7px' }}>{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function ProjectDetailPage({ project, onBack, onNavigate, hideBack = false, phaseFilter = 'all', section: sectionProp, onSection }) {
  const [localSection, setLocalSection] = useState('overview');
  const section = sectionProp || localSection;
  const setSection = onSection || setLocalSection;
  const p = project;
  const isDelivered = p.status === 'won' || p.status === 'late';
  const tp = p.taskProgress;
  const barColor = p.status === 'critical' ? 'var(--red)' : p.status === 'atRisk' ? 'var(--amber)' : isDelivered ? 'var(--green)' : 'var(--primary)';
  const pct = isNA(p.progressPct) ? null : Math.min(100, p.progressPct);

  return (
    <div>
      {!hideBack && <button className="back-link" onClick={onBack}>← Back to Dashboard</button>}

      <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: -0.9 }}>{p.client === 'NA' ? p.code : p.client}</h1>
            <StatusBadge label={p.statusLabel} fg={p.statusFg} bg={p.statusBg} />
            {p.kind && !isNA(p.kind) && <span className="badge" style={{ background: 'var(--tint-gray)', color: 'var(--muted)' }}>{p.kind}</span>}
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--muted)', fontWeight: 500, marginTop: 7 }}>
            {isNA(p.windowLabel) ? (isNA(p.endDate) ? 'official dates NA' : `Deadline ${fmtDate(p.endDate)}`) : p.windowLabel}
            {!isNA(p.goLiveDate) && ` · Go live ${fmtDate(p.goLiveDate)}`}
          </div>
          {p.liveNote && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Dates updated from newer information: {p.liveNote}</div>}
        </div>
        {!isNA(p.actualEndDate) && (
          <div className="card" style={{ padding: '10px 15px', borderColor: p.deliveryVarianceDays > 0 ? 'var(--amber)' : 'var(--green)', background: p.deliveryVarianceDays > 0 ? 'var(--tint-amber)' : 'var(--tint-green)' }}>
            <div style={{ fontSize: 9.5, letterSpacing: 1, color: p.deliveryVarianceDays > 0 ? 'var(--amber)' : 'var(--green)', fontWeight: 700 }}>DEADLINE {fmtDate(p.endDate)} → COMPLETED {fmtDate(p.actualEndDate)}</div>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 3, color: p.deliveryVarianceDays > 0 ? 'var(--amber)' : 'var(--green)' }}>{p.deliveryVarianceLabel}</div>
          </div>
        )}
      </header>

      <SectionNav section={section} onSection={setSection} items={[
        ['overview', 'Overview'],
        ['tasks', 'Tasks', tp?.hasTasks ? tp.total : null],
        ['team', 'Team', p.squad?.length || null],
        ['updates', p.code === 'GT' && !p.isLane ? 'Daily tracker & updates' : 'Tracker & updates'],
      ]} />

      {section === 'overview' && (
        <>
      <PhaseProgress taskList={p.taskList} overall={tp} overallPct={p.progressPct} />
      <ProjectSummary project={p} onNavigate={onNavigate}>
      <section className="kpi-grid kpi-grid--compact" style={{ marginTop: 14 }}>
        <KpiCard label="COMPLETE" value={pct === null ? 'NA' : `${p.progressPct}%`} sub={tp?.hasTasks ? `${tp.done} of ${tp.total} tasks` : 'no task list'} dot={barColor} />
        <KpiCard label={isDelivered ? 'DAYS TAKEN' : 'DAYS LEFT'} value={isNA(isDelivered ? p.actualDurationDays : p.daysLeft) ? 'NA' : (isDelivered ? p.actualDurationDays : p.daysLeft)} sub={isDelivered ? 'start to finish' : 'to the deadline'} dot="var(--primary)" />
        <KpiCard label="ACTIVE SQUAD" value={activeSquad(p)} sub={`${p.squadSize} have logged time`} dot="var(--purple)" />
        <KpiCard label="HOURS LOGGED" value={isNA(p.totalLoggedHours) ? 'NA' : p.totalLoggedHours} sub={isNA(p.targetHours) ? 'no estimate set' : `of ${p.targetHours} estimated`} dot="var(--green)" />
        {isDelivered && !isNA(p.marginHours) && <KpiCard label={p.marginHours >= 0 ? 'UNDER ESTIMATE' : 'OVER ESTIMATE'} value={`${Math.abs(p.marginHours)}h`} sub="vs original estimate" dot={p.marginHours >= 0 ? 'var(--green)' : 'var(--amber)'} />}
      </section>

      <div style={{ marginTop: 14 }}>
        <div style={{ height: 10, borderRadius: 6, background: 'var(--surface-2)', overflow: 'hidden' }}>
          {pct !== null && <div style={{ height: '100%', borderRadius: 6, background: barColor, width: `${pct}%` }} />}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, marginTop: 6 }}>
          {tp?.hasTasks ? `${tp.done} done · ${tp.inProgress} in progress · ${tp.pending} pending` : 'Add this project\'s tasks to the Tasks sheet to drive completion %'}
        </div>
      </div>

      <StatusMix taskList={p.taskList} bare />
      </ProjectSummary>

        </>
      )}
      {section === 'tasks' && (
        <>
      <StatusMix taskList={[...p.taskList, ...(p.bugList || [])]} />
      <TaskChecklist taskProgress={p.taskProgress} taskList={p.taskList} bugList={p.bugList || []} kind={p.kind} />
        </>
      )}
      {section === 'team' && (
        <>
      <InningsSplit squad={p.squad} />
        </>
      )}
      {section === 'updates' && (
        <>
      <TrackerPanel code={p.code} onTracker={() => onNavigate && onNavigate('tracker')} />
      <div style={{ marginTop: 14 }}>{p.code === 'GT' && !p.isLane ? <GtPage embedded /> : <UpdatesCard title="Latest updates" sub="Slack, mail and calls" items={forProject(p.code)} limit={8} showProject={false} empty="No recent updates for this project." />}</div>

        </>
      )}

    </div>
  );
}
