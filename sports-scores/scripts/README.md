# Scripts & Data Tools

Quick reference for all scripts and agent commands available to populate the Dataverse `ss_matchsummaries` table.

> All commands run from the `sports-scores` directory.
>
> Always pass `--tsconfig scripts/tsconfig.json` to `tsx`. It aliases `next/cache` to a no-op shim ([shims/next-cache.ts](./shims/next-cache.ts)), because `cacheLife()`/`cacheTag()` throw outside the Next.js runtime.

---

## Scripts

### `bulk-upload-events.ts`

Unified upload script that fetches matches from Sofascore APIs **and** custom sources (F1, Golf, Motorsport substages, file-based JSON) and bulk-uploads them to Dataverse. Handles dedup automatically via a unified adapter registry.

```
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts <leagueId> <seasonId> <sport> [displayType] [allEventsMode] [useSportApi]
```

| Arg             | Description                                        | Default  |
| --------------- | -------------------------------------------------- | -------- |
| `leagueId`      | Sofascore tournament ID or custom league key       | required |
| `seasonId`      | Sofascore season ID or year                        | required |
| `sport`         | Sport key (e.g. `rugby-league`, `motorsport`)      | required |
| `displayType`   | `round` or `date`                                  | `round`  |
| `allEventsMode` | `true` to fetch all pages, `false` for latest only | `true`   |
| `useSportApi`   | `true` to use sport-specific API endpoints         | `false`  |

**Sofascore examples:**

```bash
# NRL 2026
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts 294 86317 rugby-league round false true

# AFL 2026
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts 656 86748 aussie-rules round false
```

**Custom adapter examples:**

```bash
# F1 2026
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts f1 2026 motorsport

# MotoGP 2026
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts 17 2026 motorsport

# Supercars 2026 (file-based)
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts supercars 2026 motorsport

# PGA Tour 2026
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts pga 2026 golf

# LIV Golf 2026
npx tsx --tsconfig scripts/tsconfig.json scripts/bulk-upload-events.ts liv 2026 golf
```

**Custom adapters:** The script contains a unified `adapters` registry. File-based leagues use `createFileAdapter("<leagueId>")` which reads from `scripts/{leagueId}-{seasonId}-events.json`.

---

### `resolve-league.ts`

Generates the regular bulk-upload matrix or resolves one manual league choice from Dataverse. The regular matrix includes leagues where `ss_bulkupload=true`.

```
npx tsx --tsconfig scripts/tsconfig.json scripts/resolve-league.ts --matrix
npx tsx --tsconfig scripts/tsconfig.json scripts/resolve-league.ts "football — Premier League" "96668"
```

---

### `create-match-summary-table.ts`

One-time script to create the `ss_matchsummary` table schema in Dataverse. Only needs to be run once.

```
npx tsx --tsconfig scripts/tsconfig.json scripts/create-match-summary-table.ts
```

---

## Agent Commands (Prompt Files)

Reusable Copilot prompts invoked via `/` in VS Code chat.

### `/scrape-supercars-schedule`

Scrapes Supercars track schedules from supercars.com using Playwright, builds MatchSummary JSON entries, and uploads to Dataverse. Handles timezone conversion, session extraction, and dedup.

**Location:** `.github/prompts/scrape-supercars-schedule.prompt.md`

---

### `/scrape-schedule`

Generic schedule scraper for any sport/tour. Uses MCP browser tools to scrape a URL, maps events to MatchSummary records, creates a staged JSON file, checks in with the user, then uploads via `bulk-upload-events.ts`.

**Location:** `.github/prompts/scrape-schedule.prompt.md`

---

## Current Upload Matrix

Leagues configured for scheduled sync are generated from the Dataverse League table. Set `ss_bulkupload=true` on a league to include it in the regular upload matrix.

---

## Data Files

| File                         | Description                                                                |
| ---------------------------- | -------------------------------------------------------------------------- |
| `supercars-2026-events.json` | 55 Supercars 2026 MatchSummary entries (scraped from supercars.com)        |
| `dpwt-2026-events.json`      | 42 DP World Tour 2026 MatchSummary entries (scraped from europeantour.com) |
