import generated from './generated.json';
import live from './projectLive.json';
import { NA, round1 } from '../lib/theme.js';

const { projects: projectData, tasks: taskData, timesheet, developers, capacityHoursPerDay } = generated;

const added = Object.fromEntries(Object.entries(live.add || {}).filter(([c]) => !(c in projectData)).map(([c, a]) => [c, { priority: NA, targetHours: NA, actualEndDate: NA, effortSplit: {}, ...a }]));
const PROJECT_CODES = [...Object.keys(projectData), ...Object.keys(added)];
const DEVELOPER_ENTRIES = Object.entries(developers);

export function loadProjects() {
  return PROJECT_CODES.map((code) => {
    // newer information (standups, Slack, calls) wins over the hand-typed Projects sheet; null clears a stale sheet value
    const o = live.projects?.[code] || live.add?.[code] || {};
    const base = projectData[code] || added[code];
    const meta = { ...base, ...Object.fromEntries(['startDate', 'endDate', 'goLiveDate', 'statusOverride'].filter((k) => k in o).map((k) => [k, o[k] === null ? NA : o[k]])) };
    const logged = timesheet[code] || {
      developers: {},
      squadSize: 0,
      minDate: null,
      maxDate: null,
      taskCount: 0,
      tasks: [],
    };
    const teamsByName = Object.fromEntries(DEVELOPER_ENTRIES.map(([name, d]) => [name, d]));

    // Logged hours come ONLY from the workbook's HoursOverride sheet — the
    // per-project sheet just tracks who worked on what and when, no hours.
    // `logged.developers` below is a presence map (everyone the timesheet
    // mentions, at 0h) so a developer still shows up in the squad even
    // before their hours are added to HoursOverride.
    const overrides = Object.entries(meta.actualHoursByDeveloper || {});
    const hoursSource = meta.hoursSource || {};
    const hoursByName = { ...logged.developers };
    let hasOverride = false;
    overrides.forEach(([name, hours]) => {
      hoursByName[name] = hours;
      hasOverride = true;
    });

    const squad = Object.entries(hoursByName)
      .sort((a, b) => b[1] - a[1])
      .map(([name, hours]) => ({
        name,
        role: teamsByName[name]?.role || NA,
        team: teamsByName[name]?.team || NA,
        platform: teamsByName[name]?.platform || '',
        loggedHours: hours,
        // "Manual" = typed in by hand for work never logged against a
        // ticket (see HoursOverride's Source column) — distinct from hours
        // pulled from a Jira worklog sync, which aren't a manual override
        // even though they live in the same HoursOverride sheet.
        isManualOverride: hoursSource[name] === 'Manual',
      }));
    // completedHours counts only named-developer hours (HoursOverride/squad)
    // — actualEffortSplit is shown separately on the Effort Breakdown card as
    // a planned-vs-actual comparison, but no longer added into the total.
    const completedHours = round1(squad.reduce((s, m) => s + m.loggedHours, 0));

    return {
      code,
      // Client name is NA for projects whose client hasn't been filled in yet —
      // fall back to the project code so cards/titles stay distinguishable.
      client: meta.client === NA || !meta.client ? code : meta.client,
      kind: meta.kind,
      priority: meta.priority,
      targetHours: meta.targetHours,
      startDate: meta.startDate,
      endDate: meta.endDate,
      actualEndDate: meta.actualEndDate ?? NA,
      goLiveDate: meta.goLiveDate ?? NA,
      statusOverride: meta.statusOverride ?? NA,
      liveNote: o.note ? `${o.note} (${o.source})` : '',
      sheetDates: !projectData[code] ? null : o.goLiveDate || o.endDate !== undefined ? { endDate: projectData[code].endDate, goLiveDate: projectData[code].goLiveDate } : null,
      effortSplit: meta.effortSplit,
      actualEffortSplit: meta.actualEffortSplit || {},
      wickets: meta.wickets || [],
      // real: timesheet parse, adjusted by any manual overrides above
      completedHours,
      hasManualHours: hasOverride,
      squad,
      squadSize: squad.length,
      firstLoggedDate: logged.minDate,
      lastLoggedDate: logged.maxDate,
      taskCount: logged.taskCount,
      tasks: logged.tasks,
      // Master task checklist (Tasks sheet in FML-Data.xlsx) — the source of
      // truth for completion %, distinct from `tasks` above (the raw timesheet log).
      taskList: taskData[code] || [],
      // Open Bug / Bug Sub-Task tickets from the Bugs sheet. Listed next to the tasks but kept out of taskList so % complete is unchanged.
      bugList: (generated.bugs?.[code] || []).map((b) => ({ ...b, isBug: true, extraBug: true, plannedStart: NA, plannedEnd: NA, actualStart: NA, actualEnd: NA })),
    };
  });
}

export const DEVELOPER_NAMES = DEVELOPER_ENTRIES.map(([name]) => name);
export const CAPACITY_HOURS_PER_DAY = capacityHoursPerDay;
