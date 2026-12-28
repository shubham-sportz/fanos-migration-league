import React, { useEffect, useMemo, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ClientDetailPage from './pages/ClientDetailPage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import TrackerPage from './pages/TrackerPage.jsx';
import TodayPage from './pages/TodayPage.jsx';
import TeamPage from './pages/TeamPage.jsx';
import QuestionsPage from './pages/QuestionsPage.jsx';
import LogPage from './pages/LogPage.jsx';
import QaPage from './pages/QaPage.jsx';
import SearchPalette from './components/SearchPalette.jsx';
import { loadProjects } from './data/loadProjects.js';
import { deriveAll } from './lib/derive.js';
import { buildGroups, groupCodeOf } from './lib/groups.js';
import { isNA } from './lib/theme.js';

const rawProjects = loadProjects();

// Real paths: /today, /tracker ... and one per project: /project/<code> (e.g. /project/gt).
// The old /gt page now lives inside the GT project page.
const PATH_VIEWS = ['report', 'tracker', 'today', 'team', 'questions', 'log', 'overview', 'qa'];
const parsePath = () => {
  const parts = window.location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  if (parts[0] === 'project' && parts[1]) return { view: 'detail', code: decodeURIComponent(parts[1]).toUpperCase(), tab: (parts[2] || '').toLowerCase() || null };
  if (parts[0] === 'gt') return { view: 'detail', code: 'GT', tab: null, legacy: true };
  if (parts[0] === 'projects') return { view: 'dashboard', code: null, tab: null };
  return { view: PATH_VIEWS.includes(parts[0]) ? parts[0] : 'today', code: null, tab: null };
};
const projectPath = (code, tab) => `/project/${String(code).toLowerCase()}${tab ? `/${tab}` : ''}`;

export default function App() {
  const [route, setRoute] = useState(() => {
    const r = parsePath();
    if (r.legacy) window.history.replaceState({}, '', projectPath('GT'));
    return r;
  });
  const view = route.view;
  const selectedCode = route.code;

  const projects = useMemo(() => deriveAll(rawProjects), []);
  const groups = useMemo(() => buildGroups(projects), [projects]);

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
    const onPop = () => setRoute(parsePath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const setPath = (path) => {
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
  };

  const handleNavigate = (v, tab) => {
    const target = v === 'dashboard' ? '/projects' : v === 'today' ? '/' : PATH_VIEWS.includes(v) ? `/${v}${tab ? `?tab=${tab}` : ''}` : '/';
    if (window.location.pathname + window.location.search !== target) window.history.pushState({}, '', target);
    setRoute({ view: v, code: null });
    window.scrollTo(0, 0);
  };

  const handleOpen = (code, tab = null) => {
    const g = groupCodeOf(groups, code) || code;
    setPath(projectPath(g, tab));
    setRoute({ view: 'detail', code: g, tab });
    window.scrollTo(0, 0);
  };

  const handleBack = () => {
    setPath('/projects');
    setRoute({ view: 'dashboard', code: null });
  };

  // an old link to a member project (/project/dcw) shows its client page, and the address is tidied
  const selectedProject = groups.find((p) => p.code === selectedCode) || groups.find((p) => p.memberCodes.includes(selectedCode)) || null;
  useEffect(() => {
    if (selectedProject && selectedProject.code !== selectedCode) {
      window.history.replaceState({}, '', projectPath(selectedProject.code, route.tab));
      setRoute({ view: 'detail', code: selectedProject.code, tab: route.tab });
    }
  }, [selectedProject, selectedCode]); // eslint-disable-line react-hooks/exhaustive-deps
  const setTab = (tab) => { setPath(projectPath(selectedCode, tab)); setRoute({ view: 'detail', code: selectedCode, tab }); };

  return (
    <div className="app-shell">
      <Sidebar view={view} onNavigate={handleNavigate} portfolio={portfolio} />
      <main className="main">
        {view === 'dashboard' && <ProjectsPage groups={groups} onOpen={handleOpen} onNavigate={handleNavigate} />}
        {view === 'overview' && <DashboardPage projects={groups} portfolio={portfolio} onOpen={handleOpen} onNavigate={handleNavigate} />}
        {view === 'report' && <ReportPage projects={projects} />}
        {view === 'tracker' && <TrackerPage groups={groups} />}
        {view === 'today' && <TodayPage onNavigate={handleNavigate} onOpen={handleOpen} groups={groups} />}
        {view === 'questions' && <QuestionsPage />}
        {view === 'qa' && <QaPage />}
        {view === 'log' && <LogPage onNavigate={handleNavigate} />}
        {view === 'team' && <TeamPage projects={projects} />}
        {view === 'detail' && selectedProject && <ClientDetailPage group={selectedProject} tab={route.tab} onTab={setTab} onBack={handleBack} onNavigate={handleNavigate} />}
        {view === 'detail' && !selectedProject && (
          <div className="na">No project with code “{selectedCode}”. <a href="/" onClick={(e) => { e.preventDefault(); handleBack(); }}>Back to the dashboard</a></div>
        )}
      </main>
      <SearchPalette projects={groups} onNavigate={handleNavigate} onOpenProject={handleOpen} />
    </div>
  );
}
