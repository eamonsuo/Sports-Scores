/**
 * Generates the bulk-upload matrix or resolves a manual league choice.
 *
 * Usage:
 *   npx tsx --tsconfig scripts/tsconfig.json scripts/resolve-league.ts --matrix
 *   npx tsx --tsconfig scripts/tsconfig.json scripts/resolve-league.ts "<sport> — <league name>" [seasonId override]
 */

import { SPORT_ARRAY } from "@/lib/constants"
import {
  leaguesBySport,
  leaguesBySportForBulkUpload,
} from "@/services/dataverse.service"
import { SPORT } from "@/types/misc"
import { appendFileSync } from "fs"
import { loadEnvConfig } from "@next/env"

loadEnvConfig(process.cwd())

type MatrixEntry = {
  name: string
  leagueId: string
  seasonId: string
  sport: string
}

async function generateMatrix(): Promise<void> {
  const matrix: MatrixEntry[] = []

  for (const sport of SPORT_ARRAY) {
    const leagueList = await leaguesBySportForBulkUpload(sport)

    for (const league of leagueList) {
      const latestSeason = league.seasons[0]
      if (!league.slug || !latestSeason?.slug) continue

      matrix.push({
        name: `${league.name} ${latestSeason.name}`,
        leagueId: league.slug,
        seasonId: latestSeason.slug,
        sport,
      })
    }
  }

  process.stdout.write(JSON.stringify(matrix))
}

async function resolveLeague(
  leagueId: string,
  seasonIdOverride?: string,
): Promise<void> {
  const override = seasonIdOverride?.trim()
  const candidates: Array<{
    sport: SPORT
    league: Awaited<ReturnType<typeof leaguesBySport>>[number]
  }> = []

  for (const sport of SPORT_ARRAY) {
    const leagues = await leaguesBySport(sport)
    for (const league of leagues) {
      if (league.slug === leagueId) {
        candidates.push({ sport, league })
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error(`League ID not found: "${leagueId}"`)
  }

  const selected =
    candidates.length === 1
      ? candidates[0]
      : candidates.find(({ league }) =>
          override
            ? league.seasons.some((season) => season.slug === override)
            : false,
        )

  if (!selected) {
    if (override) {
      throw new Error(
        `Season ID "${override}" not found for league ID "${leagueId}"`,
      )
    }
    throw new Error(
      `League ID "${leagueId}" matches multiple sports. Provide seasonId to disambiguate.`,
    )
  }

  const resolvedSeasonId =
    override || selected.league.seasons[0]?.slug
  if (!resolvedSeasonId) {
    throw new Error(`League ID "${leagueId}" has no configured season`)
  }

  console.log(`Resolved: ${leagueId}`)
  console.log(`  leagueId: ${leagueId}`)
  console.log(
    `  seasonId: ${resolvedSeasonId}${override ? " (override)" : " (latest)"}`,
  )
  console.log(`  sport: ${selected.sport}`)

  const outputFile = process.env.GITHUB_OUTPUT
  if (outputFile) {
    appendFileSync(outputFile, `leagueId=${leagueId}\n`)
    appendFileSync(outputFile, `seasonId=${resolvedSeasonId}\n`)
    appendFileSync(outputFile, `sport=${selected.sport}\n`)
  } else {
    console.log("\n(No $GITHUB_OUTPUT — running locally)")
  }
}

async function main(): Promise<void> {
  const [, , mode, leagueId, seasonIdOverride] = process.argv

  if (mode === "--matrix") {
    await generateMatrix()
    return
  }

  if (!mode) {
    throw new Error(
      'Usage: resolve-league.ts --matrix | "<leagueId>" [seasonId]',
    )
  }

  await resolveLeague(mode, leagueId || seasonIdOverride)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
