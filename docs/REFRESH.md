# Refresh playbook (manual: tell Claude `/refresh`)

Read-only on every source. Output = edits to files in `src/data/`, then `pnpm build`. **No commit/push** —
the user reviews and pushes to `main` (Vercel auto-deploys `main` to production).

Constants: Jira cloudId `164f0b78-3c5e-4fb0-a66f-a120cc7bed1c` (sportzinteractive.atlassian.net). Timezone Asia/Kolkata.

## 1. Jira -> workbook statuses + `intel.json.waiting`
Projects FNS and WNM. JQL: `project in (FNS, WNM) AND (statusCategory != Done OR resolved >= -7d)`; fields: summary,
status, assignee, updated, parent, issuelinks (page through all; large pages are saved to files by the tool — read those).
- Statuses: for every ticket whose key is already a TaskID in `FML-Data.xlsx`, build `{"statuses":{KEY:{status:pending|inprogress|done, jiraStatus}}}`
  (skip projects SO and MCFC: hand-marked done) and run `node scripts/sync-dashboard.mjs payload.json`. This is what feeds
  Dashboard, Projects, Team and Report. There is no separate ticket store.
- `intel.json.waiting` (full replace): tickets with an open "is blocked by" link OR status "Need Clarification":
  `{key, project, assignee, status, updated, summary, url, blocked, blockedReason, waitingOn, waitingFor, since}`.
  Fill the last four from comments/links for blocked tickets; leave null if not stated. Never guess.
- New Jira tickets that are not in the workbook are only reported to the user, not added.

## 2. Granola -> `standups.json` + `intel.json.feed`
New standup / call summaries since the last run: append to `standups.json` in the existing shape
(see the latest entry). Cross-check against transcripts for blockers, leave, decisions.
Also add one `feed` item per notable decision / blocker / leave: `source:"granola"`.

## 3. Slack (read only) -> `intel.json.feed`, `intel.json.leave`
- `#fanos-surface-migration` (C0BLU06GXH6): per-project discussion, blockers, who is on leave. `track:"program"`
- `#fanos-migration` (C0C2SUMJ58Q): high-level updates. `track:"high-level"`
- `#si-i9-team-collaboration` (C0CVAUJC3S4, created 21 Dec, Indexnine/i9 collaboration): `track:"program"`. Also keep an eye on `#build-surface` for GT/Flare discussion.
- `#gt-rewards-migration-fanos-play-and-fanos-surface-migration` (C0CSXQNH10T): GT only. `track:"gt"`
Only messages since `sources.slack.asOf`. Summarise; never paste secrets or personal data.

## 4. Gmail (read only) -> `intel.json.feed` with `source:"gmail"`
Search new mail (since last run) matching: "fanos surface", "surface migration", "FanOS migration", GT, and
the project codes. One summarised item each, with sender and subject.

## 5. Sheets / Notion / GitHub
When the user shares a sheet: `pnpm sync-sheet` rebuilds the workbook; put extra notes in `feed` (`source:"sheets"`).
GitHub: open PRs / failed deploys on this repo can be added as `kind:"blocker"` items.

Items with `source:"manual"` (dates/decisions the user dictated) are never removed by a refresh.

## GT (separate page: `src/data/gt.json`, route `/gt`)
One record per calendar day in `gt.days[]`. **Never edit or delete a past day.** On each refresh upsert today's record only.
Sources: Jira (GT tickets: summary starts with "[GT]", platform from [Web]/[iOS]/[Android]; worklogs for hours), Granola standups and
GT-related calls (resource allocation, estimates), Slack (the GT channel, `#fanos-surface-migration`, `#build-surface`), mail.
Day record: `{date, backfilled?, people:[{name,platform:Web|iOS|Android|Flare|Lead,role,did:[..],hours,tickets:[{key,hours}]}],
leave:[{name,platform,note}], blockers:[{id,platform:Web|iOS|Android|All,text,waitingOn,raised,eta,source}],
eta:{overall,web,ios,android:{date|text,note,source}}, jira:{web,ios,android:{todo,inprogress,qa,done}}, notes:[..]}`.
- `hours` = sum of Jira worklogs started that day by that person on GT tickets; `null` if none (never estimate).
- `blockers` = everything open that day (carry forward until resolved; resolved ones drop from later days only).
- Keep `intel.feed` free of GT items; GT blockers on Today come from the latest GT day.

## Missing tickets (`intel.json.missing`)
Tickets or pages that should exist in Jira but do not (e.g. "Daniel to create the PBKS tickets", a bug someone promised to raise, pages not created yet).
Shape: `{id, project, platform, what, owner, raisedBy, since, source, unconfirmed?}`. Rebuild the list on every refresh from standups, Slack and Jira:
drop an item once the ticket exists. Shown on the project page (Project status summary) and Tracker > Blockers.

## Untracked Jira tickets (`intel.json.untracked`)
Open (or resolved in the last 7 days) FNS tickets that are not in the workbook (tasks or bugs). Weekly or when asked; it is a big pull.
1. Jira JQL per page (key-ordered so pages are stable): `project = FNS AND key >= FNS-<n> AND (statusCategory != Done OR resolved >= -7d) AND key not in (<workbook ids >= n>) ORDER BY created ASC`, fields summary,status,assignee; start at FNS-2200 and continue from the last key + 1.
2. Save each page as rows `[{key,sum,st,a}]` and run `node scripts/find-untracked.mjs rows*.json`; store the output as `intel.json.untracked` (add `asOf`).
3. Shown on the project page (Missing tickets) and Tracker > Blockers. Tickets are only reported, never added to the workbook automatically.

## Where each item shows (one home each — do not duplicate)
- `kind:blocker` (not high-level) -> Today "Raised in Slack & calls" and the project page
- `track:high-level` or `source:manual` -> Daily log "Leadership updates"
- GT -> the GT tracker page (not the feed)
- project-tagged -> that project's page "Latest updates" (DCW/DCA use project `DC`)
- everything else -> Today "Other updates"
- `leave` -> merged into the shared leave list (Team, Today, Dashboard)
- Jira `waiting` -> Tracker > Blockers

## Feed item shape
`{id, date:"YYYY-MM-DD", source:"slack|granola|gmail|sheets|github", track:"program|high-level|gt", project:"GT|KKR|…|null",
  kind:"update|blocker|leave|decision", text, people:["…"], link}` — `id` must be stable (source message id) so reruns dedupe.
`leave`: `{person, from, to, note, source}`. Drop leave whose `to` is in the past.

## Finish
1. Set `generatedAt` and each refreshed `sources.<name>.asOf` (ISO, UTC); on failure set `note`.
2. `pnpm build` (runs data + report checks). If it fails, fix or revert.
3. Stop. Do not commit, push, or post anywhere. Report what changed.

## Questions (`src/data/questions.json`)
Powers the Questions page. `kind: "asked"` = someone asked us (draft an answer from our data); `kind: "ask"` = something we don't know (draft a question with ticket numbers).
- During Slack/Granola/Gmail passes, note questions addressed to the team or to the user. Check the thread for a reply; if already answered, drop the item (or keep with `resolved` date).
- `confidence`: answer | partial | unknown. Use `[EDIT: ...]` for anything we can't fill; the page warns about it.
- `draft` is Slack mrkdwn (`*bold*`, `•` bullets, plain `@Name`). Never send it; the user copies it.
- Keep `id`s stable so "replied" marks (browser-local) stay attached. Set `updated`.
- **Ticket questions** (anything about a Jira ticket): `to` = the person who made the change (Jira changelog author, not the reporter), `cc` = the assignee(s) if different. Fetch with `getJiraIssue expand=changelog`. Put the cc line in the draft too.
- `sentNote`: set when the user already asked it in Slack (check the channels for their own messages) so the page warns before re-sending.

### Standing rule: keep Questions current on EVERY refresh (user instruction, 21 Dec)
For each open item in `questions.json`, re-check Slack (read the thread replies, `slack_read_thread`), Jira (status/comments), Granola and Gmail for an answer. If answered, set
`resolved: {date, by, answer}` (one-line summary of the answer, with ticket numbers) so it moves to the **Answered** tab; if the answer changes our data (dates, owners, scope), update the other files too. Also add new questions found. Never delete answered ones.
- Every question item needs `platform`: `Web`, `iOS`, `Android`, `Apps` (both apps) or `All`. The Questions page groups and filters by it.

## Standup follow-ups (`src/data/followups.json`)
Shown on the Questions page, tab "Standup follow-ups". Every refresh: rewrite it from what is still a problem today (open blockers, late or at-risk items, unanswered asks). Remove items that are resolved, add new ones. Item: `{id, platform: Web|iOS|Android|Apps|All, project, problem, owners:[names], ask, since, tickets?}`; `ask` is the one-line status question for the next standup. Keep ids stable (ticks are browser-local). Also set stale blockers in `intel.feed` to `kind: update` (prefix "RESOLVED:") and prune resolved GT blockers from today's record.

## Daily log (`src/data/log.json`, page `/log`)
History of leave + carry-forward of open items for every project. Mostly computed from data we already keep:
- **Leave:** every refresh, add each leave seen in Slack to `log.json.leave` (`{person, from, to, note, source, project?}`) BEFORE `intel.leave` drops past entries. Never delete from `log.json`. Dedup key is person|from|to.
- **Leave history card** on /log lists everyone's leave (working days, per person) from `log.json` plus `gt.json` leave. Keep it complete: also capture leave posted in Slack that you missed; historic backfill reaches 5 Oct 2026.
- **Questions** carry forward automatically from `questions.json` (`askedOn` to `resolved.date`).
- **Blockers** carry forward from `intel.feed` items with `kind: blocker` until `closed: "YYYY-MM-DD"` is set. When a blocker is resolved, set `closed` (do not just edit the text).
- **Discussed that day** comes from `standups.json` project summaries and `intel.feed` items dated that day.

## Raised-by (user instruction, 24 Dec)
Every question (`askedBy`), standup follow-up (`raisedBy`) and `missing` item (`raisedBy`) needs the person or meeting that raised it, with the channel/date. Fill it on every refresh. Action items live on the Questions page (tab "Action items"), no longer on Tracker > Standups.

## Sheet data is a snapshot, not a source of truth
`tracker.csv` and `blockers.csv` rows are only shown as live when something newer backs them (`src/lib/trackerLive.js`):
Jira tickets that name the row (plain "Bug Fixes" / "Development" rows use the platform's tickets), or a standup, Slack,
call or GT line from the last 8 days that names the client and the item, or a manual edit in the Tracker. Everything else
is listed under "Sheet only" and is not counted. Status for backed rows comes from Jira. So on each refresh, put new
standup/Slack facts into `standups.json` / `intel.json` using the client and item words the sheet uses ("FLARE", "MoEngage",
"Make Stories"), and they keep the row alive.

## Project dates and status overrides
The Projects sheet (go-live, end date, `statusOverride`) is hand-typed. `src/data/projectLive.json` overrides it per project
code with the source (call, Slack, standup) and `null` clears a sheet value nothing backs up. On each refresh, add any
new go-live / end-date decision there. Hard-coded `statusOverride: inprogress` was cleared so status derives from Jira
progress and schedule; only `delivered` (WF, SO, MCFC) is kept from the sheet.

## QA capacity (src/data/qaCapacity.json)

Source: Google Sheet "QA Project Capacity Planning", tab "Web and Mobile" (read-only). The day cells hold no text: a green fill means that person is booked on that project that day, so read cell colours with `get_spreadsheet` + `includeGridData` and `effectiveFormat.backgroundColor`. Keep only live rows plus recently completed ones, from the last 30 days to the end of the sheet's date columns; write them as `rows[{project, status, code, members, booked[iso days]}]` and update `source.asOf`. The page (/qa) compares this with Ready for QA / In QA tickets from the workbook.

## Third-party leave (src/data/thirdPartyLeave.json) - always from this sheet
Planned leave of the third-party resources working on the projects lives in the Google Sheet "Team Leave Planner: Dec 2026 & Jan 2027"
(spreadsheet id `1hJwW1nT14EpGRIaNHpiPQv7nWpJ6BD-U-scCC0oeH0M`, tabs "Dec 2026", "Jan 2027", "Summary"; new month tabs may be added). On EVERY refresh read it
(read-only, `get_values`, e.g. `'Dec 2026'!A1:AH14`) and rewrite the whole file: row 2 holds day numbers from column C, a cell `L` is a leave day, `PH` a public holiday (not leave);
group consecutive leave days into one `{person, from, to, note, source:"sheet"}` entry, merging across weekends but not across a public holiday; use full names (Saurabh Deshmukh, Mohith Reddy,
Dhanashree Thube, Omkar Akubattin, Harsh Lage, Rehan Beg, Yash G, Saifan S). Check each person's count against the sheet's "Leave days" column and the Summary tab. Set `source.asOf`.
The file is merged into the shared leave list (Team, Today, Dashboard) and the Daily log leave history, so do not copy these entries into `intel.json.leave` or `log.json`.
