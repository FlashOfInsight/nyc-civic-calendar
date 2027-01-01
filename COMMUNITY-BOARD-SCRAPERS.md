# Community Board Scraper Reference

Status as of **January 2027**. The per-board counts below drift; the live truth is `https://nycciviccalendar.com/api/health` (status `live`, `carried-over`, `estimated` per board). The single scraper file `lib/scrapers/community-boards.js` handles all 59 community boards across 5 boroughs. Each board has a `type` that selects its scraping strategy.

## Scraper Types

| Type | Strategy |
|---|---|
| `cb1m-rest` / `cb5-rest` / `cb6brooklyn-api` / `cbbronx` / `queenscb3` | Tribe Events REST API — `{site}/wp-json/tribe/events/v1/events` |
| `cbmanhattan` / `cbbrooklyn` | Tribe Events HTML — monthly URL pagination (a month with no events 404s; harmless) |
| `cbsix` / `nyc-gov-cb3` | Custom HTML scraper (h3/p structure) |
| `mcb7-bundle` | React/Vite JS bundle — fetch HTML, extract bundle URL, regex JSON objects |
| `cb8m-gcal` / `cb9m-gcal` / `cb3brooklyn-gcal` / `queens-cb2-gcal` / `queens-cb6-gcal` / `queens-cb13-gcal` | Google Calendar public ICS feed via `scrapeGCalICS()` helper |
| `brooklyn-cb1-pdf` / `bronx-cb10-pdf` / `queens-cb8-pdf` | PDF text extraction via `pdf-parse` v2 |
| `brooklyn-cb4-js` / `brooklyn-cb18-js` / `bronx-cb2-js` / `queens-cb5-js` | Custom JS `calEvents` array (`"M/D/YYYY\|HTML\|\|0\|na\|"` format). Brooklyn CB18 and Bronx CB2 share `scrapeCalEventsJS()` (options: `exclude`, `sectionLocation`) |
| `brooklyn-cb9-csv` / `queens-cb4-csv` | CSV via shared `parseCSVRow()` helper |
| `brooklyn-cb5-generated` / `bronx-cb11-generated` / `bronx-cb12-generated` | Hardcoded recurring schedule from published board documents |
| `nyc-gov-queens` / `nyc-gov-bronx` | nyc.gov calendar pages — h2/h3 section tracking + `matchAll` for year-less dates |
| `queens-cb7-static` / `bronx-cb4-calendar` / `bronx-cb9-calendar` | Dedicated parsers for specific nyc.gov page formats |
| `nyc-gov` / `nyc-gov-cb1` / `nyc-gov-si` | Generic nyc.gov scraper — falls back to pattern when no data |
| `tribe-rest` | Generic events-API reader (`scrapeTribeREST`): Manhattan CB2/CB4/CB10, Brooklyn CB7/CB10/CB17. Board config needs `api` (site base URL) |
| `mcb7-gcal` / `cb12m-ics` / `cb2brooklyn-gcal` / `cb5brooklyn-gcal` | Calendar feeds via `scrapeGCalICS()`, which also accepts a full https:// ICS URL (Manhattan CB12's `cb12m.org/api/calendar`) |
| `pattern` | No fetch — board has no calendar page; goes straight to the pattern fallback. `url` should still point at a live page (it's the event link) |

**Fallback mechanism:** If any scraper returns fewer than 2 meetings, a recurring pattern generator kicks in using hardcoded weekday/nth schedules. These are displayed in the UI with a red `*` marker.

**Shared helpers in `community-boards.js`:**
- `scrapeGCalICS(calIds, boardId, borough, boardUrl, titleFilter?, titleExclude?)` — fetches and parses ICS feeds; accepts plain IDs, `@group.calendar` addresses, or workspace emails
- `HOLIDAY_RE` — regex for filtering GCal feeds that mix holidays with meetings
- `parseCSVRow(line)` — RFC 4180 CSV parser
- `titleCaseCommittee(str)` / `isPDFCommitteeHeader(line)` — PDF parsing helpers
- `fetchBuffer(url)` — binary buffer fetch (retained for future use)

---

## Status by Board

### Manhattan (10 live, 2 pattern)

| Board | Neighborhoods | Type | Source | Status |
|---|---|---|---|---|
| CB1 | Financial District, Battery Park City, Tribeca | `cb1m-rest` | `manhattancb1.cityofnewyork.us` Tribe REST | ✅ 23 events |
| CB2 | Greenwich Village, SoHo, NoHo | `cbmanhattan` | `cbmanhattan.cityofnewyork.us` Tribe HTML | ✅ |
| CB3 | East Village, Lower East Side, Chinatown | `nyc-gov-cb3` | nyc.gov h3/p calendar | ✅ |
| CB4 | Chelsea, Hell's Kitchen | `cbmanhattan` | `cbmanhattan.cityofnewyork.us` Tribe HTML | ✅ |
| **CB5** | **Midtown** | `cb5-rest` | **`cb5.org` — Cloudflare bot protection 403s every scripted request, even from residential IPs** | **⚠️ pattern only** |
| CB6 | Murray Hill, Gramercy, Stuyvesant Town | `cbsix` | `cbsix.org` HTML | ✅ |
| CB7 | Upper West Side, Lincoln Square | `mcb7-bundle` | `mcb7.org` Vite/React JS bundle | ✅ 36 events |
| CB8 | Upper East Side, Roosevelt Island | `cb8m-gcal` | GCal `cb8m.com_6ne2nb48p7d1idufik9f7sgvb8@group.calendar.google.com` (the site's Subscribe link). cb8m.com left WordPress in Nov 2026; the Tribe API and the `cb8m-relay` Worker now return the new site's HTML | ✅ 61 events (Jan–Jul 2027) |
| CB9 | Morningside Heights, Hamilton Heights | `cb9m-gcal` | Google Calendar + pattern fallback | 🔶 GCal often empty |
| CB10 | Central Harlem | `cbmanhattan` | `cbmanhattan.cityofnewyork.us` Tribe HTML | ✅ |
| **CB11** | **East Harlem** | `cb11m` | **Airtable embed — auth blocked** | **⚠️ pattern only** |
| CB12 | Washington Heights, Inwood | `cbmanhattan` | `cbmanhattan.cityofnewyork.us` Tribe HTML | ✅ |

---

### Brooklyn (14 live, 2 partial, 2 pattern)

| Board | Neighborhoods | Type | Source | Status |
|---|---|---|---|---|
| CB1 | Greenpoint, Williamsburg | `brooklyn-cb1-pdf` | Annual press-release PDF + committee forecast PDF, both found via the calendar page's links (they move yearly: 2027's are in `/pdf/2027/`) | ✅ full board Jan 2027–Mar 2028, committees for 2027 |
| CB2 | Downtown, Brooklyn Heights, DUMBO, Fort Greene | `cbbrooklyn` | `cbbrooklyn.cityofnewyork.us` Tribe HTML | ✅ |
| CB3 | Bedford-Stuyvesant | `cb3brooklyn-gcal` | GCal `bk03@cb.nyc.gov` | 🔶 ~2 events; pattern fills rest |
| CB4 | Bushwick | `brooklyn-cb4-js` | Custom JS `calEvents` array | ✅ 6+ meetings/month |
| CB5 | East New York, Cypress Hills | `brooklyn-cb5-generated` | Hardcoded from meetings page schedule | ✅ 9 committees, accurate |
| CB6 | Park Slope, Carroll Gardens, Red Hook, Gowanus | `cb6brooklyn-api` | `brooklyncb6.cityofnewyork.us` Tribe REST | ✅ 21 meetings |
| CB7 | Sunset Park, Windsor Terrace | `cbbrooklyn` | `cbbrooklyn.cityofnewyork.us/cb7` Tribe HTML | 🔶 1 event now; grows as posted |
| CB8 | Crown Heights, Prospect Heights | `cb8brooklyn-gcal` | GCal `u0jm9q72uejq6doel8n061pngs@group.calendar.google.com` | 🔶 board posts sporadically |
| CB9 | Crown Heights, Prospect Lefferts Gardens | `brooklyn-cb9-csv` | CSV `/assets/brooklyncb9/data/calendar.csv` | ✅ 13 meetings |
| CB10 | Bay Ridge, Dyker Heights, Fort Hamilton | `cbbrooklyn` | `cbbrooklyn.cityofnewyork.us` Tribe HTML | ✅ |
| CB11 | Bensonhurst, Bath Beach, Gravesend | `cb11brooklyn` | `brooklyncb11.org` WordPress posts | 🔶 notices go up ~1 week ahead, so often estimated between meetings. Site also has a Tribe events API with the same items (same lead time) |
| **CB12** | **Borough Park, Kensington** | `nyc-gov` | **nyc.gov page empty** | **⚠️ pattern only** |
| **CB13** | **Coney Island, Brighton Beach, Gravesend** | `pattern` | **nyc.gov calendar page removed** | **⚠️ pattern only** |
| CB14 | Flatbush, Midwood | `cb14brooklyn` | `cb14brooklyn.com` WordPress | ✅ |
| CB15 | Sheepshead Bay, Manhattan Beach, Gerritsen Beach | `nyc-gov` | nyc.gov static HTML dates (the January meeting is sometimes posted with last year's number; the weekday decides the year) | 🔶 1 future date; pattern fills rest |
| CB16 | Brownsville, Ocean Hill | `nyc-gov` | nyc.gov table scraper | ✅ |
| CB17 | East Flatbush | `cbbrooklyn` | `cbbrooklyn.cityofnewyork.us` Tribe HTML | ✅ |
| CB18 | Canarsie, Mill Basin, Flatlands, Marine Park | `brooklyn-cb18-js` | Custom JS `calEvents` `/assets/brooklyncb18/js/calendar-events.js` | ✅ picks up as posted |

---

### Queens (10 live, 2 partial, 2 pattern)

| Board | Neighborhoods | Type | Source | Status |
|---|---|---|---|---|
| CB1 | Astoria, Long Island City | `nyc-gov-queens` | nyc.gov h3/p calendar | ✅ 9 committee meetings |
| CB2 | Woodside, Sunnyside, Long Island City | `queens-cb2-gcal` | 14 committee Google Calendars | ✅ 10 events |
| CB3 | Jackson Heights, East Elmhurst | `queenscb3` | `queenscb3.cityofnewyork.us` Tribe REST | **⚠️ host (SiteGround) answers some scripted requests with a captcha page (HTTP 202 → `/.well-known/sgcaptcha/`); estimated on most runs since at least Nov 2026. Feed itself lists monthly meetings through Jun 2027** |
| CB4 | Corona, Elmhurst | `queens-cb4-csv` | CSV `/assets/queenscb4/data/queenscb4-calendar.csv` | 🔶 CSV ends Jun 3, 2026 (checked Jan 2027); estimated until the board updates it |
| CB5 | Ridgewood, Glendale, Maspeth, Middle Village | `queens-cb5-js` | Custom JS `calEvents` `/assets/queenscb5/js/calendar_events.js` | ✅ 10 meetings |
| CB6 | Forest Hills, Rego Park | `queens-cb6-gcal` | GCal `queenscb6secretary@gmail.com` | ✅ 7 meetings |
| CB7 | Flushing, Whitestone, College Point | `queens-cb7-static` | nyc.gov static meetings page | 🔶 1 date only; pattern fills rest |
| CB8 | Fresh Meadows, Briarwood, Jamaica Hills | `queens-cb8-pdf` | Annual schedule memo PDF, newest `YYYY-Board-Meeting-Date.pdf` linked from the calendar page | 🔶 2026 memo ran out Dec 9; 2027 memo not posted yet (Jan 2027) |
| **CB9** | **Richmond Hill, Woodhaven, Ozone Park** | `nyc-gov-queens` | **nyc.gov empty page** | **⚠️ pattern only** |
| **CB10** | **Howard Beach, Ozone Park, South Ozone Park** | `pattern` | **nyc.gov calendar page removed; agendas archive only** | **⚠️ pattern only** |
| CB11 | Bayside, Douglaston, Little Neck | `nyc-gov-queens` | nyc.gov `<li>` date list | ✅ full board dates |
| **CB12** | **Jamaica, Hollis, St. Albans** | `nyc-gov-queens` | **PDF-only archive** | **⚠️ pattern only** |
| CB13 | Queens Village, Cambria Heights, Laurelton, Rosedale | `queens-cb13-gcal` | GCal `seeqcb13@gmail.com` | 🔶 board enters meetings a few days ahead; nothing after Dec 14, 2026 yet (Jan 2027) |
| CB14 | Far Rockaway, Rockaway, Arverne | `nyc-gov-queens` | nyc.gov calendar page — full-board dates list ("December 8th, 2026"; ordinal suffixes parsed since Nov 2026) | 🔶 real dates through Dec 2026; pattern fills rest until the 2027 list is posted |

---

### Bronx (7 live, 1 partial, 2 hardcoded-accurate, 2 pattern)

| Board | Neighborhoods | Type | Source | Status |
|---|---|---|---|---|
| **CB1** | **Mott Haven, Port Morris, Melrose** | `nyc-gov-bronx` | **nyc.gov PDF-only** | **⚠️ pattern only** |
| CB2 | Hunts Point, Longwood | `bronx-cb2-js` | JS `calEvents` `/assets/bronxcb2/js/calendar-events.js` (mixes in holidays and other groups' events; filtered) | 🔶 7 meetings (file runs through Jan 2027); estimated when fewer than 2 are posted |
| **CB3** | **Crotona Park, Claremont, Morrisania** | `nyc-gov-bronx` | **nyc.gov PDF archive** | **⚠️ pattern only** |
| CB4 | Highbridge, Concourse, Mount Eden | `bronx-cb4-calendar` | nyc.gov `<li>` list, no year | 🔶 posts one month at a time; nothing after Nov 2026 yet (Jan 2027) |
| **CB5** | **Fordham, University Heights, Morris Heights** | `nyc-gov-bronx` | **Image-based PDFs** | **⚠️ pattern only** |
| CB6 | Belmont, West Farms, East Tremont | `cbbronx` | `cbbronx.cityofnewyork.us/cb6` Tribe REST | ✅ 41 events (was silently on pattern until Oct 2026) |
| **CB7** | **Kingsbridge, Bedford Park, Norwood** | `nyc-gov-bronx` | **PDF archive only** | **⚠️ pattern only** |
| CB8 | Riverdale, Fieldston, Kingsbridge | `cbbronx` | `cbbronx.cityofnewyork.us/cb8` Tribe REST (feed has duplicate rows; deduped) | ✅ 45 events (was silently on pattern until Oct 2026) |
| CB9 | Soundview, Parkchester, Castle Hill | `bronx-cb9-calendar` | nyc.gov `<p>/<br>` structure, no year | 🔶 posts one month at a time; nothing after Dec 2026 yet (Jan 2027) |
| CB10 | Throgs Neck, Co-op City, City Island | `bronx-cb10-pdf` | Monthly agenda PDF, found by link text ("January 2027 Agenda" → `agendas/2027/Agenda-2027.pdf`); per-meeting venue read from the line after the date | ✅ 8 meetings/month |
| CB11 | Pelham Parkway, Morris Park, Allerton | `bronx-cb11-generated` | Hardcoded from published preferences doc | ✅ 9 committees |
| CB12 | Williamsbridge, Wakefield, Woodlawn | `bronx-cb12-generated` | Hardcoded from calendar page committee table | ✅ 3 committees + full board |

---

### Staten Island (0 live — all pattern)

| Board | Neighborhoods | Type | Source | Status |
|---|---|---|---|---|
| **CB1** | **St. George, Port Richmond, Stapleton** | `nyc-gov-si` | **Grid PDF calendar** | **⚠️ pattern only** |
| **CB2** | **New Dorp, Midland Beach, Dongan Hills** | `pattern` | **Annual schedule PDF (image); 3rd Tue 7pm pattern matches all Sep 2026–Jun 2027 dates** | **⚠️ pattern only** |
| **CB3** | **Tottenville, Great Kills, Eltingville** | `nyc-gov-si` | **Grid PDF calendar** | **⚠️ pattern only** |

---

## Summary

| Category | Count | Notes |
|---|---|---|
| ✅ Live scrapers | 34 | Real meeting data from APIs, HTML, PDFs, JS/CSV files, GCal |
| 🔶 Partial (live + fallback) | 8 | Scraper runs first; falls to pattern when < 2 events found |
| ✅ Hardcoded-accurate | 3 | Derived from official published schedule documents |
| ⚠️ Pattern-only | 14 | Generic nth-weekday fallback; marked with `*` in the UI |

**Total: 59 boards across 5 boroughs**

---

## Monthly Upgrade Checks

Each monthly maintenance run checks three `estimated` boards for a new feed. Pick boards not listed here (or listed longest ago).

| Month | Boards checked | Result |
|---|---|---|
| Jan 2027 | Bronx CB2, Queens CB4, Brooklyn CB12 | Bronx CB2: JS file current again → switched to `bronx-cb2-js` (0 → 7 real). Queens CB4: CSV format unchanged but last row is 6/3/2026; no other feed. Brooklyn CB12: no feed; its JS file (`/assets/brooklyncb12/js/pages/calendar-events.js`) ends 3/18/2025 |
| Nov 2026 | Queens CB3, Brooklyn CB11, Queens CB14 | Queens CB3: feed fine, host captcha blocks scraper (owner action). Brooklyn CB11: Tribe API exists but has nothing beyond the posted notices; not switched. Queens CB14: date parser fixed for "8th"-style dates (0 → 1 real) |

## Maintenance Notes

- **Prefer feeds over pages.** When a board breaks, look for (in this order) a Google Calendar embed on its calendar page, an events API (`/wp-json/tribe/events/v1/events`), or a site subscribe link (`webcal://`). All three are read by shared helpers and survive redesigns; page-HTML scrapers do not.
- **Calendar feeds expand repeating events** (`lib/ics-reader.js`), so a board that enters committees as recurring events yields six months of dates.
- **Dry run:** `npm run scrape:dry` scrapes everything and writes to `./scrape-output/` without touching the live data.

- **Bronx CB2**: Switched to its JS `calEvents` file in Jan 2027. The board updates it about a month at a time, so it may sit on estimated dates between updates.
- **Brooklyn CB12**: Has a JS file at `/assets/brooklyncb12/js/pages/calendar-events.js` (single-quoted format), last entry 3/18/2025. If it comes back to life, it can be read the same way.
- **Queens CB4 CSV**: Was updated monthly by the board; stale since June 2026 (checked Jan 2027). Check `/assets/queenscb4/data/queenscb4-calendar.csv` each month.
- **Brooklyn CB8 GCal**: The board posts meetings on a rolling basis (not far in advance). Calendar should be checked; if consistently empty, fallback is the 2nd Thursday schedule.
- **Staten Island**: All three boards publish grid-format PDF calendars that are not text-extractable. PDF parsing is not feasible; manual schedule entry would be needed.
- **Relay for bot-blocked sites**: `workers/cb8m-relay` is a standalone Worker whose fetch runs inside a Durable Object created with `locationHint: "enam"`. Some sites' Cloudflare bot checks challenge Workers running in West Coast colos (where GitHub runners land) but not East Coast ones. A Pages Function doesn't work for this, because it runs near the caller. To reuse it for another board, add an upstream URL. Doesn't help CB5 (blocked everywhere).
- **pdf-parse v2 API**: Uses `new PDFParse({ url })` — takes a URL directly, no buffer fetch needed. Dependency: `npm install pdf-parse`.
- **GCal holiday filtering**: Use `HOLIDAY_RE` as `titleExclude` in `scrapeGCalICS()` for GCals that mix board meetings with US holidays (e.g., CB9 Manhattan).
