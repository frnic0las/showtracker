# Mockups: Where to watch (issue #139)

Shows where a title can be watched in France, and whether that costs anything beyond the
subscriptions the user already has. Four additions:

- one **"Where to watch" block** on movie and series pages
- one **poster mark** on the Series and Movies tabs
- one **watchlist filter**, "Available to you"
- one **Profile setting**, "My platforms"

Open `index.html` in a browser and switch the OS appearance to see light and dark. Frames are 390px
wide, 375px in the last group, and scroll.

**Real and sample data.** Each frame caption says which it uses. Availability for Ghosts, Kiss of the
Dragon and Lucky Number Slevin is the data from the issue. White Meridian, Deep Winter, Copper
Street, Blue Hour, Harbor Lights, Night Ferry, Low Orbit, The Salt Road, Paper Moons, Glass Valley
and The Long Dark are invented titles with sample availability. Episode dates and counts, watchlist
dates and profile figures are placeholders. The selected platforms are Canal+, Apple TV, HBO Max,
Disney Plus and Amazon Prime Video, unless the frame says none.

**Logos.** Letter tiles stand in for platform logos. Production uses the logos TMDB returns.

## Screens

| # | Screen | State |
| - | ------ | ----- |
| 1 | Movie page, not tracked | Rent or buy only: 7 stores, closed |
| 2 | Movie page, in the watchlist | Rent or buy only: 5 stores, opened |
| 3 | Movie page | Available to you, included in a subscription (sample) |
| 4 | Movie page | Availability could not be loaded |
| 4b | Movie page, in the watchlist | Not released yet (sample) |
| 5 | Series page, next episode in S1 | Available to you, free |
| 6 | Series page, next episode in S4 | Not on your platforms, although S1 to S3 are free |
| 7 | Series page, next episode in S6 | No known platform |
| 7b | Series page, next episode not aired | Not released yet (sample) |
| 8 | Series page, next episode in S4 | No platform chosen yet |
| 9 | Series page | Loading |
| 10 | Series page | Nothing left to watch: no block |
| 11a to 11f | Block only | S2, S3, S5, movie with no known platform, movie loading, series failure |
| 12 | Series tab | Marks in Continue watching and Watchlist |
| 13 | Series tab | Watchlist filter on |
| 14 | Series tab | Availability could not be loaded |
| 15 | Series tab | No platform chosen yet |
| 16 | Movies tab | Watchlist, filter off |
| 17 | Movies tab | Filter on, with a different sort |
| 18 | Movies tab | Filter on, no matching title |
| 19 | Movies tab | Filter on, no platform chosen |
| 20 | Movies tab | Touch-and-hold sheet over a marked poster |
| 21, 23 | Profile | Platforms chosen, none chosen |
| 22 | Profile | "My platforms" sheet |
| 24 to 27 | 375px width | Opened store list, three subscriptions, three-digit count, sheet |

---

## Decisions

### 1. The series block answers for one season

The season is the one of the next episode to watch, the same episode as the "Next up" card
(`nextEpisode` in `series/[id]/page.tsx`). The heading names it, "Where to watch · Season 4", and so
does the line under the answer.

The block never mentions other seasons. Saying "Seasons 1 to 3 are free on TF1+" on frame 6 would be
true, but it would suggest that the series can be continued.

| Case | Season used |
| ---- | ----------- |
| Watching, or in the watchlist | Next episode's season |
| Not tracked | Same rule, so season 1 for a series never started. The page already shows "Next up" in this case |
| Stopped | Season of the paused episode. It helps decide whether to resume |
| Next episode not aired yet | That episode's season, usually with "Not released yet". See decision 4 |
| Every episode watched | No block. An answer about a season already watched would be noise |

### 2. Cheapest way first, each platform once

Rows appear in this order: Free, Subscription, Rent or buy. A platform stays only in the cheapest row
where it is listed, so TF1+ is shown as free and disappears from Subscription.

- Free and free with ads are one row, "Free". The issue counts both as free.
- Rent and buy are one row. The key becomes "Rent" or "Buy" when every store does only that (S5). In
  a mixed list, a store that does only one says so: "Buy only" under YouTube.
- Entries covered by one choice in decision 5 are shown once, under the name of the choice: Netflix and
  Netflix Standard with Ads as Netflix, HBO Max and HBO Max Amazon Channel as HBO Max.
- Selected platforms come first in the Subscription row.
- A row with up to 3 platforms shows their names. With 4 or more it shows 3 logos and a count, and
  opens on tap. Seven stores take 44px closed.

### 3. No platform chosen yet

Free titles are still available to the user. Nothing is called unavailable.

| Place | Behavior |
| ----- | -------- |
| Detail page, title is free | "Available to you", as usual |
| Detail page, on subscription | Neutral "On subscription", and a "Choose your platforms" row to Profile. If none of the platforms can be selected: "Not on your platforms", without the row |
| Detail page, rent or buy only | "Costs extra": true whatever the user subscribes to |
| Continue watching | No marks and no legend |
| Watchlists | Free titles keep their mark |
| Filter | Works, matches free titles only, and says so with a link to Profile |

### 4. Not released, empty list and load failure are different states

| Platforms listed | Released | Result |
| ---------------- | -------- | ------ |
| Yes | Yes or no | The usual answer and rows |
| No | No | "Not released yet" (4b, 7b) |
| No | Yes | "No known platform" (7, 11d) |
| Could not be loaded | Yes or no | "Couldn't load availability" (4, 11f) |

- **Not released, series:** the next episode airs after today, or has no air date. Migration 009 already
  treats an episode without an air date as not released.
- **Not released, movie:** the release date is after today, the rule behind the "Unreleased" label in
  `MovieHero`. A movie without a release date is not covered: it says "No known platform".
- The series text says that the next episode hasn't aired, because earlier episodes of the same season
  may already be out. The date is not repeated: the "Next up" card shows it.
- JustWatch is credited, as for an empty list.
- The state exists only in the detail block. Continue watching only counts aired episodes, and a
  watchlist title with nothing listed has no mark.

- **Empty list:** "No known platform". The text says that JustWatch lists nothing and that it does not
  cover every platform. JustWatch is credited, because an empty answer is still its data.
- **Load failure:** "Couldn't load availability", with Retry. No credit and no TMDB link.
- **Continue watching, empty list:** marked, because the issue counts it as not available. The legend
  says "Next episode not **found** on your platforms", which is true for an empty list and for a
  title on another subscription.
- **Continue watching, load failure:** never marked. One line at the top of the tab says that the
  check failed.

### 5. "My platforms" choices

Seven choices, one per service. A second line removes the ambiguity where names are close.
A choice only applies to TMDB's subscription type (`flatrate`), never to rent or buy.

| Choice | TMDB entries covered | Not covered |
| ------ | -------------------- | ----------- |
| Amazon Prime Video | Amazon Prime Video, Amazon Prime Video with Ads | Any Amazon Channel, Amazon Video |
| Apple TV | Apple TV | Apple TV Store |
| Canal+ | Canal+ | Canal VOD |
| Disney Plus | Disney Plus | |
| HBO Max | HBO Max, HBO Max Amazon Channel | |
| Netflix | Netflix, Netflix Standard with Ads | |
| Paramount+ | Paramount+, Paramount Plus Premium, the Paramount+ Amazon Channel | |

- **TMDB provider ids and exact entry names were not checked and must be confirmed at implementation**,
  in particular for Paramount+, Canal+ and Disney Plus. Match by id, not by name.
- It is a short hand-written list, because the grouping above cannot be derived from TMDB.
- A platform outside the list, such as Molotov TV, SFR Play or TF1+ as a subscription, still appears on
  detail pages under its TMDB name. It cannot be selected, so it never makes a title available. TF1+ as
  free always counts.
- For that reason, the text under "Not on your platforms" says "other platforms", not "platforms you
  haven't selected".
- Accepted limit: one choice covers several plans, whose catalogs can differ. A title missing from the
  user's own plan (with ads, or through an Amazon Channel) would wrongly show as available.

### 6. Poster marks

Both marks are a 24px disc at the bottom left, away from the unwatched badge and the watched toggle at
the top right.

| Mark | Where | Look |
| ---- | ----- | ---- |
| Not available | Continue watching | Slashed screen, white on black at 75% |
| Available | Movies and Series watchlists | Screen, white on accent |

- The slash carries the difference, not only the color. A white outline separates the disc from dark
  and blue posters.
- The poster is not dimmed. Dimming means stopped.
- The glyph is a screen, not a play triangle: play would promise that a tap starts the video. A check
  already means watched.
- It is also the icon of the Series tab. This was reviewed and kept for both tabs: the filter pill above
  the grid explains it.
- The mark is not a control. A tap opens the detail page and a long press opens the action sheet,
  as anywhere on the poster. The sheet itself does not change.
- Archives and the Upcoming view have no marks.

### 7. Watchlist filter

A pill under the "Watchlist" heading, the same in both tabs. Movies keeps its sort control on the
heading line. The pill contains the "available" mark, so it is also its legend, and the JustWatch
credit sits on the same row.

- On: accent outline, tint and a cross. Tapping again turns it off.
- The heading count is the number of titles shown.
- Marks are hidden while the filter is on, because every title shown would have one.
- No result: a short message with "Show all". The pill stays in place as a second way back.
- The filter resets on a new visit. It does not affect Continue watching.

### 8. Credit and outbound link

| Place | Credit |
| ----- | ------ |
| Detail block | "France · Data: JustWatch", under the card |
| Continue watching | End of the legend, shown only when a poster is marked |
| Watchlists | "Data: JustWatch", on the filter row |
| "My platforms" sheet | "Platform list: TMDB and JustWatch" |
| Profile, About | "Where-to-watch data is provided by JustWatch." |

The only outbound link is "View on TMDB", under the card. Platform names and logos are not links and
have no chevron. The chevron on "Rent or buy" opens the list in place. No price or end date is shown.

---

## UI copy

`{n}` is the season number. On movies, use the second wording.

### Detail block

| State | Title | Text |
| ----- | ----- | ---- |
| Free | Available to you | Season {n} is free / Free to watch |
| Included | Available to you | Season {n} is included with Canal+ / Included with Canal+ |
| No platform chosen, on subscription | On subscription | Choose your platforms to see if season {n} is included / Choose your platforms to see if it's included |
| Another subscription, with or without rent or buy | Not on your platforms | Season {n} is on other platforms / Included with other platforms |
| Rent or buy only | Costs extra | Nothing free or included is listed |
| Empty list, not released | Not released yet | The next episode hasn't aired. JustWatch lists nothing for season {n} in France yet. / JustWatch lists nothing for this movie in France yet. |
| Empty list, released | No known platform | JustWatch lists nothing for season {n} in France. It may still be on a platform JustWatch doesn't cover. / JustWatch lists nothing for this movie in France. It may still be on a platform JustWatch doesn't cover. |
| Load failure | Couldn't load availability | It may still be available |

The first matching line wins, from top to bottom. When several selected platforms include the title,
name the first one.

Row keys: `Free`, `Subscription`, `Rent or buy`, `Rent`, `Buy`. Count: `{n} stores`, or `{n} platforms`
in the Free and Subscription rows. Row action: `Choose your platforms`. Failure button: `Retry`.

### Tabs

| Element | Copy |
| ------- | ---- |
| Continue watching legend | Next episode not found on your platforms. Data: JustWatch |
| Filter | Available to you |
| Credit | Data: JustWatch |
| No result, title | Nothing available to you |
| No result, Movies | None of the {n} movies in your watchlist is listed as free or on your platforms. |
| No result, Series | None of the {n} series in your watchlist is listed as free or on your platforms. |
| No result, single title | The movie / series in your watchlist isn't listed as free or on your platforms. |
| No result, button | Show all |
| No platform chosen, filter on | Free titles only. / Choose your platforms |
| Failure, all titles | Couldn't check what's available to you. / Retry |
| Failure, some titles | Couldn't check availability for {n} titles. / Retry |

### Profile

| Element | Copy |
| ------- | ---- |
| Group | Where to watch |
| Row | My platforms, with `{n} selected` or `None` |
| Text under the row | Subscriptions you have. Free titles always count as available to you. |
| Sheet | My platforms / Select the subscriptions you have. |
| Amazon Prime Video | With or without ads. Channels not included |
| Apple TV | The subscription, not the Apple TV Store |
| Canal+ | The subscription, not Canal VOD |
| HBO Max | Direct subscription or Amazon Channel |
| Netflix | With or without ads |
| Paramount+ | Any plan, direct or Amazon Channel |
| Save failure, in the sheet | Couldn't save. Try again. |

---

## Component mapping

Tokens are those of `src/app/globals.css`, where `rounded-sm` is 8px, `rounded-md` 12px and
`rounded-lg` 16px. No new token. Component names are suggestions.

### Detail block (`WhereToWatch`)

Placed after the action block and before "Overview" on movies. On series, after the "Next up" card or
the stopped banner and before "Seasons".

```
Heading:     px-4 pt-4 pb-2 text-[20px] font-semibold tracking-tight text-text-primary
  season:    text-text-secondary
Card:        mx-4 overflow-hidden rounded-md bg-bg-secondary
Answer:      flex items-center gap-3 p-3.5
  disc:      flex h-9 w-9 shrink-0 items-center justify-center rounded-full
               available: bg-accent/[.18] text-accent
               others:    bg-text-secondary/[.18] text-text-secondary
  title:     text-[15px] font-semibold text-text-primary
  text:      mt-0.5 text-[13px] text-text-primary
Separator:   ml-4 border-t border-separator
Row:         flex min-h-11 items-center justify-between gap-4 px-4 py-2 text-[15px] text-text-primary
  names:     flex flex-wrap justify-end gap-x-3 gap-y-1.5
  platform:  inline-flex items-center gap-1.5
  logo:      h-6 w-6 shrink-0 rounded-[6px] border border-separator
Store list:  <details>, with the row as <summary>
  chevron:   that of SeasonAccordion: h-4 w-2.5 text-text-tertiary, rotate-90 when open
  content:   grid grid-cols-2 gap-x-3 gap-y-2.5 px-4 pb-3.5 pt-1 text-[13px]
  remark:    block text-xs text-text-secondary
Retry:       the Resume pill of StoppedBanner
Under card:  flex min-h-11 items-center justify-between gap-3 px-4 text-[13px] text-text-secondary
  link:      inline-flex min-h-11 items-center gap-1 font-semibold text-accent
```

`<details>` needs no client code, so the block can stay a Server Component. Only Retry needs a client
part. The card and answer line follow `MovieStateCard` and the Details list of the movie page.

**Loading.** Show the heading, season included, then the card with `animate-pulse rounded
bg-bg-elevated` bars for the answer and one row, and keep the 44px line under the card empty. Load the
block in its own `Suspense` boundary so that it never delays the page. Do not add it to the two
`loading.tsx` files: a finished series has no block.

### Poster marks (`MovieCard`, `SeriesPosterCard`)

```
Shell:          pointer-events-none absolute bottom-2 left-2 flex h-6 w-6 items-center
                  justify-center rounded-full text-white ring-1 ring-white/70
Not available:  bg-black/75
Available:      bg-accent
Glyph:          14px, stroke 2.2. The screen is SeriesIcon from BottomNav
```

Marks appear when availability arrives, without a placeholder. They do not move anything.

### Legend, filter and messages

```
Legend:       mx-4 mt-1 flex items-center gap-2 py-2 text-[13px] text-text-primary
  mark:       the poster mark at h-5 w-5
  credit:     whitespace-nowrap text-text-secondary
Filter row:   -mt-2 flex items-center justify-between px-4 pb-2 text-xs text-text-secondary
  button:     inline-flex min-h-11 items-center
  pill:       inline-flex h-9 items-center gap-2 rounded-full border border-transparent
                bg-bg-secondary pl-1.5 pr-3 text-[13px] font-semibold text-text-primary
  pill, on:   border-accent bg-accent/[.14]
Message line: flex items-center justify-between gap-2 px-4 text-[13px] text-text-primary
  action:     min-h-11 min-w-11 text-[13px] font-semibold text-accent
No result:    flex flex-col items-center gap-1 px-10 pb-2 pt-7 text-center
  title:      text-[17px] font-semibold text-text-primary
  text:       max-w-[260px] text-[15px] leading-snug text-text-secondary
  button:     mt-3, then the Resume pill of StoppedBanner
```

- "No result" follows the empty watchlist message of `MoviesList`. `CenteredState` is too tall here
  (`min-h-[60vh]`).
- The failure line goes at the top of the "To watch" view and of `MoviesList`. When every title
  failed, the filter row is hidden. When only some failed, it stays and the line remains above it.
- Pass the unfiltered count to `MovieSortMenu`. It hides itself at 1 title or fewer, and would
  otherwise come and go with the filter.

### Profile

- **Row:** a group between `StatsSummary` and Account, with the classes of the existing groups. The
  value is `text-[15px] text-text-secondary`, followed by the chevron.
- **Sheet:** the existing `Sheet` with `title="My platforms"`.
- **Choice:** `flex min-h-[52px] w-full items-center gap-3 px-4 py-1.5 text-left text-[17px]
  text-text-primary`, with `border-t border-separator` between rows.
- **Choice details:** logo `h-8 w-8 rounded-sm`, second line `text-[13px] text-text-primary`, and the
  check of `MovieSortMenu` in `text-accent`.
- **Saving:** each tap saves at once. On failure the check reverts and the message appears in
  `text-[13px] text-accent-red`.
- **About:** one more paragraph in `TmdbAttribution`, in the style of the existing one.

---

## Accessibility

- **Marks:** add the state to the link name. `MovieCard`: `aria-label="{title}, available to you"`.
  `SeriesPosterCard`: an `sr-only` line, "Available to you" or "Next episode not found on your
  platforms". The glyph is `aria-hidden`.
- **Filter:** `aria-pressed` on the button. Announce the new count with a polite live region.
- **Platform choices:** `role="checkbox"` with `aria-checked`.
- **Logos:** empty `alt`, since the name is next to them. The closed store row reads "Rent or buy,
  7 stores".
- **TMDB link:** `aria-label="View on TMDB, opens in the browser"`.
- **Failure lines:** `role="status"`.
- **Touch targets:** every new control is at least 44 × 44px. The pill is drawn 36px high inside a 44px
  button.

Contrast, computed from the tokens:

| Element | Light | Dark |
| ------- | ----- | ---- |
| Answer, rows and text on the card (`text-primary`) | 18.8:1 | 17.0:1 |
| Filter label when on | 17.5:1 | 18.8:1 |
| "Not available" glyph on its disc, over a white poster | 10.4:1 | 10.4:1 |
| "Available" glyph on accent | 4.0:1 | 3.7:1 |
| Credit (`text-secondary`) on the page | **3.4:1** | 6.4:1 |
| Accent link on the page | **4.0:1** | 5.8:1 |
| Retry pill on the card | **3.0:1** | **4.0:1** |

Glyphs need 3:1 and text needs 4.5:1. The values in bold are below the text threshold. They come from
existing tokens and patterns, used across the app, and should be fixed there rather than here. For
that reason, new text that carries an answer uses `text-primary`, including at 13px where the app
usually has `text-secondary`. The exceptions are the no-result text and the text under the Profile
row, which follow existing patterns.

---

## Notes for implementation

- **Season data.** Series availability must be requested per season. Series-level data would give the
  wrong answer for Ghosts.
- **Two definitions of "next episode".** The Series tab only counts aired episodes (migration 009).
  The detail page takes the first unwatched episode, aired or not. They can point to different
  seasons. On the tab, a series with no aired episode has no mark and does not match the filter.
- **Sort and filter on Movies.** `MovieSortMenu` links use `{ query: { sort } }`, which replaces the
  whole query. If the filter is a query parameter, each control must keep the other's value.
- **Filter on Series.** Keep it in client state. The service worker only serves the stored page for
  `/series` without a query string.
- **Stored Series page.** Marks are part of the copy shown at launch. Call `updateStoredSeriesPage()`
  after a change in "My platforms".
- **Failure is a separate value.** Keep "not loaded" apart from "empty list" in the types and in any
  cache, or a failure will end up marked as not available.
- **TMDB link.** Use the link TMDB returns with the country data. Confirm what it returns for a season
  and for an empty list. If there is none, use the address of the title's "where to watch" page on
  TMDB for France. Open it outside the app.

## Out of scope

Alerts and "newly available" lists, countries other than France, a season-by-season table, prices, end
dates, links to platforms, marks in search results, archives or Upcoming, and production code.
