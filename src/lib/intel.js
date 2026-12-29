/* Latest signals pulled by /refresh (docs/REFRESH.md) from Slack, Gmail, Granola and Jira.
   Each item has ONE primary home so nothing is shown twice:
     blocker (not high-level)        -> Today "Raised in Slack & calls", and the project page
     high-level track / manual       -> Daily log "Leadership updates"
     project-tagged update           -> that project's page ("Latest updates")
     anything else                   -> Today "Other updates"
   Leave is merged into the shared leave list (store.js). Jira statuses live in the workbook, not here. */
import thirdParty from '../data/thirdPartyLeave.json';
import intel from '../data/intel.json';
import generated from '../data/generated.json';
import gt from '../data/gt.json';

const FAMILY = { DCW: 'DC', DCA: 'DC' };
const CODES = new Set([...Object.keys(generated.projects || {}), 'DC']);
const byDate = (a, b) => (b.date || '').localeCompare(a.date || '');

export const feed = [...(intel.feed || [])].sort(byDate);
export const sources = intel.sources || {};
export const generatedAt = intel.generatedAt;
export const waitingTickets = intel.waiting || [];
export const missingTickets = intel.missing || [];
export const forProject = (code) => feed.filter((f) => f.project === (FAMILY[code] || code));
export const leadership = feed.filter((f) => f.track === 'high-level' || f.source === 'manual');
const isLeadership = (f) => f.track === 'high-level' || f.source === 'manual';
// GT blockers live in gt.json (latest day's open list) so they are stored once; shown here in the same row shape.
const latestGt = [...(gt.days || [])].sort((a, b) => b.date.localeCompare(a.date))[0];
const gtBlockers = (latestGt?.blockers || []).map((b) => ({ id: `gt-${b.id}`, date: b.raised, source: b.source?.split(/[ ,]/)[0]?.toLowerCase() || 'gt', track: 'gt', project: 'GT', kind: 'blocker', text: `${b.text}${b.waitingOn ? ` (waiting on ${b.waitingOn})` : ''}`, people: [] }));
export const raisedBlockers = [...feed.filter((f) => f.kind === 'blocker' && !isLeadership(f)), ...gtBlockers].sort(byDate);
export const otherUpdates = feed.filter((f) => f.kind !== 'blocker' && !isLeadership(f) && !CODES.has(f.project));
export const committedLeave = [...(intel.leave || []), ...(thirdParty.leave || [])].map((l, i) => ({ id: `feed-${i}`, person: l.person, kind: 'Leave', from: l.from, to: l.to, note: l.note, fromFeed: true }));

export const ageHours = (iso) => (iso ? (Date.now() - new Date(iso)) / 36e5 : Infinity);
export const isStale = (iso) => ageHours(iso) > 20; // refreshes are manual; flag anything older than a working day
export const ago = (iso) => { const h = ageHours(iso); return !isFinite(h) ? 'never' : h < 1 ? 'just now' : h < 48 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`; };
