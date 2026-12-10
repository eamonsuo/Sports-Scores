import {
  fetchGolfLeaderboard,
  fetchGolfRankings,
  fetchGolfSchedule,
} from "@/endpoints/golf.api"
import {
  FALLBACK_IMAGE,
  GOLF_FEDEX_HEADINGS,
  GOLF_LEADERBOARD_HEADINGS,
} from "@/lib/constants"
import { withDevCache } from "@/lib/devCache"
import { resolveSportImage } from "@/lib/imageMapping"
import { getCountryImageUrl } from "@/lib/projUtils"
import {
  Golf_SlashGolfAPI_Leaderboard,
  GolfMatchDetail,
  SlashGolf_MatchPlayRound,
  SlashGolf_PlayerRanking,
  SlashGolf_Tournament,
} from "@/types/golf"
import {
  CardVariant,
  CountryFlagCode,
  DeepPartial,
  FixtureRound,
  LadderGroup,
  MatchStatus,
  MatchSummary,
  SPORT,
  Standings,
  TVConfig,
} from "@/types/misc"
import { addDays, addHours } from "date-fns"
import { DataverseSportService } from "./dataverse-sport.service"
import { ladderConfigByLeagueBySeason } from "./dataverse.service"

class GolfService extends DataverseSportService {
  constructor() {
    super(SPORT.GOLF, CardVariant.SESSION)
  }

  override async matchDetails(
    matchId: string,
    leagueId: string,
    seasonId: string,
  ): Promise<GolfMatchDetail | null> {
    const orgId = leagueId === "pga" ? "1" : "2"

    var rawLeaderboard = await cachedFetchLeaderboard(orgId, matchId, seasonId)
    if (!rawLeaderboard || !rawLeaderboard.leaderboardRows) return null

    return {
      standings: this.leaderboardMapper(
        rawLeaderboard,
        rawLeaderboard.rounds ? ["Team", "Total"] : undefined,
      ),
      matches: rawLeaderboard.rounds
        ? this.matchPlayMapping(rawLeaderboard.rounds)
        : [],
    }
  }

  override async standings(
    leagueId: string,
    seasonId: string,
  ): Promise<Standings | null> {
    const [rawRanking, ladderConfig] = await Promise.all([
      cachedFetchRankings(leagueId === "pga" ? "02671" : "186", seasonId),
      ladderConfigByLeagueBySeason(
        leagueId,
        leagueId === "pga" ? seasonId : seasonId + "/ladder",
      ),
    ])

    if (!rawRanking) {
      return null
    }

    return {
      standings: [
        {
          tables: [
            {
              headings:
                ladderConfig?.ladderGroup[0]?.headings ??
                ladderConfig?.headings ??
                GOLF_FEDEX_HEADINGS,
              data: (rawRanking.rankings as SlashGolf_PlayerRanking[]).map(
                (item) => {
                  let playerName = item.firstName + " " + item.lastName
                  return {
                    position: item.rank,
                    id: item.playerId,
                    teamName: playerName,
                    teamLogo: resolveSportImage(playerName),
                    Total: item.totalPoints?.toString() ?? "",
                    Behind: item.pointsBehind?.toString() ?? "",
                    Prev: item.previousRank?.toString() ?? "",
                  }
                },
              ),
              placingCategories:
                ladderConfig?.ladderGroup[0]?.placingCategories,
            },
          ],
        },
      ],
    }
  }

  override eventMapper(
    event: MatchSummary,
    options?: DeepPartial<MatchSummary>,
    tvConfig?: TVConfig,
  ): MatchSummary {
    let currentDate = new Date()

    const status =
      event.startDate > currentDate
        ? MatchStatus.UPCOMING
        : event.endDate && event?.endDate > currentDate
          ? MatchStatus.LIVE
          : MatchStatus.COMPLETED

    const tournamentImage =
      options?.leagueImg ??
      event.leagueImg ??
      resolveSportImage(event.leagueName)

    // Strip out competitorDetails and tv from options to avoid type errors
    const { competitorDetails, tv, ...otherOptions } = options || {}

    return {
      ...event,
      ...otherOptions,
      status,
      leagueImg:
        tournamentImage === FALLBACK_IMAGE
          ? getCountryImageUrl(CountryFlagCode.UnitedStates)
          : tournamentImage,
      timer: status.charAt(0) + status.slice(1).toLowerCase(),
      timerDisplayColour: status === MatchStatus.LIVE ? "green" : "gray",
      cardVariant: event.cardVariant ?? CardVariant.SESSION,
      tv:
        status !== MatchStatus.COMPLETED && event.tv?.length === 0
          ? tvConfig?.channels?.map((channel) => ({
              channel: channel,
              startTime: options?.startDate ?? event.startDate,
              endTime:
                options?.endDate ??
                event?.endDate ??
                addHours(event.startDate, tvConfig.matchLength),
            }))
          : event.tv,
    }
  }

  leaderboardMapper(
    data: Golf_SlashGolfAPI_Leaderboard,
    headings?: string[],
  ): LadderGroup[] {
    const ladders: LadderGroup[] = [
      // Construct Player rankings
      {
        label: "Players",
        tables: [
          {
            headings: headings ?? GOLF_LEADERBOARD_HEADINGS,
            data: data.leaderboardRows.map((item) => {
              const playerName =
                item.teamId ??
                (item.players === undefined
                  ? `${item.firstName} ${item.lastName}${item.isAmateur ? " (A)" : ""}`
                  : item.players
                      .map(
                        (item) =>
                          `${item.firstName} ${item.lastName}${item.isAmateur ? " (A)" : ""}`,
                      )
                      .join(", "))
              return {
                position: item.position,
                id: item.playerId + playerName,
                teamName: playerName,
                teamLogo: resolveSportImage(playerName),
                Total: item.teamScore ?? item.total,
                Thru: item.thru,
                Rnd:
                  Number(item.currentRoundScore) > 0 &&
                  item.currentRoundScore[0] !== "+"
                    ? "+" + item.currentRoundScore
                    : item.currentRoundScore,
              }
            }),
          },
        ],
      },
    ]

    // Construct Team rankings if applicable
    if (data.teams) {
      const teamTable: LadderGroup = {
        label: "Teams",
        tables: [
          {
            headings: headings ?? GOLF_LEADERBOARD_HEADINGS,
            data: data.teams.map((item, idx) => {
              return {
                position: (idx + 1).toString(),
                id: item.teamId + item.name,
                teamName: item.name,
                teamLogo: resolveSportImage(item.name),
                Total: item.totalScore,
              }
            }),
          },
        ],
      }
      ladders.push(teamTable)
    }

    return ladders
  }

  matchPlayMapping(data: SlashGolf_MatchPlayRound[]): FixtureRound[] {
    return data.map((item) => {
      return {
        roundLabel: item.format,
        // sport: this.sport,
        matches: item.matches.map((match) => {
          const status =
            match.status === "inprogress"
              ? MatchStatus.LIVE
              : match.status === "Final"
                ? MatchStatus.COMPLETED
                : MatchStatus.UPCOMING

          const winnerCode = match.teams.findIndex(
            (team) => team.country === match.matchWinner,
          )

          return {
            id: match.matchId.toString(),
            startDate: new Date(),
            // endDate: ,
            sport: this.sport,
            status: status,
            roundLabel: item.format,
            summaryText:
              match.currentScore === "TIED"
                ? match.currentScore
                : status === MatchStatus.COMPLETED
                  ? `${match.matchWinner} wins ${match.currentScore}`
                  : `${match.matchLeader} leads ${match.currentScore}`,
            timer: match.status,
            timerDisplayColour: status === MatchStatus.LIVE ? "green" : "gray",
            // otherDetail: match.teeTime,
            // venue:
            // matchSlug: "",
            // seasonId: "",
            // leagueId: "",
            // leagueName: options?.leagueName ,
            // leagueSlug: options?.leagueSlug ,
            // leagueImg: FALLBACK_IMAGE,
            competitorDetails: match.teams.map((team) => {
              return {
                id: team.teamId,
                name: team.players
                  .map((player) => player.displayName)
                  .join(" & "),
                score: "",
                img: resolveSportImage(team.country),
                // winDrawLoss: ,
                // slug:,
              }
            }),
            winner: winnerCode === -1 ? undefined : winnerCode + 1,
            // cardVariant: this.cardVariant ?? CardVariant.DEFAULT,
          } as MatchSummary
        }),
      }
    })
  }
}

export const golfService = new GolfService()

const cachedFetchSchedule = withDevCache("golf", "schedule", fetchGolfSchedule)
const cachedFetchRankings = withDevCache("golf", "rankings", fetchGolfRankings)
const cachedFetchLeaderboard = withDevCache(
  "golf",
  "leaderboard",
  fetchGolfLeaderboard,
)

// Hidden in leagueseasonmatches for now
export function mapTournamentToMatchSummary(
  event: SlashGolf_Tournament,
  options?: DeepPartial<MatchSummary>,
  tvConfig?: TVConfig,
): MatchSummary {
  let startDate = new Date(event.date.start + "Z")
  let endDate = new Date(event.date.end + "Z")
  const currentDate = new Date()

  switch (event.name) {
    case "Genesis Scottish Open":
    case "The Open Championship":
    case "Baycurrent Classic":
    case "LIV Golf Riyadh":
    case "LIV Golf Adelaide":
    case "LIV Golf Singapore":
    case "LIV Golf Hong Kong":
    case "LIV Golf South Africa":
    case "LIV Golf Korea":
    case "LIV Golf Andalucia":
    case "LIV Golf UK":
      break
    default:
      startDate = addHours(addDays(startDate, 1), -10)
      endDate = addDays(endDate, 1)
  }

  const tournamentImage = resolveSportImage(event.name)

  const status =
    startDate > currentDate
      ? MatchStatus.UPCOMING
      : endDate > currentDate
        ? MatchStatus.LIVE
        : MatchStatus.COMPLETED

  // Strip out competitorDetails and tv from options to avoid type errors
  const { competitorDetails, tv, ...otherOptions } = options || {}

  return {
    id: event.tournId,
    startDate: startDate,
    endDate: endDate,
    sport: SPORT.GOLF,
    status: status,
    roundLabel: getRoundLabel(event.name, options?.leagueId),
    summaryText: "Details",
    timer: status.charAt(0) + status.slice(1).toLowerCase(),
    timerDisplayColour: status === MatchStatus.LIVE ? "green" : "gray",
    // otherDetail: options?.otherDetail,
    // venue: options?.venue,
    // matchSlug: options?.matchSlug,
    // seasonId: options?.seasonId,
    // leagueId: options?.leagueId,
    leagueName: event.name,
    // leagueSlug: options?.leagueSlug,
    leagueImg:
      tournamentImage === "/vercel.svg"
        ? getCountryImageUrl(CountryFlagCode.UnitedStates)
        : tournamentImage,
    competitorDetails: [],
    // winner: options?.winner,
    cardVariant: CardVariant.SESSION,
    tv:
      status !== MatchStatus.COMPLETED
        ? tvConfig?.channels?.map((channel) => ({
            channel: channel,
            startTime: options?.startDate ?? startDate,
            endTime: options?.endDate ?? endDate,
          }))
        : undefined,
    ...otherOptions,
  }
}

const PGA_OTHER_EVENTS = new Set([
  "Presidents Cup",
  "Hero World Challenge",
  "Grant Thornton Invitational",
])

/** FedExCup Fall events (post-TOUR Championship, award points toward next season) */
const PGA_FALL_EVENTS = new Set([
  "Biltmore Championship Asheville",
  "Bank of Utah Championship",
  "Baycurrent Classic",
  "Butterfield Bermuda Championship",
  "VidantaWorld Mexico Open",
  "World Wide Technology Championship",
  "Good Good Championship",
  "Austin Championship",
  "The RSM Classic",
])

function getRoundLabel(tournamentName: string, leagueId?: string): string {
  if (PGA_OTHER_EVENTS.has(tournamentName)) {
    return "Other"
  }
  if (PGA_FALL_EVENTS.has(tournamentName)) {
    return "FedExCup Fall"
  }
  return leagueId === "pga" ? `FedExCup` : "Schedule"
}
