import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { isNA } from '../lib/theme.js';
import { fmtDate } from '../lib/derive.js';

/* Hover card for a ticket: title, status, assignee, description and the last
   comment. Descriptions and comments come from src/data/ticketNotes.json
   (pulled from Jira, open tickets only); that file is loaded on first hover so
   it does not weigh down the page. */
let notes = null;
let loading = null;
const loadNotes = () => (notes ? Promise.resolve(notes) : (loading ||= import('../data/ticketNotes.json').then((m) => (notes = m.default || m))));

const W = 360;

export default function TaskTip({ task: t, group, children, style }) {
  const href = !isNA(t.url) && t.url ? t.url : t.id ? `https://sportzinteractive.atlassian.net/browse/${t.id}` : null;
  const [pos, setPos] = useState(null);
  const [, bump] = useState(0);
  const note = notes && t.id ? notes[t.id] : null;

  const move = (e) => setPos({ x: e.clientX, y: e.clientY });
  const enter = (e) => { move(e); if (!notes) loadNotes().then(() => bump((n) => n + 1)); };
  const left = pos ? Math.max(8, Math.min(pos.x + 16, window.innerWidth - W - 12)) : 0;
  const below = pos && pos.y < 300;
  const top = pos ? (below ? pos.y + 18 : pos.y - 12) : 0;

  return (
    <div onMouseEnter={enter} onMouseMove={move} onMouseLeave={() => setPos(null)} onClick={() => href && window.open(href, '_blank', 'noopener,noreferrer')} role={href ? 'link' : undefined} style={{ ...style, cursor: href ? 'pointer' : undefined }}>
      {children}
      {pos && createPortal(
        <div style={{ position: 'fixed', left, top, transform: below ? 'none' : 'translateY(-100%)', width: W, background: '#fff', border: '1px solid #E0E0EC', borderLeft: `4px solid ${group.fg}`, borderRadius: 10, boxShadow: '0 10px 30px rgba(30,30,45,.18)', padding: '12px 14px', zIndex: 9999, pointerEvents: 'none', fontFamily: 'inherit' }}>
          <div style={{ fontSize: 10, letterSpacing: 0.8, fontWeight: 800, color: '#6B7280' }}>{t.id || 'TICKET'}</div>
          <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.35, marginTop: 2, color: '#111827' }}>{t.name}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: group.fg, background: group.bg, borderRadius: 6, padding: '2px 8px' }}>{!isNA(t.jiraStatus) ? t.jiraStatus : group.label}</span>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#374151' }}>👤 {!isNA(t.developer) ? t.developer : 'Unassigned'}</span>
            {!isNA(t.plannedEnd) && <span style={{ fontSize: 11.5, fontWeight: 600, color: '#6B7280' }}>· due {fmtDate(t.plannedEnd)}</span>}
          </div>
          <div style={{ marginTop: 9 }}>
            <div style={{ fontSize: 10, letterSpacing: 0.8, fontWeight: 800, color: '#6B7280' }}>DESCRIPTION</div>
            <div style={{ fontSize: 12, lineHeight: 1.5, color: note?.d ? '#374151' : '#9CA3AF', marginTop: 2 }}>{note?.d || (notes ? 'No description in Jira.' : 'Loading…')}</div>
          </div>
          <div style={{ marginTop: 9 }}>
            <div style={{ fontSize: 10, letterSpacing: 0.8, fontWeight: 800, color: '#6B7280' }}>LAST COMMENT{note?.cb ? ` · ${note.cb}${note.cd ? `, ${fmtDate(note.cd)}` : ''}` : ''}</div>
            <div style={{ fontSize: 12, lineHeight: 1.5, color: note?.c ? '#374151' : '#9CA3AF', marginTop: 2 }}>{note?.c || (notes ? 'No comments.' : 'Loading…')}</div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
