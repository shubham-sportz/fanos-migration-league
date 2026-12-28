import epics from '../data/epics.json';
import { computeTaskProgress } from './derive.js';

/* Jira epics are named "Phase 1 - Homepage", "Phase 2 - UGC" ... (src/data/epics.json maps ticket id -> [epic key, phase, epic name]).
   Only clients that plan in phases (GT) have entries. */
export const isWebview = (t) => /web[\s-]?view/i.test(String((t && t.name) || ''));

// A webview ticket is listed under its own "Webview" category, even when Jira files it under Common Screens or another epic.
export const phaseOf = (t) => {
  const e = t && t.id ? epics[t.id] : null;
  return e ? { epicKey: e[0], phase: e[1], epic: isWebview(t) ? 'Webview' : e[2] } : null;
};
export const hasPhases = (taskList) => (taskList || []).some((t) => phaseOf(t));
export const phaseLabel = (p) => (p ? `Phase ${p}` : 'No phase');

/** Phases present in the list, each with its own progress and its epics. */
export function phaseBreakdown(taskList) {
  const byPhase = new Map();
  (taskList || []).forEach((t) => {
    const info = phaseOf(t);
    const ph = info ? info.phase : 0;
    if (!byPhase.has(ph)) byPhase.set(ph, { phase: ph, tasks: [], epics: new Map() });
    const g = byPhase.get(ph);
    g.tasks.push(t);
    const name = info ? info.epic : 'Not under an epic';
    if (!g.epics.has(name)) g.epics.set(name, { name, key: info?.epicKey, tasks: [] });
    g.epics.get(name).tasks.push(t);
  });
  return [...byPhase.values()]
    .sort((a, b) => (a.phase || 99) - (b.phase || 99))
    .map((g) => ({ phase: g.phase, label: phaseLabel(g.phase), tasks: g.tasks, progress: computeTaskProgress(g.tasks), epics: [...g.epics.values()].map((e) => ({ ...e, progress: computeTaskProgress(e.tasks) })).sort((a, b) => b.tasks.length - a.tasks.length) }));
}
