import { WINDOW } from '../lib/trackerLive.js';
import React, { useEffect, useMemo, useState } from 'react';
import generated from '../data/generated.json';
import standupData from '../data/standups.json';
import { waitingTickets, missingTickets } from '../lib/intel.js';
import intel from '../data/intel.json';
import { SourcesStrip } from '../components/Updates.jsx';
import { fmtDate } from '../lib/derive.js';
import { Legend, BarSeg } from '../components/Shared.jsx';
import ResourceGantt from '../components/ResourceGantt.jsx';
import { editField, EMPTY_EDITS, FIELD_LABEL, resetEdits, taskKey, useLive } from '../lib/store.js';

// Tasks per wave / client (src/data/tracker.csv) and client-side blockers
// (src/data/blockers.csv). Schedule health and days overdue are worked out
// here from the dates, so they are always current.
export const STATUS = {
  Completed: { color: 'var(--green)', bg: 'var(--tint-green)', bar: '#34A853' },
  'In Progress': { color: 'var(--primary)', bg: 'var(--tint-blue)', bar: '#5B5BF0' },
  Open: { color: 'var(--muted)', bg: 'var(--tint-gray)', bar: 'var(--muted-2)' },
  Blocked: { color: 'var(--amber)', bg: 'var(--tint-amber)', bar: '#F59E0B' },
};
const STATUS_ORDER = ['Completed', 'In Progress', 'Open', 'Blocked'];
const HEALTH = {
  Overdue: { color: 'var(--red)', bg: 'var(--tint-red)' },
  'Due soon': { color: 'var(--amber)', bg: 'var(--tint-amber)' },
  'On track': { color: 'var(--green)', bg: 'var(--tint-green)' },
  Completed: { color: 'var(--green)', bg: 'var(--tint-green)' },
  Unscheduled: { color: 'var(--muted)', bg: 'var(--tint-gray)' },
};
const DAY = 86400000;
const toMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const today = new Date().toISOString().slice(0, 10);
const todayMs = toMs(today);
const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);

function health(t) {
  if (t.status === 'Completed') return 'Completed';
  if (!t.endDate) return 'Unscheduled';
  const d = daysBetween(today, t.endDate);
  return d < 0 ? 'Overdue' : d <= 3 ? 'Due soon' : 'On track';
}
const daysOverdue = (t) => (t.status !== 'Completed' && t.endDate && t.endDate < today ? daysBetween(t.endDate, today) : 0);

export function Pill({ label, style, title }) {
  if (!label) return <span style={{ color: 'var(--muted-3)' }}>–</span>;
  const s = style || { color: 'var(--muted)', bg: 'var(--tint-gray)' };
  return <span title={title} style={{ fontSize: 11, fontWeight: 800, color: s.color, background: s.bg, borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap' }}>{label}</span>;
}
const na = <span className="na">NA</span>;

/* ---------- Shared, editable state ----------
   One copy of the tracker lives in TrackerPage. Every tab reads it, and any
   edit (status, end date, assignee, comments, action done) is stored as an
   override on top of the CSV/JSON files, so all tabs, KPIs and the change log
   move together. Edits persist in this browser; "Reset edits" drops them. */
const inputStyle = { border: '1px solid var(--line)', borderRadius: 8, padding: '4px 6px', fontSize: 12, fontFamily: 'inherit', background: 'var(--surface)', maxWidth: '100%' };
const editedBg = 'var(--tint-amber)';
function StatusSelect({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} style={{ ...inputStyle, fontWeight: 700, color: STATUS[value]?.color }}>
      {STATUS_ORDER.map((s) => <option key={s}>{s}</option>)}
    </select>
  );
}
function TextEdit({ value, onChange, width = 120, placeholder }) {
  const [v, setV] = useState(value || '');
  useEffect(() => setV(value || ''), [value]);
  return <input value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value || '') && onChange(v)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} style={{ ...inputStyle, width }} />;
}

export function Kpi({ label, value, sub, dot }) {
  return (
    <div className="card">
      <div className="kpi-head"><span className="dot" style={{ background: dot }} /><span className="kpi-label">{label}</span></div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

/* ---------- Gantt / timeline ---------- */
// There is no start date in the sheet, so each bar is the time that matters:
//  - open / in progress / blocked: today -> end date (runway left)
//  - overdue: end date -> today, in red (how long it has slipped)
//  - completed: a green marker on the end date
function Gantt({ tasks }) {
  const dated = tasks.filter((t) => t.item && t.endDate);
  const undated = tasks.filter((t) => t.item && !t.endDate);
  const ends = dated.map((t) => toMs(t.endDate));
  const min = Math.min(todayMs, ...ends) - 2 * DAY;
  const max = Math.max(todayMs, ...ends) + 3 * DAY;
  const span = max - min || DAY;
  const pct = (ms) => ((ms - min) / span) * 100;
  const ticks = [];
  for (let ms = min - (((min / DAY) % 7) * DAY) + 7 * DAY; ms < max; ms += 7 * DAY) ticks.push(ms);
  if (!ticks.length) ticks.push(min);

  const clients = [];
  dated
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
    .forEach((t) => {
      let c = clients.find((x) => x.client === t.client);
      if (!c) clients.push((c = { client: t.client, wave: t.wave, rows: [] }));
      c.rows.push(t);
    });
  clients.sort((a, b) => a.rows[0].endDate.localeCompare(b.rows[0].endDate));
  const undatedBy = {};
  undated.forEach((t) => (undatedBy[t.client] ??= []).push(t));

  const LABEL = 330;
  const grid = (
    <>
      {ticks.map((ms) => <div key={ms} style={{ position: 'absolute', left: `${pct(ms)}%`, top: 0, bottom: 0, borderLeft: '1px solid var(--surface-2)' }} />)}
      <div style={{ position: 'absolute', left: `${pct(todayMs)}%`, top: 0, bottom: 0, borderLeft: '2px solid var(--primary)', opacity: 0.55 }} />
    </>
  );

  return (
    <div className="card" style={{ padding: 0, marginBottom: 18 }}>
      <div style={{ padding: '16px 22px 6px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Timeline</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3 }}>
            Bars run from today to the end date; red bars show how long an item has slipped past its end date · {dated.length} dated, {undated.length} unscheduled
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>
          {STATUS_ORDER.map((s) => <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: STATUS[s].bar }} />{s}</span>)}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--red)' }} />Overdue</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 2, height: 12, background: 'var(--primary)' }} />Today</span>
        </div>
      </div>
      <div style={{ overflowX: 'auto', padding: '4px 22px 18px' }}>
        <div style={{ minWidth: 980 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', height: 26 }}>
            <div style={{ width: LABEL, flex: `0 0 ${LABEL}px` }} />
            <div style={{ position: 'relative', flex: 1, height: 26 }}>
              {ticks.map((ms) => (
                <span key={ms} style={{ position: 'absolute', left: `${pct(ms)}%`, transform: 'translateX(-50%)', fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                  {fmtDate(new Date(ms).toISOString().slice(0, 10))}
                </span>
              ))}
              <span style={{ position: 'absolute', left: `${pct(todayMs)}%`, top: 12, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 800, color: '#fff', background: 'var(--primary)', borderRadius: 5, padding: '1px 6px' }}>Today</span>
            </div>
          </div>
          {clients.map((c) => {
            const done = c.rows.filter((r) => r.status === 'Completed').length;
            return (
              <div key={c.client} style={{ marginTop: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-secondary)', borderRadius: 8, padding: '5px 8px' }}>
                  <div style={{ width: LABEL - 8, flex: `0 0 ${LABEL - 8}px`, fontSize: 12.5, fontWeight: 800 }}>
                    {c.client} <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 11 }}>· {c.wave} · {done}/{c.rows.length} done</span>
                  </div>
                </div>
                {c.rows.map((t, i) => {
                  const over = daysOverdue(t);
                  const end = toMs(t.endDate);
                  const st = STATUS[t.status] || STATUS.Open;
                  const tip = `${t.client} — ${t.item}\n${t.status || 'No status'} · ${t.assignee || 'Unassigned'}\nEnd ${fmtDate(t.endDate)}${over ? ` · ${over}d overdue` : ''}${t.dependencyStatus ? `\n${t.dependencyStatus}` : ''}`;
                  const left = over ? pct(end) : pct(todayMs);
                  const width = Math.max(0.6, over ? pct(todayMs) - pct(end) : pct(end) - pct(todayMs));
                  return (
                    <div key={t.item + i} title={tip} style={{ display: 'flex', alignItems: 'center', height: 27, borderBottom: '1px solid var(--line-soft)' }}>
                      <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, paddingRight: 10, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ width: 7, height: 7, borderRadius: 4, background: st.bar, flex: '0 0 7px' }} />
                        <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.item}</span>
                        <span style={{ fontSize: 10.5, color: 'var(--muted-2)', whiteSpace: 'nowrap', marginLeft: 'auto' }}>{t.assignee || 'Unassigned'}</span>
                      </div>
                      <div style={{ position: 'relative', flex: 1, height: '100%' }}>
                        {grid}
                        {t.status === 'Completed' ? (
                          <span style={{ position: 'absolute', left: `${pct(end)}%`, top: 6, transform: 'translateX(-50%)', fontSize: 11, color: 'var(--green)', fontWeight: 800 }}>✔</span>
                        ) : (
                          <>
                            <div style={{ position: 'absolute', left: `${left}%`, width: `${width}%`, top: 7, height: 13, borderRadius: 4, background: over ? 'var(--red)' : st.bar, opacity: over ? 0.9 : 0.85 }} />
                            <span style={{ position: 'absolute', left: `${pct(end)}%`, top: 6, width: 9, height: 9, background: over ? '#7F1D1D' : st.color, transform: 'translateX(-50%) rotate(45deg)', marginTop: 2 }} />
                            {over > 0 && <span style={{ position: 'absolute', left: `${pct(todayMs) + 0.6}%`, top: 5, fontSize: 10.5, fontWeight: 800, color: 'var(--red)', whiteSpace: 'nowrap' }}>+{over}d</span>}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          {Object.keys(undatedBy).length > 0 && (
            <div style={{ marginTop: 18 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, background: 'var(--bg-secondary)', borderRadius: 8, padding: '6px 8px' }}>
                Not scheduled yet <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 11 }}>· no end date · {undated.length} items</span>
              </div>
              {Object.entries(undatedBy).map(([client, list]) => (
                <div key={client} style={{ display: 'flex', gap: 10, padding: '7px 8px', borderBottom: '1px solid var(--line-soft)', alignItems: 'flex-start' }}>
                  <div style={{ width: LABEL - 18, flex: `0 0 ${LABEL - 18}px`, fontSize: 12, fontWeight: 700 }}>{client} <span style={{ color: 'var(--muted-2)', fontWeight: 600 }}>({list.length})</span></div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {list.map((t, i) => {
                      const st = STATUS[t.status] || STATUS.Open;
                      return <span key={t.item + i} title={`${t.status} · ${t.assignee || 'Unassigned'}${t.comments ? `\n${t.comments}` : ''}`} style={{ fontSize: 11, fontWeight: 600, color: st.color, background: st.bg, borderRadius: 6, padding: '3px 8px' }}>{t.item}</span>;
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Progress by client ---------- */
function ClientProgress({ tasks }) {
  const clients = [];
  tasks.filter((t) => t.item).forEach((t) => {
    let c = clients.find((x) => x.client === t.client);
    if (!c) clients.push((c = { client: t.client, wave: t.wave, rows: [] }));
    c.rows.push(t);
  });
  return (
    <div className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
      <div style={{ fontSize: 15, fontWeight: 800 }}>Progress by client</div>
      <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3, marginBottom: 14 }}>Each bar is one client's items split by status · hover a segment for the count</div>
      <Legend style={{ marginBottom: 14 }} items={STATUS_ORDER.map((s) => ({ label: s, color: STATUS[s].bar, count: tasks.filter((t) => t.item && t.status === s).length }))} />
      {['Wave 1', 'Wave 2', 'Wave 3'].map((wave) => {
        const list = clients.filter((c) => c.wave === wave);
        if (!list.length) return null;
        return (
          <div key={wave} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: 'var(--muted)', marginBottom: 6 }}>{wave.toUpperCase()}</div>
            {list.map((c) => {
              const n = c.rows.length;
              const count = (s) => c.rows.filter((r) => r.status === s).length;
              const done = count('Completed');
              const overdue = c.rows.filter((r) => daysOverdue(r) > 0).length;
              const next = c.rows.filter((r) => r.status !== 'Completed' && r.endDate && r.endDate >= today).map((r) => r.endDate).sort()[0];
              return (
                <div key={c.client} style={{ display: 'grid', gridTemplateColumns: '210px 1fr 190px', gap: 14, alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--line-soft)' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800 }}>{c.client}<div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>{n} item{n === 1 ? '' : 's'}</div></div>
                  <div style={{ display: 'flex', height: 16, borderRadius: 6, overflow: 'hidden', background: 'var(--surface-2)' }}>
                    {STATUS_ORDER.map((s) => count(s) > 0 && (
                      <BarSeg key={s} heading={c.client} label={s} color={STATUS[s].bar} count={count(s)} total={n} lines={c.rows.filter((r) => r.status === s).map((r) => r.item)} style={{ width: `${(count(s) / n) * 100}%`, color: '#fff', fontSize: 10, fontWeight: 800, display: 'grid', placeItems: 'center' }}>{count(s)}</BarSeg>
                    ))}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <span style={{ color: 'var(--green)' }}>{Math.round((done / n) * 100)}% done</span>
                    {overdue > 0 && <span style={{ color: 'var(--red)' }}>{overdue} overdue</span>}
                    {next && <span style={{ color: 'var(--muted)' }}>next {fmtDate(next)}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Table ---------- */
function TaskTable({ tasks, onEdit, sheetOnly = [], staleBlockers = [] }) {
  const [showOld, setShowOld] = useState(false);
  const waves = [];
  tasks.filter((t) => t.item).forEach((t) => {
    let w = waves.find((g) => g.wave === t.wave);
    if (!w) waves.push((w = { wave: t.wave, clients: [] }));
    let c = w.clients.find((x) => x.client === t.client);
    if (!c) w.clients.push((c = { client: t.client, rows: [] }));
    c.rows.push(t);
  });
  const old = sheetOnly.filter((t) => t.item);
  return (
    <>
      <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.5 }}>
        The tracker sheet is a hand-kept snapshot, so only rows backed by something newer are shown. A row is live when Jira tickets name it, or a standup, Slack or call line from the last {WINDOW} days mentions it, or you edited it here. Status comes from Jira when tickets exist (a block discussed this week stays a block); the sheet's own value is shown underneath when it differs.
        {old.length > 0 && <> <a href="#" onClick={(e) => { e.preventDefault(); setShowOld(!showOld); }}>{showOld ? 'Hide' : 'Show'} {old.length} sheet-only row{old.length > 1 ? 's' : ''} with no recent evidence</a>.</>}
      </div>
      {waves.map((g) => (
        <section key={g.wave} className="card" style={{ padding: 0, marginBottom: 18 }}>
          <div style={{ padding: '16px 22px 4px', fontSize: 15, fontWeight: 800 }}>{g.wave}</div>
          <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
            <table className="data-table" style={{ minWidth: 1100 }}>
              <thead>
                <tr><th>Client</th><th>Task</th><th>Platform</th><th>Dependency</th><th>Assignee</th><th>Status</th><th>Jira tickets</th><th>End date</th><th>Health</th><th>Comments</th></tr>
              </thead>
              <tbody>
                {g.clients.map((c) => c.rows.map((r, i) => {
                  const j = r._jira;
                  const useJira = !!j && !r._edited && r.status === j.status;
                  const eff = r.status;
                  const row = { ...r };
                  const h = health(row);
                  const over = daysOverdue(row);
                  return (
                    <tr key={c.client + r.item + i} style={{ verticalAlign: 'top', ...(i === 0 ? { borderTop: '1px solid var(--line-2)' } : {}), ...(r._edited ? { background: editedBg } : {}) }}>
                      <td className="first" style={{ fontWeight: 800 }}>{i === 0 ? c.client : ''}</td>
                      <td style={{ fontWeight: 600 }}>{r.item}</td>
                      <td>{r.platform || na}</td>
                      <td>{r.dependency ? <Pill label={r.dependencyStatus || r.dependency} title={r.dependency} style={{ color: 'var(--purple)', bg: 'var(--tint-purple)' }} /> : <span style={{ color: 'var(--muted-3)' }}>–</span>}</td>
                      <td><TextEdit value={r.assignee} placeholder="Unassigned" onChange={(v) => onEdit('tasks', taskKey(r), `${r.client} — ${r.item}`, 'assignee', r.assignee, v)} /></td>
                      <td>
                        {useJira
                          ? <><Pill label={j.status} style={STATUS[j.status]} title="From Jira" />{r._sheetStatus && r._sheetStatus !== j.status && <div style={{ fontSize: 10.5, color: 'var(--muted-2)', marginTop: 3 }}>sheet said: {r._sheetStatus}</div>}</>
                          : <StatusSelect value={eff} onChange={(v) => onEdit('tasks', taskKey(r), `${r.client} — ${r.item}`, 'status', r.status, v)} />}
                      </td>
                      <td style={{ minWidth: 120 }}>
                        {j ? (
                          <>
                            <div style={{ height: 6, borderRadius: 3, background: 'var(--surface-2)', overflow: 'hidden' }}><div style={{ width: `${j.pct}%`, height: '100%', background: 'var(--green)' }} /></div>
                            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>{j.done}/{j.total} done · {j.pct}%{j.started ? ` · ${j.started} in flight` : ''}{j.clar ? ` · ${j.clar} need clarity` : ''}</div>
                          </>
                        ) : <span style={{ color: 'var(--muted-3)' }}>–</span>}
                      </td>
                      <td><input type="date" value={r.endDate || ''} onChange={(e) => onEdit('tasks', taskKey(r), `${r.client} — ${r.item}`, 'endDate', r.endDate, e.target.value)} style={inputStyle} /></td>
                      <td><Pill label={over ? `Overdue ${over}d` : h} style={HEALTH[h]} /></td>
                      <td><TextEdit value={r.comments} width={220} onChange={(v) => onEdit('tasks', taskKey(r), `${r.client} — ${r.item}`, 'comments', r.comments, v)} /></td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {showOld && (
        <section className="card" style={{ padding: '16px 22px', opacity: 0.85 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Sheet only · no recent evidence</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', margin: '2px 0 10px' }}>These come straight from the tracker sheet and nothing in Jira, standups, Slack or calls from the last {WINDOW} days backs them up, so they are not counted anywhere. Edit one here to bring it back into the live list.</div>
          <table className="data-table">
            <thead><tr><th>Client</th><th>Task</th><th>Platform</th><th>Sheet status</th><th>Assignee</th><th>End date</th><th>Sheet comment</th></tr></thead>
            <tbody>
              {old.map((r, i) => (
                <tr key={r.client + r.item + i}>
                  <td className="first" style={{ fontWeight: 700 }}>{r.client}</td><td>{r.item}</td><td>{r.platform || na}</td>
                  <td><StatusSelect value={r.status} onChange={(v) => onEdit('tasks', taskKey(r), `${r.client} — ${r.item}`, 'status', r.status, v)} /></td>
                  <td>{r.assignee || na}</td><td>{r.endDate ? fmtDate(r.endDate) : na}</td><td style={{ color: 'var(--muted)' }}>{r.comments}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {staleBlockers.length > 0 && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 10 }}>Also set aside from the IBL dependency list (open on the sheet, not mentioned lately): {staleBlockers.map((b) => b.item).join(', ')}.</div>}
        </section>
      )}
    </>
  );
}

/* ---------- Standups ---------- */
// src/data/standups.json: one entry per standup. Each project's card shows its
// most recent update; anything older stays underneath ("earlier updates") so
// nothing is lost when a newer standup changes the picture.
const BLOCKS = [
  ['summary', 'Summary', 'var(--primary)'],
  ['issues', 'Issues', 'var(--amber)'],
  ['blockers', 'Blockers', 'var(--red)'],
  ['discuss', 'To discuss', 'var(--purple)'],
];
function Bullets({ list, color }) {
  return (
    <ul style={{ margin: '4px 0 0', paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {list.map((t, i) => (
        <li key={i} style={{ display: 'flex', gap: 8, fontSize: 12.5, lineHeight: 1.45 }}>
          <span style={{ width: 6, height: 6, borderRadius: 3, background: color, flex: '0 0 6px', marginTop: 6 }} />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}
const PROJECT_CLIENT = { GT: 'Gujarat Titans', KKR: 'Knight Riders', DC: 'Delhi Capitals', PBKS: 'Punjab Kings', IBL: 'India Basketball League', FIH: 'FIH', RR: 'Rajasthan Royals' };
function Standups({ items, blockers, actionStatus, edits }) {
  const standups = [...(standupData.standups || [])].sort((a, b) => b.date.localeCompare(a.date));
  if (!standups.length) return <div className="na">No standups logged yet.</div>;
  const latest = standups[0];

  // project -> entries, newest first
  const byProject = new Map();
  // Two standups on the same day (e.g. App and Web) merge into one update per project;
  // bullets are tagged [App] / [Web] only where both talked about the same project.
  const sameDay = (st, project) => standups.filter((o) => o.date === st.date && o.projects.some((p) => p.project === project)).length > 1;
  standups.forEach((st) => st.projects.forEach((p) => {
    if (!byProject.has(p.project)) byProject.set(p.project, []);
    const list = byProject.get(p.project);
    const tag = (arr) => (st.platform && sameDay(st, p.project) ? arr.map((x) => `[${st.platform}] ${x}`) : arr);
    const top = list[list.length - 1];
    if (top && top.date === st.date) {
      ['summary', 'issues', 'blockers', 'discuss'].forEach((k) => { top[k] = [...top[k], ...tag(p[k] || [])]; });
      top.topic = [top.topic, p.topic].filter(Boolean).join(' / ');
      if (p.note) top.note = [top.note, p.note].filter(Boolean).join(' ');
    } else {
      list.push({ ...p, summary: tag(p.summary), issues: tag(p.issues), blockers: tag(p.blockers), discuss: tag(p.discuss), date: st.date, title: st.title });
    }
  }));
  const projectCards = [...byProject.entries()].sort((a, b) => {
    const score = (e) => e[1][0].blockers.length * 3 + e[1][0].issues.length * 2 + e[1][0].discuss.length;
    return b[1][0].date.localeCompare(a[1][0].date) || score(b) - score(a);
  });

  const actions = standups.flatMap((st) => st.actions.map((a) => ({ ...a, date: st.date, status: actionStatus[st.date + a.id] || a.status })));
  const openActions = actions.filter((a) => a.status !== 'Done');
  const openBlockers = projectCards.reduce((n, [, e]) => n + e[0].blockers.length, 0);
  const overdueActions = openActions.filter((a) => a.due && a.due < today).length;

  return (
    <>
      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="LATEST STANDUP" value={fmtDate(latest.date)} sub={`${standups.filter((o) => o.date === latest.date).map((o) => o.title).join(' + ')} · ${standups.length} logged`} dot="var(--primary)" />
        <Kpi label="OPEN ACTIONS" value={openActions.length} sub={`${overdueActions} overdue · on Questions page`} dot="var(--amber)" />
        <Kpi label="BLOCKERS RAISED" value={openBlockers} sub="in each project's latest update" dot="var(--red)" />
        <Kpi label="PROJECTS DISCUSSED" value={projectCards.length} sub="with an update on record" dot="var(--green)" />
      </section>

      <div style={{ fontSize: 12.5, color: 'var(--muted)', margin: '0 0 12px' }}>Action items have moved to <a href="/questions?tab=actions">Questions &rsaquo; Action items</a>.</div>

      <div style={{ fontSize: 15, fontWeight: 800, margin: '4px 0 10px' }}>Project summaries</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(460px, 100%), 1fr))', gap: 16, marginBottom: 18 }}>
        {projectCards.map(([project, entries]) => {
          const cur = entries[0];
          return (
            <div key={project} className="card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{project}{cur.topic && <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}> · {cur.topic}</span>}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>updated {fmtDate(cur.date)}</div>
              </div>
              {BLOCKS.map(([k, label, color]) => cur[k]?.length > 0 && (
                <div key={k} style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 10.5, letterSpacing: 1, fontWeight: 800, color }}>{label.toUpperCase()}</div>
                  <Bullets list={cur[k]} color={color} />
                </div>
              ))}
              {(() => {
                const client = PROJECT_CLIENT[project];
                const ts = client ? items.filter((t) => t.item && t.client === client) : [];
                const bs = project === 'IBL' ? blockers : [];
                const all = [...ts, ...bs];
                if (!all.length) return null;
                const cnt = (st) => all.filter((x) => x.status === st).length;
                const late = all.filter((x) => daysOverdue(x) > 0);
                return (
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--surface-2)' }}>
                    <div style={{ fontSize: 10.5, letterSpacing: 1, fontWeight: 800, color: 'var(--primary)' }}>LIVE TRACKER · {client.toUpperCase()}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {STATUS_ORDER.map((st) => cnt(st) > 0 && <Pill key={st} label={`${cnt(st)} ${st}`} style={STATUS[st]} />)}
                      {late.length > 0 && <Pill label={`${late.length} overdue`} style={HEALTH.Overdue} />}
                    </div>
                    {late.slice(0, 4).map((x) => <div key={x.id || x.item} style={{ fontSize: 12, marginTop: 4, color: 'var(--muted)' }}>{x.item} · {daysOverdue(x)}d late{x.assignee ? ` · ${x.assignee}` : ''}</div>)}
                    {bs.some((x) => x.status !== 'Completed') && (
                      <div style={{ marginTop: 10 }}>
                        <div style={{ fontSize: 10.5, letterSpacing: 1, fontWeight: 800, color: 'var(--red)' }}>OPEN CLIENT DEPENDENCIES</div>
                        {bs.filter((x) => x.status !== 'Completed').map((x) => (
                          <div key={x.id} style={{ fontSize: 12, marginTop: 5, lineHeight: 1.45 }}>
                            <b>{x.item}</b> <Pill label={x.status} style={STATUS[x.status]} />
                            <div style={{ color: 'var(--muted)' }}>{x.owner ? `${x.owner} · ` : ''}blocks: {x.blocks || '–'}{x.endDate ? ` · due ${fmtDate(x.endDate)}` : ''}{x.update ? ` · ${x.update}` : ''}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              {cur.note && <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--muted-2)', fontStyle: 'italic' }}>{cur.note}</div>}
              {entries.length > 1 && (
                <details style={{ marginTop: 12 }}>
                  <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>Earlier updates ({entries.length - 1})</summary>
                  {entries.slice(1).map((e) => (
                    <div key={e.date} style={{ marginTop: 8, paddingLeft: 10, borderLeft: '2px solid var(--line-2)' }}>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--muted)' }}>{fmtDate(e.date)}</div>
                      <Bullets list={[...e.summary, ...e.issues.map((x) => `Issue: ${x}`), ...e.blockers.map((x) => `Blocker: ${x}`)]} color="var(--muted-3)" />
                    </div>
                  ))}
                </details>
              )}
            </div>
          );
        })}
      </div>

      <section className="card" style={{ padding: '18px 22px', marginBottom: 18 }}>
        <div style={{ fontSize: 15, fontWeight: 800 }}>Tracker changes</div>
        {edits.log.length > 0 && (
          <>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>Edited in the tracker tabs (newest first)</div>
            {[...edits.log].reverse().slice(0, 30).map((c, i) => (
              <div key={'e' + i} style={{ padding: '6px 0', borderTop: i ? '1px solid var(--line-soft)' : undefined, fontSize: 12.5 }}>
                <b>{c.label}</b> <span style={{ color: 'var(--muted-2)' }}>· {fmtDate(c.date)} · {FIELD_LABEL[c.field]}:</span> <s style={{ color: 'var(--muted-2)' }}>{c.from || 'empty'}</s> → <b>{c.to || 'empty'}</b>
              </div>
            ))}
          </>
        )}
        <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 14 }}>From standups</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, marginBottom: 8 }}>Line items updated in <code>tracker.csv</code>; the previous values are kept here</div>
        {standups.flatMap((st) => (st.lineItemChanges || []).map((c) => ({ ...c, date: st.date }))).map((c, i) => (
          <div key={i} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--line-soft)' : undefined, fontSize: 12.5 }}>
            <b>{c.client} — {c.item}</b> <span style={{ color: 'var(--muted-2)' }}>· {fmtDate(c.date)}</span>
            <div style={{ marginTop: 3, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              {c.changes.map((x) => (
                <span key={x.field}><span style={{ color: 'var(--muted)' }}>{x.field}:</span> <s style={{ color: 'var(--muted-2)' }}>{x.from || 'empty'}</s> → <b>{x.field === 'End date' ? fmtDate(x.to) : x.to}</b></span>
              ))}
            </div>
            {c.reason && <div style={{ color: 'var(--muted)', marginTop: 2 }}>{c.reason}</div>}
          </div>
        ))}
      </section>
    </>
  );
}

/* ---------- Page ---------- */
const VIEWS = [['standups', '📝 Standups'], ['timeline', '📊 Timeline'], ['progress', '📈 Progress by client'], ['table', '📋 Table'], ['blockers', '🚧 Blockers']];

// Jira tickets sitting in "Need Clarification" or with an open blocked-by link, as of the last /refresh.
function JiraWaiting() {
  const [all, setAll] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const age = (d) => Math.max(0, Math.round((Date.parse(today) - Date.parse(d)) / 86400000));
  const rows = waitingTickets;
  if (!rows.length) return null;
  const byProject = rows.reduce((m, t) => ({ ...m, [t.project]: (m[t.project] || 0) + 1 }), {});
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <section className="card" style={{ padding: '18px 22px', marginTop: 18 }}>
      <div style={{ fontSize: 15, fontWeight: 800 }}>Jira tickets waiting on someone <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· {rows.length} · Need Clarification or blocked-by link · oldest first</span></div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
        {Object.entries(byProject).sort((a, b) => b[1] - a[1]).map(([p, n]) => <Pill key={p} label={`${p} ${n}`} style={{ color: 'var(--purple)', bg: 'var(--tint-purple)' }} />)}
      </div>
      <table className="data-table" style={{ width: '100%' }}>
        <thead><tr><th>Ticket</th><th>Project</th><th>Owner</th><th>Waiting on</th><th>For what</th><th className="num">Days idle</th></tr></thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t.key}>
              <td><a href={t.url} target="_blank" rel="noreferrer">{t.key}</a><div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{t.summary}</div></td>
              <td>{t.project}</td>
              <td>{t.assignee || <span style={{ color: 'var(--muted-2)' }}>Unassigned</span>}</td>
              <td style={{ fontWeight: t.waitingOn ? 700 : 400 }}>{t.waitingOn || <span style={{ color: 'var(--muted-2)' }}>not stated</span>}</td>
              <td>{t.waitingFor || t.blockedReason || <span style={{ color: 'var(--muted-2)' }}>not stated</span>}</td>
              <td className="num">{age(t.updated)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 10 && <a href="#" onClick={(e) => { e.preventDefault(); setAll(!all); }} style={{ fontSize: 12.5, display: 'inline-block', marginTop: 8 }}>{all ? 'Show fewer' : `Show all ${rows.length}`}</a>}
    </section>
  );
}

// Tickets (or pages) that should exist in Jira but do not yet. Maintained by /refresh in intel.json "missing".
function MissingTickets() {
  const rows = missingTickets;
  if (!rows.length && !intel.untracked) return null;
  return (
    <section className="card" style={{ padding: '18px 22px', marginTop: 18 }}>
      <div style={{ fontSize: 15, fontWeight: 800 }}>Tickets missing in Jira <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12.5 }}>· {rows.length} · not created yet or unconfirmed</span></div>
      <table className="data-table" style={{ width: '100%', marginTop: 8 }}>
        <thead><tr><th>Project</th><th>Platform</th><th>What is missing</th><th>Owner</th><th>Since</th></tr></thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td style={{ fontWeight: 700 }}>{m.project}</td>
              <td>{m.platform}</td>
              <td>{m.what}{m.unconfirmed && <span style={{ color: 'var(--amber)', fontWeight: 700 }}> · unconfirmed</span>}<div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{m.source}</div></td>
              <td>{m.owner}</td>
              <td>{m.since}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Untracked />
    </section>
  );
}

function Untracked() {
  const u = intel.untracked;
  if (!u) return null;
  const rows = Object.entries(u.byProject).flatMap(([code, pl]) => Object.entries(pl).map(([platform, v]) => ({ code, platform, ...v })));
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: 13.5, fontWeight: 800 }}>In Jira but not in the dashboard workbook <span style={{ fontWeight: 600, color: 'var(--muted)', fontSize: 12 }}>· {u.total} open tickets, {u.bugsNotTracked} of them bugs and {u.unattributed} without a project tag · {u.scope}</span></div>
      <table className="data-table" style={{ width: '100%', marginTop: 6 }}>
        <thead><tr><th>Project</th><th>Platform</th><th className="num">Tickets</th><th>By status</th><th>Examples</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code + r.platform}>
              <td style={{ fontWeight: 700 }}>{r.code}</td><td>{r.platform}</td><td className="num">{r.count}</td>
              <td>{Object.entries(r.byStatus).map(([s, n]) => `${n} ${s}`).join(', ')}</td>
              <td style={{ fontSize: 11.5, color: 'var(--muted)' }}>{r.keys.join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TrackerPage({ groups }) {
  const { items, sheetOnly, blockers, staleBlockers, edits } = useLive(); // shared with Today / Team / Dashboard
  const onEdit = editField;
  const editCount = Object.keys(edits.tasks).length + Object.keys(edits.blockers).length + Object.keys(edits.actions).length;
  const [view, setView] = useState('standups');
  const [tlMode, setTlMode] = useState('client');
  const [wave, setWave] = useState('All');
  const [status, setStatus] = useState('All');
  const [platform, setPlatform] = useState('All');
  const [client, setClient] = useState('All');
  const [query, setQuery] = useState('');

  const waves = useMemo(() => [...new Set(items.map((i) => i.wave))], [items]);
  const clients = useMemo(() => [...new Set(items.filter((i) => wave === 'All' || i.wave === wave).map((i) => i.client))], [items, wave]);
  const platforms = useMemo(() => [...new Set(items.map((i) => i.platform).filter(Boolean))].sort(), [items]);

  const real = items.filter((i) => i.item);
  const visible = real.filter(
    (i) =>
      (wave === 'All' || i.wave === wave) &&
      (client === 'All' || i.client === client) &&
      (status === 'All' || i.status === status) &&
      (platform === 'All' || i.platform === platform) &&
      (!query || `${i.client} ${i.item} ${i.assignee} ${i.comments}`.toLowerCase().includes(query.toLowerCase()))
  );

  // Headline numbers cover tasks and blockers together, like the sheet's own summary.
  const all = [...items, ...blockers]; // includes placeholder rows (e.g. a client with no tasks yet), as the sheet does
  const n = (s) => all.filter((i) => i.status === s).length;
  const completion = all.length ? Math.round((n('Completed') / all.length) * 1000) / 10 : 0;
  const overdueAll = all.filter((i) => daysOverdue(i) > 0).length;
  const unassigned = items.filter((i) => !i.assignee).length;
  const noClientTasks = items.filter((i) => !i.item).map((i) => i.client);
  const showFilters = view !== 'blockers' && view !== 'standups';

  return (
    <div>
      <header style={{ marginBottom: 22 }}>
        <div className="page-eyebrow">DELIVERY TRACKER</div>
        <h1 className="page-title">Tracker</h1>
        <div className="page-sub">Wave-wise tasks, dependencies and client blockers (IBL dependencies sit on its Standups card) · sources: <code>src/data/tracker.csv</code>, <code>src/data/blockers.csv</code> · as of {fmtDate(today)}{editCount > 0 && <> · <span style={{ color: 'var(--amber)', fontWeight: 700 }}>{editCount} local edit{editCount > 1 ? 's' : ''}</span> <a href="#" onClick={(e) => { e.preventDefault(); if (window.confirm('Drop all edits made in this browser and go back to the data files?')) resetEdits(); }}>Reset edits</a></>}</div>
        <SourcesStrip />
      </header>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="TOTAL" value={all.length} sub={`${items.length} tasks + ${blockers.length} blockers`} dot="var(--primary)" />
        <Kpi label="COMPLETION" value={`${completion}%`} sub={`${n('Completed')} completed`} dot="var(--green)" />
        <Kpi label="OPEN / IN PROGRESS" value={`${n('Open')} / ${n('In Progress')}`} sub="not started / being worked on" dot="var(--muted)" />
        <Kpi label="BLOCKED" value={n('Blocked')} sub={`${overdueAll} overdue · ${unassigned} tasks unassigned`} dot="var(--amber)" />
      </section>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {VIEWS.map(([k, label]) => <div key={k} className={`filter-pill${view === k ? ' active' : ''}`} onClick={() => setView(k)}><span>{label}</span></div>)}
      </div>

      {showFilters && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
          <select value={wave} onChange={(e) => { setWave(e.target.value); setClient('All'); }} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' }}>
            <option value="All">All waves</option>{waves.map((w) => <option key={w}>{w}</option>)}
          </select>
          <select value={client} onChange={(e) => setClient(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' }}>
            <option value="All">All clients</option>{clients.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' }}>
            <option value="All">Any status</option>{STATUS_ORDER.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--surface)' }}>
            <option value="All">All platforms</option>{platforms.map((p) => <option key={p}>{p}</option>)}
          </select>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search client, task, assignee…" style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '7px 12px', fontSize: 12.5, fontFamily: 'inherit', minWidth: 220 }} />
          <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>{visible.length} of {real.length} tasks</span>
        </div>
      )}

      {view === 'standups' && <Standups items={items} blockers={blockers} actionStatus={edits.actions} edits={edits} />}
      {view === 'timeline' && (
        <>
          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            {[['client', 'By client'], ['person', 'By person']].map(([k, l]) => <div key={k} className={`filter-pill${tlMode === k ? ' active' : ''}`} onClick={() => setTlMode(k)}><span>{l}</span></div>)}
          </div>
          {tlMode === 'client' ? <Gantt tasks={visible} /> : <ResourceGantt tasks={visible} />}
        </>
      )}
      {view === 'progress' && <ClientProgress tasks={visible} />}
      {view === 'table' && <TaskTable tasks={visible} onEdit={onEdit} sheetOnly={sheetOnly} staleBlockers={staleBlockers} />}
      {view === 'blockers' && <><MissingTickets /><JiraWaiting /></>}
      {showFilters && visible.length === 0 && <div className="na">No tasks match these filters.</div>}
      {showFilters && noClientTasks.length > 0 && (
        <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>No tasks yet for: {noClientTasks.join(', ')}</div>
      )}
    </div>
  );
}
