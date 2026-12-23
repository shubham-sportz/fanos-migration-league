import React from 'react';
import { useLive, isoToday } from '../lib/store.js';
import { CODE_CLIENT } from './DeliveryStrip.jsx';
import { projectBrief } from '../lib/brief.js';
import { fmtDate } from '../lib/derive.js';

const HEALTH = {
  red: { fg: '#B91C1C', bg: '#FDECEC', label: 'Needs attention' },
  amber: { fg: '#B45309', bg: '#FDF4E5', label: 'Watch' },
  green: { fg: '#15803D', bg: '#E9F7EF', label: 'On course' },
};
const LEVEL = { high: ['#B91C1C', 'Risk'], med: ['#B45309', 'Watch'], low: ['#6B7280', 'Note'] };
const fd = (iso) => (iso ? fmtDate(iso) : '');

const Col = ({ title, color, count, children }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, letterSpacing: 0.8, fontWeight: 800, color }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />{title}
      {count != null && <span style={{ color: '#1E1E2D' }}>{count}</span>}
    </div>
    <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.5, color: '#374151' }}>{children}</div>
  </div>
);
const Li = ({ children }) => <div style={{ padding: '3px 0' }}>{children}</div>;
const Muted = ({ children }) => <span style={{ color: '#9CA3AF' }}>{children}</span>;

/** "Where is this project right now": completion, done, in progress with dates, pending, blockers, concerns. */
export default function ProjectSummary({ project: p, onNavigate }) {
  const { items } = useLive();
  const b = projectBrief(p, { today: isoToday(), trackerItems: items, client: CODE_CLIENT[p.code] });
  const h = HEALTH[b.health];
  const c = b.counts;
  const hasData = b.live > 0 || b.standupNotes.length || b.blockers.length || b.inProgressRows.length;
  if (!hasData && !b.concerns.length) return null;

  const showMore = (list, n, render) => list.slice(0, n).map(render);

  return (
    <section className="card" style={{ padding: '18px 22px', marginBottom: 14, borderLeft: `5px solid ${h.fg}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Project status summary</div>
        <span className="badge" style={{ background: h.bg, color: h.fg }}>{h.label}</span>
        <span style={{ fontSize: 11.5, color: '#9CA3AF', fontWeight: 600 }}>built from Jira, standups, Slack and the tracker as of the last refresh</span>
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.55, fontWeight: 600 }}>{b.headline}</p>

      {b.live > 0 && (
        <div style={{ display: 'flex', height: 8, borderRadius: 5, overflow: 'hidden', background: '#F0F1FA', marginTop: 10 }}>
          <div style={{ flex: c.done + c.prod, background: '#15803D' }} />
          <div style={{ flex: c.qa + c.review + c.dev, background: '#2A2AEA' }} />
          <div style={{ flex: c.blocked, background: '#B91C1C' }} />
          <div style={{ flex: c.todo, background: '#D1D5DB' }} />
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 22, marginTop: 16 }}>
        <Col title="DONE" color="#15803D" count={b.finished}>
          {b.finished ? <Li>{c.done} Done{c.prod ? `, ${c.prod} Ready for Prod` : ''}{c.rejected ? <Muted> · {c.rejected} rejected</Muted> : null}</Li> : <Li><Muted>No tickets finished yet.</Muted></Li>}
          {b.standupNotes.slice(0, 2).map((s) => (s.summary || []).slice(0, 2).map((t, i) => <Li key={s.platform + i}>{t} <Muted>({s.platform}, {fd(s.date)})</Muted></Li>))}
        </Col>

        <Col title="IN PROGRESS" color="#2A2AEA" count={b.inFlightTickets.length + b.inProgressRows.length}>
          {b.inFlightTickets.length > 0 && (
            <Li>{c.dev} in dev · {c.review} in code review · {c.qa} in QA{b.people.dev.length ? <><br /><Muted>{b.people.dev.slice(0, 5).join(', ')}</Muted></> : null}</Li>
          )}
          {showMore(b.inProgressRows, 5, (t) => (
            <Li key={t.item}>{t.item} <Muted>· {t.assignee || 'Unassigned'}{t.endDate ? ` · due ${fd(t.endDate)}` : ' · no date'}</Muted></Li>
          ))}
          {b.target && <Li><b>{b.left < 0 ? 'Target passed' : 'Expected by'} {fd(b.target)}</b> <Muted>{b.left >= 0 ? `(${b.left} days)` : ''}</Muted></Li>}
          {!b.inFlightTickets.length && !b.inProgressRows.length && <Li><Muted>Nothing in progress.</Muted></Li>}
        </Col>

        <Col title="PENDING" color="#6B7280" count={c.todo + b.waiting.length}>
          <Li>{c.todo} not started{b.people.todo.length ? <><br /><Muted>{b.people.todo.slice(0, 4).join(', ')}</Muted></> : null}</Li>
          {b.waiting.length > 0 && <Li>{b.waiting.length} waiting on someone else <Muted>(Jira “Need Clarification”)</Muted></Li>}
          {b.fus.length > 0 && <Li>{b.fus.length} follow-up{b.fus.length > 1 ? 's' : ''} for the next standup</Li>}
        </Col>

        <Col title="BLOCKERS" color="#B91C1C" count={b.blockers.length + c.blocked + b.blockedRows.length}>
          {b.blockers.length + c.blocked + b.blockedRows.length === 0 && <Li><Muted>No open blockers.</Muted></Li>}
          {showMore(b.blockers, 5, (f) => <Li key={f.id}>{f.text} <Muted>({fd(f.date)})</Muted></Li>)}
          {showMore(b.blockedRows, 3, (t) => <Li key={t.item}>{t.item} <Muted>· tracker, {t.assignee || 'Unassigned'}</Muted></Li>)}
          {c.blocked > 0 && <Li>{c.blocked} Jira ticket{c.blocked > 1 ? 's' : ''} blocked / need clarification</Li>}
        </Col>
      </div>

      {(b.missing.length > 0 || b.untracked.length > 0) && (
        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #F0F1FA' }}>
          <div style={{ fontSize: 11, letterSpacing: 0.8, fontWeight: 800, color: '#7C3AED' }}>MISSING TICKETS <span style={{ color: '#1E1E2D' }}>{b.missing.length + b.untracked.length}</span></div>
          {b.untracked.map((x) => (
            <div key={x.platform} style={{ padding: '5px 0', fontSize: 12.5, lineHeight: 1.45 }}>
              <b>{x.platform}</b> · {x.count} Jira ticket{x.count > 1 ? 's' : ''} not in the dashboard workbook ({Object.entries(x.byStatus).map(([s, n]) => `${n} ${s}`).join(', ')})
              <div><Muted>e.g. {x.keys.join(', ')} · from the last Jira comparison</Muted></div>
            </div>
          ))}
          {b.missing.map((m) => (
            <div key={m.id} style={{ padding: '5px 0', fontSize: 12.5, lineHeight: 1.45 }}>
              <b>{m.platform}</b> · {m.what}
              <div><Muted>Owner: {m.owner} · raised {fd(m.since)}{m.unconfirmed ? ' · unconfirmed' : ''} · {m.source}</Muted></div>
            </div>
          ))}
        </div>
      )}

      {b.concerns.length > 0 && (
        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #F0F1FA' }}>
          <div style={{ fontSize: 11, letterSpacing: 0.8, fontWeight: 800, color: '#B45309' }}>CONCERNS</div>
          {b.concerns.slice(0, 8).map((x, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, padding: '4px 0', fontSize: 12.5, lineHeight: 1.45 }}>
              <span style={{ flex: '0 0 44px', fontWeight: 800, color: LEVEL[x.level][0] }}>{LEVEL[x.level][1]}</span>
              <span>{x.text}</span>
            </div>
          ))}
          {onNavigate && (b.openQs.length > 0 || b.fus.length > 0) && (
            <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('questions'); }} style={{ fontSize: 12.5, fontWeight: 700, display: 'inline-block', marginTop: 6 }}>Open questions and follow-ups →</a>
          )}
        </div>
      )}
    </section>
  );
}
