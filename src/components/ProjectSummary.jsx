import React, { useState } from 'react';
import { useLive, isoToday } from '../lib/store.js';
import { CODE_CLIENT } from './DeliveryStrip.jsx';
import { projectBrief } from '../lib/brief.js';
import { fmtDate } from '../lib/derive.js';

const HEALTH = {
  red: { fg: 'var(--red)', bg: 'var(--tint-red)', label: 'Needs attention' },
  amber: { fg: 'var(--amber)', bg: 'var(--tint-amber)', label: 'Watch' },
  green: { fg: 'var(--green)', bg: 'var(--tint-green)', label: 'On course' },
};
const LEVEL = { high: ['var(--red)', 'Risk'], med: ['var(--amber)', 'Watch'], low: ['var(--muted)', 'Note'] };
const fd = (iso) => (iso ? fmtDate(iso) : '');

const Li = ({ children }) => <div style={{ padding: '3px 0' }}>{children}</div>;
const Muted = ({ children }) => <span style={{ color: 'var(--muted-2)' }}>{children}</span>;

/** "Where is this project right now": completion, done, in progress with dates, pending, blockers, concerns. */
export default function ProjectSummary({ project: p, onNavigate, children }) {
  const [open, setOpen] = useState(null);
  const { items } = useLive();
  const b = projectBrief(p, { today: isoToday(), trackerItems: items, client: CODE_CLIENT[p.code] });
  const h = HEALTH[b.health];
  const c = b.counts;
  const hasData = b.live > 0 || b.standupNotes.length || b.blockers.length || b.inProgressRows.length;
  if (!hasData && !b.concerns.length) return children ? <section className="card" style={{ padding: '18px 22px', marginBottom: 14 }}>{children}</section> : null;

  const showMore = (list, n, render) => list.slice(0, n).map(render);
  const sections = [
    { key: 'done', title: 'DONE', color: 'var(--green)', count: b.finished, node: (<>
          {b.finished ? <Li>{c.done} Done{c.prod ? `, ${c.prod} Ready for Prod` : ''}{c.rejected ? <Muted> · {c.rejected} rejected</Muted> : null}</Li> : <Li><Muted>No tickets finished yet.</Muted></Li>}
          {b.standupNotes.slice(0, 2).map((s) => (s.summary || []).slice(0, 2).map((t, i) => <Li key={s.platform + i}>{t} <Muted>({s.platform}, {fd(s.date)})</Muted></Li>))}
        </>) },
    { key: 'inprogress', title: 'IN PROGRESS', color: 'var(--primary)', count: b.inFlightTickets.length + b.inProgressRows.length, node: (<>
          {b.inFlightTickets.length > 0 && (
            <Li>{c.dev} in dev · {c.review} in code review · {c.qa} in QA{b.people.dev.length ? <><br /><Muted>{b.people.dev.slice(0, 5).join(', ')}</Muted></> : null}</Li>
          )}
          {showMore(b.inProgressRows, 5, (t) => (
            <Li key={t.item}>{t.item} <Muted>· {t.assignee || 'Unassigned'}{t.endDate ? ` · due ${fd(t.endDate)}` : ' · no date'}</Muted></Li>
          ))}
          {b.target && <Li><b>{b.left < 0 ? 'Target passed' : 'Expected by'} {fd(b.target)}</b> <Muted>{b.left >= 0 ? `(${b.left} days)` : ''}</Muted></Li>}
          {!b.inFlightTickets.length && !b.inProgressRows.length && <Li><Muted>Nothing in progress.</Muted></Li>}
        </>) },
    { key: 'pending', title: 'PENDING', color: 'var(--muted)', count: c.todo + b.waiting.length, node: (<>
          <Li>{c.todo} not started{b.people.todo.length ? <><br /><Muted>{b.people.todo.slice(0, 4).join(', ')}</Muted></> : null}</Li>
          {b.waiting.length > 0 && <Li>{b.waiting.length} waiting on someone else <Muted>(Jira “Need Clarification”)</Muted></Li>}
          {b.fus.length > 0 && <Li>{b.fus.length} follow-up{b.fus.length > 1 ? 's' : ''} for the next standup</Li>}
        </>) },
    { key: 'blockers', title: 'BLOCKERS', color: 'var(--red)', count: b.blockers.length + c.blocked + b.blockedRows.length, node: (<>
          {b.blockers.length + c.blocked + b.blockedRows.length === 0 && <Li><Muted>No open blockers.</Muted></Li>}
          {showMore(b.blockers, 5, (f) => <Li key={f.id}>{f.text} <Muted>({fd(f.date)})</Muted></Li>)}
          {showMore(b.blockedRows, 3, (t) => <Li key={t.item}>{t.item} <Muted>· tracker, {t.assignee || 'Unassigned'}</Muted></Li>)}
          {c.blocked > 0 && <Li>{c.blocked} Jira ticket{c.blocked > 1 ? 's' : ''} blocked / need clarification</Li>}
        </>) },
    ...(b.missing.length + b.untracked.length > 0 ? [{ key: 'missing', title: 'MISSING TICKETS', color: 'var(--purple)', count: b.missing.length + b.untracked.length, node: (<>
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
</>) }] : []),
    ...(b.concerns.length > 0 ? [{ key: 'concerns', title: 'CONCERNS', color: 'var(--amber)', count: b.concerns.length, node: (<>
          {b.concerns.slice(0, 8).map((x, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, padding: '4px 0', fontSize: 12.5, lineHeight: 1.45 }}>
              <span style={{ flex: '0 0 44px', fontWeight: 800, color: LEVEL[x.level][0] }}>{LEVEL[x.level][1]}</span>
              <span>{x.text}{x.by ? <> <Muted>· raised by {x.by}</Muted></> : null}</span>
            </div>
          ))}
          {onNavigate && (b.openQs.length > 0 || b.fus.length > 0) && (
            <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('questions'); }} style={{ fontSize: 12.5, fontWeight: 700, display: 'inline-block', marginTop: 6 }}>Open questions and follow-ups →</a>
          )}
</>) }] : []),
  ];

  return (
    <section className="card" style={{ padding: '18px 22px', marginBottom: 14, borderLeft: `5px solid ${h.fg}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Project status summary</div>
        <span className="badge" style={{ background: h.bg, color: h.fg }}>{h.label}</span>
        <span style={{ fontSize: 11.5, color: 'var(--muted-2)', fontWeight: 600 }}>built from Jira, standups, Slack and the tracker as of the last refresh</span>
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.55, fontWeight: 600 }}>{b.headline}</p>

      {children}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginTop: 14 }}>
        {sections.map((x) => {
          const on = open === x.key;
          return (
            <button key={x.key} type="button" onClick={() => setOpen(on ? null : x.key)} aria-expanded={on} style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', border: `1.5px solid ${on ? x.color : 'var(--line)'}`, background: on ? '#fff' : 'var(--surface-3)', borderRadius: 10, padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: x.color, flex: '0 0 8px' }} />
              <span style={{ fontSize: 11, letterSpacing: 0.8, fontWeight: 800, color: x.color, flex: 1 }}>{x.title}</span>
              <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>{x.count}</span>
              <span style={{ fontSize: 10, color: 'var(--muted-2)' }}>{on ? '▲' : '▼'}</span>
            </button>
          );
        })}
      </div>
      {sections.filter((x) => x.key === open).map((x) => (
        <div key={x.key} style={{ marginTop: 12, padding: '12px 16px', borderRadius: 10, background: 'var(--surface-3)', borderLeft: `4px solid ${x.color}`, fontSize: 12.5, lineHeight: 1.5, color: 'var(--ink-2)' }}>
          {x.node}
        </div>
      ))}
    </section>
  );
}
