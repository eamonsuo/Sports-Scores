import EventsCalendarClient from "@/components/event-calendar/EventsCalendarClient"
import { americanFootballService } from "@/services/american-football.service"
import { aussieRulesService } from "@/services/aussie-rules.service"
import { baseballService } from "@/services/baseball.service"
import { basketballService } from "@/services/basketball.service"
import { cricketService } from "@/services/cricket.service"
import { cyclingService } from "@/services/cycling.service"
import { dartsService } from "@/services/darts.service"
import { sportEventSchedulesActive } from "@/services/dataverse.service"
import { footballService } from "@/services/football.service"
import { golfService } from "@/services/golf.service"
import { iceHockeyService } from "@/services/ice-hockey.service"
import { motorsportService } from "@/services/motorsport.service"
import { rugbyLeagueService } from "@/services/rugby-league.service"
import { rugbyUnionService } from "@/services/rugby-union.service"
import { surfingService } from "@/services/surfing.service"
import { tennisService } from "@/services/tennis.service"

export default async function Home() {
  const upcomingEvents = await sportEventSchedulesActive()

  if (!upcomingEvents || upcomingEvents.length === 0) {
    throw new Error(
      "No sport events returned from Dataverse — preserving stale cache",
    )
  }

  const majorEvents = upcomingEvents.filter((e) => e.type === "major")
  const regularSeasons = upcomingEvents.filter(
    (e) => e.type === "regular-season",
  )

  cricketService.refreshDBRecords()
  tennisService.refreshDBRecords()
  footballService.refreshDBRecords()
  basketballService.refreshDBRecords()
  baseballService.refreshDBRecords()
  americanFootballService.refreshDBRecords()
  rugbyLeagueService.refreshDBRecords()
  aussieRulesService.refreshDBRecords()
  iceHockeyService.refreshDBRecords()
  golfService.refreshDBRecords()
  motorsportService.refreshDBRecords()
  rugbyUnionService.refreshDBRecords()
  // netballMatchesByDate(parsedDate)
  surfingService.refreshDBRecords()
  dartsService.refreshDBRecords()
  cyclingService.refreshDBRecords()

  return (
    <EventsCalendarClient
      majorEvents={majorEvents}
      regularSeasons={regularSeasons}
    />
  )
}
