// Jira tickets that are open (or resolved in the last 7 days) but not tracked in FML-Data.xlsx.
// Input: JSON files of rows [{key, sum, st, a}] saved from the Jira search (see docs/REFRESH.md "Untracked").
// Output (stdout): the object to store as intel.json "untracked".
// Usage: node scripts/find-untracked.mjs rows1.json rows2.json ... > untracked.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gen = JSON.parse(fs.readFileSync(path.join(root, 'src/data/generated.json'), 'utf8'));
const tracked = new Set();
Object.values(gen.tasks).forEach((l) => l.forEach((t) => t.id && tracked.add(t.id)));
Object.values(gen.bugs || {}).forEach((l) => l.forEach((t) => t.id && tracked.add(t.id)));

const rows = new Map();
process.argv.slice(2).forEach((f) => JSON.parse(fs.readFileSync(f, 'utf8')).forEach((r) => rows.set(r.key, r)));

const TAG = { 'GT App': 'GT', GT: 'GT', 'DC Predictor': 'DC', DC: 'DC', KC: 'KC', RR: 'RR', PBKS: 'PBKS', MSG: 'MSG', LSG: 'LSG', 'Paarl Royals': 'PAL', 'ICC MOL': 'ICC MOL' };
const isBug = (s) => /^\s*(\[bug|qa-bug|bug)/i.test(s) || /\[bug-/i.test(s);
const platform = (s) => (/\[android\]/i.test(s) ? 'Android' : /\[ios\]/i.test(s) ? 'iOS' : /\[web\]/i.test(s) ? 'Web' : /\[GT App\]/.test(s) ? 'Phase parent' : 'Other');

const out = {}; let unattributed = 0, bugs = 0, total = 0;
for (const r of rows.values()) {
  if (tracked.has(r.key)) continue;
  total++;
  if (isBug(r.sum)) { bugs++; continue; }
  const tag = (r.sum.match(/^\s*\[([^\]]+)\]/) || [])[1];
  const code = TAG[tag];
  if (!code) { unattributed++; continue; }
  const pl = platform(r.sum);
  const p = ((out[code] ||= {})[pl] ||= { count: 0, byStatus: {}, keys: [] });
  p.count++; p.byStatus[r.st] = (p.byStatus[r.st] || 0) + 1;
  if (p.keys.length < 6) p.keys.push(r.key);
}
process.stdout.write(JSON.stringify({ scope: 'FNS tickets from FNS-2200 that are open or resolved in the last 7 days', total, bugsNotTracked: bugs, unattributed, byProject: out }, null, 1));
