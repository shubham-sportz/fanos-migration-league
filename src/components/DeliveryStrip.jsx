import React, { useMemo } from 'react';
import generated from '../data/generated.json';
import { fmtDate } from '../lib/derive.js';
import { observe } from '../lib/watch.js';
import { isoToday, useLive, useWorkspace } from '../lib/store.js';

// Dashboard project code -> client name used in the Tracker. Only codes that
// map to a single tracker client are listed, so a badge is never shown twice
// for the same client (e.g. only KKR carries the Knight Riders badge).
export const CODE_CLIENT = { KKR: 'Knight Riders', DCW: 'Delhi Capitals', PBKS: 'Punjab Kings', RR: 'Rajasthan Royals', FIH: 'FIH', DSG: "Durban's Super Giants", MSG: 'Manchester Super Giants', GT: 'Gujarat Titans', GTW: 'Gujarat Titans', EA: 'European Athletics' };

const today = () => isoToday();
const late = (x) => x.status !== 'Completed' && x.endDate && x.endDate < today();

/** Per-client delivery counts from the live tracker. */
export function useClientDelivery() {
  const { items, blockers } = useLive();
  return useMemo(() => {
    const m = {};
    items.filter((t) => t.item).forEach((t) => {
      const c = (m[t.client] ||= { total: 0, done: 0, overdue: 0, blocked: 0 });
      c.total++; if (t.status === 'Completed') c.done++; if (late(t)) c.overdue++; if (t.status === 'Blocked') c.blocked++;
    });
    return m;
  }, [items, blockers]);
}

/** Small "N overdue · N blocked" chips for a project card / row. */
export function DeliveryChips({ code, delivery }) {
  const d = delivery[CODE_CLIENT[code]];
  if (!d) return null;
  const chip = (n, label, color, bg) => n > 0 && <span key={label} style={{ fontSize: 11, fontWeight: 800, color, background: bg, borderRadius: 6, padding: '2px 7px' }}>{n} {label}</span>;
  return (
    <span style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }} title="From the Tracker">
      {chip(d.overdue, 'overdue', 'var(--red)', 'var(--tint-red)')}
      {chip(d.blocked, 'blocked', 'var(--amber)', 'var(--tint-amber)')}
      {d.overdue === 0 && d.blocked === 0 && <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--green)', background: 'var(--tint-green)', borderRadius: 6, padding: '2px 7px' }}>{d.done}/{d.total} tasks done</span>}
    </span>
  );
}

/** Tracker-derived numbers for the single KPI row on the Dashboard. */
export function useDeliveryKpis() {
  const live = useLive();
  const ws = useWorkspace();
  const tasks = live.items.filter((t) => t.item);
  const all = [...tasks, ...live.blockers];
  const done = all.filter((x) => x.status === 'Completed').length;
  const away = ws.leave.filter((l) => l.from <= today() && l.to >= today());
  return {
    pct: all.length ? Math.round((done / all.length) * 100) : 0,
    done,
    total: all.length,
    overdue: all.filter(late).length,
    blocked: all.filter((x) => x.status === 'Blocked').length,
    unassigned: tasks.filter((t) => t.status !== 'Completed' && !t.assignee).length,
    away,
  };
}

/** What needs attention now, plus how fresh the Jira data is. */
export default function DeliveryStrip({ onNavigate }) {
  const live = useLive();
  const obs = useMemo(() => observe(live, today()), [live]);
  const top = obs.filter((o) => o.band >= 2).slice(0, 3);
  const asOf = generated.dataAsOf ? new Date(generated.dataAsOf) : null;
  const ageH = asOf ? Math.round((Date.now() - asOf.getTime()) / 3600000) : null;
  const go = (v) => (e) => { e.preventDefault(); onNavigate(v); };
  return (
    <section className="card" style={{ padding: '14px 20px', marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13.5, fontWeight: 800 }}>Needs attention now</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'baseline', flexWrap: 'wrap' }}>
          {asOf && <span style={{ fontSize: 11.5, fontWeight: 700, color: ageH > 36 ? 'var(--red)' : 'var(--muted-2)' }} title="When the Jira-synced workbook was last written">Jira data refreshed {fmtDate(asOf.toISOString().slice(0, 10))}{ageH > 36 ? ` · ${Math.round(ageH / 24)} days old` : ''}</span>}
          <a href="#" onClick={go('today')} style={{ fontSize: 12.5, fontWeight: 700 }}>See all {obs.length} on Today →</a>
        </div>
      </div>
      {top.length ? top.map((o) => (
        <div key={o.id} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid var(--line-soft)', fontSize: 12.5 }}>
          <span style={{ flex: 1 }}><b>{o.title}</b><span style={{ color: 'var(--muted)' }}> — {o.reason}</span></span>
          {o.late > 0 && <b style={{ color: 'var(--red)', whiteSpace: 'nowrap' }}>{o.late}d late</b>}
        </div>
      )) : <div className="na" style={{ marginTop: 6 }}>Nothing is late right now.</div>}
    </section>
  );
}
