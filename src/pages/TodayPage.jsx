import React, { useMemo, useState } from 'react';
import { Kpi, Pill } from './TrackerPage.jsx';
import { fmtDate } from '../lib/derive.js';
import { GROUPS, observe } from '../lib/watch.js';
import { isoToday, useLive, useWorkspace } from '../lib/store.js';
import { otherUpdates } from '../lib/intel.js';
import { UpdatesCard } from '../components/Updates.jsx';
import { buildBriefing } from '../lib/briefing.js';
import { useStore, workspaceStore } from '../lib/store.js';

const CLS = {
  CONFIRMED_PROBLEM: { label: 'Confirmed', color: 'var(--red)', bg: 'var(--tint-red)', tip: 'True of the record itself: a dated item whose date has passed and is still open.' },
  VERIFY: { label: 'Verify', color: 'var(--amber)', bg: 'var(--tint-amber)', tip: 'Needs a fact the data does not hold, e.g. an action past due with no completion recorded.' },
  COVERAGE_GAP: { label: 'Gap', color: 'var(--muted)', bg: 'var(--tint-gray)', tip: 'The data cannot establish the state, e.g. blocked with no committed date or no owner.' },
};
const RULE = { W1: 'Overdue task', W2: 'No committed date', W3: 'Action past due', W5: 'Overdue blocker', W6: 'Due within 3 days', W7: 'No assignee' };

function Obs({ o }) {
  const c = CLS[o.cls];
  return (
    <div style={{ padding: '10px 0', borderTop: '1px solid var(--line-soft)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{o.title}</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>{o.reason}</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <Pill label={c.label} title={c.tip} style={c} />
          <Pill label={RULE[o.rule]} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} />
          {o.wave && <span style={{ fontSize: 11.5, color: 'var(--muted-2)', fontWeight: 700 }}>{o.wave}</span>}
          {o.owner && <span style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600 }}>· {o.owner}</span>}
        </div>
      </div>
      {o.late > 0 && <div style={{ color: 'var(--red)', fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap' }}>{o.late}d late</div>}
    </div>
  );
}

const TONE = { red: ['var(--red)', 'var(--tint-red)'], amber: ['var(--amber)', 'var(--tint-amber)'] };
const bigBtn = { border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', borderRadius: 10, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };
const smallBtn = { border: '1px solid var(--line)', background: 'var(--surface-2)', color: 'var(--ink-2)', borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}

function Important({ it, onOpen, onNavigate }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fg, bg] = TONE[it.tone] || TONE.amber;
  return (
    <div style={{ borderTop: '1px solid var(--line-soft)', padding: '14px 0', display: 'flex', gap: 14 }}>
      <div style={{ width: 4, borderRadius: 2, background: fg, flex: '0 0 4px' }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 0.6, color: fg, background: bg, borderRadius: 6, padding: '2px 8px' }}>{it.kind.toUpperCase()}</span>
          {it.project && <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>{it.project}</span>}
        </div>
        <div style={{ fontSize: 14.5, fontWeight: 800, marginTop: 6, lineHeight: 1.35 }}>{it.title}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 3, lineHeight: 1.45 }}>{it.why}</div>
        {it.by && <div style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 2 }}>Raised by {it.by}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {it.copy && <button style={smallBtn} onClick={async () => { if (await copyText(it.copy)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }}>{copied ? '✓ Copied' : it.kind === 'You owe an answer' ? 'Copy answer draft' : 'Copy chase message'}</button>}
          {it.project && onOpen && <button style={smallBtn} onClick={() => onOpen(it.project)}>Open project</button>}
          {it.nav && <button style={smallBtn} onClick={() => onNavigate(it.nav.view, it.nav.tab)}>{it.nav.tab === 'actions' ? 'See action items' : 'Open in Inbox'}</button>}
          {it.detail?.length > 0 && <button style={{ ...smallBtn, background: 'transparent' }} onClick={() => setOpen(!open)}>{open ? 'Hide detail' : 'Detail'}</button>}
        </div>
        {open && <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>{it.detail.map((t, i) => <li key={i}>{t}</li>)}</ul>}
      </div>
    </div>
  );
}

const SHOW = 5;
export default function TodayPage({ onNavigate, onOpen, groups = [] }) {
  const live = useLive();
  const ws = useWorkspace();
  const wsRaw = useStore(workspaceStore);
  const today = isoToday();
  const [all, setAll] = useState(false);
  const b = useMemo(() => buildBriefing({ groups, items: live.items, actions: live.actions, leave: ws.leave, today, qdone: wsRaw.qdone || {} }), [groups, live.items, live.actions, ws.leave, today, wsRaw.qdone]);
  const obs = useMemo(() => observe(live, today), [live, today]);
  const shown = all ? b.important : b.important.slice(0, SHOW);
  const rest = (g) => obs.filter((o) => o.group === g);

  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        <div className="page-eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</div>
        <h1 className="page-title">Today</h1>
        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-2)', marginTop: 6 }}>{b.headline}</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <button style={bigBtn} onClick={() => onNavigate('dashboard')}>🗺️ Bigger picture: all projects</button>
          <button style={bigBtn} onClick={() => onNavigate('questions')}>💬 Detail &amp; discussion: Inbox</button>
          <button style={bigBtn} onClick={() => onNavigate('log')}>🗓️ What happened: Log</button>
        </div>
      </header>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Do these first <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· {b.important.length} in total, most important on top</span></div>
        {shown.length ? shown.map((it) => <Important key={it.id} it={it} onOpen={onOpen} onNavigate={onNavigate} />) : <div className="na" style={{ marginTop: 10 }}>Nothing urgent right now.</div>}
        {b.important.length > SHOW && <button style={{ ...smallBtn, marginTop: 8 }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${b.important.length - SHOW} more`}</button>}
      </section>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Good to know</div>
        <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6, color: 'var(--ink-2)' }}>
          {b.know.map((k) => <li key={k.id}>{k.text}</li>)}
        </ul>
      </section>

      <details style={{ marginBottom: 18 }}>
        <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Tracker watch list ({obs.length} items from the planning sheet) and other updates</summary>
        <div style={{ marginTop: 12 }}>
          {GROUPS.map(([g, title, sub]) => (
            <section key={g} className="card" style={{ padding: '18px 22px', marginBottom: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>{title} <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· {sub}</span></div>
              {rest(g).length ? rest(g).slice(0, 8).map((o) => <Obs key={o.id} o={o} />) : <div className="na" style={{ marginTop: 10 }}>Nothing here.</div>}
              {rest(g).length > 8 && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>+ {rest(g).length - 8} more in the <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('tracker'); }}>Tracker</a></div>}
            </section>
          ))}
          <UpdatesCard title="Other updates" sub="mail, Slack and calls not tied to a project page" items={otherUpdates} limit={6} />
        </div>
      </details>
    </div>
  );
}
