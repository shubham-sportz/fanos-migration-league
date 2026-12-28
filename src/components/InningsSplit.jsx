import React from 'react';
import { isNA, round1 } from '../lib/theme.js';
import { platformGroup } from '../data/platforms.js';
import { Legend } from './Shared.jsx';

const TEAM_STYLE = {
  'Web Dev': { accent: 'var(--primary)', track: 'var(--tint-blue)' },
  'App Dev': { accent: '#F97316', track: '#FFF1E7' },
  'Support Staff': { accent: 'var(--purple)', track: 'var(--tint-purple)' },
};
const GROUP_ORDER = { 'Web Dev': 0, 'App Dev': 1, 'Support Staff': 2 };

// A person's platform (see src/data/platforms.js, same as the Report page)
// decides the group: Web -> Web Dev, Android / iOS -> App Dev, testers,
// designers, DM, DB -> Support Staff. Without a platform it falls back to
// role: designers / QA / delivery are Support Staff, iOS / Android App Dev,
// everyone else Web Dev (the Team column in the Developers sheet is not used).
const APP_ROLES = new Set(['ios', 'android', 'app']);
const SUPPORT_ROLES = new Set(['qa', 'design', 'delivery', 'support']);
function resolveGroup(m) {
  const byPlatform = platformGroup(m.platform);
  if (byPlatform) return byPlatform;
  if (!isNA(m.role) && SUPPORT_ROLES.has(m.role.toLowerCase())) return 'Support Staff';
  if (!isNA(m.role) && APP_ROLES.has(m.role.toLowerCase())) return 'App Dev';
  return 'Web Dev';
}

/**
 * Groups a squad (array of { name, team, role, loggedHours }) into Web Dev /
 * App Dev / Support Staff. Works for a single project's squad or a
 * pre-merged, cross-project aggregate (see DashboardPage, which sums each
 * developer's hours across every project before passing the list in here).
 */
function groupByTeam(squad) {
  const byGroup = {};
  squad.forEach((m) => {
    const group = resolveGroup(m);
    if (!group) return;
    (byGroup[group] = byGroup[group] || []).push(m);
  });
  return Object.entries(byGroup)
    .sort(([a], [b]) => (GROUP_ORDER[a] ?? 99) - (GROUP_ORDER[b] ?? 99))
    .map(([group, members]) => {
      const sorted = [...members].sort((a, b) => b.loggedHours - a.loggedHours);
      const logged = round1(sorted.reduce((s, m) => s + m.loggedHours, 0));
      const style = TEAM_STYLE[group] || { accent: 'var(--muted)', track: 'var(--tint-gray)' };
      return { team: group, members: sorted, logged, ...style };
    });
}

export default function InningsSplit({ squad, title = '🏏 Innings Split', subtitle = 'Hours by each developer, grouped by team' }) {
  const hasTeams = squad.length > 0 && squad.every((m) => resolveGroup(m) !== null);
  const totalLogged = round1(squad.reduce((s, m) => s + m.loggedHours, 0)) || 1;

  return (
    <section style={{ marginTop: 16, position: 'relative', background: 'var(--surface)', border: '1px solid var(--line-2)', borderRadius: 18, boxShadow: '0 1px 2px rgba(30,30,45,0.04)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, padding: '12px 22px', borderBottom: '1px solid var(--line-2)', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>{title}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, marginTop: 3 }}>
            {hasTeams ? subtitle : 'NA — no developers logged yet'}
          </div>
          {hasTeams && <Legend style={{ marginTop: 6 }} items={groupByTeam(squad).map((t) => ({ label: t.team, color: t.accent, count: t.members.length }))} />}
        </div>
        <div className="num" style={{ fontSize: 26, fontWeight: 700 }}>
          {totalLogged}<span style={{ fontSize: 13, fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, color: 'var(--muted)' }}> hours</span>
        </div>
      </div>
      {!hasTeams ? (
        <div className="na" style={{ padding: 22 }}>NA — no developers logged yet</div>
      ) : (
        <div>
          {groupByTeam(squad).map((t, i) => (
            <div key={t.team} style={{ display: 'flex', gap: 14, padding: '10px 22px', borderTop: i ? '1px solid var(--surface-2)' : 'none', alignItems: 'flex-start' }}>
              <div style={{ flex: '0 0 150px' }}>
                <div style={{ fontSize: 12.5, fontWeight: 800, color: t.accent }}>{t.team}</div>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>
                  <b className="num" style={{ fontSize: 14, color: 'var(--text)' }}>{t.logged}h</b> · {Math.round((t.logged / totalLogged) * 100)}% · {t.members.length}
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {t.members.map((m) => (
                  <span key={m.name} title={`${m.name}${m.platform ? ` · ${m.platform}` : ''} · ${m.loggedHours}h (${Math.round((m.loggedHours / totalLogged) * 100)}%)`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: t.track, borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700 }}>
                    {m.name}
                    {m.platform && <span style={{ fontSize: 9.5, fontWeight: 800, color: t.accent }}>{m.platform}</span>}
                    <span className="num" style={{ fontSize: 12.5, color: 'var(--text)' }}>{m.loggedHours}h</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
