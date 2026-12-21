import React, { useMemo } from 'react';
import { Kpi, Pill } from './TrackerPage.jsx';
import { fmtDate } from '../lib/derive.js';
import { GROUPS, observe } from '../lib/watch.js';
import { isoToday, useLive, useWorkspace } from '../lib/store.js';
import { raisedBlockers, otherUpdates } from '../lib/intel.js';
import { UpdatesCard } from '../components/Updates.jsx';

const CLS = {
  CONFIRMED_PROBLEM: { label: 'Confirmed', color: '#B91C1C', bg: '#FDECEC', tip: 'True of the record itself: a dated item whose date has passed and is still open.' },
  VERIFY: { label: 'Verify', color: '#B45309', bg: '#FDF4E5', tip: 'Needs a fact the data does not hold, e.g. an action past due with no completion recorded.' },
  COVERAGE_GAP: { label: 'Gap', color: '#6B7280', bg: '#F3F4F6', tip: 'The data cannot establish the state, e.g. blocked with no committed date or no owner.' },
};
const RULE = { W1: 'Overdue task', W2: 'No committed date', W3: 'Action past due', W5: 'Overdue blocker', W6: 'Due within 3 days', W7: 'No assignee' };

function Obs({ o }) {
  const c = CLS[o.cls];
  return (
    <div style={{ padding: '10px 0', borderTop: '1px solid #F4F5FB', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{o.title}</div>
        <div style={{ fontSize: 12.5, color: '#6B7280', marginTop: 2 }}>{o.reason}</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <Pill label={c.label} title={c.tip} style={c} />
          <Pill label={RULE[o.rule]} style={{ color: '#2A2AEA', bg: '#EFEFFF' }} />
          {o.wave && <span style={{ fontSize: 11.5, color: '#9CA3AF', fontWeight: 700 }}>{o.wave}</span>}
          {o.owner && <span style={{ fontSize: 11.5, color: '#6B7280', fontWeight: 600 }}>· {o.owner}</span>}
        </div>
      </div>
      {o.late > 0 && <div style={{ color: '#B91C1C', fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap' }}>{o.late}d late</div>}
    </div>
  );
}

export default function TodayPage({ onNavigate }) {
  const live = useLive();
  const ws = useWorkspace();
  const today = isoToday();
  const obs = useMemo(() => observe(live, today), [live, today]);
  const top = obs.filter((o) => o.band >= 2).slice(0, 3);
  const topIds = new Set(top.map((o) => o.id));
  const rest = (g) => obs.filter((o) => o.group === g && !topIds.has(o.id));
  const away = ws.leave.filter((l) => l.from <= today && l.to >= today);
  const count = (g) => obs.filter((o) => o.group === g).length;

  return (
    <div>
      <header style={{ marginBottom: 22 }}>
        <div className="page-eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</div>
        <h1 className="page-title">What needs your attention?</h1>
        <div className="page-sub">Deterministic watch rules over the live tracker. Nothing here is AI-generated and nothing is sent anywhere.</div>
      </header>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="UNBLOCK" value={count('unblock')} sub="late or undated blockers" dot="#B91C1C" />
        <Kpi label="CHASE" value={count('chase')} sub="overdue tasks and actions" dot="#B45309" />
        <Kpi label="WATCH" value={count('watch')} sub="due soon or unowned" dot="#2A2AEA" />
        <Kpi label="AWAY TODAY" value={away.length} sub={away.map((l) => l.person).join(', ') || 'everyone available'} dot="#7C3AED" />
      </section>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Top of the list</div>
        <div style={{ fontSize: 12, color: '#6B7280', marginTop: 3 }}>Ranked by time pressure, then wave (Wave 1 first), then days late. Items with no date never outrank dated ones.</div>
        {top.length ? top.map((o) => <Obs key={o.id} o={o} />) : <div className="na" style={{ marginTop: 10 }}>Nothing is both dated and late right now.</div>}
      </section>

      <UpdatesCard title="Raised in Slack &amp; calls" sub="blockers and dependencies people reported, newest first" items={raisedBlockers} limit={10} empty="No blockers reported." />

      {GROUPS.map(([g, title, sub]) => (
        <section key={g} className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
          <div style={{ fontSize: 15, fontWeight: 800 }}>{title} <span style={{ fontWeight: 600, color: '#6B7280', fontSize: 12.5 }}>· {sub}</span></div>
          {rest(g).length ? rest(g).slice(0, 12).map((o) => <Obs key={o.id} o={o} />) : <div className="na" style={{ marginTop: 10 }}>Nothing here.</div>}
          {rest(g).length > 12 && <div style={{ fontSize: 12, color: '#6B7280', marginTop: 8 }}>+ {rest(g).length - 12} more. <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('tracker'); }}>Open the Tracker</a></div>}
        </section>
      ))}
    
      <UpdatesCard title="Other updates" sub="mail, Slack and calls not tied to a project page" items={otherUpdates} limit={8} />
    </div>
  );
}
