import React, { useMemo, useState } from 'react';
import generated from '../data/generated.json';
import { fmtDate } from '../lib/derive.js';

// Tasks per wave / client (src/data/tracker.csv) and client-side blockers
// (src/data/blockers.csv). Schedule health and days overdue are worked out
// here from the dates, so they are always current.
const STATUS = {
  Completed: { color: '#15803D', bg: '#E9F7EF', bar: '#34A853' },
  'In Progress': { color: '#2A2AEA', bg: '#EFEFFF', bar: '#5B5BF0' },
  Open: { color: '#6B7280', bg: '#F3F4F6', bar: '#9CA3AF' },
  Blocked: { color: '#B45309', bg: '#FDF4E5', bar: '#F59E0B' },
};
const STATUS_ORDER = ['Completed', 'In Progress', 'Open', 'Blocked'];
const HEALTH = {
  Overdue: { color: '#B91C1C', bg: '#FDECEC' },
  'Due soon': { color: '#B45309', bg: '#FDF4E5' },
  'On track': { color: '#15803D', bg: '#E9F7EF' },
  Completed: { color: '#15803D', bg: '#E9F7EF' },
  Unscheduled: { color: '#6B7280', bg: '#F3F4F6' },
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

function Pill({ label, style, title }) {
  if (!label) return <span style={{ color: '#C4C7D0' }}>–</span>;
  const s = style || { color: '#6B7280', bg: '#F3F4F6' };
  return <span title={title} style={{ fontSize: 11, fontWeight: 800, color: s.color, background: s.bg, borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap' }}>{label}</span>;
}
const na = <span className="na">NA</span>;

function Kpi({ label, value, sub, dot }) {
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
      {ticks.map((ms) => <div key={ms} style={{ position: 'absolute', left: `${pct(ms)}%`, top: 0, bottom: 0, borderLeft: '1px solid #F0F1FA' }} />)}
      <div style={{ position: 'absolute', left: `${pct(todayMs)}%`, top: 0, bottom: 0, borderLeft: '2px solid #2A2AEA', opacity: 0.55 }} />
    </>
  );

  return (
    <div className="card" style={{ padding: 0, marginBottom: 18 }}>
      <div style={{ padding: '16px 22px 6px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>Timeline</div>
          <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 500, marginTop: 3 }}>
            Bars run from today to the end date; red bars show how long an item has slipped past its end date · {dated.length} dated, {undated.length} unscheduled
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5, fontWeight: 700, color: '#6B7280' }}>
          {STATUS_ORDER.map((s) => <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: STATUS[s].bar }} />{s}</span>)}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: '#DC2626' }} />Overdue</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 2, height: 12, background: '#2A2AEA' }} />Today</span>
        </div>
      </div>
      <div style={{ overflowX: 'auto', padding: '4px 22px 18px' }}>
        <div style={{ minWidth: 980 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', height: 26 }}>
            <div style={{ width: LABEL, flex: `0 0 ${LABEL}px` }} />
            <div style={{ position: 'relative', flex: 1, height: 26 }}>
              {ticks.map((ms) => (
                <span key={ms} style={{ position: 'absolute', left: `${pct(ms)}%`, transform: 'translateX(-50%)', fontSize: 10.5, fontWeight: 700, color: '#6B7280', whiteSpace: 'nowrap' }}>
                  {fmtDate(new Date(ms).toISOString().slice(0, 10))}
                </span>
              ))}
              <span style={{ position: 'absolute', left: `${pct(todayMs)}%`, top: 12, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 800, color: '#fff', background: '#2A2AEA', borderRadius: 5, padding: '1px 6px' }}>Today</span>
            </div>
          </div>
          {clients.map((c) => {
            const done = c.rows.filter((r) => r.status === 'Completed').length;
            return (
              <div key={c.client} style={{ marginTop: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', background: '#F6F7FF', borderRadius: 8, padding: '5px 8px' }}>
                  <div style={{ width: LABEL - 8, flex: `0 0 ${LABEL - 8}px`, fontSize: 12.5, fontWeight: 800 }}>
                    {c.client} <span style={{ fontWeight: 600, color: '#6B7280', fontSize: 11 }}>· {c.wave} · {done}/{c.rows.length} done</span>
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
                    <div key={t.item + i} title={tip} style={{ display: 'flex', alignItems: 'center', height: 27, borderBottom: '1px solid #F4F5FB' }}>
                      <div style={{ width: LABEL, flex: `0 0 ${LABEL}px`, paddingRight: 10, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ width: 7, height: 7, borderRadius: 4, background: st.bar, flex: '0 0 7px' }} />
                        <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.item}</span>
                        <span style={{ fontSize: 10.5, color: '#9CA3AF', whiteSpace: 'nowrap', marginLeft: 'auto' }}>{t.assignee || 'Unassigned'}</span>
                      </div>
                      <div style={{ position: 'relative', flex: 1, height: '100%' }}>
                        {grid}
                        {t.status === 'Completed' ? (
                          <span style={{ position: 'absolute', left: `${pct(end)}%`, top: 6, transform: 'translateX(-50%)', fontSize: 11, color: '#15803D', fontWeight: 800 }}>✔</span>
                        ) : (
                          <>
                            <div style={{ position: 'absolute', left: `${left}%`, width: `${width}%`, top: 7, height: 13, borderRadius: 4, background: over ? '#DC2626' : st.bar, opacity: over ? 0.9 : 0.85 }} />
                            <span style={{ position: 'absolute', left: `${pct(end)}%`, top: 6, width: 9, height: 9, background: over ? '#7F1D1D' : st.color, transform: 'translateX(-50%) rotate(45deg)', marginTop: 2 }} />
                            {over > 0 && <span style={{ position: 'absolute', left: `${pct(todayMs) + 0.6}%`, top: 5, fontSize: 10.5, fontWeight: 800, color: '#B91C1C', whiteSpace: 'nowrap' }}>+{over}d</span>}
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
              <div style={{ fontSize: 12.5, fontWeight: 800, background: '#F6F7FF', borderRadius: 8, padding: '6px 8px' }}>
                Not scheduled yet <span style={{ fontWeight: 600, color: '#6B7280', fontSize: 11 }}>· no end date · {undated.length} items</span>
              </div>
              {Object.entries(undatedBy).map(([client, list]) => (
                <div key={client} style={{ display: 'flex', gap: 10, padding: '7px 8px', borderBottom: '1px solid #F4F5FB', alignItems: 'flex-start' }}>
                  <div style={{ width: LABEL - 18, flex: `0 0 ${LABEL - 18}px`, fontSize: 12, fontWeight: 700 }}>{client} <span style={{ color: '#9CA3AF', fontWeight: 600 }}>({list.length})</span></div>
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
      <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 500, marginTop: 3, marginBottom: 14 }}>Each bar is one client's items split by status · hover a segment for the count</div>
      {['Wave 1', 'Wave 2', 'Wave 3'].map((wave) => {
        const list = clients.filter((c) => c.wave === wave);
        if (!list.length) return null;
        return (
          <div key={wave} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#6B7280', marginBottom: 6 }}>{wave.toUpperCase()}</div>
            {list.map((c) => {
              const n = c.rows.length;
              const count = (s) => c.rows.filter((r) => r.status === s).length;
              const done = count('Completed');
              const overdue = c.rows.filter((r) => daysOverdue(r) > 0).length;
              const next = c.rows.filter((r) => r.status !== 'Completed' && r.endDate && r.endDate >= today).map((r) => r.endDate).sort()[0];
              return (
                <div key={c.client} style={{ display: 'grid', gridTemplateColumns: '210px 1fr 190px', gap: 14, alignItems: 'center', padding: '7px 0', borderBottom: '1px solid #F4F5FB' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800 }}>{c.client}<div style={{ fontSize: 11, color: '#6B7280', fontWeight: 600 }}>{n} item{n === 1 ? '' : 's'}</div></div>
                  <div style={{ display: 'flex', height: 16, borderRadius: 6, overflow: 'hidden', background: '#F0F1FA' }}>
                    {STATUS_ORDER.map((s) => count(s) > 0 && (
                      <div key={s} title={`${s}: ${count(s)}`} style={{ width: `${(count(s) / n) * 100}%`, background: STATUS[s].bar, color: '#fff', fontSize: 10, fontWeight: 800, display: 'grid', placeItems: 'center' }}>{count(s)}</div>
                    ))}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <span style={{ color: '#15803D' }}>{Math.round((done / n) * 100)}% done</span>
                    {overdue > 0 && <span style={{ color: '#B91C1C' }}>{overdue} overdue</span>}
                    {next && <span style={{ color: '#6B7280' }}>next {fmtDate(next)}</span>}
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
function TaskTable({ tasks }) {
  const groups = [];
  tasks.filter((t) => t.item).forEach((t) => {
    let w = groups.find((g) => g.wave === t.wave);
    if (!w) groups.push((w = { wave: t.wave, clients: [] }));
    let c = w.clients.find((x) => x.client === t.client);
    if (!c) w.clients.push((c = { client: t.client, rows: [] }));
    c.rows.push(t);
  });
  return groups.map((g) => (
    <section key={g.wave} className="card" style={{ padding: 0, marginBottom: 18 }}>
      <div style={{ padding: '16px 22px 4px', fontSize: 15, fontWeight: 800 }}>{g.wave}</div>
      <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
        <table className="data-table" style={{ minWidth: 1000 }}>
          <thead>
            <tr><th>Client</th><th>Task</th><th>Platform</th><th>Dependency</th><th>Assignee</th><th>Status</th><th>End date</th><th>Health</th><th>Comments</th></tr>
          </thead>
          <tbody>
            {g.clients.map((c) => c.rows.map((r, i) => {
              const h = health(r);
              const over = daysOverdue(r);
              return (
                <tr key={c.client + r.item + i} style={{ verticalAlign: 'top', ...(i === 0 ? { borderTop: '1px solid #E8E8F2' } : {}) }}>
                  <td className="first" style={{ fontWeight: 800 }}>{i === 0 ? c.client : ''}</td>
                  <td style={{ fontWeight: 600 }}>{r.item}</td>
                  <td>{r.platform || na}</td>
                  <td>{r.dependency ? <Pill label={r.dependencyStatus || r.dependency} title={r.dependency} style={{ color: '#7C3AED', bg: '#F3EEFF' }} /> : <span style={{ color: '#C4C7D0' }}>–</span>}</td>
                  <td>{r.assignee || (r.status ? <span style={{ color: '#B91C1C', fontWeight: 700 }}>Unassigned</span> : na)}</td>
                  <td><Pill label={r.status} style={STATUS[r.status]} /></td>
                  <td>{r.endDate ? fmtDate(r.endDate) : na}</td>
                  <td><Pill label={over ? `Overdue ${over}d` : h} style={HEALTH[h]} /></td>
                  <td style={{ color: '#6B7280', fontSize: 12 }}>{r.comments}</td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>
    </section>
  ));
}

/* ---------- Blockers ---------- */
function Blockers({ blockers }) {
  const [cat, setCat] = useState('All');
  const [only, setOnly] = useState('open');
  const cats = [...new Set(blockers.map((b) => b.category))];
  const rows = blockers
    .filter((b) => (cat === 'All' || b.category === cat) && (only === 'all' || b.status !== 'Completed'))
    .map((b) => ({ ...b, overdue: daysOverdue(b) }))
    .sort((a, b) => b.overdue - a.overdue || (a.endDate || '9').localeCompare(b.endDate || '9'));
  const overdue = blockers.filter((b) => daysOverdue(b) > 0);
  const stuckNoDate = blockers.filter((b) => b.status === 'Blocked' && !b.endDate).length;
  return (
    <>
      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="OVERDUE BLOCKERS" value={overdue.length} sub={overdue.length ? `longest ${Math.max(...overdue.map(daysOverdue))} days late` : 'none late'} dot="#B91C1C" />
        <Kpi label="BLOCKED" value={blockers.filter((b) => b.status === 'Blocked').length} sub={`${stuckNoDate} with no end date`} dot="#B45309" />
        <Kpi label="IN PROGRESS" value={blockers.filter((b) => b.status === 'In Progress').length} sub="being resolved" dot="#2A2AEA" />
        <Kpi label="RESOLVED" value={blockers.filter((b) => b.status === 'Completed').length} sub={`of ${blockers.length} dependencies`} dot="#15803D" />
      </section>
      <section className="card" style={{ padding: 0, marginBottom: 18 }}>
        <div style={{ padding: '16px 22px 4px', fontSize: 15, fontWeight: 800 }}>Blockers &amp; client dependencies</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 22px 4px' }}>
          {['All', ...cats].map((c) => <div key={c} className={`filter-pill${cat === c ? ' active' : ''}`} onClick={() => setCat(c)}><span>{c === 'All' ? 'All categories' : c}</span></div>)}
          <div className={`filter-pill${only === 'open' ? ' active' : ''}`} onClick={() => setOnly(only === 'open' ? 'all' : 'open')} style={{ marginLeft: 'auto' }}><span>{only === 'open' ? 'Hiding resolved' : 'Showing resolved'}</span></div>
        </div>
        <div style={{ padding: '6px 22px 18px', overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: 1100 }}>
            <thead>
              <tr><th>ID</th><th>Category</th><th>Dependency / item</th><th>Owner</th><th>What it blocks</th><th>Request</th><th>End date</th><th>Resolved</th><th>Status</th><th className="num">Days overdue</th><th>Latest update</th></tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} style={{ verticalAlign: 'top', background: b.overdue ? '#FFF7F7' : undefined }}>
                  <td className="first" style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{b.id}</td>
                  <td>{b.category}</td>
                  <td style={{ fontWeight: 600 }}>{b.item}<div style={{ fontSize: 11, color: '#9CA3AF', fontWeight: 600 }}>{b.client} · {b.platform}</div></td>
                  <td>{b.owner || na}</td>
                  <td style={{ fontSize: 12, maxWidth: 260 }}>{b.blocks || '–'}</td>
                  <td>{b.requestDate ? fmtDate(b.requestDate) : '–'}</td>
                  <td>{b.endDate ? fmtDate(b.endDate) : na}</td>
                  <td>{b.resolutionDate ? fmtDate(b.resolutionDate) : '–'}</td>
                  <td><Pill label={b.status} style={STATUS[b.status]} /></td>
                  <td className="num" style={{ color: b.overdue ? '#B91C1C' : '#C4C7D0', fontWeight: 800 }}>{b.overdue || '–'}</td>
                  <td style={{ color: '#6B7280', fontSize: 12, maxWidth: 300 }}>{b.update}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={11} className="na">Nothing to show.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/* ---------- Page ---------- */
const VIEWS = [['timeline', '📊 Timeline'], ['progress', '📈 Progress by client'], ['table', '📋 Table'], ['blockers', '🚧 Blockers']];

export default function TrackerPage() {
  const items = generated.tracker || [];
  const blockers = generated.blockers || [];
  const [view, setView] = useState('timeline');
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
  const showFilters = view !== 'blockers';

  return (
    <div>
      <header style={{ marginBottom: 22 }}>
        <div className="page-eyebrow">DELIVERY TRACKER</div>
        <h1 className="page-title">Tracker</h1>
        <div className="page-sub">Wave-wise tasks, dependencies and client blockers · sources: <code>src/data/tracker.csv</code>, <code>src/data/blockers.csv</code> · as of {fmtDate(today)}</div>
      </header>

      <section className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="TOTAL" value={all.length} sub={`${items.length} tasks + ${blockers.length} blockers`} dot="#2A2AEA" />
        <Kpi label="COMPLETION" value={`${completion}%`} sub={`${n('Completed')} completed`} dot="#15803D" />
        <Kpi label="OPEN / IN PROGRESS" value={`${n('Open')} / ${n('In Progress')}`} sub="not started / being worked on" dot="#6B7280" />
        <Kpi label="BLOCKED" value={n('Blocked')} sub={`${overdueAll} overdue · ${unassigned} tasks unassigned`} dot="#B45309" />
      </section>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {VIEWS.map(([k, label]) => <div key={k} className={`filter-pill${view === k ? ' active' : ''}`} onClick={() => setView(k)}><span>{label}</span></div>)}
      </div>

      {showFilters && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
          <select value={wave} onChange={(e) => { setWave(e.target.value); setClient('All'); }} style={{ border: '1px solid #E0E0EC', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: '#fff' }}>
            <option value="All">All waves</option>{waves.map((w) => <option key={w}>{w}</option>)}
          </select>
          <select value={client} onChange={(e) => setClient(e.target.value)} style={{ border: '1px solid #E0E0EC', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: '#fff' }}>
            <option value="All">All clients</option>{clients.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ border: '1px solid #E0E0EC', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: '#fff' }}>
            <option value="All">Any status</option>{STATUS_ORDER.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} style={{ border: '1px solid #E0E0EC', borderRadius: 10, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit', background: '#fff' }}>
            <option value="All">All platforms</option>{platforms.map((p) => <option key={p}>{p}</option>)}
          </select>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search client, task, assignee…" style={{ border: '1px solid #E0E0EC', borderRadius: 10, padding: '7px 12px', fontSize: 12.5, fontFamily: 'inherit', minWidth: 220 }} />
          <span style={{ fontSize: 12, color: '#6B7280', fontWeight: 600 }}>{visible.length} of {real.length} tasks</span>
        </div>
      )}

      {view === 'timeline' && <Gantt tasks={visible} />}
      {view === 'progress' && <ClientProgress tasks={visible} />}
      {view === 'table' && <TaskTable tasks={visible} />}
      {view === 'blockers' && <Blockers blockers={blockers} />}
      {showFilters && visible.length === 0 && <div className="na">No tasks match these filters.</div>}
      {showFilters && noClientTasks.length > 0 && (
        <div style={{ fontSize: 12, color: '#6B7280', fontWeight: 600 }}>No tasks yet for: {noClientTasks.join(', ')}</div>
      )}
    </div>
  );
}
