import React, { useEffect, useState } from 'react';
import { isNA } from '../lib/theme.js';
import { getTheme, toggleTheme } from '../lib/colorMode.js';

const NAV_ITEMS = [
  { view: 'today', label: 'Today', icon: '🎯' },
  { view: 'dashboard', label: 'Projects', icon: '🏏' },
  { view: 'team', label: 'People', icon: '👥' },
  { view: 'questions', label: 'Inbox', icon: '📥' },
  { view: 'log', label: 'Log', icon: '🗓️' },
];
const MORE_ITEMS = [
  { view: 'overview', label: 'Full dashboard', icon: '🗺️' },
  { view: 'qa', label: 'QA capacity', icon: '🧪' },
  { view: 'tracker', label: 'Tracker', icon: '🗂️' },
  { view: 'report', label: 'Slack update', icon: '📋' },
];

export default function Sidebar({ view, onNavigate, portfolio }) {
  const [mode, setMode] = useState(getTheme());
  useEffect(() => { const f = () => setMode(getTheme()); window.addEventListener('fml-theme', f); return () => window.removeEventListener('fml-theme', f); }, []);
  const activeView = view === 'detail' ? 'dashboard' : view;
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">
          <img src="https://www.sportzinteractive.net/static-assets/images/si-logo.svg?v=2.5" alt="" style={{ width: 40, height: 40 }} />
        </div>
        <div>
          <div className="brand-title">FML</div>
          <div className="brand-sub">Season 2026</div>
        </div>
      </div>
      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <button key={item.view} className="nav-item" onClick={() => onNavigate(item.view)} style={{ color: item.view === activeView ? 'var(--primary)' : 'var(--muted)', background: item.view === activeView ? 'var(--tint-blue)' : 'transparent' }}>
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
        <div style={{ fontSize: 10, letterSpacing: 1, fontWeight: 800, color: 'var(--muted-2)', margin: '14px 12px 4px' }}>MORE</div>
        {MORE_ITEMS.map((item) => (
          <button key={item.view} className="nav-item" onClick={() => onNavigate(item.view)} style={{ color: item.view === activeView ? 'var(--primary)' : 'var(--muted)', background: item.view === activeView ? 'var(--tint-blue)' : 'transparent' }}>
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-summary">
        <svg viewBox="0 0 120 120" style={{ position: 'absolute', right: -34, bottom: -38, width: 130, height: 130, pointerEvents: 'none' }} aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="var(--primary)" fillOpacity="0.05" stroke="var(--primary)" strokeOpacity="0.14" strokeWidth="1.2" />
          <path d="M22 30 Q60 60 22 90" fill="none" stroke="var(--primary)" strokeOpacity="0.22" strokeWidth="1.4" strokeDasharray="3 5" />
          <path d="M34 26 Q72 60 34 94" fill="none" stroke="var(--primary)" strokeOpacity="0.18" strokeWidth="1.2" strokeDasharray="3 5" />
        </svg>
        <div className="sidebar-summary-label">HOURS TO DATE</div>
        <div className="sidebar-summary-value">
          {(Math.round(portfolio.completedHrs * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}
          <span style={{ fontSize: 15, color: 'var(--muted)' }}> hours</span>
        </div>
        <div className="bar-track">
          {!isNA(portfolio.portfolioPct) && (
            <div className="bar-fill" style={{ width: `${portfolio.portfolioPct}%` }} />
          )}
        </div>
        <div className="sidebar-summary-sub">
          {isNA(portfolio.portfolioPct) ? 'Target hours not yet supplied — progress unavailable' : `Portfolio ${portfolio.portfolioPct}% of target`}
        </div>
      </div>
      <button type="button" className="theme-toggle" aria-label="Switch between light and dark mode" title="Switch theme" onClick={toggleTheme}>
        <span style={{ fontSize: 15 }}>{mode === 'dark' ? '🌙' : '☀️'}</span>
        <span>{mode === 'dark' ? 'Dark mode' : 'Light mode'}</span>
        <span className="knob" />
      </button>
    </aside>
  );
}
