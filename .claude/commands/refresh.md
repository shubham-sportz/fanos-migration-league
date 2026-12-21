---
description: Pull latest from Jira, Granola, Slack, Gmail, Sheets into the dashboard data (read-only, no commit/push)
---

Refresh `src/data/intel.json` and `src/data/standups.json` following `docs/REFRESH.md`.

Hard rules:
- READ-ONLY on Slack, Gmail, Jira, Granola, Notion, Calendar, Sheets. Never post, send, create, edit, label or draft anything.
- Do NOT commit or push. Stop after `pnpm build` passes and report a summary; the user pushes to production themselves.
- If a source fails, keep its previous data, set `sources.<name>.note`, continue with the others, and say so in the summary.
- Summarise; never copy secrets or personal data into the repo.

Finish with: per-source counts (tickets, blocked, feed items by source/track, leave), anything that looked off, and `git status --short`.
