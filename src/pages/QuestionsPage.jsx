import React, { useMemo, useState } from 'react';
import data from '../data/questions.json';
import fu from '../data/followups.json';
import { fmtDate } from '../lib/derive.js';
import { Pill } from './TrackerPage.jsx';
import { useStore, workspaceStore } from '../lib/store.js';

/* Questions raised in Slack / meetings (we answer) and unknowns we should ask. Drafts are written for Slack
   (mrkdwn). Nothing is ever sent from here: "Copy for Slack" only copies text. Refreshed by /refresh. */
const CONF = {
  answer: { label: 'We have the answer', style: { color: '#15803D', bg: '#DCFCE7' } },
  partial: { label: 'Partly answered', style: { color: '#B45309', bg: '#FEF3C7' } },
  unknown: { label: 'We do not know', style: { color: '#B91C1C', bg: '#FEE2E2' } },
};
const card = { padding: '16px 20px', marginBottom: 14 };
const btn = { border: '1px solid #E0E0EC', borderRadius: 9, padding: '6px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: '#fff', fontFamily: 'inherit' };
const PLAT = { Web: 'Website', iOS: 'iOS app', Android: 'Android app', Apps: 'iOS + Android apps', All: 'All platforms / general' };
const PLAT_ORDER = ['Web', 'iOS', 'Android', 'Apps', 'All'];
const PLAT_COLOR = { Web: '#2A2AEA', iOS: '#111827', Android: '#15803D', Apps: '#7C3AED', All: '#6B7280' };
const inPlat = (q, f) => !f || q.platform === f || (q.platform === 'Apps' && (f === 'iOS' || f === 'Android'));
const hasPlaceholder = (t) => /\[EDIT:[^\]]*\]|\[[^\]]*\]/.test(t) && /\[EDIT/.test(t);

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}

function CopyBtn({ text, label = 'Copy for Slack', primary }) {
  const [done, setDone] = useState(false);
  return (
    <button style={{ ...btn, ...(primary ? { background: '#2A2AEA', color: '#fff', border: '1px solid #2A2AEA' } : {}) }}
      onClick={async () => { if (await copy(text)) { setDone(true); setTimeout(() => setDone(false), 1600); } }}>
      {done ? 'Copied ✓' : label}
    </button>
  );
}

function Item({ q, replied }) {
  const [open, setOpen] = useState(q.confidence !== 'answer' || q.kind === 'ask');
  const warn = hasPlaceholder(q.draft);
  const mark = () => workspaceStore.set((w) => ({ ...w, qdone: { ...(w.qdone || {}), [q.id]: replied ? undefined : new Date().toISOString().slice(0, 10) } }));
  return (
    <section className="card" style={{ ...card, opacity: replied ? 0.6 : 1 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
        <Pill label={CONF[q.confidence].label} style={CONF[q.confidence].style} />
        {q.platform && <Pill label={PLAT[q.platform].replace(' / general', '')} style={{ color: PLAT_COLOR[q.platform], bg: '#F3F4F6' }} />}
        {q.project && <Pill label={q.project} style={{ color: '#2A2AEA', bg: '#EFEFFF' }} />}
        {warn && <Pill label="Fill in [EDIT] before sending" style={{ color: '#B45309', bg: '#FEF3C7' }} />}
        {replied && <Pill label={`Replied ${fmtDate(replied)}`} style={{ color: '#15803D', bg: '#DCFCE7' }} />}
        <span style={{ fontSize: 11.5, color: '#9CA3AF', marginLeft: 'auto' }}>{q.askedBy ? `${q.askedBy} · ` : ''}{q.askedIn} · {fmtDate(q.askedOn)}</span>
      </div>
      {q.resolved && <div style={{ fontSize: 12.5, color: '#15803D', background: '#DCFCE7', borderRadius: 8, padding: '6px 10px', marginBottom: 6 }}>Answered {fmtDate(q.resolved.date)}{q.resolved.by ? ` by ${q.resolved.by}` : ''}: {q.resolved.answer}</div>}
      <div style={{ fontWeight: 800, fontSize: 14.5, marginBottom: 4 }}>{q.question}</div>
      <div style={{ fontSize: 13, color: '#374151', marginBottom: 6 }}>{q.answerSummary}</div>
      {q.sentNote && <div style={{ fontSize: 12, color: '#B45309', background: '#FEF3C7', borderRadius: 8, padding: '6px 10px', marginBottom: 6 }}>{q.sentNote}</div>}
      {q.tickets?.length > 0 && <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>Tickets: {q.tickets.join(', ')}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <CopyBtn text={q.draft} primary />
        <button style={btn} onClick={() => setOpen(!open)}>{open ? 'Hide draft' : 'Show draft'}</button>
        <button style={btn} onClick={mark}>{replied ? 'Undo replied' : q.kind === 'ask' ? 'Mark asked' : 'Mark replied'}</button>
        <span style={{ fontSize: 12, color: '#6B7280' }}>To: {q.to.join(', ')}{q.cc?.length > 0 && ` · cc: ${q.cc.join(', ')}`}</span>
      </div>
      {open && (
        <>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, background: '#F7F7FB', border: '1px solid #ECECF4', borderRadius: 10, padding: '12px 14px', margin: '12px 0 8px' }}>{q.draft}</pre>
          <div style={{ fontSize: 11.5, color: '#9CA3AF' }}>Based on: {q.basis.join(' · ')}</div>
        </>
      )}
    </section>
  );
}

function nextStandup() {
  const d = new Date(); do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}
const fuLine = (f) => `• *${f.project}:* ${f.problem}${f.tickets?.length ? ` (${f.tickets.join(', ')})` : ''}\n   ↳ ${f.owners.map((o) => '@' + o).join(' ')}: ${f.ask}`;
const fuText = (list, title) => {
  const parts = PLAT_ORDER.map((k) => [k, list.filter((f) => f.platform === k)]).filter(([, l]) => l.length);
  return `*${title}*\n` + parts.map(([k, l]) => `\n*${PLAT[k].replace(' / general', '')}*\n${l.map(fuLine).join('\n')}`).join('\n');
};

function FollowUps({ done }) {
  const [plat, setPlat] = useState('');
  const [hide, setHide] = useState(true);
  const key = (f) => 'fu:' + f.id;
  const list = fu.items.filter((f) => inPlat(f, plat) && !(hide && done[key(f)]));
  const title = `Follow-ups for ${nextStandup()} standup`;
  const toggle = (f) => workspaceStore.set((w) => ({ ...w, qdone: { ...(w.qdone || {}), [key(f)]: done[key(f)] ? undefined : new Date().toISOString().slice(0, 10) } }));
  return (
    <div>
      <div className="card" style={{ ...card, background: '#F7F7FB' }}>
        <div style={{ fontWeight: 800, marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 12.5, color: '#6B7280', marginBottom: 10 }}>Open problems as of {fmtDate(fu.updated)}, with who to ask. Paste into Slack or read out at the standup. Tick an item once it has been discussed; ticks stay in this browser.</div>
        <CopyBtn text={fuText(list, title)} label={`Copy all ${list.length} for Slack`} primary />
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        {[['', 'All'], ['Web', 'Website'], ['iOS', 'iOS'], ['Android', 'Android']].map(([k, l]) => (
          <button key={k} onClick={() => setPlat(k)} style={{ ...btn, borderRadius: 999, background: plat === k ? '#2A2AEA' : '#fff', color: plat === k ? '#fff' : '#111827', border: `1px solid ${plat === k ? '#2A2AEA' : '#E0E0EC'}` }}>{l}</button>
        ))}
        <label style={{ fontSize: 12.5, marginLeft: 8 }}><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> Hide discussed</label>
      </div>
      {PLAT_ORDER.map((k) => {
        const l = list.filter((f) => f.platform === k);
        if (!l.length) return null;
        return (
          <section key={k} style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0 8px' }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}><span style={{ color: PLAT_COLOR[k] }}>●</span> {PLAT[k].replace(' / general', '')} <span style={{ color: '#9CA3AF', fontWeight: 600 }}>({l.length})</span></div>
              <CopyBtn text={fuText(l, title)} label={`Copy ${l.length}`} />
            </div>
            {l.map((f) => (
              <div key={f.id} className="card" style={{ ...card, padding: '12px 16px', marginBottom: 8, opacity: done[key(f)] ? 0.55 : 1, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <input type="checkbox" checked={!!done[key(f)]} onChange={() => toggle(f)} style={{ marginTop: 4 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5 }}><b>{f.project}:</b> {f.problem}{f.tickets?.length > 0 && <span style={{ color: '#6B7280' }}> ({f.tickets.join(', ')})</span>}</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}><span style={{ color: '#2A2AEA', fontWeight: 700 }}>{f.owners.map((o) => '@' + o).join(' ')}</span>: {f.ask}</div>
                  <div style={{ fontSize: 11.5, color: '#9CA3AF', marginTop: 3 }}>Open since {fmtDate(f.since)}</div>
                </div>
                <CopyBtn text={fuLine(f)} label="Copy" />
              </div>
            ))}
          </section>
        );
      })}
      {list.length === 0 && <div className="card" style={{ ...card, color: '#6B7280' }}>Nothing to follow up.</div>}
    </div>
  );
}

export default function QuestionsPage() {
  const ws = useStore(workspaceStore);
  const done = ws.qdone || {};
  const [tab, setTab] = useState(new URLSearchParams(window.location.search).get('tab') || 'asked');
  const [project, setProject] = useState('');
  const [byPerson, setByPerson] = useState(false);
  const [plat, setPlat] = useState('');
  const [hideDone, setHideDone] = useState(true);

  const all = data.items;
  const projects = useMemo(() => [...new Set(all.map((q) => q.project).filter(Boolean))].sort(), [all]);
  const open = (q) => !q.resolved;
  const list = all.filter((q) => (tab === 'resolved' ? !open(q) : open(q) && q.kind === tab) && (!project || q.project === project) && inPlat(q, plat) && !(hideDone && tab !== 'resolved' && done[q.id]));
  const count = (k) => (k === 'followups' ? fu.items.filter((f) => !done['fu:' + f.id]).length : k === 'resolved' ? all.filter((q) => !open(q)).length : all.filter((q) => open(q) && q.kind === k && !done[q.id]).length);

  const groups = useMemo(() => {
    if (!byPerson) {
      const g = PLAT_ORDER.map((k) => [PLAT[k], list.filter((q) => q.platform === k)]).filter(([, l]) => l.length);
      return g.length ? g : [['', list]];
    }
    const m = new Map();
    list.forEach((q) => q.to.forEach((p) => m.set(p, [...(m.get(p) || []), q])));
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [list, byPerson]);

  const allText = (qs) => qs.map((q) => q.draft).join('\n\n———\n\n');
  const tabBtn = (k, label) => (
    <button onClick={() => setTab(k)} style={{ ...btn, border: 'none', borderBottom: `3px solid ${tab === k ? '#2A2AEA' : 'transparent'}`, borderRadius: 0, color: tab === k ? '#2A2AEA' : '#6B7280', fontSize: 14, padding: '8px 14px' }}>
      {label} <span style={{ color: '#9CA3AF' }}>({count(k)})</span>
    </button>
  );

  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        <div className="page-eyebrow">QUESTIONS</div>
        <h1 className="page-title">Answers to send, questions to ask</h1>
        <div className="page-sub">Updated {fmtDate(data.updated)}. Drafts are Slack-formatted. This page only copies text; it never posts anything. "Replied" marks are kept in this browser.</div>
      </header>
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #ECECF4', marginBottom: 14 }}>
        {tabBtn('asked', 'Needs our answer')}{tabBtn('ask', 'We need to ask')}{tabBtn('resolved', 'Answered')}{tabBtn('followups', 'Standup follow-ups')}
      </div>
      {tab === 'followups' ? <FollowUps done={done} /> : (<>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        {[['', 'All'], ['Web', 'Website'], ['iOS', 'iOS'], ['Android', 'Android']].map(([k, l]) => {
          const n = all.filter((q) => (tab === 'resolved' ? q.resolved : !q.resolved && q.kind === tab && !done[q.id]) && inPlat(q, k)).length;
          return <button key={k} onClick={() => setPlat(k)} style={{ ...btn, borderRadius: 999, background: plat === k ? '#2A2AEA' : '#fff', color: plat === k ? '#fff' : '#111827', border: `1px solid ${plat === k ? '#2A2AEA' : '#E0E0EC'}` }}>{l} <span style={{ opacity: 0.7 }}>{n}</span></button>;
        })}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <select style={{ border: '1px solid #E0E0EC', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, background: '#fff' }} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">All projects</option>{projects.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={byPerson} onChange={(e) => setByPerson(e.target.checked)} /> Group by person (instead of platform)</label>
        <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide replied</label>
        {list.length > 0 && <span style={{ marginLeft: 'auto' }}><CopyBtn text={allText(list)} label={`Copy all ${list.length}`} /></span>}
      </div>
      {list.length === 0 && <div className="card" style={{ ...card, color: '#6B7280' }}>Nothing here.</div>}
      {groups.map(([person, qs]) => (
        <div key={person || 'all'}>
          {person && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0 8px' }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{person} <span style={{ color: '#9CA3AF', fontWeight: 600 }}>({qs.length})</span></div>
              <CopyBtn text={allText(qs)} label={byPerson ? `Copy all for ${person.split(' ')[0]}` : `Copy all ${qs.length}`} />
            </div>
          )}
          {qs.map((q) => <Item key={q.id + person} q={q} replied={done[q.id]} />)}
        </div>
      ))}
      </>)}
    </div>
  );
}
