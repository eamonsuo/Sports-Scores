import { FALLBACK_IMAGE } from "@/lib/constants"
import { getCurrentRound, mapFixtureRounds } from "@/lib/eventMapping"
import { resolveSportImage } from "@/lib/imageMapping"
import { getCountryImageUrl, getSportConfigurations } from "@/lib/projUtils"
import {
  Brackets,
  CardVariant,
  CountryFlagCode,
  DeepPartial,
  DisplayTypes,
  FixtureRound,
  LeagueSeasonConfig,
  MatchDetail,
  Matches,
  MatchStatus,
  MatchSummary,
  RoundLabel,
  SPORT,
  SportService,
  Standings,
  TVConfig,
  UpcomingMatches,
} from "@/types/misc"
import { TZDate } from "@date-fns/tz/date"
import { addHours } from "date-fns"
import {
  leaguesBySport,
  matchSummariesBySportAndDay,
  matchSummariesBySportByLeagueBySeason,
  matchSummariesBySportUpcoming,
} from "./dataverse.service"

export class DataverseSportService implements SportService {
  protected sport: SPORT
  protected cardVariant?: CardVariant
  protected leagues: LeagueSeasonConfig[]

  constructor(sport: SPORT, cardVariant: CardVariant = CardVariant.SESSION) {
    this.sport = sport
    this.cardVariant = cardVariant
    this.leagues = []
  }

  async refreshDBRecords() {
    this.leagues = await leaguesBySport(this.sport)
  }

  async matchesByLeagueSeason(
    leagueId: string,
    seasonId: string,
  ): Promise<Matches | null> {
    const [dataverseMatches] = await Promise.all([
      matchSummariesBySportByLeagueBySeason(leagueId, seasonId, this.sport),
    ])

    if (!dataverseMatches || dataverseMatches.length === 0) {
      return null
    }

    const allMatches = dataverseMatches
      .sort(
        (a, b) =>
          new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
      )
      .map((event) => this.eventMapper(event))

    const { leagueConfig } = getSportConfigurations(
      this.leagues,
      leagueId,
      seasonId,
    )

    const fixtures = await mapFixtureRounds(allMatches, leagueConfig)

    return {
      fixtures,
      currentRound: getCurrentRound(fixtures, leagueConfig?.display),
    } as Matches
  }

  async matchesByDate(date: Date): Promise<Matches | null> {
    const [dataverseMatches] = await Promise.all([
      matchSummariesBySportAndDay(this.sport, date),
      this.refreshDBRecords(),
    ])

    if (!dataverseMatches || dataverseMatches.length === 0) {
      return null
    }

    const allMatches = dataverseMatches.map((event) => this.eventMapper(event))

    const fixtures = await mapFixtureRounds(allMatches, this.leagues)

    const live: FixtureRound = {
      matches: allMatches.filter((match) => match.status === MatchStatus.LIVE),
      roundLabel: RoundLabel.LIVE,
    }

    return {
      fixtures: [live, ...fixtures],
      currentRound: getCurrentRound(fixtures, DisplayTypes.LEAGUE),
    }
  }

  async matchesUpcoming(fromDate: TZDate): Promise<UpcomingMatches | null> {
    const [dataverseMatches] = await Promise.all([
      matchSummariesBySportUpcoming(this.sport, fromDate),
    ])

    if (!dataverseMatches || dataverseMatches.length === 0) {
      return null
    }

    const fixtures = await mapFixtureRounds(
      dataverseMatches.map((event) => this.eventMapper(event)),
      this.leagues,
    )

    return {
      fixtures: fixtures,
      currentRound: getCurrentRound(fixtures, DisplayTypes.LEAGUE),
      nextEventDate: fixtures[0]?.matches?.[0]?.startDate,
    }
  }

  async matchesByTeam(id: string): Promise<Matches | null> {
    return null
  }

  async matchDetails(
    matchId: string,
    leagueId: string,
    seasonId: string,
  ): Promise<MatchDetail | null> {
    return null
  }

  async standings(
    leagueId: string,
    seasonId: string,
  ): Promise<Standings | null> {
    return null
  }

  async brackets(leagueId: string, seasonId: string): Promise<Brackets | null> {
    return null
  }

  eventMapper(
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
}
