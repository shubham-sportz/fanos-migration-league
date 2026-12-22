import React, { useEffect, useMemo, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ProjectDetailPage from './pages/ProjectDetailPage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import TrackerPage from './pages/TrackerPage.jsx';
import TodayPage from './pages/TodayPage.jsx';
import TeamPage from './pages/TeamPage.jsx';
import GtPage from './pages/GtPage.jsx';
import QuestionsPage from './pages/QuestionsPage.jsx';
import LogPage from './pages/LogPage.jsx';
import SearchPalette from './components/SearchPalette.jsx';
import { loadProjects } from './data/loadProjects.js';
import { deriveAll } from './lib/derive.js';
import { isNA } from './lib/theme.js';

const rawProjects = loadProjects();

// These are real paths; everything else (project detail) stays state-driven.
const PATH_VIEWS = ['report', 'tracker', 'today', 'team', 'gt', 'questions', 'log'];
const viewFromPath = () => {
  const v = window.location.pathname.replace(/\/+$/, '').slice(1);
  return PATH_VIEWS.includes(v) ? v : 'dashboard';
};

export default function App() {
  const [view, setView] = useState(viewFromPath);
  const [selectedCode, setSelectedCode] = useState(null);

  const projects = useMemo(() => deriveAll(rawProjects), []);

  const portfolio = useMemo(() => {
    const completedHrs = projects.reduce((s, p) => s + p.completed, 0);
    const hasTarget = projects.length > 0 && projects.every((p) => !isNA(p.targetHours));
    const targetHrs = hasTarget ? projects.reduce((s, p) => s + p.targetHours, 0) : null;
    return {
      completedHrs,
      targetHrs,
      remainingHrs: hasTarget ? Math.max(0, targetHrs - completedHrs) : null,
      portfolioPct: hasTarget ? Math.round((completedHrs / targetHrs) * 100) : 'NA',
      count: (status) => projects.filter((p) => p.status === status).length,
    };
  }, [projects]);

  useEffect(() => {
    const onPop = () => {
      setView(viewFromPath());
      setSelectedCode(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const setPath = (path) => {
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
  };

  const handleNavigate = (v) => {
    setPath(PATH_VIEWS.includes(v) ? `/${v}` : '/');
    setView(v);
    setSelectedCode(null);
    window.scrollTo(0, 0);
  };

  const handleOpen = (code) => {
    setPath('/');
    setSelectedCode(code);
    setView('detail');
    window.scrollTo(0, 0);
  };

  const handleBack = () => {
    setPath('/');
    setView('dashboard');
    setSelectedCode(null);
  };

  const selectedProject = projects.find((p) => p.code === selectedCode) || null;

  return (
    <div className="app-shell">
      <Sidebar view={view} onNavigate={handleNavigate} portfolio={portfolio} />
      <main className="main">
        {view === 'dashboard' && <DashboardPage projects={projects} portfolio={portfolio} onOpen={handleOpen} onNavigate={handleNavigate} />}
        {view === 'report' && <ReportPage projects={projects} />}
        {view === 'tracker' && <TrackerPage />}
        {view === 'today' && <TodayPage onNavigate={handleNavigate} />}
        {view === 'gt' && <GtPage />}
        {view === 'questions' && <QuestionsPage />}
        {view === 'log' && <LogPage onNavigate={handleNavigate} />}
        {view === 'team' && <TeamPage projects={projects} />}
        {view === 'detail' && selectedProject && <ProjectDetailPage project={selectedProject} onBack={handleBack} onNavigate={handleNavigate} />}
      </main>
      <SearchPalette projects={projects} onNavigate={handleNavigate} onOpenProject={handleOpen} />
    </div>
  );
}
