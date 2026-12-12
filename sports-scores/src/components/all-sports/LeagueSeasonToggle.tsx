"use client"

import { Calendar } from "@/components/shadcn/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/shadcn/popover"
import { FALLBACK_IMAGE } from "@/lib/constants"
import { useOrderPreference } from "@/lib/orderPreferences"
import { leagueOrderStorageKey } from "@/lib/storageKeys"
import { LeagueSeasonConfig, SPORT } from "@/types/misc"
import { format } from "date-fns/format"
import {
  ChevronDownIcon,
  ExternalLinkIcon,
  Globe,
  Search,
  Settings,
} from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import {
  redirect,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation"
import { useEffect, useState } from "react"
import CustomizeOrderDialog from "../misc-ui/CustomizeOrderDialog"
import SearchSports from "../misc-ui/SearchSports"
import { Button } from "../shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../shadcn/dropdown-menu"

export default function LeagueSeasonToggle({
  sport,
  leagues,
}: {
  sport: SPORT
  leagues: LeagueSeasonConfig[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Helper to parse league and season from URL by matching against known league slugs
  function getLeagueAndSeasonFromPath(path: string) {
    const parts = path.split("/")
    const sportIdx = parts.indexOf("sports")
    if (sportIdx === -1 || parts.length <= sportIdx + 2)
      return { leagueSlug: null, seasonSlug: null }

    // Everything after /sports/{sport}/
    const remainder = parts.slice(sportIdx + 2).join("/")

    // Match against known league slugs, longest first to prefer "team/4741" over "team"
    const sorted = [...leagues].sort((a, b) => b.slug.length - a.slug.length)
    for (const league of sorted) {
      if (
        remainder === league.slug ||
        remainder.startsWith(league.slug + "/")
      ) {
        const afterLeague = remainder.slice(league.slug.length + 1)
        return {
          leagueSlug: league.slug,
          seasonSlug: afterLeague.split("/")[0] || null,
        }
      }
    }

    return { leagueSlug: null, seasonSlug: null }
  }

  const DEFAULT_LEAGUE: LeagueSeasonConfig = {
    name: "League",
    slug: "",
    seasons: [{ name: "Season", slug: "" }],
  }

  // Helper to find league and season objects
  function findLeagueAndSeason(
    leagueSlug: string | null,
    seasonSlug: string | null,
  ) {
    const league =
      leagues.find((l) => l.slug === leagueSlug) ?? leagues[0] ?? DEFAULT_LEAGUE
    const foundSeason = league.seasons.find((s) => s.slug === seasonSlug)
    const season =
      foundSeason ??
      (seasonSlug !== null ? { name: "Season", slug: "" } : league.seasons[0])
    return { league, season }
  }

  // State initialization
  const [{ league: initialLeague, season: initialSeason }] = useState(() => {
    const { leagueSlug, seasonSlug } = getLeagueAndSeasonFromPath(
      pathname || "",
    )
    return findLeagueAndSeason(leagueSlug, seasonSlug)
  })
  const [selectedLeague, setSelectedLeague] = useState(initialLeague)
  const [selectedSeason, setSelectedSeason] = useState(initialSeason)
  const [todayActive, setTodayActive] = useState(true)
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const dateParam = searchParams?.get("date")
    return dateParam ? new Date(dateParam) : new Date()
  })
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [leagueMenuOpen, setLeagueMenuOpen] = useState(false)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  // `new Date()` resolves to a different day on the server (UTC) than in the
  // user's timezone, so the formatted date is only rendered after hydration.
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const defaultLeagueOrder = leagues.map((league) => league.slug)
  const defaultExcludedFromToday = leagues
    .filter((league) => league.excludeFromToday)
    .map((league) => league.slug)
  const defaultHidden = leagues
    .filter((league) => league.hidden)
    .map((league) => league.slug)
  const {
    order,
    hidden,
    excludedFromToday,
    reorder,
    toggleHidden,
    toggleExcludedFromToday,
    reset,
  } = useOrderPreference(
    leagueOrderStorageKey(sport),
    defaultLeagueOrder,
    defaultExcludedFromToday,
    defaultHidden,
  )
  const leaguesBySlug = new Map(leagues.map((league) => [league.slug, league]))
  const orderedLeagues = order
    .map((slug) => leaguesBySlug.get(slug))
    .filter(
      (league): league is LeagueSeasonConfig =>
        !!league && !hidden.includes(league.slug),
    )

  // Update state if URL changes (e.g., via navigation)
  useEffect(() => {
    if (pathname?.includes("/today")) {
      setTodayActive(true)
      const dateParam = searchParams?.get("date")
      if (dateParam) {
        setSelectedDate(new Date(dateParam))
      }
    } else {
      const { leagueSlug, seasonSlug } = getLeagueAndSeasonFromPath(
        pathname || "",
      )
      const leagueExists = leagues.some((league) => league.slug === leagueSlug)
      if (!leagueExists) {
        setTodayActive(true)
        return
      }

      setTodayActive(false)
      const { league, season } = findLeagueAndSeason(leagueSlug, seasonSlug)
      setSelectedLeague(league)
      setSelectedSeason(season)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams, leagues])

  // Helper to redirect to the correct route
  const redirectToRoute = (
    league: string,
    season: string,
    externalURL?: string,
  ) => {
    if (externalURL) {
      redirect(externalURL)
    } else {
      router.push(`/sports/${sport}/${league}/${season}`)
    }
  }

  // When league changes, reset season to first available for that league
  const handleLeagueChange = (league: (typeof leagues)[0]) => {
    setSelectedLeague(league)
    setSelectedSeason(league.seasons[0])
    setTodayActive(false)
    redirectToRoute(
      league.slug,
      league.seasons[0].slug,
      league.seasons[0].externalURL ?? league.externalURL,
    )
  }

  // When "Today" is clicked, reset to first league and its first season
  const handleTodayClick = () => {
    if (!todayActive) {
      setTodayActive(true)
      setSelectedDate(new Date())
      router.push(
        sport === SPORT.DEFAULT_SPORT
          ? `/sports/today`
          : `/sports/${sport}/today`,
      )
    } else {
      setTodayActive(false)
      redirectToRoute(selectedLeague.slug, selectedSeason.slug)
    }
  }

  // When a date is selected from the calendar
  const handleDateSelect = (date: Date | undefined) => {
    if (!date) return
    setSelectedDate(date)
    setCalendarOpen(false)
    const dateStr = format(date, "yyyy-MM-dd")

    router.push(
      sport === SPORT.DEFAULT_SPORT
        ? `/sports/today?date=${dateStr}`
        : `/sports/${sport}/today?date=${dateStr}`,
    )
  }

  // Helper to truncate long names
  const truncateName = (name: string, maxLength = 14) =>
    name.length > maxLength ? name.slice(0, maxLength - 3) + "..." : name

  return (
    <div className="flex items-center justify-center gap-4 bg-neutral-100 py-4 dark:bg-neutral-900">
      <Button
        variant="outline"
        className="rounded px-4 py-2"
        onClick={handleTodayClick}
      >
        {todayActive ? "Fixtures" : "Today"}
      </Button>
      {/* League Dropdown */}
      <DropdownMenu open={leagueMenuOpen} onOpenChange={setLeagueMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="justify-between">
            {!todayActive && selectedLeague.icon && (
              <Image
                src={selectedLeague.icon}
                alt=""
                width={56}
                height={56}
                style={{ width: "15px", height: "auto" }}
                className="me-1"
              />
            )}
            {todayActive ? "League" : truncateName(selectedLeague.name)}
            <ChevronDownIcon className="ml-2 h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="center"
          className="bg-background w-full border"
        >
          {orderedLeagues.map((league, i) => (
            <DropdownMenuItem
              key={`${league.slug}-${i}`}
              onClick={() => handleLeagueChange(league)}
            >
              {league.icon && (
                <Image
                  src={league.icon}
                  alt=""
                  width={56}
                  height={56}
                  style={{ width: "15px", height: "auto" }}
                />
              )}
              <div className="flex-1">{league.name}</div>
              {league.seasons[0]?.slug === "external" ? (
                <ExternalLinkIcon className="h-4 w-6" />
              ) : (
                league.externalURL && (
                  <Link
                    href={league.externalURL}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Globe className="h-4 w-6" />
                  </Link>
                )
              )}
            </DropdownMenuItem>
          ))}
          {leagues.length > 1 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault()
                  setLeagueMenuOpen(false)
                  setCustomizeOpen(true)
                }}
              >
                <Settings className="size-4" />
                Customize Leagues
              </DropdownMenuItem>
            </>
          )}
          <>
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault()
                setLeagueMenuOpen(false)
                setSearchOpen(true)
              }}
            >
              <Search className="size-4" />
              Search
            </DropdownMenuItem>
          </>
        </DropdownMenuContent>
      </DropdownMenu>

      {leagues.length > 1 && (
        <CustomizeOrderDialog
          title="Customize Leagues"
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
          items={leagues.map((league) => ({
            id: league.slug,
            altText: league.name,
            img: league.icon ?? FALLBACK_IMAGE,
          }))}
          order={order}
          hidden={hidden}
          onReorder={reorder}
          onToggleHidden={toggleHidden}
          excludedFromToday={excludedFromToday}
          onToggleExcludedFromToday={toggleExcludedFromToday}
          onReset={reset}
        />
      )}

      {leagues.length > 1 && (
        <SearchSports
          open={searchOpen}
          onOpenChange={setSearchOpen}
          sport={sport}
        />
      )}

      {/* Season/Year Dropdown or Date Picker */}
      {todayActive ? (
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="justify-between">
              <span className={mounted ? undefined : "invisible"}>
                {mounted ? format(selectedDate, "d MMM yy") : "00 Mmm 00"}
              </span>
              <ChevronDownIcon className="ml-2 h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="center">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={handleDateSelect}
            />
          </PopoverContent>
        </Popover>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="justify-between truncate">
              {selectedSeason.name}
              <ChevronDownIcon className="ml-2 h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            className="bg-background w-full border"
          >
            {selectedLeague.seasons.map((season, i) => (
              <DropdownMenuItem
                key={`${season.slug}-${i}`}
                onClick={() => {
                  setSelectedSeason(season)
                  redirectToRoute(selectedLeague.slug, season.slug)
                }}
                className="flex items-center justify-between"
              >
                {season.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
