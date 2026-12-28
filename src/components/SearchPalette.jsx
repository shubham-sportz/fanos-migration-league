import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fmtDate } from '../lib/derive.js';
import { useLive } from '../lib/store.js';

/* Cmd/Ctrl-K or "/" : search tracker tasks, blockers, standup actions
   and projects in one place. */
export default function SearchPalette({ projects, onNavigate, onOpenProject }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const ref = useRef(null);
  const { items, blockers, actions } = useLive();

  useEffect(() => {
    const onKey = (e) => {
      const typing = /input|textarea|select/i.test(e.target.tagName);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setOpen(true); }
      else if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => ref.current?.focus(), 0); } }, [open]);

  const index = useMemo(() => [
    ...projects.map((p) => ({ type: 'Project', text: `${p.code} ${p.name || ''}`, sub: p.status, go: () => onOpenProject(p.code) })),
    ...items.filter((t) => t.item).map((t) => ({ type: 'Task', text: `${t.client} ${t.item} ${t.assignee || ''} ${t.comments || ''}`, label: `${t.client} · ${t.item}`, sub: `${t.status}${t.endDate ? ` · ${fmtDate(t.endDate)}` : ''}${t.assignee ? ` · ${t.assignee}` : ''}`, go: () => onNavigate('tracker') })),
    ...blockers.map((b) => ({ type: 'Blocker', text: `${b.id} ${b.client} ${b.item} ${b.owner || ''} ${b.blocks || ''}`, label: `${b.client} · ${b.item}`, sub: `${b.status}${b.owner ? ` · ${b.owner}` : ''}`, go: () => onNavigate('tracker') })),
    ...actions.map((a) => ({ type: 'Action', text: `${a.owner} ${a.text} ${a.project}`, label: a.text, sub: `${a.owner} · ${a.status}`, go: () => onNavigate('tracker') })),
  ], [projects, items, blockers, actions, onNavigate, onOpenProject]);

  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return index.filter((r) => terms.every((t) => r.text.toLowerCase().includes(t))).slice(0, 12);
  }, [q, index]);

  if (!open) return null;
  const pick = (r) => { setOpen(false); r.go(); };
  return (
    <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(17,24,39,.35)', zIndex: 50, display: 'flex', justifyContent: 'center', paddingTop: '12vh' }}>
      <div onClick={(e) => e.stopPropagation()} className="card" style={{ width: 'min(640px, 92vw)', alignSelf: 'flex-start', padding: 0, overflow: 'hidden' }}>
        <input
          ref={ref} value={q} placeholder="Search tasks, blockers, actions and projects…"
          onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === 'Enter' && results[sel]) pick(results[sel]);
          }}
          style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line-2)', padding: '16px 20px', fontSize: 15, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
        />
        <div style={{ maxHeight: '50vh', overflowY: 'auto' }}>
          {results.map((r, i) => (
            <div key={i} onMouseEnter={() => setSel(i)} onClick={() => pick(r)} style={{ display: 'flex', gap: 10, padding: '10px 20px', cursor: 'pointer', background: i === sel ? 'var(--tint-blue)' : 'transparent', fontSize: 13 }}>
              <span style={{ minWidth: 70, fontSize: 10.5, fontWeight: 800, color: 'var(--primary)', letterSpacing: 0.6, paddingTop: 2 }}>{r.type.toUpperCase()}</span>
              <span style={{ flex: 1, fontWeight: 600 }}>{r.label || r.text}</span>
              <span style={{ color: 'var(--muted)', fontSize: 12 }}>{r.sub}</span>
            </div>
          ))}
          {q && results.length === 0 && <div className="na" style={{ padding: 20 }}>No matches.</div>}
          {!q && <div style={{ padding: 20, fontSize: 12.5, color: 'var(--muted)' }}>Type to search. ↑ ↓ to move, Enter to open, Esc to close.</div>}
        </div>
      </div>
    </div>
  );
}
