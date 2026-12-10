import { resolveSportImage } from "@/lib/imageMapping"
import {
  CardVariant,
  DeepPartial,
  MatchStatus,
  MatchSummary,
  SPORT,
  TVConfig,
} from "@/types/misc"
import { addHours } from "date-fns"
import { DataverseSportService } from "./dataverse-sport.service"

class SurfingService extends DataverseSportService {
  constructor() {
    super(SPORT.SURFING, CardVariant.SESSION)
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

    const tournamentImage = resolveSportImage(
      event.venue?.split(",").at(-1)?.trimStart(),
    )

    // Strip out competitorDetails and tv from options to avoid type errors
    const { competitorDetails, tv, ...otherOptions } = options || {}

    return {
      ...event,
      status,
      leagueImg: tournamentImage,
      timer: status.charAt(0) + status.slice(1).toLowerCase(),
      timerDisplayColour: status === MatchStatus.LIVE ? "green" : "gray",
      cardVariant: event.cardVariant ?? CardVariant.SESSION,
      tv:
        event.tv?.length === 0
          ? tvConfig?.channels?.map((channel) => ({
              channel: channel,
              startTime: options?.startDate ?? event.startDate,
              endTime:
                options?.endDate ??
                event?.endDate ??
                addHours(event.startDate, tvConfig.matchLength),
            }))
          : event.tv,
      ...otherOptions,
    }
  }
}

export const surfingService = new SurfingService()
