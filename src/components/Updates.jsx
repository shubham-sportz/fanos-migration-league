import React from 'react';
import { fmtDate } from '../lib/derive.js';
import { ago, isStale, sources, generatedAt } from '../lib/intel.js';

const chip = (color, bg) => ({ fontSize: 10.5, fontWeight: 800, color, background: bg, borderRadius: 6, padding: '2px 7px', marginRight: 6 });
const SRC = { slack: ['#4A154B', '#F3E8F4'], gmail: ['var(--red)', 'var(--tint-red)'], granola: ['var(--green)', 'var(--tint-green)'], manual: ['var(--primary)', 'var(--tint-blue)'], sheets: ['var(--amber)', 'var(--tint-amber)'] };

export function UpdateRow({ f, showProject = true }) {
  const [c, bg] = SRC[f.source] || ['var(--muted)', 'var(--tint-gray)'];
  return (
    <div style={{ padding: '9px 0', borderTop: '1px solid var(--line-soft)' }}>
      <div style={{ fontSize: 13, lineHeight: 1.45 }}>{f.text}</div>
      <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <span style={chip(c, bg)}>{f.source}</span>
        {showProject && f.project && <span style={chip('var(--ink-2)', 'var(--tint-gray)')}>{f.project}</span>}
        {f.kind === 'blocker' && <span style={chip('var(--red)', 'var(--tint-red)')}>blocker</span>}
        {f.kind === 'decision' && <span style={chip('var(--purple)', 'var(--tint-purple)')}>decision</span>}
        <span style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>{fmtDate(f.date)}{f.people?.length ? ` · ${f.people.join(', ')}` : ''}</span>
        {f.link && <a href={f.link} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, marginLeft: 6 }}>open</a>}
      </div>
    </div>
  );
}

/** A titled card of feed items. */
export function UpdatesCard({ title, sub, items, limit = 8, showProject = true, empty = 'Nothing new.' }) {
  return (
    <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
      <div style={{ fontSize: 15, fontWeight: 800 }}>{title} {sub && <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· {sub}</span>}</div>
      {items.length ? items.slice(0, limit).map((f) => <UpdateRow key={f.id} f={f} showProject={showProject} />) : <div className="na" style={{ marginTop: 10 }}>{empty}</div>}
      {items.length > limit && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>+ {items.length - limit} older</div>}
    </section>
  );
}

/** Per-source freshness, shown in the Tracker header. */
export function SourcesStrip() {
  const names = Object.keys(sources);
  const anyStale = !generatedAt || names.some((n) => sources[n].asOf && isStale(sources[n].asOf));
  return (
    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 11.5 }}>
      <b style={{ color: anyStale ? 'var(--amber)' : 'var(--green)' }}>{generatedAt ? `Data refreshed ${ago(generatedAt)}` : 'Not refreshed yet'}{anyStale && ' · may be stale'}</b>
      {names.map((n) => (
        <span key={n} title={sources[n].note || ''} style={{ border: '1px solid var(--surface-2)', borderRadius: 999, padding: '2px 9px', background: 'var(--surface)', color: 'var(--muted)' }}>
          <span style={{ textTransform: 'capitalize' }}>{n}</span>{' '}
          <b style={{ color: sources[n].asOf ? (isStale(sources[n].asOf) ? 'var(--amber)' : 'var(--green)') : 'var(--muted-2)' }}>{sources[n].asOf ? ago(sources[n].asOf) : 'not pulled'}</b>
        </span>
      ))}
    </div>
  );
}
