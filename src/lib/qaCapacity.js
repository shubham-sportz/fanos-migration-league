import cap from '../data/qaCapacity.json';
import generated from '../data/generated.json';

/* QA resourcing, from the "QA Project Capacity Planning" sheet (a snapshot, refreshed with /refresh) set against
   the QA queue in Jira (tickets Ready for QA / In QA in the workbook). A booked day is a green cell in the sheet. */
export const QA = cap;
const isWeekend = (iso) => { const g = new Date(`${iso}T12:00:00`).getDay(); return g === 0 || g === 6; };
export const isoWeekend = isWeekend;

export function qaModel(today) {
  const workdays = cap.days.filter((d) => !isWeekend(d));
  const live = cap.rows.filter((r) => r.status !== 'Completed');
  const people = cap.people.map((name) => {
    const rows = cap.rows.filter((r) => r.members.includes(name));
    const byDay = {};
    cap.days.forEach((d) => { byDay[d] = rows.filter((r) => r.booked.includes(d)); });
    const upcoming = workdays.filter((d) => d >= today);
    const bookedUp = upcoming.filter((d) => byDay[d].length);
    const doubled = upcoming.filter((d) => byDay[d].length > 1);
    const onDone = upcoming.filter((d) => byDay[d].length && byDay[d].every((r) => r.status === 'Completed'));
    const lastBooked = [...workdays].reverse().find((d) => byDay[d].length) || null;
    return { name, byDay, upcoming: upcoming.length, booked: bookedUp.length, free: upcoming.length - bookedUp.length, doubled: doubled.length, onDone: onDone.length, lastBooked, todayRows: (byDay[today] || []).map((r) => r.project) };
  });
  // Jira QA queue per project code
  const queue = {};
  Object.entries(generated.tasks).forEach(([code, list]) => {
    const ready = list.filter((t) => t.jiraStatus === 'Ready for QA').length;
    const inQa = list.filter((t) => t.jiraStatus === 'In QA').length;
    if (ready + inQa) queue[code] = { ready, inQa, total: ready + inQa };
  });
  const codes = [...new Set([...Object.keys(queue), ...live.map((r) => r.code).filter(Boolean)])];
  const demand = codes.map((code) => {
    const rows = cap.rows.filter((r) => r.code === code);
    const staffed = new Set();
    rows.forEach((r) => { if (r.booked.some((d) => d >= today && !isWeekend(d))) r.members.forEach((m) => staffed.add(m)); });
    const planned = rows.filter((r) => r.status !== 'Completed').length > 0;
    return { code, queue: queue[code] || { ready: 0, inQa: 0, total: 0 }, staffed: [...staffed], planned };
  }).sort((a, b) => b.queue.total - a.queue.total);
  return { days: cap.days, workdays, people, demand, live };
}
