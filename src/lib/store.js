import { useMemo, useSyncExternalStore } from 'react';
import generated from '../data/generated.json';
import standupData from '../data/standups.json';
import { committedLeave } from './intel.js';
import { evidenceFor, blockerEvidence } from './trackerLive.js';

/* One shared, browser-persisted store for the Tracker, Today, Team and
   Workspace pages. Tracker edits sit on top of tracker.csv / blockers.csv /
   standups.json; workspace records (follow-ups, decisions, notes, leave) are
   the manager's own. Both live in this browser only. */
function makeStore(key, empty) {
  const load = () => { try { return { ...empty, ...(JSON.parse(localStorage.getItem(key)) || {}) }; } catch { return empty; } };
  let state = load();
  const subs = new Set();
  const store = {
    key,
    empty,
    get: () => state,
    set(fn) {
      state = fn(state);
      try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* storage unavailable */ }
      subs.forEach((f) => f());
    },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === key) { state = load(); subs.forEach((f) => f()); } });
  return store;
}

export const EMPTY_EDITS = { tasks: {}, blockers: {}, actions: {}, log: [] };
export const EMPTY_WORKSPACE = { leave: [], qdone: {} };
export const trackerStore = makeStore('fml-tracker-edits-v1', EMPTY_EDITS);
export const workspaceStore = makeStore('fml-workspace-v1', EMPTY_WORKSPACE);
export const useStore = (s) => useSyncExternalStore(s.subscribe, s.get, s.get);

export const isoToday = () => new Date().toISOString().slice(0, 10);
export const taskKey = (t) => `${t.client}|${t.item}`;
export const FIELD_LABEL = { status: 'Status', endDate: 'End date', assignee: 'Assignee', comments: 'Comments', update: 'Latest update' };

export function editField(kind, key, label, field, from, to) {
  if ((from || '') === (to || '')) return;
  trackerStore.set((e) => ({ ...e, [kind]: { ...e[kind], [key]: { ...e[kind][key], [field]: to } }, log: [...e.log, { date: isoToday(), label, field, from, to }] }));
}
export const toggleAction = (a) => trackerStore.set((e) => ({ ...e, actions: { ...e.actions, [a.date + a.id]: a.status === 'Done' ? 'Open' : 'Done' } }));
export const resetEdits = () => trackerStore.set(() => EMPTY_EDITS);

/** Tracker data with edits applied: files + edits. */
export function useLive() {
  const edits = useStore(trackerStore);
  // Sheet rows are a stale snapshot. Rows backed by Jira tickets take their status from Jira; rows with no newer evidence
  // (and no edit of yours) are kept apart as `sheetOnly` and left out of every count.
  const all = useMemo(() => (generated.tracker || []).map((t) => {
    const o = t.item && edits.tasks[taskKey(t)];
    if (o) return { ...t, ...o, _edited: true, _live: true };
    const ev = t.item ? evidenceFor(t) : null;
    if (!ev) return { ...t, _live: false };
    return { ...t, status: ev.jira && !(t.status === 'Blocked' && ev.mention) ? ev.jira.status : t.status, _sheetStatus: t.status, _jira: ev.jira, _mention: ev.mention, _live: true };
  }), [edits.tasks]);
  const items = useMemo(() => all.filter((t) => t._live), [all]);
  const sheetOnly = useMemo(() => all.filter((t) => !t._live), [all]);
  const allBlockers = useMemo(() => (generated.blockers || []).map((b) => { const o = edits.blockers[b.id]; return o ? { ...b, ...o, _edited: true } : b; }), [edits.blockers]);
  const blockers = useMemo(() => allBlockers.filter((b) => b._edited || b.status === 'Completed' || blockerEvidence(b)), [allBlockers]);
  const staleBlockers = useMemo(() => allBlockers.filter((b) => !blockers.includes(b)), [allBlockers, blockers]);
  const standups = useMemo(() => [...(standupData.standups || [])].sort((a, b) => b.date.localeCompare(a.date)), []);
  const actions = useMemo(() => standups.flatMap((st) => st.actions.map((a) => ({ ...a, date: st.date, status: edits.actions[st.date + a.id] || a.status }))), [standups, edits.actions]);
  return { items, sheetOnly, blockers, staleBlockers, standups, actions, edits };
}

/* workspace records */
const uid = () => Math.random().toString(36).slice(2, 9);
export const addRecord = (list, rec) => workspaceStore.set((w) => ({ ...w, [list]: [{ id: uid(), created: isoToday(), ...rec }, ...w[list]] }));
export const patchRecord = (list, id, patch) => workspaceStore.set((w) => ({ ...w, [list]: w[list].map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
export const removeRecord = (list, id) => workspaceStore.set((w) => ({ ...w, [list]: w[list].filter((r) => r.id !== id) }));

/** Leave you record on the Team page. Meeting data lives in the Tracker's Standups tab. */
/** Workspace with leave = committed leave (from Slack, via /refresh) + leave recorded in this browser. */
export const useWorkspace = () => {
  const ws = useStore(workspaceStore);
  return useMemo(() => {
    const key = (l) => `${l.person.toLowerCase()}|${l.from}|${l.to}`;
    const seen = new Set(committedLeave.map(key));
    return { ...ws, leave: [...committedLeave, ...ws.leave.filter((l) => !seen.has(key(l)))] };
  }, [ws]);
};

/** Whole-install backup / restore (both stores). */
export const exportBackup = () => JSON.stringify({ app: 'fml', version: 1, exportedAt: new Date().toISOString(), edits: trackerStore.get(), workspace: workspaceStore.get() }, null, 2);
export function importBackup(text) {
  const d = JSON.parse(text);
  if (d.app !== 'fml') throw new Error('Not an FML backup file');
  trackerStore.set(() => ({ ...EMPTY_EDITS, ...d.edits }));
  workspaceStore.set(() => ({ ...EMPTY_WORKSPACE, ...d.workspace }));
}
