import React, { useMemo, useState } from 'react';
import data from '../data/questions.json';
import fu from '../data/followups.json';
import standupData from '../data/standups.json';
import { fmtDate } from '../lib/derive.js';
import { Pill } from './TrackerPage.jsx';
import { useStore, workspaceStore, useLive, toggleAction } from '../lib/store.js';

/* Questions raised in Slack / meetings (we answer) and unknowns we should ask. Drafts are written for Slack
   (mrkdwn). Nothing is ever sent from here: "Copy for Slack" only copies text. Refreshed by /refresh. */
const CONF = {
  answer: { label: 'We have the answer', style: { color: 'var(--green)', bg: 'var(--tint-green)' } },
  partial: { label: 'Partly answered', style: { color: 'var(--amber)', bg: 'var(--tint-amber)' } },
  unknown: { label: 'We do not know', style: { color: 'var(--red)', bg: 'var(--tint-red)' } },
};
const card = { padding: '16px 20px', marginBottom: 14 };
const btn = { border: '1px solid var(--line)', borderRadius: 9, padding: '6px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: 'var(--surface)', fontFamily: 'inherit' };
const PLAT = { Web: 'Website', iOS: 'iOS app', Android: 'Android app', Apps: 'iOS + Android apps', All: 'All platforms / general' };
const PLAT_ORDER = ['Web', 'iOS', 'Android', 'Apps', 'All'];
const PLAT_COLOR = { Web: 'var(--primary)', iOS: 'var(--ink)', Android: 'var(--green)', Apps: 'var(--purple)', All: 'var(--muted)' };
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
    <button style={{ ...btn, ...(primary ? { background: 'var(--primary)', color: '#fff', border: '1px solid var(--primary)' } : {}) }}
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
        {q.platform && <Pill label={PLAT[q.platform].replace(' / general', '')} style={{ color: PLAT_COLOR[q.platform], bg: 'var(--tint-gray)' }} />}
        {q.project && <Pill label={q.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} />}
        {warn && <Pill label="Fill in [EDIT] before sending" style={{ color: 'var(--amber)', bg: 'var(--tint-amber)' }} />}
        {replied && <Pill label={`Replied ${fmtDate(replied)}`} style={{ color: 'var(--green)', bg: 'var(--tint-green)' }} />}
        <span style={{ fontSize: 11.5, color: 'var(--muted-2)', marginLeft: 'auto' }}>{q.askedBy ? `Raised by ${q.askedBy} · ` : ''}{q.askedIn} · {fmtDate(q.askedOn)}</span>
      </div>
      {q.resolved && <div style={{ fontSize: 12.5, color: 'var(--green)', background: 'var(--tint-green)', borderRadius: 8, padding: '6px 10px', marginBottom: 6 }}>Answered {fmtDate(q.resolved.date)}{q.resolved.by ? ` by ${q.resolved.by}` : ''}: {q.resolved.answer}</div>}
      <div style={{ fontWeight: 800, fontSize: 14.5, marginBottom: 4 }}>{q.question}</div>
      <div style={{ fontSize: 13, color: 'var(--ink-2)', marginBottom: 6 }}>{q.answerSummary}</div>
      {q.sentNote && <div style={{ fontSize: 12, color: 'var(--amber)', background: 'var(--tint-amber)', borderRadius: 8, padding: '6px 10px', marginBottom: 6 }}>{q.sentNote}</div>}
      {q.tickets?.length > 0 && <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Tickets: {q.tickets.join(', ')}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <CopyBtn text={q.draft} primary />
        <button style={btn} onClick={() => setOpen(!open)}>{open ? 'Hide draft' : 'Show draft'}</button>
        <button style={btn} onClick={mark}>{replied ? 'Undo replied' : q.kind === 'ask' ? 'Mark asked' : 'Mark replied'}</button>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>To: {q.to.join(', ')}{q.cc?.length > 0 && ` · cc: ${q.cc.join(', ')}`}</span>
      </div>
      {open && (
        <>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, background: 'var(--surface-3)', border: '1px solid var(--line-2)', borderRadius: 10, padding: '12px 14px', margin: '12px 0 8px' }}>{q.draft}</pre>
          <div style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>Based on: {q.basis.join(' · ')}</div>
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
      <div className="card" style={{ ...card, background: 'var(--surface-3)' }}>
        <div style={{ fontWeight: 800, marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 10 }}>Open problems as of {fmtDate(fu.updated)}, with who to ask. Paste into Slack or read out at the standup. Tick an item once it has been discussed; ticks stay in this browser.</div>
        <CopyBtn text={fuText(list, title)} label={`Copy all ${list.length} for Slack`} primary />
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        {[['', 'All'], ['Web', 'Website'], ['iOS', 'iOS'], ['Android', 'Android']].map(([k, l]) => (
          <button key={k} onClick={() => setPlat(k)} style={{ ...btn, borderRadius: 999, background: plat === k ? 'var(--primary)' : '#fff', color: plat === k ? '#fff' : 'var(--ink)', border: `1px solid ${plat === k ? 'var(--primary)' : 'var(--line)'}` }}>{l}</button>
        ))}
        <label style={{ fontSize: 12.5, marginLeft: 8 }}><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> Hide discussed</label>
      </div>
      {PLAT_ORDER.map((k) => {
        const l = list.filter((f) => f.platform === k);
        if (!l.length) return null;
        return (
          <section key={k} style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0 8px' }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}><span style={{ color: PLAT_COLOR[k] }}>●</span> {PLAT[k].replace(' / general', '')} <span style={{ color: 'var(--muted-2)', fontWeight: 600 }}>({l.length})</span></div>
              <CopyBtn text={fuText(l, title)} label={`Copy ${l.length}`} />
            </div>
            {l.map((f) => (
              <div key={f.id} className="card" style={{ ...card, padding: '12px 16px', marginBottom: 8, opacity: done[key(f)] ? 0.55 : 1, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <input type="checkbox" checked={!!done[key(f)]} onChange={() => toggle(f)} style={{ marginTop: 4 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5 }}><b>{f.project}:</b> {f.problem}{f.tickets?.length > 0 && <span style={{ color: 'var(--muted)' }}> ({f.tickets.join(', ')})</span>}</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}><span style={{ color: 'var(--primary)', fontWeight: 700 }}>{f.owners.map((o) => '@' + o).join(' ')}</span>: {f.ask}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 3 }}>{f.raisedBy ? `Raised by ${f.raisedBy} · ` : ''}Open since {fmtDate(f.since)}</div>
                </div>
                <CopyBtn text={fuLine(f)} label="Copy" />
              </div>
            ))}
          </section>
        );
      })}
      {list.length === 0 && <div className="card" style={{ ...card, color: 'var(--muted)' }}>Nothing to follow up.</div>}
    </div>
  );
}


/* Action items from the daily standups (moved here from Tracker > Standups). Ticks are kept in this browser. */
function Actions() {
  const { edits } = useLive();
  const today = new Date().toISOString().slice(0, 10);
  const [owner, setOwner] = useState('All');
  const [project, setProject] = useState('All');
  const [showDone, setShowDone] = useState(false);
  const all = (standupData.standups || []).flatMap((st) => (st.actions || []).map((a) => ({ ...a, date: st.date, from: st.title, status: edits.actions[st.date + a.id] || a.status })));
  const open = all.filter((a) => a.status !== 'Done');
  const split = (a) => a.owner.split(/[,/]/).map((x) => x.trim());
  const owners = [...new Set(open.flatMap(split))].sort();
  const projects = [...new Set(open.map((a) => a.project).filter(Boolean))].sort();
  const shown = (showDone ? all : open)
    .filter((a) => (owner === 'All' || split(a).includes(owner)) && (project === 'All' || a.project === project))
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.date.localeCompare(a.date));
  const overdue = open.filter((a) => a.due && a.due < today).length;
  const sel = { border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, background: 'var(--surface)', fontFamily: 'inherit' };
  return (
    <section className="card" style={{ padding: 0 }}>
      <div style={{ padding: '16px 22px 4px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Action items</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>{open.length} open, {overdue} overdue. Raised in the standup shown in the last column; earliest due first.</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={() => setShowDone(!showDone)} style={{ ...btn, borderRadius: 999, background: showDone ? 'var(--primary)' : '#fff', color: showDone ? '#fff' : 'var(--ink)' }}>{showDone ? 'Showing done' : `Done (${all.length - open.length})`}</button>
          <select value={project} onChange={(e) => setProject(e.target.value)} style={sel}><option value="All">All projects</option>{projects.map((o) => <option key={o}>{o}</option>)}</select>
          <select value={owner} onChange={(e) => setOwner(e.target.value)} style={sel}><option value="All">All owners</option>{owners.map((o) => <option key={o}>{o}</option>)}</select>
        </div>
      </div>
      <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
        <table className="data-table" style={{ minWidth: 820 }}>
          <thead><tr><th style={{ width: 34 }}>Done</th><th>Owner</th><th>Action</th><th>Project</th><th>Due</th><th>Raised in</th></tr></thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.date + a.id} style={{ verticalAlign: 'top' }}>
                <td className="first"><input type="checkbox" checked={a.status === 'Done'} onChange={() => toggleAction(a)} /></td>
                <td style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{a.owner}</td>
                <td style={a.status === 'Done' ? { textDecoration: 'line-through', color: 'var(--muted-2)' } : undefined}>{a.text}</td>
                <td><Pill label={a.project} style={{ color: 'var(--primary)', bg: 'var(--tint-blue)' }} /></td>
                <td style={a.due && a.due < today ? { color: 'var(--red)', fontWeight: 700 } : undefined}>{a.due ? fmtDate(a.due) : <span style={{ color: 'var(--muted-2)' }}>no date</span>}</td>
                <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{a.from} · {fmtDate(a.date)}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={6} className="na">No open actions.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* One list of everything still open: answers we owe, questions we must ask, standup follow-ups and action items, oldest first. */
function AllOpen({ done, goto }) {
  const { edits } = useLive();
  const today = new Date().toISOString().slice(0, 10);
  const [type, setType] = useState('All');
  const age = (d) => Math.max(0, Math.round((new Date(today) - new Date(d)) / 864e5));
  const rows = [
    ...data.items.filter((q) => !q.resolved && !done[q.id]).map((q) => ({ id: 'q' + q.id, type: q.kind === 'asked' ? 'Answer owed' : 'To ask', title: q.question, who: (q.to || []).join(', '), by: q.askedBy, since: q.askedOn, project: q.project, tab: q.kind })),
    ...fu.items.filter((f) => !done['fu:' + f.id]).map((f) => ({ id: 'f' + f.id, type: 'Follow-up', title: f.problem, who: (f.owners || []).join(', '), by: f.raisedBy, since: f.since, project: f.project, tab: 'followups' })),
    ...(standupData.standups || []).flatMap((st) => (st.actions || []).map((a) => ({ id: 'a' + st.date + a.id, type: 'Action', title: a.text, who: a.owner, by: `${st.title}`, since: st.date, due: a.due, project: a.project, tab: 'actions', status: edits.actions[st.date + a.id] || a.status }))).filter((a) => a.status !== 'Done'),
  ].sort((a, b) => (a.since || '').localeCompare(b.since || ''));
  const TYPES = ['All', 'Answer owed', 'To ask', 'Follow-up', 'Action'];
  const COLORS = { 'Answer owed': ['var(--red)', 'var(--tint-red)'], 'To ask': ['var(--amber)', 'var(--tint-amber)'], 'Follow-up': ['var(--primary)', 'var(--tint-blue)'], Action: ['var(--purple)', 'var(--tint-purple)'] };
  const list = rows.filter((r) => type === 'All' || r.type === type);
  const [limit, setLimit] = useState(15);
  return (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {TYPES.map((t) => <button key={t} onClick={() => { setType(t); setLimit(15); }} style={{ ...btn, borderRadius: 999, background: type === t ? '#2A2AEA' : 'var(--surface)', color: type === t ? '#fff' : 'var(--ink)', border: `1px solid ${type === t ? 'var(--primary)' : 'var(--line)'}` }}>{t} ({t === 'All' ? rows.length : rows.filter((r) => r.type === t).length})</button>)}
      </div>
      <section className="card" style={{ padding: '6px 20px' }}>
        {list.slice(0, limit).map((r) => {
          const [fg, bg] = COLORS[r.type];
          return (
            <div key={r.id} style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '12px 0', borderTop: '1px solid var(--line-soft)' }}>
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 0.5, color: fg, background: bg, borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap', marginTop: 2 }}>{r.type.toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.4 }}>{r.title}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                  {r.project && <b style={{ color: 'var(--ink-2)' }}>{r.project} · </b>}{r.who ? `Owner: ${r.who}` : 'No owner'}{r.by ? ` · Raised by ${r.by}` : ''}{r.due ? ` · due ${fmtDate(r.due)}` : ''}
                </div>
              </div>
              <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <div style={{ fontSize: 12.5, fontWeight: 800, color: age(r.since) > 7 ? 'var(--red)' : 'var(--ink-2)' }}>{age(r.since)}d open</div>
                <button onClick={() => goto(r.tab)} style={{ ...btn, padding: '3px 9px', fontSize: 11.5, marginTop: 4 }}>Open</button>
              </div>
            </div>
          );
        })}
        {list.length === 0 && <div className="na" style={{ padding: 14 }}>Nothing open here.</div>}
      </section>
      {list.length > limit && <button onClick={() => setLimit(limit + 20)} style={{ ...btn, marginTop: 10 }}>Show {Math.min(20, list.length - limit)} more</button>}
    </div>
  );
}

export default function QuestionsPage() {
  const ws = useStore(workspaceStore);
  const { edits } = useLive();
  const done = ws.qdone || {};
  const [tab, setTab] = useState(new URLSearchParams(window.location.search).get('tab') || 'all');
  const [project, setProject] = useState('');
  const [byPerson, setByPerson] = useState(false);
  const [plat, setPlat] = useState('');
  const [hideDone, setHideDone] = useState(true);

  const all = data.items;
  const projects = useMemo(() => [...new Set(all.map((q) => q.project).filter(Boolean))].sort(), [all]);
  const open = (q) => !q.resolved;
  const list = all.filter((q) => (tab === 'resolved' ? !open(q) : open(q) && q.kind === tab) && (!project || q.project === project) && inPlat(q, plat) && !(hideDone && tab !== 'resolved' && done[q.id]));
  const nActions = (standupData.standups || []).flatMap((st) => (st.actions || []).map((a) => (edits.actions[st.date + a.id] || a.status))).filter((x) => x !== 'Done').length;
  const count = (k) => (k === 'all' ? all.filter((q) => open(q) && !done[q.id]).length + fu.items.filter((f) => !done['fu:' + f.id]).length + nActions : k === 'actions' ? nActions : k === 'followups' ? fu.items.filter((f) => !done['fu:' + f.id]).length : k === 'resolved' ? all.filter((q) => !open(q)).length : all.filter((q) => open(q) && q.kind === k && !done[q.id]).length);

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
    <button onClick={() => setTab(k)} style={{ ...btn, border: 'none', borderBottom: `3px solid ${tab === k ? 'var(--primary)' : 'transparent'}`, borderRadius: 0, color: tab === k ? 'var(--primary)' : 'var(--muted)', fontSize: 14, padding: '8px 14px' }}>
      {label} <span style={{ color: 'var(--muted-2)' }}>({count(k)})</span>
    </button>
  );

  return (
    <div>
      <header style={{ marginBottom: 18 }}>
        <div className="page-eyebrow">INBOX</div>
        <h1 className="page-title">Everything waiting on someone</h1>
        <div className="page-sub">Updated {fmtDate(data.updated)}. Drafts are Slack-formatted. This page only copies text; it never posts anything. "Replied" marks are kept in this browser.</div>
      </header>
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--line-2)', marginBottom: 14 }}>
        {tabBtn('all', 'Everything open')}{tabBtn('asked', 'Needs our answer')}{tabBtn('ask', 'We need to ask')}{tabBtn('resolved', 'Answered')}{tabBtn('followups', 'Standup follow-ups')}{tabBtn('actions', 'Action items')}
      </div>
      {tab === 'all' ? <AllOpen done={done} goto={setTab} /> : tab === 'actions' ? <Actions /> : tab === 'followups' ? <FollowUps done={done} /> : (<>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        {[['', 'All'], ['Web', 'Website'], ['iOS', 'iOS'], ['Android', 'Android']].map(([k, l]) => {
          const n = all.filter((q) => (tab === 'resolved' ? q.resolved : !q.resolved && q.kind === tab && !done[q.id]) && inPlat(q, k)).length;
          return <button key={k} onClick={() => setPlat(k)} style={{ ...btn, borderRadius: 999, background: plat === k ? 'var(--primary)' : '#fff', color: plat === k ? '#fff' : 'var(--ink)', border: `1px solid ${plat === k ? 'var(--primary)' : 'var(--line)'}` }}>{l} <span style={{ opacity: 0.7 }}>{n}</span></button>;
        })}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <select style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, background: 'var(--surface)' }} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">All projects</option>{projects.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={byPerson} onChange={(e) => setByPerson(e.target.checked)} /> Group by person (instead of platform)</label>
        <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide replied</label>
        {list.length > 0 && <span style={{ marginLeft: 'auto' }}><CopyBtn text={allText(list)} label={`Copy all ${list.length}`} /></span>}
      </div>
      {list.length === 0 && <div className="card" style={{ ...card, color: 'var(--muted)' }}>Nothing here.</div>}
      {groups.map(([person, qs]) => (
        <div key={person || 'all'}>
          {person && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0 8px' }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{person} <span style={{ color: 'var(--muted-2)', fontWeight: 600 }}>({qs.length})</span></div>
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
