// Community Boards Scraper
// Scrapes meeting data from Manhattan and Brooklyn Community Boards

const cheerio = require("cheerio");
const { PDFParse } = require("pdf-parse");
const { fetchHTML: fetchHTMLBase, parseMonth, formatDate, getNthWeekday } = require("../scraper-utils");
const { readICSEvents } = require("../ics-reader");

/**
 * Fetch HTML from URL with redirect handling. Community board sites are
 * more likely to block a generic scraper User-Agent, so this uses a
 * browser-like one instead of the shared default.
 */
function fetchHTML(url, opts = {}) {
  return fetchHTMLBase(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
    ...opts
  });
}

// Manhattan Community Board configurations
const MANHATTAN_BOARDS = [
  { id: 1, name: "CB1 Manhattan", neighborhoods: "Financial District, Battery Park City, Tribeca", type: "cb1m-rest", url: "https://manhattancb1.cityofnewyork.us/meetings/calendar/" },
  { id: 2, name: "CB2 Manhattan", neighborhoods: "Greenwich Village, SoHo, NoHo", type: "tribe-rest", api: "https://cbmanhattan.cityofnewyork.us/cb2", url: "https://cbmanhattan.cityofnewyork.us/cb2/calendar/" },
  { id: 3, name: "CB3 Manhattan", neighborhoods: "East Village, Lower East Side, Chinatown", type: "nyc-gov-cb3" },
  { id: 4, name: "CB4 Manhattan", neighborhoods: "Chelsea, Hell's Kitchen", type: "tribe-rest", api: "https://cbmanhattan.cityofnewyork.us/cb4", url: "https://cbmanhattan.cityofnewyork.us/cb4/calendar/" },
  { id: 5, name: "CB5 Manhattan", neighborhoods: "Midtown", type: "cb5-rest", url: "https://cb5.org/events/list/" },
  { id: 6, name: "CB6 Manhattan", neighborhoods: "Murray Hill, Gramercy Park, Stuyvesant Town", type: "cbsix" },
  { id: 7, name: "CB7 Manhattan", neighborhoods: "Upper West Side, Lincoln Square", type: "mcb7-gcal", url: "https://www.mcb7.org" },
  { id: 8, name: "CB8 Manhattan", neighborhoods: "Upper East Side, Roosevelt Island", type: "cb8m-gcal", url: "https://cb8m.com" },
  { id: 9, name: "CB9 Manhattan", neighborhoods: "Morningside Heights, Hamilton Heights", type: "cb9m-gcal", url: "https://www.cb9m.org" },
  { id: 10, name: "CB10 Manhattan", neighborhoods: "Central Harlem", type: "tribe-rest", api: "https://cbmanhattan.cityofnewyork.us/cb10", url: "https://cbmanhattan.cityofnewyork.us/cb10/events/" },
  { id: 11, name: "CB11 Manhattan", neighborhoods: "East Harlem", type: "cb11m" },
  { id: 12, name: "CB12 Manhattan", neighborhoods: "Washington Heights, Inwood", type: "cb12m-ics", url: "https://cb12m.org/en/calendar" }
];

// Queens Community Board configurations
const QUEENS_BOARDS = [
  { id: 1, name: "CB1 Queens", neighborhoods: "Astoria, Long Island City", type: "nyc-gov-queens", fullBoardLocation: "The Marquee at Astoria (Astoria World Manor), 25-22 Astoria Boulevard, Astoria, NY (unless the agenda says otherwise)", url: "https://www.nyc.gov/site/queenscb1/calendar/calendar.page" },
  { id: 2, name: "CB2 Queens", neighborhoods: "Woodside, Sunnyside, Long Island City", type: "queens-cb2-gcal", url: "https://www.nyc.gov/site/queenscb2/calendar/calendar.page" },
  { id: 3, name: "CB3 Queens", neighborhoods: "Jackson Heights, East Elmhurst", type: "queenscb3", url: "https://queenscb3.cityofnewyork.us/calendar/" },
  { id: 4, name: "CB4 Queens", neighborhoods: "Corona, Elmhurst", type: "queens-cb4-csv", url: "https://www.nyc.gov/site/queenscb4/calendar/calendar.page" },
  { id: 5, name: "CB5 Queens", neighborhoods: "Ridgewood, Glendale, Maspeth, Middle Village", type: "queens-cb5-js", url: "https://www.nyc.gov/site/queenscb5/calendar/calendar.page" },
  { id: 6, name: "CB6 Queens", neighborhoods: "Forest Hills, Rego Park", type: "queens-cb6-gcal", url: "https://www.nyc.gov/site/queenscb6/calendar/calendar.page" },
  { id: 7, name: "CB7 Queens", neighborhoods: "Flushing, Whitestone, College Point", type: "queens-cb7-static", url: "https://www.nyc.gov/site/queenscb7/meetings/meetings.page" },
  { id: 8, name: "CB8 Queens", neighborhoods: "Fresh Meadows, Briarwood, Jamaica Hills", type: "queens-cb8-pdf", url: "https://www.nyc.gov/site/queenscb8/calendar/calendar.page" },
  { id: 9, name: "CB9 Queens", neighborhoods: "Richmond Hill, Woodhaven, Ozone Park, Kew Gardens", type: "nyc-gov-queens", url: "https://www.nyc.gov/site/queenscb9/calendar/calendar.page" },
  { id: 10, name: "CB10 Queens", neighborhoods: "Howard Beach, Ozone Park, South Ozone Park", type: "pattern", url: "https://www.nyc.gov/site/queenscb10/meetings/agendas-minutes.page" },
  { id: 11, name: "CB11 Queens", neighborhoods: "Bayside, Douglaston, Little Neck", type: "nyc-gov-queens", url: "https://www.nyc.gov/site/queenscb11/meetings/meetings.page" },
  { id: 12, name: "CB12 Queens", neighborhoods: "Jamaica, Hollis, St. Albans", type: "nyc-gov-queens", url: "https://www.nyc.gov/site/queenscb12/calendar/calendar.page" },
  { id: 13, name: "CB13 Queens", neighborhoods: "Queens Village, Cambria Heights, Laurelton, Rosedale", type: "queens-cb13-gcal", url: "https://www.nyc.gov/site/queenscb13/calendar/calendar.page" },
  { id: 14, name: "CB14 Queens", neighborhoods: "Far Rockaway, Rockaway, Arverne", type: "nyc-gov-queens", url: "https://www.nyc.gov/site/queenscb14/calendar/calendar.page" }
];

// Bronx Community Board configurations
const BRONX_BOARDS = [
  { id: 1, name: "CB1 Bronx", neighborhoods: "Mott Haven, Port Morris, Melrose", type: "nyc-gov-bronx", url: "https://www.nyc.gov/site/bronxcb1/calendar/calendar.page" },
  { id: 2, name: "CB2 Bronx", neighborhoods: "Hunts Point, Longwood", type: "bronx-cb2-js", url: "https://www.nyc.gov/site/bronxcb2/calendar/calendar.page" },
  { id: 3, name: "CB3 Bronx", neighborhoods: "Crotona Park, Claremont, Morrisania", type: "nyc-gov-bronx", url: "https://www.nyc.gov/site/bronxcb3/calendar/calendar.page" },
  { id: 4, name: "CB4 Bronx", neighborhoods: "Highbridge, Concourse, Mount Eden", type: "bronx-cb4-calendar", url: "https://www.nyc.gov/site/bronxcb4/calendar/calendar.page" },
  { id: 5, name: "CB5 Bronx", neighborhoods: "Fordham, University Heights, Morris Heights", type: "nyc-gov-bronx", url: "https://www.nyc.gov/site/bronxcb5/calendar/calendar.page" },
  { id: 6, name: "CB6 Bronx", neighborhoods: "Belmont, West Farms, East Tremont", type: "cbbronx", url: "https://cbbronx.cityofnewyork.us/cb6/calendar/" },
  { id: 7, name: "CB7 Bronx", neighborhoods: "Kingsbridge, Bedford Park, Norwood", type: "nyc-gov-bronx", url: "https://www.nyc.gov/site/bronxcb7/calendar/calendar.page" },
  { id: 8, name: "CB8 Bronx", neighborhoods: "Riverdale, Fieldston, Kingsbridge", type: "cbbronx", location: "Bronx CB8, 5676 Riverdale Avenue, Suite 100, Bronx, NY 10471 (board office; check the agenda for the meeting location)", url: "https://cbbronx.cityofnewyork.us/cb8/calendar/" },
  { id: 9, name: "CB9 Bronx", neighborhoods: "Soundview, Parkchester, Castle Hill", type: "bronx-cb9-calendar", url: "https://www.nyc.gov/site/bronxcb9/calendar/calendar.page" },
  { id: 10, name: "CB10 Bronx", neighborhoods: "Throgs Neck, Co-op City, City Island", type: "bronx-cb10-pdf", url: "https://www.nyc.gov/site/bronxcb10/calendar/calendar.page" },
  { id: 11, name: "CB11 Bronx", neighborhoods: "Pelham Parkway, Morris Park, Allerton", type: "bronx-cb11-generated", url: "https://www.nyc.gov/site/bronxcb11/meetings/meetings.page" },
  { id: 12, name: "CB12 Bronx", neighborhoods: "Williamsbridge, Wakefield, Woodlawn", type: "bronx-cb12-generated", url: "https://www.nyc.gov/site/bronxcb12/calendar/calendar.page" }
];

// Staten Island Community Board configurations
const STATEN_ISLAND_BOARDS = [
  { id: 1, name: "CB1 Staten Island", neighborhoods: "St. George, Port Richmond, Stapleton", type: "nyc-gov-si", url: "https://www.nyc.gov/site/statenislandcb1/meetings/meetings.page" },
  { id: 2, name: "CB2 Staten Island", neighborhoods: "New Dorp, Midland Beach, Dongan Hills", type: "pattern", url: "https://www.nyc.gov/site/statenislandcb2/meetings/full-board-agendas.page" },
  { id: 3, name: "CB3 Staten Island", neighborhoods: "Tottenville, Great Kills, Eltingville", type: "nyc-gov-si", url: "https://www.nyc.gov/site/statenislandcb3/meetings/meetings.page" }
];

// Brooklyn Community Board configurations
const BROOKLYN_BOARDS = [
  { id: 1, name: "CB1 Brooklyn", neighborhoods: "Greenpoint, Williamsburg", type: "brooklyn-cb1-pdf", url: "https://www.nyc.gov/site/brooklyncb1/calendar/calendar.page" },
  { id: 2, name: "CB2 Brooklyn", neighborhoods: "Downtown Brooklyn, Brooklyn Heights, DUMBO, Fort Greene", type: "cb2brooklyn-gcal", url: "https://cbbrooklyn.cityofnewyork.us/cb2/calendar/" },
  { id: 3, name: "CB3 Brooklyn", neighborhoods: "Bedford-Stuyvesant", type: "cb3brooklyn-gcal", url: "https://www.nyc.gov/site/brooklyncb3/calendar/calendar.page" },
  { id: 4, name: "CB4 Brooklyn", neighborhoods: "Bushwick", type: "brooklyn-cb4-js", url: "https://www.nyc.gov/site/brooklyncb4/calendar/calendar.page" },
  { id: 5, name: "CB5 Brooklyn", neighborhoods: "East New York, Cypress Hills", type: "cb5brooklyn-gcal", url: "https://www.nyc.gov/site/brooklyncb5/meetings/meetings.page" },
  { id: 6, name: "CB6 Brooklyn", neighborhoods: "Park Slope, Carroll Gardens, Red Hook, Gowanus", type: "cb6brooklyn-api", url: "https://brooklyncb6.cityofnewyork.us/calendar/" },
  { id: 7, name: "CB7 Brooklyn", neighborhoods: "Sunset Park, Windsor Terrace", type: "tribe-rest", api: "https://cbbrooklyn.cityofnewyork.us/cb7", url: "https://cbbrooklyn.cityofnewyork.us/cb7/events/" },
  { id: 8, name: "CB8 Brooklyn", neighborhoods: "Crown Heights, Prospect Heights", type: "cb8brooklyn-gcal", url: "https://www.brooklyncb8.org/meetings/" },
  { id: 9, name: "CB9 Brooklyn", neighborhoods: "Crown Heights, Prospect Lefferts Gardens", type: "brooklyn-cb9-csv", url: "https://www.nyc.gov/site/brooklyncb9/calendar/calendar.page" },
  { id: 10, name: "CB10 Brooklyn", neighborhoods: "Bay Ridge, Dyker Heights, Fort Hamilton", type: "tribe-rest", api: "https://cbbrooklyn.cityofnewyork.us/cb10", url: "https://cbbrooklyn.cityofnewyork.us/cb10/calendar/" },
  { id: 11, name: "CB11 Brooklyn", neighborhoods: "Bensonhurst, Bath Beach, Gravesend", type: "cb11brooklyn", url: "https://www.brooklyncb11.org/category/meeting-notice/" },
  { id: 12, name: "CB12 Brooklyn", neighborhoods: "Borough Park, Kensington", type: "nyc-gov", url: "https://www.nyc.gov/site/brooklyncb12/calendar/calendar.page" },
  { id: 13, name: "CB13 Brooklyn", neighborhoods: "Coney Island, Brighton Beach, Gravesend", type: "pattern", url: "https://www.nyc.gov/site/brooklyncb13/index.page" },
  { id: 14, name: "CB14 Brooklyn", neighborhoods: "Flatbush, Midwood", type: "cb14brooklyn", url: "https://cb14brooklyn.com/meetings/" },
  { id: 15, name: "CB15 Brooklyn", neighborhoods: "Sheepshead Bay, Manhattan Beach, Gerritsen Beach", type: "nyc-gov", url: "https://www.nyc.gov/site/brooklyncb15/calendar/calendar.page" },
  { id: 16, name: "CB16 Brooklyn", neighborhoods: "Brownsville, Ocean Hill", type: "nyc-gov", url: "https://www.nyc.gov/site/brooklyncb16/about/calendar.page" },
  { id: 17, name: "CB17 Brooklyn", neighborhoods: "East Flatbush", type: "tribe-rest", api: "https://cbbrooklyn.cityofnewyork.us/cb17", location: "Brooklyn CB17, 4112 Farragut Road, Brooklyn, NY 11210 (board office; check the agenda for the meeting location)", url: "https://cbbrooklyn.cityofnewyork.us/cb17/events/" },
  { id: 18, name: "CB18 Brooklyn", neighborhoods: "Canarsie, Mill Basin, Flatlands, Marine Park", type: "brooklyn-cb18-js", url: "https://www.nyc.gov/site/brooklyncb18/meetings/calendar.page" }
];

/**
 * Title-case a committee name from an ALL CAPS PDF heading
 */
function titleCaseCommittee(str) {
  const small = new Set(["and", "or", "of", "the", "in", "at", "to", "for", "a", "an"]);
  return str.toLowerCase().split(/\s+/).map((w, i) =>
    (!small.has(w) || i === 0) ? w.charAt(0).toUpperCase() + w.slice(1) : w
  ).join(" ");
}

/**
 * Detect if a PDF line looks like a committee-name heading (ALL CAPS, no year/time)
 */
function isPDFCommitteeHeader(line) {
  if (!line || line.length < 3 || line.length > 80) return false;
  if (/\d{4}/.test(line)) return false;
  if (/\d{1,2}:\d{2}/.test(line)) return false;
  if (/^\d/.test(line)) return false;
  const letters = line.replace(/[^a-zA-Z]/g, "");
  if (letters.length < 3) return false;
  return (letters.match(/[A-Z]/g) || []).length / letters.length >= 0.6;
}

/**
 * Parse time string to HH:MM format
 */
function parseTime(timeStr) {
  if (!timeStr) return null;
  const match = timeStr.match(/(\d{1,2}):?(\d{2})?\s*(AM|PM|am|pm)?/i);
  if (!match) return null;
  let hours = parseInt(match[1]);
  const minutes = match[2] || "00";
  const ampm = (match[3] || "").toUpperCase();
  if (ampm === "PM" && hours < 12) hours += 12;
  if (ampm === "AM" && hours === 12) hours = 0;
  // When no AM/PM specified and hour is 1-7, assume PM (typical CB evening meetings)
  if (!ampm && hours >= 1 && hours <= 7) hours += 12;
  return `${String(hours).padStart(2, "0")}:${minutes}`;
}

/**
 * Categorize meeting title into committee key
 */
function categorizeCommittee(title) {
  const lower = title.toLowerCase();

  // Full Board / General Board
  if (lower.includes("full board") || lower.includes("general board") || lower.includes("monthly meeting") || lower.includes("board meeting") ||
      lower.includes("general meeting") || lower.includes("monthly board") || /^(general|full) ?board\b/.test(lower) ||
      /^community board \d+ (general )?meeting/.test(lower) || lower.includes("public hearing")) {
    return "full-board";
  }
  // Executive
  if (lower.includes("executive")) {
    return "executive";
  }
  // Land Use / Zoning / Housing
  if (lower.includes("land use") || lower.includes("zoning")) {
    return "land-use";
  }
  // Landmarks / Preservation / Historic
  if (lower.includes("landmark") || lower.includes("preservation") || lower.includes("historic")) {
    return "landmarks";
  }
  // Transportation / Traffic
  if (lower.includes("transport") || lower.includes("traffic")) {
    return "transportation";
  }
  // Parks / Recreation / Waterfront / Environment
  if (lower.includes("park") || lower.includes("waterfront") || lower.includes("recreation") || lower.includes("environment")) {
    return "parks";
  }
  // SLA / Licensing / Permits / Business
  if (/\bsla\b/.test(lower) || lower.includes("cannabis") || lower.includes("licens") || lower.includes("permit") || lower.includes("business") || lower.includes("outdoor dining")) {
    return "licensing";
  }
  // Health / Seniors / Human Services / Social Services
  if (lower.includes("health") || lower.includes("senior") || lower.includes("aging") || lower.includes("human service") || lower.includes("social service")) {
    return "health";
  }
  // Education / Youth / Schools
  if (lower.includes("education") || lower.includes("youth") || lower.includes("school") || lower.includes("librar")) {
    return "education";
  }
  // Housing / Homelessness
  if (lower.includes("housing") || lower.includes("homeless")) {
    return "housing";
  }
  // Public Safety / Sanitation
  if (lower.includes("safety") || lower.includes("sanitation") || lower.includes("police")) {
    return "public-safety";
  }
  // Arts / Culture
  if (/\barts?\b/.test(lower) || lower.includes("culture") || lower.includes("cultural")) {
    return "arts";
  }
  // Economic Development
  if (lower.includes("economic") || lower.includes("development") || lower.includes("technolog")) {
    return "economic";
  }
  // Quality of Life
  if (lower.includes("quality of life")) {
    return "quality-of-life";
  }
  // Anything else (budget, veterans, task forces, cabinets…) is its own bucket,
  // so "Full Board" subscribers only get full board meetings. The website adds
  // an "Other Committees" entry for it automatically.
  return "other";
}

// Bad titles to filter out (navigation elements, generic text)
const BAD_TITLES = [
  "next",
  "previous",
  "event views navigation",
  "list",
  "month",
  "day",
  "today",
  "subscribe",
  "export",
  "print",
  "calendar",
  "events",
  "upcoming events",
  "past events",
  "view all",
  "load more",
  "show more",
  "read more"
];

/**
 * Flag meetings that come from a typical-schedule pattern rather than a
 * date the board actually posted. The flag feeds the health report and the
 * carry-over logic in scripts/run-scrapers.js, and the note tells subscribers
 * to double-check.
 */
function markEstimated(meetings) {
  for (const m of meetings) {
    if (!m || m.estimated) continue;
    m.estimated = true;
    m.description = `${m.description} — date estimated from the board's usual schedule; confirm on the board's website.`;
  }
  return meetings;
}

/**
 * Create a meeting object
 */
function createMeeting(boardId, title, dateStr, time, location, url, borough = "manhattan") {
  // Strip redundant "CB#:" or "CB# " prefixes (possibly repeated) and deduplicate phrases
  // e.g. "CB2: Executive Committee" → "Executive Committee", "CB17 CB17 Foo" → "Foo"
  const cleanTitle = title.replace(/\s+/g, " ").trim()
    .replace(/^((?:BK|MN|QN|BX|SI)?CB\s*\d+\s*:?\s+)+/i, "")
    .replace(/^(.{3,}?)\s+\1$/i, "$1");

  // Skip bad titles (navigation elements, generic text, overly long scraped junk)
  const lowerTitle = cleanTitle.toLowerCase();
  if (BAD_TITLES.includes(lowerTitle) || lowerTitle.length < 3 || lowerTitle.length > 120) {
    return null;
  }
  // Skip titles that look like scraped navigation menus
  if (/selectmonthly|share print|board meeting minutes.*agendas/i.test(cleanTitle)) {
    return null;
  }

  const committeeKey = categorizeCommittee(cleanTitle);
  const boroughCodes = { "brooklyn": "bk", "manhattan": "mn", "queens": "qn", "bronx": "bx", "staten-island": "si" };
  const boroughCode = boroughCodes[borough] || "mn";
  const boroughAbbrev = { "manhattan": "M", "bronx": "Bx", "brooklyn": "Bk", "queens": "Qn", "staten-island": "SI" };
  const abbrev = boroughAbbrev[borough] || "M";
  const boroughName = borough.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

  // Standardized title: "CB [abbrev][number] [meeting type]"
  const cbPrefix = `CB ${abbrev}${boardId}`;
  let displayTitle;
  if (lowerTitle === "committee meeting" || lowerTitle === "meeting") {
    displayTitle = `${cbPrefix} Committee Meeting`;
  } else if (/^(full board( meeting)?|general board( meeting)?|monthly board meeting|board meeting)$/i.test(lowerTitle)) {
    displayTitle = `${cbPrefix} Full Board Meeting`;
  } else if (lowerTitle === "executive committee" || lowerTitle === "executive") {
    displayTitle = `${cbPrefix} Executive Committee`;
  } else {
    displayTitle = `${cbPrefix} ${cleanTitle}`;
  }

  const id = `cb-${boroughCode}${boardId}-${committeeKey}-${dateStr}-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").substring(0, 30)}`;
  return {
    id,
    org: `community-boards.${borough}.${boardId}.${committeeKey}`,
    title: displayTitle,
    date: dateStr,
    time: time || "18:30",
    location: location || `Community Board ${boardId} Office`,
    description: `${boroughName} Community Board ${boardId}`,
    url
  };
}

/**
 * Scrape cbmanhattan.cityofnewyork.us boards (CB2, CB4, CB10, CB12)
 */
async function scrapeCBManhattan(board) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    for (let monthOffset = 0; monthOffset <= 2; monthOffset++) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
      const year = targetDate.getFullYear();
      const month = targetDate.getMonth() + 1;

      const calendarUrl = board.url.includes("/events/")
        ? `${board.url}${year}-${String(month).padStart(2, "0")}/`
        : board.url;

      try {
        const html = await fetchHTML(calendarUrl);
        const $ = cheerio.load(html);

        // Parse tribe events calendar
        $(".tribe-events-calendar-list__event-row, .tribe-common-g-row, .type-tribe_events, article").each((_, elem) => {
          const $elem = $(elem);
          const title = $elem.find("h3, .tribe-events-calendar-list__event-title a, .tribe-event-url").first().text().trim();
          if (!title || title.length < 3) return;

          const dateText = $elem.find("time, .tribe-events-calendar-list__event-datetime, .tribe-event-date-start").first().text().trim();
          const dateMatch = dateText.match(/(\w+)\s+(\d{1,2})(?:,?\s+(\d{4}))?/);
          if (!dateMatch) return;

          const monthNum = parseMonth(dateMatch[1]);
          if (monthNum === -1) return;

          const day = parseInt(dateMatch[2]);
          const eventYear = dateMatch[3] ? parseInt(dateMatch[3]) : year;
          const dateStr = formatDate(eventYear, monthNum, day);

          // Skip past dates and dates too far in the future
          const meetingDate = new Date(eventYear, monthNum, day);
          if (meetingDate < now || meetingDate > sixMonthsLater) return;

          const timeMatch = dateText.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
          const time = timeMatch ? parseTime(timeMatch[1]) : "18:30";

          const location = $elem.find(".tribe-events-calendar-list__event-venue, .tribe-venue").first().text().trim();

          meetings.push(createMeeting(board.id, title, dateStr, time, location, board.url));
        });
      } catch (err) {
        console.error(`  Error fetching ${calendarUrl}:`, err.message);
      }
    }
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB1 from nyc.gov
 */
async function scrapeCB1() {
  const meetings = [];
  const now = new Date();
  const url = "https://www.nyc.gov/site/manhattancb1/meetings/committee-agendas.page";

  try {
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);

    // CB1 uses a specific format with dates like "1/7"
    $("a, p, li, td").each((_, elem) => {
      const text = $(elem).text().trim();

      // Match patterns like "1/7 - Transportation" or "January 7"
      const dateMatch = text.match(/(\d{1,2})\/(\d{1,2})(?:\s*[-–]\s*(.+))?/) ||
                       text.match(/(\w+)\s+(\d{1,2})(?:\s*[-–]\s*(.+))?/);

      if (dateMatch) {
        let month, day, meetingName;

        if (dateMatch[1].match(/^\d+$/)) {
          month = parseInt(dateMatch[1]) - 1;
          day = parseInt(dateMatch[2]);
          meetingName = dateMatch[3] || "";
        } else {
          month = parseMonth(dateMatch[1]);
          if (month === -1) return;
          day = parseInt(dateMatch[2]);
          meetingName = dateMatch[3] || "";
        }

        let year = now.getFullYear();
        const testDate = new Date(year, month, day);
        if (testDate < new Date(now.getFullYear(), now.getMonth() - 1, 1)) {
          year++;
        }

        const meetingDate = new Date(year, month, day);
        const sixMonthsLater = new Date();
        sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

        if (meetingDate >= now && meetingDate <= sixMonthsLater) {
          if (!meetingName) {
            // Try to find committee name nearby
            const nameMatch = text.match(/(Transportation|Land Use|Landmarks|Finance|Parks|Housing|Health|Education|Executive|Full Board|Committee)/i);
            meetingName = nameMatch ? nameMatch[1] + " Committee" : "Committee Meeting";
          }

          const dateStr = formatDate(year, month, day);
          const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
          const time = timeMatch ? parseTime(timeMatch[1]) : "18:00";

          meetings.push(createMeeting(1, meetingName, dateStr, time, "1 Centre Street, New York, NY", url));
        }
      }
    });
  } catch (err) {
    console.error("Error scraping CB1:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB3 from nyc.gov
 * Page format: <h3>Committee Name</h3> <p>Day, Month DD at H:MMpm -- Location</p>
 */
async function scrapeCB3() {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  const url = "https://www.nyc.gov/site/manhattancb3/calendar/calendar.page";

  try {
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);
    let currentCommittee = "";

    $("h3, p, li").each((_, elem) => {
      const tag = elem.tagName.toLowerCase();
      const text = $(elem).text().trim();
      if (!text) return;

      if (tag === "h3") {
        if (text.length > 2 && text.length < 120 && isValidMeetingTitle(text)) {
          currentCommittee = text.replace(/\s+/g, " ").trim();
        }
        return;
      }

      if (!currentCommittee) return;

      // Match "Thursday, June 4 at 6:30pm" or "January 8"
      const dateMatch = text.match(/(?:\w+day,?\s+)?(\w+)\s+(\d{1,2})(?:,?\s+(\d{4}))?(?:\s+at\s+(\d{1,2}:\d{2}\s*(?:AM|PM|pm|am)?))?/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[1]);
      if (month === -1) return;

      const day = parseInt(dateMatch[2]);
      let year = dateMatch[3] ? parseInt(dateMatch[3]) : now.getFullYear();
      if (!dateMatch[3]) {
        const testDate = new Date(year, month, day);
        if (testDate < new Date(now.getFullYear(), now.getMonth() - 1, 1)) year++;
      }

      const meetingDate = new Date(year, month, day);
      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      const dateStr = formatDate(year, month, day);
      const time = dateMatch[4] ? parseTime(dateMatch[4]) : "18:30";

      // Location follows " -- " in the text
      const locationMatch = text.match(/--\s*(.+)$/);
      const location = locationMatch ? locationMatch[1].trim() : "59 East 4th Street, New York, NY";

      const key = `${dateStr}|${currentCommittee}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(3, currentCommittee, dateStr, time, location || "59 East 4th Street, New York, NY", url));
    });
  } catch (err) {
    console.error("Error scraping CB3:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB6 from cbsix.org
 */
async function scrapeCB6() {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  const url = "https://cbsix.org/meetings-calendar/";

  // Subheadings on cbsix.org that are NOT committee names
  const skipHeadings = ["upcoming", "next meeting", "past meetings", "open resolution tracker"];

  try {
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);

    // CB6 page structure: <h2> = committee names (also "Upcoming" as h2 — skip it).
    // "Next Meeting" dates are in <div> elements, "Upcoming" dates in <p> elements.
    let currentCommittee = "";

    // Walk through elements in document order
    $("h2, h3, p, li, div").each((_, elem) => {
      const tag = elem.tagName.toLowerCase();
      const text = $(elem).text().trim();
      if (!text) return;

      // h2 = committee name (e.g., "Full Board", "Transportation")
      // Skip "Upcoming" and other non-committee h2s
      if (tag === "h2" && !text.match(/\d{4}/) && text.length > 2 && text.length < 80) {
        if (!skipHeadings.includes(text.toLowerCase())) {
          currentCommittee = text;
        }
        return;
      }

      // h3 = subheading like "Upcoming" or "Next Meeting" — skip
      if (tag === "h3") return;

      if (!currentCommittee) return;

      // For divs, only process if the element has direct date text (avoid parent containers)
      if (tag === "div") {
        const directText = $(elem).contents().filter(function() { return this.type === "text"; }).text().trim();
        if (!directText.match(/\w+day,?\s+\w+\s+\d{1,2}/)) return;
      }

      // Match "Wednesday, April 8, 2026 at 7:00PM"
      const dateMatch = text.match(/(\w+day),?\s+(\w+)\s+(\d{1,2}),?\s+(\d{4})(?:\s+at\s+(\d{1,2}:\d{2}\s*(?:AM|PM)?))?/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      const year = parseInt(dateMatch[4]);
      const meetingDate = new Date(year, month, day);

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      const dateStr = formatDate(year, month, day);
      const time = dateMatch[5] ? parseTime(dateMatch[5]) : "18:30";

      // Dedup by committee + date
      const key = `${currentCommittee}|${dateStr}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(6, currentCommittee, dateStr, time, "211 East 43rd Street, Suite 1404, New York, NY", url));
    });
  } catch (err) {
    console.error("Error scraping CB6:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB8 from cb8m.com
 */
async function scrapeCB8() {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  const url = "https://www.cb8m.com/";

  try {
    const html = await fetchHTML(url);
    const $ = cheerio.load(html);

    // CB8 has a well-structured calendar
    $(".event, article, .tribe-events-calendar-list__event, li, tr").each((_, elem) => {
      const text = $(elem).text().trim();

      // Match dates like "Tuesday, January 6, 2026"
      const dateMatch = text.match(/(\w+day),?\s+(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      const year = parseInt(dateMatch[4]);
      const meetingDate = new Date(year, month, day);

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      // Find committee name
      let meetingName = "";
      const nameMatch = text.match(/([A-Z][A-Za-z,\s&]+Committee)/);
      if (nameMatch) meetingName = nameMatch[1].trim();
      if (!meetingName) {
        const altMatch = text.match(/(Full Board|Executive|Transportation|Parks|Landmarks|Land Use|Housing|Health|Small Business|Street)/i);
        if (altMatch) meetingName = altMatch[1] + " Committee";
      }
      if (!meetingName) return;

      const dateStr = formatDate(year, month, day);
      const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) : "18:30";

      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(8, meetingName, dateStr, time, "505 Park Avenue, Suite 620, New York, NY", url));
    });
  } catch (err) {
    console.error("Error scraping CB8:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Generate recurring meetings for boards with fixed schedules
 * Used as fallback for boards that are hard to scrape
 */
function generateRecurringMeetings(boardId, committees, location, url) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  for (let monthOffset = 0; monthOffset <= 6; monthOffset++) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();

    // Skip July and August (most boards don't meet)
    if (month === 6 || month === 7) continue;

    for (const committee of committees) {
      // offsetDays: "Monday before the 3rd Wednesday" = { weekday: 3, nth: 3, offsetDays: -2 }
      const nth = getNthWeekday(year, month, committee.weekday, committee.nth);
      const meetingDate = new Date(nth.getFullYear(), nth.getMonth(), nth.getDate() + (committee.offsetDays || 0));

      if (meetingDate >= now && meetingDate <= sixMonthsLater) {
        const dateStr = formatDate(meetingDate.getFullYear(), meetingDate.getMonth(), meetingDate.getDate());
        meetings.push(createMeeting(boardId, committee.name, dateStr, committee.time, location, url));
      }
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB5 Manhattan via the Tribe Events REST API on cb5.org.
 * All events on the site are CB5 board meetings — no title filter needed.
 */
async function scrapeCB5ManhattanREST(board) {
  const API_BASE = "https://cb5.org/wp-json/tribe/events/v1/events";
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
  const startDate = formatDate(now.getFullYear(), now.getMonth(), now.getDate());

  try {
    let page = 1, totalPages = 1;
    while (page <= totalPages && page <= 5) {
      const text = await fetchHTML(`${API_BASE}?per_page=100&start_date=${startDate}&page=${page}`);
      const data = JSON.parse(text);
      totalPages = data.total_pages || 1;

      for (const event of data.events || []) {
        const d = event.start_date_details;
        if (!d) continue;
        const year = parseInt(d.year), month = parseInt(d.month) - 1, day = parseInt(d.day);
        const meetingDate = new Date(year, month, day);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        const title = event.title
          .replace(/&#8211;|&ndash;/g, "–").replace(/&#038;|&amp;/g, "&")
          .replace(/&mdash;/g, "—").replace(/&#[0-9]+;/g, "").trim();

        const venue = event.venue;
        const location = (venue && !Array.isArray(venue) && typeof venue === "object")
          ? [venue.address, venue.city].filter(Boolean).join(", ")
          : "450 7th Avenue, New York, NY";

        const dateStr = formatDate(year, month, day);
        const key = `${dateStr}|${title}`;
        if (seen.has(key)) continue;
        seen.add(key);

        meetings.push(createMeeting(5, title, dateStr, `${d.hour}:${d.minutes}`,
          location || "450 7th Avenue, New York, NY", board.url));
      }
      page++;
    }
  } catch (err) {
    console.error("Error scraping CB5 Manhattan REST:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * CB5 - Generate from known schedule (hard to scrape)
 */
function generateCB5Meetings() {
  const committees = [
    { name: "Full Board Meeting", weekday: 4, nth: 2, time: "18:30" }, // 2nd Thursday
    { name: "Transportation & Environment Committee", weekday: 2, nth: 1, time: "18:30" },
    { name: "Land Use, Housing & Zoning Committee", weekday: 3, nth: 1, time: "18:30" },
    { name: "Landmarks Committee", weekday: 4, nth: 1, time: "18:30" },
    { name: "Business Affairs Committee", weekday: 1, nth: 2, time: "18:30" },
    { name: "Parks & Public Spaces Committee", weekday: 2, nth: 2, time: "18:30" }
  ];
  return generateRecurringMeetings(5, committees, "450 7th Avenue, New York, NY", "https://www.cb5.org");
}

/**
 * CB7 - Generate from known schedule
 */
function generateCB7Meetings() {
  const committees = [
    { name: "Full Board Meeting", weekday: 2, nth: 1, time: "18:30" }, // 1st Tuesday
    { name: "Executive Committee", weekday: 3, nth: 4, time: "10:30" },
    { name: "Land Use Committee", weekday: 3, nth: 1, time: "18:30" },
    { name: "Transportation Committee", weekday: 1, nth: 2, time: "18:30" },
    { name: "Parks & Environment Committee", weekday: 4, nth: 1, time: "18:30" },
    { name: "Health & Human Services Committee", weekday: 1, nth: 3, time: "18:30" },
    { name: "Preservation Committee", weekday: 2, nth: 2, time: "18:30" },
    { name: "Business & Consumer Issues Committee", weekday: 3, nth: 2, time: "18:30" }
  ];
  return generateRecurringMeetings(7, committees, "250 W. 87th Street, New York, NY", "https://www.mcb7.org");
}

/**
 * CB9 - Generate from known schedule
 */
function generateCB9Meetings() {
  const committees = [
    { name: "Full Board Meeting", weekday: 4, nth: 3, time: "18:30" }, // 3rd Thursday
    { name: "Executive Committee", weekday: 4, nth: 2, time: "18:30" },
    { name: "Housing, Land Use & Zoning Committee", weekday: 1, nth: 1, time: "18:30" },
    { name: "Transportation Committee", weekday: 2, nth: 1, time: "18:30" },
    { name: "Parks & Environment Committee", weekday: 3, nth: 1, time: "18:30" },
    { name: "Health & Environment Committee", weekday: 1, nth: 2, time: "18:30" }
  ];
  return generateRecurringMeetings(9, committees, "423 W. 127th Street, New York, NY", "https://www.cb9m.org");
}

/**
 * CB11 - Generate from known schedule
 */
function generateCB11Meetings() {
  const committees = [
    { name: "Full Board Meeting", weekday: 2, nth: 3, time: "18:30" }, // 3rd Tuesday
    { name: "Executive Committee", weekday: 2, nth: 2, time: "18:30" },
    { name: "Land Use Committee", weekday: 3, nth: 1, time: "18:30" },
    { name: "Housing & Human Services Committee", weekday: 4, nth: 1, time: "18:30" },
    { name: "Parks & Recreation Committee", weekday: 1, nth: 2, time: "18:30" },
    { name: "Health & Environment Committee", weekday: 3, nth: 2, time: "18:30" }
  ];
  return generateRecurringMeetings(11, committees, "55 East 115th Street, New York, NY", "https://www.cb11m.org");
}

/**
 * Generate recurring meetings for Brooklyn CB5 (East New York, Cypress Hills).
 * Schedule sourced from https://www.nyc.gov/site/brooklyncb5/meetings/meetings.page
 */
function generateBK5BrooklynMeetings(board) {
  const LOCATION = "127 Pennsylvania Avenue, Brooklyn, NY 11207";
  const committees = [
    { name: "Full Board Meeting",                              weekday: 3, nth: 4, time: "18:30" },
    { name: "Aging, Health & Social Services Committee",       weekday: 2, nth: 2, time: "18:30" },
    { name: "Cannabis Committee",                              weekday: 1, nth: 1, time: "18:30" },
    { name: "Economic Development, IBZ & BIDs Committee",      weekday: 3, nth: 2, time: "18:30" },
    { name: "Education & Youth Services Committee",            weekday: 4, nth: 1, time: "18:30" },
    { name: "Land Use & Housing Committee",                    weekday: 2, nth: 3, time: "18:30" },
    { name: "Parks, Sanitation & Environment Committee",       weekday: 2, nth: 1, time: "18:00" },
    { name: "Public Safety & Quality of Life Committee",       weekday: 1, nth: 2, time: "18:00" },
    { name: "Transportation & TLC Committee",                  weekday: 1, nth: 3, time: "18:00" },
  ];
  return generateBrooklynRecurringMeetings(5, committees, LOCATION, board.url);
}

/**
 * Scrape Brooklyn CB1 from the schedule PDFs linked on its calendar page:
 *   - the annual press release (Press-Release-YYYY-YYYY.pdf): full board dates as
 *     "Tuesday 01/12" lines under a "2027" year header (~second Tuesday, 6 PM);
 *   - the committee forecast (Committee-Meeting-Forecast-YYYY.pdf): a committee
 *     name line, a "(Name, Committee Chair)" line, then "01/20/2027 (Wed.) 5:30 P.M." lines.
 * The PDFs move each year (2026's sat in /pdf/, 2027's in /pdf/2027/), so the links
 * are read from the calendar page; the last known URL is the fallback.
 */
async function scrapeBK1PDF(board) {
  const FALLBACK_PDF = "https://www.nyc.gov/assets/brooklyncb1/downloads/pdf/2027/Press-Release-2027-2028.pdf";
  // Location from the 2027-2028 press release (2026 meetings were at 211 Ainslie Street).
  const LOCATION = "Borinquen Plaza Senior Center, 80 Seigel Street, Brooklyn, NY 11206";
  const COMMITTEE_LOCATION = "Brooklyn CB1, 435 Graham Avenue, Brooklyn, NY 11211 (board office; check the agenda for the meeting location)";
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
  const inWindow = (y, m, d) => { const dt = new Date(y, m, d); return dt >= now && dt <= sixMonthsLater; };

  // Newest linked PDF whose filename matches `re` (years in the name decide "newest").
  const newest = (links, re) => links.filter(h => re.test(h))
    .sort((a, b) => (b.match(/20\d{2}/g) || []).join().localeCompare((a.match(/20\d{2}/g) || []).join()))[0];

  let pressUrl = FALLBACK_PDF, forecastUrl = null;
  try {
    const html = await fetchHTML(board.url);
    const links = [...html.matchAll(/href="([^"]+\.pdf)"/gi)]
      .map(m => new URL(m[1], "https://www.nyc.gov").href);
    pressUrl = newest(links, /Press-Release-20\d{2}-20\d{2}\.pdf$/i) || FALLBACK_PDF;
    forecastUrl = newest(links, /Committee-Meeting-Forecast-20\d{2}\.pdf$/i) || null;
  } catch (err) {
    console.log(`  Brooklyn CB1 calendar page unavailable (${err.message.slice(0, 40)}), using last known PDF`);
  }

  try {
    const { text } = await new PDFParse({ url: pressUrl }).getText();
    let currentYear = null;

    for (const line of text.split("\n").map(l => l.trim())) {
      if (/^(202\d)$/.test(line)) { currentYear = parseInt(line); continue; }
      if (!currentYear) continue;

      // Date lines: "Tuesday 01/13"
      const m = line.match(/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(\d{1,2})\/(\d{1,2})$/i);
      if (!m) continue;

      const month = parseInt(m[1]) - 1;
      const day = parseInt(m[2]);
      if (!inWindow(currentYear, month, day)) continue;

      const dateStr = formatDate(currentYear, month, day);
      const key = `${dateStr}|full-board`;
      if (seen.has(key)) continue;
      seen.add(key);

      meetings.push(createMeeting(1, "Full Board Meeting", dateStr, "18:00", LOCATION, board.url, "brooklyn"));
    }
  } catch (err) {
    console.error("Error scraping Brooklyn CB1 PDF:", err.message);
  }

  if (forecastUrl) {
    try {
      const { text } = await new PDFParse({ url: forecastUrl }).getText();
      // Lines between the last date and a "(Name, Committee Chair)" line make up the
      // committee's name (it can wrap); letterhead and page markers have no lowercase.
      let committee = null, buffer = [];
      const cleanName = (parts) => parts.join(" ")
        .replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "")
        .replace(/\s+,/g, ",").replace(/\s+/g, " ").replace(/,\s*$/, "")
        .replace(/\s+Meetings?$/i, "").replace(/^Executive Board$/i, "Executive Committee").trim();
      for (const line of text.split("\n").map(l => l.replace(/\s+/g, " ").trim())) {
        const m = line.match(/^(\d{2})\/(\d{2})\/(20\d{2}) \(\w{3}\.?\) (\d{1,2}):(\d{2}) ([AP])\.?M\.?$/i);
        if (m) {
          buffer = [];
          if (!committee) continue;
          const [, mo, d, y, h, min, ap] = m;
          const year = parseInt(y), month = parseInt(mo) - 1, day = parseInt(d);
          if (!inWindow(year, month, day)) continue;
          let hour = parseInt(h) % 12;
          if (ap.toUpperCase() === "P") hour += 12;
          const dateStr = formatDate(year, month, day);
          const key = `${dateStr}|${committee}`;
          if (seen.has(key)) continue;
          seen.add(key);
          meetings.push(createMeeting(1, committee, dateStr, `${String(hour).padStart(2, "0")}:${min}`,
            COMMITTEE_LOCATION, board.url, "brooklyn"));
          continue;
        }
        if (/^\([^)]*Chair(person)?\)$/i.test(line)) { committee = cleanName(buffer) || null; buffer = []; continue; }
        if (/None scheduled/i.test(line)) { committee = null; buffer = []; continue; }
        if (!/[a-z]/.test(line)) { buffer = []; continue; }
        buffer.push(line);
      }
    } catch (err) {
      console.error("Error scraping Brooklyn CB1 committee forecast PDF:", err.message);
    }
  }

  return meetings.filter(Boolean);
}

// ==================== BROOKLYN SCRAPERS ====================

/**
 * Scrape Brooklyn boards from nyc.gov sites
 */
async function scrapeBrooklynNYCGov(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0); // Include today's meetings

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    // NYC.gov calendars have various formats
    $("tr, li, p, div, article").each((_, elem) => {
      const text = $(elem).text().trim();
      if (!text || text.length < 10) return;

      // Match dates like "January 15, 2026" or "Wednesday, January 15, 2026"
      const dateMatch = text.match(/(?:(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      let year = parseInt(dateMatch[4]);
      let meetingDate = new Date(year, month, day);
      // A new year's first meeting is sometimes posted with last year's number
      // ("Tuesday, January 26, 2026" for Jan 26, 2027): trust the weekday
      const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
      const statedDay = dateMatch[1] ? weekdays.indexOf(dateMatch[1].toLowerCase()) : -1;
      if (statedDay !== -1 && meetingDate.getDay() !== statedDay && new Date(year + 1, month, day).getDay() === statedDay) {
        year++;
        meetingDate = new Date(year, month, day);
      }

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      // Find committee/meeting name
      let meetingName = "";

      // Try to find meeting name in the text before the date
      const nameMatch = text.match(/^([A-Z][A-Za-z,\s&]+?)(?:\s+[-–]|\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))/i);
      if (nameMatch) {
        meetingName = nameMatch[1].trim();
      }

      // Or look for common patterns
      if (!meetingName) {
        const patterns = [
          /(Full Board|General Board|Board Meeting)/i,
          /(Executive Committee)/i,
          /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+Committee)/i,
          /(Land Use|Transportation|Parks|Public Safety|Housing|Health)/i
        ];
        for (const pattern of patterns) {
          const match = text.match(pattern);
          if (match) {
            meetingName = match[1];
            break;
          }
        }
      }

      if (!meetingName || meetingName.length < 3) return;
      // Page headings ("District Meetings Calendar") are not meetings
      if (/\bcalendar\b|\bschedule\b/i.test(meetingName)) return;

      const dateStr = formatDate(year, month, day);
      // Not preceded by a digit: the year can run into the time ("January 25, 20276:30 p.m.")
      const timeMatch = text.match(/(?<!\d)(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) : "18:30";

      // One entry per date and kind of meeting: the same meeting is often matched
      // under two labels ("Board Meeting" in one element, "General Board" in its parent)
      const key = `${dateStr}|${categorizeCommittee(meetingName)}`;
      meetingName = `CB${board.id}: ${meetingName}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(board.id, meetingName, dateStr, time, `Brooklyn CB${board.id} Office`, board.url, "brooklyn"));
    });
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Brooklyn boards from cbbrooklyn.cityofnewyork.us (CB2, CB10, CB17)
 */
async function scrapeCBBrooklyn(board) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  try {
    for (let monthOffset = 0; monthOffset <= 2; monthOffset++) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
      const year = targetDate.getFullYear();
      const month = targetDate.getMonth() + 1;

      const calendarUrl = board.url.includes("/events/")
        ? `${board.url}${year}-${String(month).padStart(2, "0")}/`
        : board.url;

      try {
        const html = await fetchHTML(calendarUrl);
        const $ = cheerio.load(html);

        // Parse tribe events calendar (similar to cbmanhattan sites)
        $(".tribe-events-calendar-list__event-row, .tribe-common-g-row, .type-tribe_events, article").each((_, elem) => {
          const $elem = $(elem);
          const title = $elem.find("h3, .tribe-events-calendar-list__event-title a, .tribe-event-url").first().text().trim();
          if (!title || title.length < 3) return;

          const dateText = $elem.find("time, .tribe-events-calendar-list__event-datetime, .tribe-event-date-start").first().text().trim();
          const dateMatch = dateText.match(/(\w+)\s+(\d{1,2})(?:,?\s+(\d{4}))?/);
          if (!dateMatch) return;

          const monthNum = parseMonth(dateMatch[1]);
          if (monthNum === -1) return;

          const day = parseInt(dateMatch[2]);
          const eventYear = dateMatch[3] ? parseInt(dateMatch[3]) : year;
          const meetingDate = new Date(eventYear, monthNum, day);

          if (meetingDate < now) return;

          const dateStr = formatDate(eventYear, monthNum, day);

          const timeMatch = dateText.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
          const time = timeMatch ? parseTime(timeMatch[1]) : "18:30";

          const location = $elem.find(".tribe-events-calendar-list__event-venue, .tribe-venue").first().text().trim();

          const meetingName = `CB${board.id}: ${title}`;
          meetings.push(createMeeting(board.id, meetingName, dateStr, time, location || `Brooklyn CB${board.id} Office`, board.url, "brooklyn"));
        });
      } catch (err) {
        console.error(`  Error fetching ${calendarUrl}:`, err.message);
      }
    }
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Brooklyn CB6 from brooklyncb6.cityofnewyork.us
 */
async function scrapeCB6Brooklyn(board) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const seenMeetings = new Set();

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    // CB6 Brooklyn has a specific format with events listed
    $(".tribe-events-calendar-list__event-row, article, .event-item, li").each((_, elem) => {
      const $elem = $(elem);
      const text = $elem.text().trim();

      // Match dates like "Wednesday, January 15, 2026 at 6:30 PM"
      const dateMatch = text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+(\w+)\s+(\d{1,2}),?\s+(\d{4})(?:\s+(?:at|@)\s+(\d{1,2}:\d{2}\s*(?:AM|PM)?))?/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      const year = parseInt(dateMatch[4]);
      const meetingDate = new Date(year, month, day);

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      // Find meeting title
      let meetingName = "";
      const titleElem = $elem.find("h3, .tribe-events-calendar-list__event-title a, a").first();
      if (titleElem.length) {
        meetingName = titleElem.text().trim();
      }

      if (!meetingName) {
        // Try to extract from text before the date
        const nameMatch = text.match(/^([A-Z][A-Za-z,\s&]+?)(?:\s+[-–]|\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))/i);
        if (nameMatch) meetingName = nameMatch[1].trim();
      }

      if (!meetingName || meetingName.length < 3) return;

      // Skip invalid titles
      if (!isValidMeetingTitle(meetingName)) return;

      meetingName = `CB6: ${meetingName}`;
      const dateStr = formatDate(year, month, day);
      const time = dateMatch[5] ? parseTime(dateMatch[5]) : "18:30";

      const key = `${dateStr}-${meetingName}`;
      if (seenMeetings.has(key)) return;
      seenMeetings.add(key);

      meetings.push(createMeeting(6, meetingName, dateStr, time, "250 Baltic Street, Brooklyn, NY 11201", board.url, "brooklyn"));
    });
  } catch (err) {
    console.error(`Error scraping Brooklyn CB6:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Brooklyn CB8 from brooklyncb8.org
 */
async function scrapeCB8Brooklyn(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    $("article, .event, .tribe-events-calendar-list__event-row, li, tr").each((_, elem) => {
      const text = $(elem).text().trim();

      // Match dates
      const dateMatch = text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      const year = parseInt(dateMatch[4]);
      const meetingDate = new Date(year, month, day);

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      // Find committee name
      let meetingName = "";
      const nameMatch = text.match(/([A-Z][A-Za-z,\s&]+Committee)/i);
      if (nameMatch) {
        meetingName = nameMatch[1].trim();
      } else {
        const altMatch = text.match(/(Full Board|General Board|Board Meeting|Executive|Land Use|Public Safety|Housing|Parks|Health|Economic|Transportation|SLA|Veterans|Seniors)/i);
        if (altMatch) meetingName = altMatch[1] + (altMatch[1].includes("Committee") || altMatch[1].includes("Board") || altMatch[1].includes("Meeting") ? "" : " Committee");
      }

      if (!meetingName || meetingName.length < 3) return;

      meetingName = `CB8: ${meetingName}`;
      const dateStr = formatDate(year, month, day);
      const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) : "19:00";

      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(8, meetingName, dateStr, time, "1291 St. Marks Avenue, Brooklyn, NY", board.url, "brooklyn"));
    });
  } catch (err) {
    console.error(`Error scraping Brooklyn CB8:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Parse a Google Calendar public ICS feed into meeting objects.
 * Used by boards that embed a Google Calendar on their website.
 * @param {string[]} calIds - list of GCal IDs (without @group.calendar.google.com)
 * @param {number} boardId - community board number
 * @param {string} borough - borough slug
 * @param {string} boardUrl - display URL for the board
 * @param {RegExp|null} titleFilter - optional regex; if set, only matching events are kept
 */
const HOLIDAY_RE = /\b(christmas|new year|martin luther|presidents.?day|memorial day|independence day|labor day|thanksgiving|juneteenth|columbus day|veterans day|election day|holiday)\b/i;

const NOT_A_MEETING_RE = /\boffice (is )?closed\b|\bno meetings?\b|\bcancel+ed\b|\bcancel+ation\b|\bpostponed\b/i;
const BOROUGH_NAMES = { "manhattan": "Manhattan", "bronx": "Bronx", "brooklyn": "Brooklyn", "queens": "Queens", "staten-island": "Staten Island" };

/** Today and six months out, as "YYYY-MM-DD" strings (the standard scrape window). */
function scrapeWindow() {
  const now = new Date();
  const later = new Date(); later.setMonth(later.getMonth() + 6);
  return {
    from: formatDate(now.getFullYear(), now.getMonth(), now.getDate()),
    to: formatDate(later.getFullYear(), later.getMonth(), later.getDate())
  };
}

/**
 * Read board meetings from one or more public calendar feeds (ICS).
 * Recurring events are expanded and cancelled/moved occurrences are honoured
 * (see lib/ics-reader.js), so a committee entered once as "2nd Wednesday"
 * yields every upcoming date.
 *
 * @param {string[]} calIds - Google Calendar IDs (bare, "@group.calendar.google.com",
 *   or account emails), or full https:// URLs of any ICS feed
 * @param {RegExp} [titleFilter] - keep only matching titles
 * @param {RegExp} [titleExclude] - drop matching titles
 * @param {string} [defaultLocation] - used when an event has no location
 */
async function scrapeGCalICS(calIds, boardId, borough, boardUrl, titleFilter = null, titleExclude = null, defaultLocation = null) {
  const meetings = [];
  const seen = new Set();
  const window = scrapeWindow();
  const fallbackLocation = defaultLocation || `${BOROUGH_NAMES[borough] || "Manhattan"} CB${boardId} Office`;

  for (const calId of calIds) {
    let icsUrl = calId;
    if (!/^https?:/.test(calId)) {
      const fullId = calId.includes("@") ? calId : calId + "@group.calendar.google.com";
      icsUrl = `https://calendar.google.com/calendar/ical/${encodeURIComponent(fullId)}/public/basic.ics`;
    }
    try {
      const events = readICSEvents(await fetchHTML(icsUrl), window);
      for (const event of events) {
        let summary = event.summary;
        if (!summary || summary.length < 3 || !isValidMeetingTitle(summary)) continue;
        if (NOT_A_MEETING_RE.test(summary)) continue;
        if (titleFilter && !titleFilter.test(summary)) continue;
        if (titleExclude && titleExclude.test(summary)) continue;

        // "[hold] Land Use Committee" = a placeholder the board hasn't confirmed yet
        if (/^\[hold\]\s*/i.test(summary)) summary = summary.replace(/^\[hold\]\s*/i, "") + " (tentative)";
        summary = summary.replace(/\s*\*+\s*new date\s*\*+/i, "").trim();

        const key = `${event.date}|${summary.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);

        meetings.push(createMeeting(boardId, summary, event.date, event.time || "18:30", event.location || fallbackLocation, boardUrl, borough));
      }
    } catch (err) {
      console.error(`  Calendar feed error for CB${boardId} ${borough} (${calId.slice(0, 40)}): ${err.message.slice(0, 120)}`);
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Read board meetings from a site's Events Calendar ("Tribe") REST API:
 * {apiBase}/wp-json/tribe/events/v1/events. This is the official JSON feed
 * behind the calendar page, so it survives theme/layout changes that break
 * HTML scraping, and it returns every posted event rather than one page.
 *
 * @param {Object} board - needs id, url, api (site base URL)
 * @param {string} borough
 * @param {Object} [opts]
 * @param {RegExp} [opts.include] - keep only matching titles
 * @param {RegExp} [opts.exclude] - drop matching titles
 * @param {string} [opts.defaultLocation]
 */
async function scrapeTribeREST(board, borough, opts = {}) {
  const apiBase = `${board.api.replace(/\/$/, "")}/wp-json/tribe/events/v1/events`;
  const meetings = [], seen = new Set();
  const { from, to } = scrapeWindow();

  try {
    let page = 1, totalPages = 1;
    while (page <= totalPages && page <= 8) {
      const text = await fetchHTML(`${apiBase}?per_page=50&start_date=${from}&end_date=${to}&page=${page}`);
      const data = JSON.parse(text);
      totalPages = data.total_pages || 1;

      for (const event of data.events || []) {
        const title = cheerio.load(`<i>${event.title || ""}</i>`)("i").text().replace(/\s+/g, " ").trim();
        if (!title || NOT_A_MEETING_RE.test(title) || /^cancel/i.test(title) || HOLIDAY_RE.test(title)) continue;
        if (opts.include && !opts.include.test(title)) continue;
        if (opts.exclude && opts.exclude.test(title)) continue;

        const d = event.start_date_details;
        if (!d) continue;
        const dateStr = `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
        if (dateStr < from || dateStr > to) continue;
        const time = event.all_day ? "18:30" : `${String(d.hour).padStart(2, "0")}:${String(d.minutes).padStart(2, "0")}`;

        const key = `${dateStr}|${time}|${title.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const venue = event.venue;
        const location = (venue && !Array.isArray(venue) && typeof venue === "object")
          ? [venue.venue, venue.address, venue.city].filter(Boolean).join(", ")
          : "";

        meetings.push(createMeeting(board.id, title, dateStr, time,
          location || opts.defaultLocation || `${BOROUGH_NAMES[borough]} CB${board.id} Office`, board.url, borough));
      }
      page++;
    }
  } catch (err) {
    console.error(`  Events API error for ${board.name}: ${err.message.slice(0, 160)}`);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB9 Manhattan from Google Calendar (g4b54u7hbpp1b6p63gp0n97448@group.calendar.google.com).
 * The calendar mixes board meetings with holidays — exclude the holidays.
 * Board posts meetings sporadically; falls back to generated schedule when < 2 found.
 */
async function scrapeCB9ManhattanGCal(board) {
  return scrapeGCalICS(
    ["g4b54u7hbpp1b6p63gp0n97448"],
    9, "manhattan", board.url,
    null,        // no title whitelist
    HOLIDAY_RE   // exclude holidays
  );
}

/**
 * Scrape Brooklyn CB3 from Google Calendar (bk03@cb.nyc.gov).
 * The nyc.gov page embeds this calendar via iframe.
 */
async function scrapeCB3BrooklynGCal(board) {
  return scrapeGCalICS(["bk03@cb.nyc.gov"], 3, "brooklyn", board.url);
}

/**
 * Scrape Queens CB2 from 14 committee Google Calendars embedded on the calendar page.
 * Calendar IDs extracted from: https://www.nyc.gov/site/queenscb2/calendar/calendar.page
 */
async function scrapeQB2MultiGCal(board) {
  const CAL_IDS = [
    "51lqdhce33l9c67k1i645dejqs", "g7ocnlni219nlt7gob8tc470oc",
    "20gborbt6oksv70e5j0a0hoebk", "950ocboi9ds9m5kfe69mg59db0",
    "ij1u8hpq0bjh3v099mne418il4", "28ru4snbijf1ipteprvph0s0c0",
    "69eed2bn65b21e0svqfc7t4eog", "edl3uca9ngn2qvc2uj6leeatrk",
    "7koql1004fad24af7kgn5n7dhk", "ti0hvl15nkmqn6osd8vkaidbog",
    "1lvipg1herl0rqt22erj2qamek", "t613gs3ukqiab5hgeibu27rfjs",
    "3nu7j1jcp8fee6vldjgg8r7c94", "i93d0fg2o6033qhs8tfmqs3ng0"
  ];
  return scrapeGCalICS(CAL_IDS, 2, "queens", board.url, null, null,
    "Queens CB2, 43-22 50th Street, Suite 2B, Woodside, NY 11377 (board office; check the agenda for the meeting location)");
}

/**
 * Scrape Brooklyn CB8 from their public Google Calendar ICS feed.
 * The /events/ WordPress page renders events via JavaScript (zero static content);
 * the actual meeting calendar is a Google Calendar embedded on /meetings/.
 */
async function scrapeCB8BrooklynGCal(board) {
  // The calendar also carries precinct-council and neighborhood-association meetings
  return scrapeGCalICS(
    ["u0jm9q72uejq6doel8n061pngs@group.calendar.google.com"],
    8, "brooklyn", board.url,
    null, /precinct|association|\bholiday\b/i,
    "1291 St. Marks Avenue, Brooklyn, NY"
  );
}

/**
 * Scrape Brooklyn CB11 from brooklyncb11.org
 */
async function scrapeCB11Brooklyn(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    // CB11 uses WordPress with meeting notices
    $("article, .entry, .post").each((_, elem) => {
      const $elem = $(elem);
      const title = $elem.find("h2 a, h3 a, .entry-title a").first().text().trim();
      const content = $elem.text();

      // Extract date from title or content
      const dateMatch = content.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+(\w+)\s+(\d{1,2}),?\s+(\d{4})/i) ||
                        content.match(/(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);

      if (!dateMatch) return;

      let month, day, year;
      if (dateMatch[1].match(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i)) {
        month = parseMonth(dateMatch[2]);
        day = parseInt(dateMatch[3]);
        year = parseInt(dateMatch[4]);
      } else {
        month = parseMonth(dateMatch[1]);
        day = parseInt(dateMatch[2]);
        year = parseInt(dateMatch[3]);
      }

      if (month === -1) return;

      const meetingDate = new Date(year, month, day);
      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      // Get meeting name from title
      let meetingName = title;
      if (!meetingName || meetingName.length < 3) {
        const nameMatch = content.match(/([A-Z][A-Za-z,\s&]+Committee)/i);
        if (nameMatch) meetingName = nameMatch[1];
      }

      if (!meetingName || meetingName.length < 3) return;
      if (!isValidMeetingTitle(meetingName)) return;

      meetingName = `CB11: ${meetingName}`;
      const dateStr = formatDate(year, month, day);
      const timeMatch = content.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) : "19:00";

      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(11, meetingName, dateStr, time, "2214 Bath Avenue, Brooklyn, NY", board.url, "brooklyn"));
    });
  } catch (err) {
    console.error(`Error scraping Brooklyn CB11:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Brooklyn CB14 from cb14brooklyn.com
 */
async function scrapeCB14Brooklyn(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    // CB14 uses a meeting listing format
    $("article, .event, .meeting-item, li, tr, p").each((_, elem) => {
      const text = $(elem).text().trim();

      // Match dates
      const dateMatch = text.match(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      const year = parseInt(dateMatch[4]);
      const meetingDate = new Date(year, month, day);

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      // Find meeting name
      let meetingName = "";
      const nameMatch = text.match(/([A-Z][A-Za-z,\s&]+(?:Committee|Meeting|Board))/i);
      if (nameMatch) {
        meetingName = nameMatch[1].trim();
      }

      if (!meetingName || meetingName.length < 3) return;
      if (!isValidMeetingTitle(meetingName)) return;

      meetingName = `CB14: ${meetingName}`;
      const dateStr = formatDate(year, month, day);
      const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) : "18:30";

      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(14, meetingName, dateStr, time, "810 East 16th Street, Brooklyn, NY", board.url, "brooklyn"));
    });
  } catch (err) {
    console.error(`Error scraping Brooklyn CB14:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Check if a meeting title is valid (not garbage HTML text)
 */
function isValidMeetingTitle(title) {
  if (!title || title.length < 3) return false;

  const garbage = [
    "event views", "navigation", "share print", "calendar of meeting",
    "click here", "view calendar", "subscribe", "register", "zoom",
    "read more", "learn more", "view details", "add to calendar",
    "previous", "next month", "next »", "« prev", "back", "home", "menu", "search",
    "print calendar", "share this", "export", "ical", "google calendar",
    "outlook", "download", "rss feed", "loading", "no events"
  ];

  const lower = title.toLowerCase();
  for (const g of garbage) {
    if (lower.includes(g)) return false;
  }

  // Must contain letters
  if (!/[a-zA-Z]/.test(title)) return false;

  // Not too long (likely garbage)
  if (title.length > 150) return false;

  return true;
}

/**
 * Scrape Brooklyn CB18 (Canarsie/Mill Basin/Flatlands) from calendar-events.js.
 * Format: calEvents[n] = "M/D/YYYY|<span>...<strong>Name</strong>...<hr/>...<strong>Name2</strong>...</span>||0|na|"
 * One date entry can contain multiple meetings separated by <hr>. CANCELED entries are skipped.
 */
async function scrapeCB18BrooklynJS(board) {
  return scrapeCalEventsJS(board, "brooklyn", {
    jsUrl: "https://www.nyc.gov/assets/brooklyncb18/js/calendar-events.js",
    location: "1097 Bergen Avenue, Brooklyn, NY 11234"
  });
}

/**
 * Read a nyc.gov calendar-events.js file in the double-quoted calEvents format
 * used by Brooklyn CB18 and Bronx CB2 (see scrapeCB18BrooklynJS). A time at the
 * start of the name ("6:00pm Housing & Land Use") is taken as the meeting time.
 *
 * @param {Object} opts - jsUrl, location (default); exclude (RegExp, drop matching
 *   names); sectionLocation (use the section's "Location:" text, and a " - place"
 *   suffix on the name, when present)
 */
async function scrapeCalEventsJS(board, borough, opts) {
  const LOCATION = opts.location;
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const js = await fetchHTML(opts.jsUrl);

    for (const [, ds, rawHtml] of js.matchAll(/calEvents\[calEvents\.length\]\s*=\s*"(\d+\/\d+\/\d+)\|(.+)\|\|0\|na\|";/g)) {
      const [m, d, y] = ds.split("/").map(Number);
      const meetingDate = new Date(y, m - 1, d);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;

      const html = rawHtml.replace(/\\"/g, '"');
      const dateStr = formatDate(y, m - 1, d);

      // Split on <hr> — each section is a separate committee meeting
      for (const section of html.split(/<hr\s*\/?>/i)) {
        // Extract all consecutive <strong> texts before date/time info
        const nameParts = [];
        for (const [, inner] of section.matchAll(/<strong>(.*?)<\/strong>/gi)) {
          // Take text before any <br — stop at "When:", day names, etc.
          const part = inner.split(/<br/i)[0]
            .replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&rsquo;|&#8217;/g, "'")
            .replace(/&nbsp;/g, " ").trim();
          if (!part || /^When:|^\w+day,|^Time:|^Place:/i.test(part)) break;
          nameParts.push(part);
        }
        let name = nameParts.join(" ").replace(/\s+/g, " ").trim();
        const leadingTime = name.match(/^(\d{1,2}(?::\d{2})?\s*[ap]m)\s+/i);
        if (leadingTime) name = name.slice(leadingTime[0].length);
        let location = LOCATION;
        if (opts.sectionLocation) {
          const [title, ...place] = name.split(/\s+-\s+/);
          const where = section.match(/Location:\s*([^<]+)/i);
          if (place.length) { name = title; location = place.join(", "); }
          else if (where) location = where[1].replace(/&amp;/g, "&").trim();
        }
        if (!name || !isValidMeetingTitle(name)) continue;
        if (/CANCEL/i.test(name)) continue;
        if (opts.exclude && opts.exclude.test(name)) continue;

        // Time: "Starting at 7PM", "6:30 pm", "3:30 pm", etc.
        const timeMatch = leadingTime || section.match(/(?:starting at\s+)?(\d{1,2}(?::\d{2})?\s*[ap]m)/i);
        const time = timeMatch ? parseTime(timeMatch[1]) || "19:00" : "19:00";

        const meetingName = `CB${board.id}: ${name}`;
        const key = `${dateStr}|${meetingName}`;
        if (seen.has(key)) continue; seen.add(key);

        meetings.push(createMeeting(board.id, meetingName, dateStr, time, location, board.url, borough));
      }
    }
  } catch (err) { console.error(`Error scraping ${board.name} JS:`, err.message); }
  return meetings.filter(Boolean);
}

/**
 * Generate recurring meetings for Brooklyn boards with fixed schedules
 */
function generateBrooklynRecurringMeetings(boardId, committees, location, url) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  for (let monthOffset = 0; monthOffset <= 6; monthOffset++) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();

    // Skip July and August (most boards don't meet)
    if (month === 6 || month === 7) continue;

    for (const committee of committees) {
      const meetingDate = getNthWeekday(year, month, committee.weekday, committee.nth);

      if (meetingDate >= now && meetingDate <= sixMonthsLater) {
        const dateStr = formatDate(year, month, meetingDate.getDate());
        const meetingName = `CB${boardId}: ${committee.name}`;
        meetings.push(createMeeting(boardId, meetingName, dateStr, committee.time, location, url, "brooklyn"));
      }
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB6 Brooklyn via the Tribe Events REST API.
 * The calendar site aggregates general community events as well as CB6 board
 * meetings — filter by title to keep only actual board business.
 */
async function scrapeCB6BrooklynAPI(board) {
  const API_BASE = "https://brooklyncb6.cityofnewyork.us/wp-json/tribe/events/v1/events";
  const CB6_RE = /CB6|Committee Meeting|Full Board|Board Meeting/i;
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
  const startDate = formatDate(now.getFullYear(), now.getMonth(), now.getDate());

  try {
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= 5) {
      const text = await fetchHTML(`${API_BASE}?per_page=100&start_date=${startDate}&page=${page}`);
      const data = JSON.parse(text);
      totalPages = data.total_pages || 1;

      for (const event of data.events || []) {
        if (!CB6_RE.test(event.title)) continue;

        const d = event.start_date_details;
        if (!d) continue;
        const year = parseInt(d.year), month = parseInt(d.month) - 1, day = parseInt(d.day);
        const meetingDate = new Date(year, month, day);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        // Decode HTML entities and strip "CB6 Committee Meeting –" prefix
        const title = event.title
          .replace(/&#8211;|&ndash;/g, "–").replace(/&#038;|&amp;/g, "&")
          .replace(/&mdash;|&#8212;/g, "—").trim();

        let committeeName = title
          .replace(/^CB6\s+Committee Meeting\s*[-–]?\s*/i, "")
          .replace(/^CB6\s+/i, "")
          .replace(/\s+Committee Meeting\s*$/i, " Committee")
          .trim();
        if (!committeeName || committeeName.length < 3) committeeName = title;

        const venue = event.venue;
        const location = (venue && !Array.isArray(venue) && typeof venue === "object")
          ? [venue.address, venue.city].filter(Boolean).join(", ")
          : "250 Baltic Street, Brooklyn, NY";

        const dateStr = formatDate(year, month, day);
        const meetingName = `CB6: ${committeeName}`;
        const key = `${dateStr}|${meetingName}`;
        if (seen.has(key)) continue;
        seen.add(key);

        meetings.push(createMeeting(6, meetingName, dateStr, `${d.hour}:${d.minutes}`,
          location || "250 Baltic Street, Brooklyn, NY", board.url, "brooklyn"));
      }

      page++;
    }
  } catch (err) {
    console.error("Error scraping CB6 Brooklyn API:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Brooklyn CB4 from /assets/brooklyncb4/js/calendar-events.js.
 * Events are a JS array: calEvents[n] = 'M/D/YYYY|<HTML>||0|na|';
 * Board meetings include a Zoom registration link; holidays/observances do not.
 */
async function scrapeCB4BrooklynJS(board) {
  const JS_URL = "https://www.nyc.gov/assets/brooklyncb4/js/calendar-events.js";
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const js = await fetchHTML(JS_URL);

    for (const [, dateStr, html] of js.matchAll(/calEvents\[calEvents\.length\]\s*=\s*'(\d+\/\d+\/\d+)\|(.+)\|\|0\|na\|';/g)) {
      // Only board meetings have Zoom links
      if (!html.includes("zoom.us")) continue;
      // Skip if cancelled
      if (/CANCEL/i.test(html.slice(0, 80))) continue;

      const [m, d, y] = dateStr.split("/").map(Number);
      const meetingDate = new Date(y, m - 1, d);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;

      // Committee name: find <strong> inside a <p> tag (board meetings use <p><strong>Name</strong><br/>time)
      // This skips event banners that appear before the actual meeting in the same entry
      const strongMatch = html.match(/<p>\s*<strong>(.*?)<\/strong>/i) || html.match(/<strong>(.*?)<\/strong>/i);
      if (!strongMatch) continue;
      const name = strongMatch[1].replace(/<[^>]+>/g, "").replace(/&nbsp;|&amp;|&rsquo;/g, " ").trim();
      if (!name || name.length < 3 || !isValidMeetingTitle(name)) continue;

      // Time: search after the matched committee name to avoid picking up earlier event times
      const afterName = html.slice(strongMatch.index + strongMatch[0].length);
      const timeMatch = afterName.match(/(\d{1,2}(?::\d{2})?\s*[ap]m)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) || "18:00" : "18:00";

      const dateStr2 = formatDate(y, m - 1, d);
      const meetingName = `CB4: ${name}`;
      const key = `${dateStr2}|${meetingName}`;
      if (seen.has(key)) continue;
      seen.add(key);

      meetings.push(createMeeting(4, meetingName, dateStr2, time, "127 Linden Blvd, Brooklyn, NY 11226", board.url, "brooklyn"));
    }
  } catch (err) {
    console.error("Error scraping BK CB4 JS calendar:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Parse a CSV row respecting double-quoted fields (RFC 4180).
 */
function parseCSVRow(line) {
  const fields = [];
  let i = 0;
  while (i <= line.length) {
    if (i === line.length || line[i] === ",") { fields.push(""); i++; continue; }
    if (line[i] === '"') {
      let end = i + 1;
      while (end < line.length) {
        if (line[end] === '"' && line[end + 1] === '"') { end += 2; continue; }
        if (line[end] === '"') { end++; break; }
        end++;
      }
      fields.push(line.slice(i + 1, end - 1).replace(/""/g, '"'));
      i = end + 1;
    } else {
      const end = line.indexOf(",", i);
      if (end === -1) { fields.push(line.slice(i)); break; }
      fields.push(line.slice(i, end));
      i = end + 1;
    }
  }
  return fields;
}

/**
 * Scrape Brooklyn CB9 from /assets/brooklyncb9/data/calendar.csv.
 * Format: date,start,end,name,about,location — rows with an empty start time are holidays.
 */
async function scrapeCB9BrooklynCSV(board) {
  const CSV_URL = "https://www.nyc.gov/assets/brooklyncb9/data/calendar.csv";
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const csv = await fetchHTML(CSV_URL);
    const lines = csv.replace(/\r\n/g, "\n").split("\n");

    for (let i = 1; i < lines.length; i++) {  // skip header
      const line = lines[i].trim();
      if (!line) continue;
      const [dateStr, startTime, , name, , location] = parseCSVRow(line);
      if (!startTime) continue;  // holidays have no start time
      if (!name || name.length < 3) continue;

      const [m, d, y] = dateStr.split("/").map(Number);
      if (!y || !m || !d) continue;
      const meetingDate = new Date(y, m - 1, d);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;

      const cleanName = name.replace(/\s+/g, " ").trim();
      if (!isValidMeetingTitle(cleanName)) continue;

      const time = parseTime(startTime) || "19:00";
      const cleanLocation = location ? location.replace(/""/g, '"').trim() : "890 Nostrand Ave, Brooklyn, NY 11225";
      const dateStr2 = formatDate(y, m - 1, d);
      const meetingName = `CB9: ${cleanName}`;
      const key = `${dateStr2}|${meetingName}`;
      if (seen.has(key)) continue;
      seen.add(key);

      meetings.push(createMeeting(9, meetingName, dateStr2, time, cleanLocation || "890 Nostrand Ave, Brooklyn, NY 11225", board.url, "brooklyn"));
    }
  } catch (err) {
    console.error("Error scraping BK CB9 CSV calendar:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape all Brooklyn community boards
 */
async function scrapeBrooklynCBs() {
  const allMeetings = [];

  for (const board of BROOKLYN_BOARDS) {
    console.log(`Scraping ${board.name}...`);

    let meetings = [];
    try {
      switch (board.type) {
        case "nyc-gov":
          meetings = await scrapeBrooklynNYCGov(board);
          break;
        case "cbbrooklyn":
          meetings = await scrapeCBBrooklyn(board);
          break;
        case "cb6brooklyn":
          meetings = await scrapeCB6Brooklyn(board);
          break;
        case "cb6brooklyn-api":
          meetings = await scrapeCB6BrooklynAPI(board);
          break;
        case "cb8brooklyn":
          meetings = await scrapeCB8Brooklyn(board);
          break;
        case "cb3brooklyn-gcal":
          meetings = await scrapeCB3BrooklynGCal(board);
          break;
        case "cb2brooklyn-gcal":
          // Calendar embedded on the board's calendar page
          meetings = await scrapeGCalICS(["bk02public@gmail.com"], 2, "brooklyn", board.url, null, HOLIDAY_RE,
            "350 Jay Street, 8th Floor, Brooklyn, NY");
          break;
        case "cb5brooklyn-gcal":
          // The board's own Google Calendar; the published committee schedule is the fallback
          meetings = await scrapeGCalICS(["bkcb5cc@gmail.com"], 5, "brooklyn", board.url, /meeting|committee|mtg|board/i, HOLIDAY_RE,
            "127 Pennsylvania Avenue, Brooklyn, NY 11207");
          if (meetings.length < 2) meetings = markEstimated(generateBK5BrooklynMeetings(board));
          break;
        case "tribe-rest":
          meetings = await scrapeTribeREST(board, "brooklyn", { defaultLocation: board.location });
          break;
        case "cb8brooklyn-gcal":
          meetings = await scrapeCB8BrooklynGCal(board);
          break;
        case "brooklyn-cb1-pdf":
          meetings = await scrapeBK1PDF(board);
          break;
        case "brooklyn-cb4-js":
          meetings = await scrapeCB4BrooklynJS(board);
          break;
        case "brooklyn-cb5-generated":
          meetings = generateBK5BrooklynMeetings(board);
          break;
        case "brooklyn-cb9-csv":
          meetings = await scrapeCB9BrooklynCSV(board);
          break;
        case "brooklyn-cb18-js":
          meetings = await scrapeCB18BrooklynJS(board);
          break;
        case "cb11brooklyn":
          meetings = await scrapeCB11Brooklyn(board);
          break;
        case "cb14brooklyn":
          meetings = await scrapeCB14Brooklyn(board);
          break;
        case "pattern":
          // No calendar page on the board's site; the recurring-meeting fallback below fills in
          break;
        default:
          console.log(`  Unknown type: ${board.type}`);
      }

      // If scraping didn't find many meetings, generate recurring ones as fallback
      if (meetings.length < 2) {
        console.log(`  Low results (${meetings.length}), generating recurring meetings...`);
        // CB8/CB9 Brooklyn: confirmed schedules from live pages
        const cb8Committees = board.id === 9 ? [
          { name: "Full Board Meeting",    weekday: 2, nth: 4, time: "18:30" }, // 4th Tuesday
          { name: "Executive Committee",   weekday: 2, nth: 3, time: "18:30" }  // 3rd Tuesday
        ] : board.id === 8 ? [
          { name: "Full Board Meeting", weekday: 4, nth: 2, time: "19:00" },
          { name: "Housing & Land Use Committee", weekday: 4, nth: 1, time: "18:30" },
          { name: "SLA & Sidewalk Cafe Review Committee", weekday: 1, nth: 1, time: "18:30" }
        ] : [
          { name: "Full Board Meeting", weekday: board.id <= 9 ? 3 : 2, nth: board.id <= 9 ? 3 : 4, time: "19:00" },
          { name: "Executive Committee", weekday: 3, nth: 1, time: "18:30" }
        ];
        const fallbackMeetings = generateBrooklynRecurringMeetings(
          board.id,
          cb8Committees,
          board.id === 8 ? "1291 St. Marks Avenue, Brooklyn, NY" : `Brooklyn CB${board.id} Office`,
          board.url
        );
        meetings.push(...markEstimated(fallbackMeetings));
      }

      console.log(`  Found ${meetings.length} meetings`);
      allMeetings.push(...meetings);
    } catch (err) {
      console.error(`  Error: ${err.message}`);
    }
  }

  console.log(`Brooklyn CB scraper found ${allMeetings.length} total meetings`);
  return allMeetings;
}

/**
 * Scrape CB7 Manhattan from mcb7.org.
 * The site is a React SPA — all meeting data is bundled as JSON objects in the
 * Vite JS bundle. We fetch the HTML to find the current bundle URL (hash changes
 * when data updates), then extract meetings with a regex.
 */
async function scrapeMCB7Bundle(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const html = await fetchHTML("https://www.mcb7.org/");
    const bundleMatch = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
    if (!bundleMatch) throw new Error("Could not find bundle URL");

    const bundle = await fetchHTML(`https://www.mcb7.org${bundleMatch[1]}`);

    // Meeting objects: {"id":"...","title":"...","committee":"...","date":"YYYY-MM-DD","time":"H:MM AM/PM","location":"..."}
    const MEETING_RE = /\{"id":"[^"]+","title":"([^"]+)","committee":"([^"]+)","date":"(\d{4}-\d{2}-\d{2})","time":"([^"]*)","location":"([^"]*)"/g;
    let match;
    while ((match = MEETING_RE.exec(bundle)) !== null) {
      const [, title, committee, dateStr, timeStr, location] = match;
      const [year, monthIdx, day] = dateStr.split("-").map(Number);
      const month = monthIdx - 1;
      const meetingDate = new Date(year, month, day);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;

      const time = parseTime(timeStr) || "18:30";
      const meetingName = `CB7: ${committee}`;
      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) continue;
      seen.add(key);

      meetings.push(createMeeting(7, meetingName, dateStr, time, location || "250 W. 87th Street, New York, NY", board.url));
    }
  } catch (err) {
    console.error("Error scraping CB7 Manhattan bundle:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape CB1 Manhattan (Financial District, Battery Park City, Tribeca) via Tribe REST API.
 * Site: manhattancb1.cityofnewyork.us — a separate WordPress install from nyc.gov.
 * Filters out holiday/office-closed entries (no venue or title contains "Office Closed").
 */
async function scrapeCB1ManhattanREST(board) {
  const API_BASE = "https://manhattancb1.cityofnewyork.us/wp-json/tribe/events/v1/events";
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
  const startDate = formatDate(now.getFullYear(), now.getMonth(), now.getDate());

  try {
    let page = 1, totalPages = 1;
    while (page <= totalPages && page <= 5) {
      const text = await fetchHTML(`${API_BASE}?per_page=100&start_date=${startDate}&page=${page}`);
      const data = JSON.parse(text);
      totalPages = data.total_pages || 1;

      for (const event of data.events || []) {
        const title = (event.title || "")
          .replace(/&#038;|&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–").trim();
        if (!title || /office closed|holiday/i.test(title)) continue;

        const d = event.start_date_details;
        if (!d) continue;
        const year = parseInt(d.year), month = parseInt(d.month) - 1, day = parseInt(d.day);
        const meetingDate = new Date(year, month, day);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        const venue = event.venue;
        const location = (venue && !Array.isArray(venue) && typeof venue === "object")
          ? [venue.address, venue.city].filter(Boolean).join(", ")
          : "1 Centre Street, New York, NY";

        const dateStr = formatDate(year, month, day);
        const key = `${dateStr}|${title}`;
        if (seen.has(key)) continue; seen.add(key);

        meetings.push(createMeeting(1, title, dateStr, `${d.hour}:${d.minutes}`,
          location || "1 Centre Street, New York, NY", board.url));
      }
      page++;
    }
  } catch (err) { console.error("Error scraping CB1 Manhattan REST:", err.message); }
  return meetings.filter(Boolean);
}

/**
 * Scrape CB8 Manhattan (Upper East Side) from its public Google Calendar.
 * cb8m.com moved off WordPress (Nov 2026): the Tribe REST API and the cb8m-relay
 * Worker now return the new site's HTML. The site's "Subscribe" link is this
 * calendar; cancelled meetings are removed from it.
 */
async function scrapeCB8ManhattanGCal(board) {
  return scrapeGCalICS(["cb8m.com_6ne2nb48p7d1idufik9f7sgvb8@group.calendar.google.com"], 8, "manhattan", board.url,
    null, HOLIDAY_RE, "CB8M Board Office, 505 Park Avenue, Suite 620, New York, NY (check the agenda for the meeting location)");
}

/**
 * Scrape all Manhattan community boards
 */
async function scrapeManhattanCBs() {
  const allMeetings = [];

  for (const board of MANHATTAN_BOARDS) {
    console.log(`Scraping ${board.name}...`);

    let meetings = [];
    try {
      switch (board.type) {
        case "cbmanhattan":
          meetings = await scrapeCBManhattan(board);
          break;
        case "nyc-gov-cb1":
          meetings = await scrapeCB1();
          break;
        case "cb1m-rest":
          meetings = await scrapeCB1ManhattanREST(board);
          break;
        case "nyc-gov-cb3":
          meetings = await scrapeCB3();
          break;
        case "cb5":
          meetings = generateCB5Meetings();
          break;
        case "cb5-rest":
          meetings = await scrapeCB5ManhattanREST(board);
          // cb5.org Cloudflare-blocks all scripted requests; use the known committee schedule
          if (meetings.length < 2) meetings = markEstimated(generateCB5Meetings());
          break;
        case "cbsix":
          meetings = await scrapeCB6();
          break;
        case "mcb7":
          meetings = generateCB7Meetings();
          break;
        case "mcb7-bundle":
          meetings = await scrapeMCB7Bundle(board);
          break;
        case "mcb7-gcal":
          // The public Google Calendar that mcb7.org itself is built from
          meetings = await scrapeGCalICS(
            ["2423cfeea1b6a6edeb8dcb3c1b25e7563b8371b026f0707ff433621c1765198e@group.calendar.google.com"],
            7, "manhattan", board.url, null, HOLIDAY_RE, "250 W. 87th Street, New York, NY");
          if (meetings.length < 2) meetings = markEstimated(generateCB7Meetings());
          break;
        case "cb12m-ics":
          // cb12m.org publishes its own subscribe feed; keep board business, drop community events
          meetings = await scrapeGCalICS(["https://cb12m.org/api/calendar"], 12, "manhattan", board.url,
            /committee|board|cabinet|hearing/i, HOLIDAY_RE, "530 West 166th Street, 6th Floor, New York, NY");
          break;
        case "tribe-rest":
          meetings = await scrapeTribeREST(board, "manhattan");
          break;
        case "cb8m":
          meetings = await scrapeCB8();
          break;
        case "cb8m-gcal":
          meetings = await scrapeCB8ManhattanGCal(board);
          break;
        case "cb9m":
          meetings = generateCB9Meetings();
          break;
        case "cb9m-gcal":
          meetings = await scrapeCB9ManhattanGCal(board);
          break;
        case "cb11m":
          meetings = markEstimated(generateCB11Meetings());
          break;
        default:
          console.log(`  Unknown type: ${board.type}`);
      }

      // Fallback for boards whose live pages are unavailable (dead URLs or bot-blocked)
      if (meetings.length < 2) {
        const manhattanFallbacks = {
          // CB1 now scraped via REST API (cb1m-rest); fallback retained as safety net
          1: [{ name: "Full Board Meeting", weekday: 2, nth: 3, time: "18:00" }],
          // CB9 (Morningside Heights, Hamilton Heights): from generateCB9Meetings schedule
          9: [
            { name: "Full Board Meeting", weekday: 4, nth: 3, time: "18:30" },
            { name: "Executive Committee", weekday: 4, nth: 2, time: "18:30" },
            { name: "Housing, Land Use & Zoning Committee", weekday: 1, nth: 1, time: "18:30" },
            { name: "Transportation Committee", weekday: 2, nth: 1, time: "18:30" },
            { name: "Parks & Environment Committee", weekday: 3, nth: 1, time: "18:30" }
          ],
          // CB8 (Upper East Side, Roosevelt Island): derived from cb8m.com's 2026 calendar
          // (125 events). Each pattern held for 7-11 of 8-12 months; irregular committees omitted.
          8: [
            { name: "Full Board Meeting", weekday: 3, nth: 3, time: "18:30" },
            { name: "Street Life Committee", weekday: 2, nth: 1, time: "18:30" },
            { name: "Transportation Committee", weekday: 3, nth: 1, time: "18:30" },
            { name: "Parks and Waterfront Committee", weekday: 4, nth: 2, time: "18:30" },
            { name: "Zoning, Development, and Housing Committee", weekday: 2, nth: 4, time: "18:30" },
            // Monday of Full Board week
            { name: "Landmarks Committee", weekday: 3, nth: 3, offsetDays: -2, time: "18:30" }
          ]
        };
        const schedule = manhattanFallbacks[board.id];
        if (schedule) {
          console.log(`  Low results (${meetings.length}), generating recurring meetings...`);
          meetings.push(...markEstimated(generateRecurringMeetings(board.id, schedule, `Manhattan CB${board.id} Office`, board.url || "https://www.nyc.gov")));
        }
      }

      console.log(`  Found ${meetings.length} meetings`);
      allMeetings.push(...meetings);
    } catch (err) {
      console.error(`  Error: ${err.message}`);
    }
  }

  console.log(`Manhattan CB scraper found ${allMeetings.length} total meetings`);
  return allMeetings;
}

/**
 * Scrape Queens CB8 from their annual board meeting schedule PDF.
 * Format: "Month DDth" lines under a year header. Full board only, ~monthly.
 * URL: static annual memo, update yearly.
 */
async function scrapeQB8PDF(board) {
  const FALLBACK_PDF = "https://www.nyc.gov/assets/queenscb8/downloads/pdf/2025/2026-Board-Meeting-Date.pdf";
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  // The memo's folder and name change each year (2026's is in /pdf/2025/), so take the
  // newest "YYYY-Board-Meeting-Date(s).pdf" linked from the calendar page.
  let PDF_URL = FALLBACK_PDF;
  try {
    const html = await fetchHTML(board.url);
    const links = [...html.matchAll(/href="([^"]*(20\d{2})-Board-Meeting-Dates?\.pdf)"/gi)]
      .sort((a, b) => b[2].localeCompare(a[2]));
    if (links.length) PDF_URL = new URL(links[0][1], "https://www.nyc.gov").href;
  } catch (err) {
    console.log(`  Queens CB8 calendar page unavailable (${err.message.slice(0, 40)}), using last known PDF`);
  }

  try {
    const { text } = await new PDFParse({ url: PDF_URL }).getText();
    let currentYear = null;

    for (const line of text.split("\n").map(l => l.trim())) {
      const yearMatch = line.match(/\b(202\d)\b/);
      if (yearMatch && !line.match(/\d{1,2}(st|nd|rd|th)/i)) {
        currentYear = parseInt(yearMatch[1]);
        continue;
      }
      if (!currentYear) continue;

      // Date lines: "January 7th", "February 11th" etc.
      const m = line.match(/^(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?[,\s]*$/i);
      if (!m) continue;
      const month = parseMonth(m[1]);
      if (month === -1) continue;

      const day = parseInt(m[2]);
      const meetingDate = new Date(currentYear, month, day);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;

      const dateStr = formatDate(currentYear, month, day);
      const key = `${dateStr}|full-board`;
      if (seen.has(key)) continue;
      seen.add(key);

      meetings.push(createMeeting(8, "Full Board Meeting", dateStr, "19:30", "Queens CB8 Office", board.url, "queens"));
    }
  } catch (err) {
    console.error("Error scraping Queens CB8 PDF:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Queens CB4 (Corona, Elmhurst) from their CSV calendar.
 * Same format as BK CB9; empty start time = holiday/no meeting.
 */
async function scrapeQB4CSV(board) {
  const CSV_URL = "https://www.nyc.gov/assets/queenscb4/data/queenscb4-calendar.csv";
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const csv = await fetchHTML(CSV_URL);
    for (const line of csv.replace(/\r\n/g, "\n").split("\n").slice(1)) {
      if (!line.trim()) continue;
      const [dateStr, startTime, , name] = parseCSVRow(line);
      if (!startTime || !name || name.length < 3) continue;
      const [m, d, y] = dateStr.split("/").map(Number);
      if (!y || !m || !d) continue;
      const meetingDate = new Date(y, m - 1, d);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;
      const cleanName = name.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
      if (!isValidMeetingTitle(cleanName)) continue;
      const dateStr2 = formatDate(y, m - 1, d);
      const key = `${dateStr2}|${cleanName}`;
      if (seen.has(key)) continue; seen.add(key);
      meetings.push(createMeeting(4, `CB4: ${cleanName}`, dateStr2, parseTime(startTime) || "19:00",
        "Queens CB4 Office", board.url, "queens"));
    }
  } catch (err) { console.error("Error scraping QB4 CSV:", err.message); }
  return meetings.filter(Boolean);
}

/**
 * Scrape Queens CB5 (Ridgewood/Glendale/Maspeth) from their custom JS calendar.
 * Format: calEvents[n] = "M/D/YYYY|<span>...<strong>Name</strong><br/>7:30pm...</span>||0|na|"
 * Filter: entries with a time in the HTML are board meetings; "Office Closed" entries are not.
 */
async function scrapeQB5JS(board) {
  const JS_URL = "https://www.nyc.gov/assets/queenscb5/js/calendar_events.js";
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const js = await fetchHTML(JS_URL);
    // QB5 uses double-quote delimiters (QB4 used single quotes)
    for (const [, ds, html] of js.matchAll(/calEvents\[calEvents\.length\]\s*=\s*"(\d+\/\d+\/\d+)\|(.+)\|\|0\|na\|";/g)) {
      const rawHtml = html.replace(/\\"/g, '"');
      const timeMatch = rawHtml.match(/(\d{1,2}(?::\d{2})?\s*[ap]m)/i);
      if (!timeMatch) continue;  // no time = holiday/office closed

      const [m, d, y] = ds.split("/").map(Number);
      const meetingDate = new Date(y, m - 1, d);
      if (meetingDate < now || meetingDate > sixMonthsLater) continue;

      const nm = rawHtml.match(/<strong>(.*?)<\/strong>/i);
      if (!nm) continue;
      const name = nm[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
      if (!name || !isValidMeetingTitle(name)) continue;

      const time = parseTime(timeMatch[1]) || "19:00";
      const dateStr = formatDate(y, m - 1, d);
      const key = `${dateStr}|${name}`;
      if (seen.has(key)) continue; seen.add(key);
      meetings.push(createMeeting(5, `CB5: ${name}`, dateStr, time, "Queens CB5 Office", board.url, "queens"));
    }
  } catch (err) { console.error("Error scraping QB5 JS:", err.message); }
  return meetings.filter(Boolean);
}

/**
 * Scrape Queens CB6 (Forest Hills, Rego Park) from Google Calendar.
 * Filter to board meetings/committees only (the GCal includes community service events).
 */
async function scrapeQB6GCal(board) {
  const BOARD_MEETING_RE = /meeting|committee|briefing|board/i;
  return scrapeGCalICS(["queenscb6secretary@gmail.com"], 6, "queens", board.url, BOARD_MEETING_RE, HOLIDAY_RE);
}

/**
 * Scrape Queens CB13 (Queens Village, Cambria Heights, Laurelton, Rosedale) from Google Calendar.
 * Calendar name "Events and Meetings" — all events are board committee meetings.
 */
async function scrapeQB13GCal(board) {
  return scrapeGCalICS(["seeqcb13@gmail.com"], 13, "queens", board.url, null, HOLIDAY_RE);
}

/**
 * Scrape Queens CB7 (Flushing, Whitestone, College Point) from the static meetings page.
 * Format: "Regular & Public Hearing meeting is scheduled:" in one <p>, then the date in the
 * next <p> ("Monday, June 8, 2026 at 7:00 p.m."), then location.
 * Walks <p> elements in order tracking context.
 */
async function scrapeQB7Static(board) {
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);
    let pendingName = "";

    $("h3, p, li").each((_, elem) => {
      const text = $(elem).text().replace(/\s+/g, " ").trim();
      if (!text) return;

      // Detect meeting description lines ("Regular & Public Hearing meeting is scheduled:")
      if (/scheduled|regular.*meeting|public hearing/i.test(text) && !text.match(/\d{4}/)) {
        if (/regular|public hearing/i.test(text)) pendingName = "Full Board Meeting";
        return;
      }

      // Try to find a date with year (Month DD, YYYY)
      const dateMatch = text.match(/(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
      if (!dateMatch) return;
      const month = parseMonth(dateMatch[1]);
      if (month === -1) return;
      const day = parseInt(dateMatch[2]), year = parseInt(dateMatch[3]);
      const meetingDate = new Date(year, month, day);
      if (meetingDate < now || meetingDate > sixMonthsLater) { pendingName = ""; return; }

      const name = pendingName || "Full Board Meeting";
      pendingName = "";

      const timeMatch = text.match(/(\d{1,2}:\d{2}\s*[ap]\.?m\.?)/i);
      const time = timeMatch ? parseTime(timeMatch[1].replace(/\./g, "")) || "19:00" : "19:00";

      const dateStr = formatDate(year, month, day);
      const key = `${dateStr}|${name}`;
      if (seen.has(key)) return; seen.add(key);
      meetings.push(createMeeting(7, `CB7: ${name}`, dateStr, time, "Queens CB7 Office", board.url, "queens"));
    });
  } catch (err) { console.error("Error scraping QB7 static:", err.message); }
  return meetings.filter(Boolean);
}

// ==================== QUEENS SCRAPERS ====================

/**
 * Scrape Queens boards from nyc.gov sites
 * Handles two page formats:
 *   New: <h3>Committee Name</h3> <p>Date<br/>Date<br/></p>  (e.g. CB1 /calendar/)
 *   Old: <li>Full Board Meeting — Wednesday, June 3, 2026</li>  (inline name+date)
 *   List: <h2>Board Meetings</h2> <ul><li>June 1, 2026</li></ul>  (e.g. CB11)
 * Uses matchAll so multi-date <br/>-separated paragraphs are fully scanned.
 */
async function scrapeQueensNYCGov(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  let currentSection = "";
  let usualTime = null;

  // The day may carry an ordinal suffix: Queens CB14 lists "December 8th, 2026"
  const DATE_RE = /(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s*,?\s+)?(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?\s*,?\s*(\d{4})/gi;
  const PATTERNS = [
    /(Full Board|General Board|Board Meeting|Monthly Meeting)/i,
    /(Executive Committee)/i,
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+Committee)/i,
    /(Land Use|Transportation|Parks|Public Safety|Housing|Health|Zoning|Environment)/i
  ];

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    // Omit div: large wrapper divs aggregate child text causing duplicate date matches
    $("h2, h3, tr, li, p, article").each((_, elem) => {
      const tag = elem.tagName.toLowerCase();
      const text = $(elem).text().trim();
      // Skip empty, very short, or very long elements (nav menus, footers)
      if (!text || text.length < 3 || text.length > 600) return;

      if (tag === "h2" || tag === "h3") {
        if (text.length < 120 && !text.match(/^\d{4}$/) && isValidMeetingTitle(text)) {
          currentSection = text;
        }
        return;
      }

      // Intro paragraphs state the usual start time ("each month at 6:30 PM",
      // "start promptly at 7:00pm"); remember it for the date lists that follow.
      const dateMatches = [...text.matchAll(DATE_RE)];
      if (dateMatches.length === 0) {
        const usual = text.match(/\bat\s+(\d{1,2}:\d{2}\s*[ap]\.?m\.?)/i);
        if (usual) usualTime = parseTime(usual[1].replace(/\./g, ""));
        return;
      }

      // Scan ALL date occurrences in this element (handles <br/>-separated multi-date paragraphs)
      for (let di = 0; di < dateMatches.length; di++) {
        const dateMatch = dateMatches[di];
        const month = parseMonth(dateMatch[1]);
        if (month === -1) continue;

        // Skip cancelled/struck dates
        const surrounding = text.slice(Math.max(0, dateMatch.index - 5), dateMatch.index + dateMatch[0].length + 20);
        if (/cancel|struck|strike/i.test(surrounding)) continue;

        const day = parseInt(dateMatch[2]);
        const year = parseInt(dateMatch[3]);
        const meetingDate = new Date(year, month, day);

        const sixMonthsLater = new Date();
        sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        let meetingName = "";

        if (currentSection) {
          // h3/h2 mode: trust the section header — don't fish for names in stale paragraph text
          // "Full Board / Public Hearing Meetings" (Queens CB14) is the full board too
          meetingName = /community board.*meeting|board meeting|^full board\b/i.test(currentSection)
            ? "Full Board Meeting" : currentSection;
        } else {
          // Inline format: name precedes the date in the same element
          const beforeDate = text.slice(0, dateMatch.index).trim();
          if (beforeDate && beforeDate.length < 80) {
            const nm = beforeDate.match(/^([A-Z][A-Za-z,\s&/]+?)(?:\s*[-–,]\s*)?$/i);
            if (nm && nm[1].trim().length > 3) meetingName = nm[1].trim();
          }
          if (!meetingName) {
            for (const pattern of PATTERNS) {
              const match = text.match(pattern);
              if (match) { meetingName = match[1]; break; }
            }
          }
        }

        if (!meetingName || meetingName.length < 3 || !isValidMeetingTitle(meetingName)) continue;

        meetingName = `CB${board.id}: ${meetingName}`;

        const dateStr = formatDate(year, month, day);
        // A time belongs to this date only if it sits between it and the next date
        // ("September 22, 2026 - 6:00 PM"); otherwise use the page's stated usual time.
        const afterDate = text.slice(dateMatch.index + dateMatch[0].length,
          di + 1 < dateMatches.length ? dateMatches[di + 1].index : undefined).slice(0, 40);
        const timeMatch = afterDate.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
        const time = timeMatch ? parseTime(timeMatch[1]) : (usualTime || "19:00");

        const key = `${dateStr}|${meetingName}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const isFullBoard = categorizeCommittee(meetingName.replace(/^CB\d+:\s*/, "")) === "full-board";
        const location = (isFullBoard && board.fullBoardLocation) || `Queens CB${board.id} Office`;
        meetings.push(createMeeting(board.id, meetingName, dateStr, time, location, board.url, "queens"));
      }
    });
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Queens CB3 via the Tribe Events REST API.
 * The site mixes community events (parades, festivals) with board meetings —
 * filter for events that have "Meeting" in the title.
 */
async function scrapeQueensCB3(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
  const startDate = formatDate(now.getFullYear(), now.getMonth(), now.getDate());

  try {
    let page = 1, totalPages = 1;
    while (page <= totalPages && page <= 5) {
      const text = await fetchHTML(
        `https://queenscb3.cityofnewyork.us/wp-json/tribe/events/v1/events?per_page=100&start_date=${startDate}&page=${page}`
      );
      const data = JSON.parse(text);
      totalPages = data.total_pages || 1;

      for (const event of data.events || []) {
        const title = (event.title || "")
          .replace(/&#038;|&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–").trim();
        if (!title || !/meeting/i.test(title)) continue;

        const d = event.start_date_details;
        if (!d) continue;
        const year = parseInt(d.year), month = parseInt(d.month) - 1, day = parseInt(d.day);
        const meetingDate = new Date(year, month, day);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        const venue = event.venue;
        const location = (venue && !Array.isArray(venue) && typeof venue === "object")
          ? [venue.address, venue.city].filter(Boolean).join(", ")
          : "Queens CB3 Office";

        const dateStr = formatDate(year, month, day);
        const meetingName = `CB3: ${title}`;
        const key = `${dateStr}|${meetingName}`;
        if (seen.has(key)) continue; seen.add(key);

        meetings.push(createMeeting(3, meetingName, dateStr, `${d.hour}:${d.minutes}`,
          location || "Queens CB3 Office", board.url, "queens"));
      }
      page++;
    }
  } catch (err) {
    console.error("Error scraping Queens CB3:", err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Generate recurring meetings for Queens boards with fixed schedules
 */
function generateQueensRecurringMeetings(boardId, committees, location, url) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  for (let monthOffset = 0; monthOffset <= 6; monthOffset++) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();

    // Skip July and August (most boards don't meet)
    if (month === 6 || month === 7) continue;

    for (const committee of committees) {
      const meetingDate = getNthWeekday(year, month, committee.weekday, committee.nth);

      if (meetingDate >= now && meetingDate <= sixMonthsLater) {
        const dateStr = formatDate(year, month, meetingDate.getDate());
        const meetingName = `CB${boardId}: ${committee.name}`;
        meetings.push(createMeeting(boardId, meetingName, dateStr, committee.time, location, url, "queens"));
      }
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape all Queens community boards
 */
async function scrapeQueensCBs() {
  const allMeetings = [];

  // Queens board meeting schedules (for fallback generation)
  const queensBoardSchedules = {
    1: { weekday: 2, nth: 3, time: "18:30" },  // 3rd Tuesday at 6:30pm
    2: { weekday: 2, nth: 2, time: "19:00" },  // 2nd Tuesday at 7pm
    3: { weekday: 4, nth: 3, time: "19:30" },  // 3rd Thursday at 7:30pm
    4: { weekday: 2, nth: 2, time: "19:00" },  // 2nd Tuesday at 7pm
    5: { weekday: 3, nth: 2, time: "19:30" },  // 2nd Wednesday at 7:30pm
    6: { weekday: 3, nth: 2, time: "19:45" },  // 2nd Wednesday at 7:45pm
    7: { weekday: 1, nth: 2, time: "19:00" },  // 2nd Monday at 7pm
    8: { weekday: 3, nth: 2, time: "19:30" },  // 2nd Wednesday at 7:30pm
    9: { weekday: 2, nth: 2, time: "19:15" },  // 2nd Tuesday at 7:15pm
    10: { weekday: 4, nth: 1, time: "19:00" }, // 1st Thursday at 7pm
    11: { weekday: 1, nth: 1, time: "19:30" }, // 1st Monday at 7:30pm
    12: { weekday: 3, nth: 3, time: "19:00" }, // 3rd Wednesday at 7pm
    13: { weekday: 1, nth: 4, time: "19:30" }, // 4th Monday at 7:30pm
    14: { weekday: 2, nth: 2, time: "19:00" }  // 2nd Tuesday at 7pm
  };

  for (const board of QUEENS_BOARDS) {
    console.log(`Scraping ${board.name}...`);

    let meetings = [];
    try {
      switch (board.type) {
        case "nyc-gov-queens":
          meetings = await scrapeQueensNYCGov(board);
          break;
        case "queenscb3":
          meetings = await scrapeQueensCB3(board);
          break;
        case "queens-cb7-static":
          meetings = await scrapeQB7Static(board);
          break;
        case "queens-cb4-csv":
          meetings = await scrapeQB4CSV(board);
          break;
        case "queens-cb5-js":
          meetings = await scrapeQB5JS(board);
          break;
        case "queens-cb6-gcal":
          meetings = await scrapeQB6GCal(board);
          break;
        case "queens-cb2-gcal":
          meetings = await scrapeQB2MultiGCal(board);
          break;
        case "queens-cb13-gcal":
          meetings = await scrapeQB13GCal(board);
          break;
        case "queens-cb8-pdf":
          meetings = await scrapeQB8PDF(board);
          break;
        case "pattern":
          // No calendar page on the board's site; the recurring-meeting fallback below fills in
          break;
        default:
          console.log(`  Unknown type: ${board.type}`);
      }

      // If scraping didn't find many meetings, generate recurring ones as fallback
      if (meetings.length < 2) {
        console.log(`  Low results (${meetings.length}), generating recurring meetings...`);
        const schedule = queensBoardSchedules[board.id];
        const fallbackMeetings = generateQueensRecurringMeetings(
          board.id,
          [
            { name: "Full Board Meeting", weekday: schedule.weekday, nth: schedule.nth, time: schedule.time },
            { name: "Executive Committee", weekday: 3, nth: 1, time: "18:30" }
          ],
          `Queens CB${board.id} Office`,
          board.url
        );
        meetings.push(...markEstimated(fallbackMeetings));
      }

      console.log(`  Found ${meetings.length} meetings`);
      allMeetings.push(...meetings);
    } catch (err) {
      console.error(`  Error: ${err.message}`);
    }
  }

  console.log(`Queens CB scraper found ${allMeetings.length} total meetings`);
  return allMeetings;
}

/**
 * Scrape Bronx CB10 from their monthly agenda PDF.
 * Format: ALL CAPS committee name heading, then "Day, Month DD, YYYY, H:MM P.M." date line.
 * URL pattern: agenda_june_2026.pdf — constructed dynamically for current + next 2 months.
 */
async function scrapeBX10BronxPDF(board) {
  const MONTH_NAMES = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  const LOCATION = "3165 East Tremont Avenue, Bronx, NY 10461";
  const meetings = [];
  const seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  // The board renames its agenda PDFs from month to month ("agenda_September_2026.pdf",
  // "November-2026-Agendas.pdf"), so read the links off the calendar page instead of
  // guessing the filename. Match on the link text too: some filenames carry no month
  // ("agendas/2027/Agenda-2027.pdf", linked as "January 2027 Agenda").
  let agendaLinks = [];
  try {
    const $ = cheerio.load(await fetchHTML(board.url));
    agendaLinks = $("a[href$='.pdf']").map((_, a) => ({ href: $(a).attr("href"), text: $(a).text() })).get()
      .filter(link => /agenda/i.test(link.text) || /agenda_/i.test(link.href));
  } catch (err) {
    console.error("  Bronx CB10 calendar page error:", err.message.slice(0, 120));
  }

  for (let offset = 0; offset <= 2; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const year = d.getFullYear();
    const monthName = MONTH_NAMES[d.getMonth()];
    const linked = agendaLinks.find(({ href, text }) => {
      const label = `${href} ${text}`.toLowerCase();
      return label.includes(monthName) && label.includes(String(year));
    });
    if (!linked && offset > 0) continue; // next months' agendas aren't posted yet
    const pdfUrl = linked
      ? new URL(linked.href, board.url).href
      : `https://www.nyc.gov/assets/bronxcb10/downloads/pdf/agendas/${year}/agenda_${monthName}_${year}.pdf`;

    try {
      const { text } = await new PDFParse({ url: pdfUrl }).getText();
      const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

      // Buffer consecutive ALL-CAPS header lines (committee name may span multiple lines,
      // e.g. "PUBLIC HEARING\nAND\nCB #10 GENERAL BOARD")
      let headerBuffer = [];

      for (const [i, line] of lines.entries()) {
        // Page markers ("-- 3 of 4 --", "Page -4-") can split a multi-line header
        if (/^(--\s*\d+ of \d+\s*--|Page -\d+-)$/i.test(line)) continue;

        // Full-board header may be mixed case: "Public Hearing\nand\nCB #10 General Board"
        if (isPDFCommitteeHeader(line) || /^(public hearing|and|(cb #?10 )?(general|full) board)$/i.test(line)) {
          headerBuffer.push(line);
          continue;
        }

        // Date line: "Tuesday, June 2, 2026, 7:00 P.M." (weekday dropped since Jan 2027: "January 5, 2027, 7:00 P.M.")
        const dateMatch = line.match(/^(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+)?(\w+)\s+(\d{1,2}),\s+(\d{4})/i);
        if (dateMatch && headerBuffer.length > 0) {
          const rawName = headerBuffer.join(" ");
          headerBuffer = [];

          const month = parseMonth(dateMatch[1]);
          if (month === -1) continue;
          const day = parseInt(dateMatch[2]);
          const lineYear = parseInt(dateMatch[3]);
          const meetingDate = new Date(lineYear, month, day);
          if (meetingDate < now || meetingDate > sixMonthsLater) continue;

          // Normalize committee name
          let committeeName;
          if (/GENERAL BOARD|FULL BOARD|PUBLIC HEARING/i.test(rawName)) {
            committeeName = "Full Board Meeting";
          } else if (/EXECUTIVE/i.test(rawName)) {
            committeeName = "Executive Board";
          } else {
            committeeName = titleCaseCommittee(rawName);
          }

          const timeStr = line.match(/(\d{1,2}:\d{2}\s*[APap][.Mm]+)/)?.[1].replace(/\./g, "") || "18:00";
          const time = parseTime(timeStr);
          const dateStr = formatDate(lineYear, month, day);
          const key = `${dateStr}|${committeeName}`;
          if (seen.has(key)) continue;
          seen.add(key);

          // A venue other than the board office is given on the line after the date:
          // "Meeting will be held at Grace Episcopal Church – 116 City Island Avenue, Bronx",
          // "2049 Bartow Avenue, Room #31", "Virtual Meeting (contact Board Office for credentials)".
          const next = (lines[i + 1] || "").trim();
          const venue = next.match(/^Meeting will be held at (.+)$/i)?.[1]
            || (/^\d+ [A-Za-z].*\b(Avenue|Ave|Street|St|Road|Rd|Boulevard|Blvd|Place|Pl)\b/i.test(next) ? `${next}, Bronx, NY` : null)
            || (/^Virtual Meeting/i.test(next) ? next : null);

          meetings.push(createMeeting(10, `CB10: ${committeeName}`, dateStr, time || "18:00", venue || LOCATION, board.url, "bronx"));
          continue;
        }

        // Non-header, non-date line — clear the header buffer (e.g. agenda item text)
        if (!/^\s*$/.test(line)) headerBuffer = [];
      }
    } catch (err) {
      // PDF not yet published for this month — expected for future months
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Generate recurring meetings for Bronx CB11.
 * Schedule from their published meeting preferences document.
 */
function generateBX11BronxMeetings() {
  const committees = [
    { name: "Full Board Meeting",                                   weekday: 4, nth: 4, time: "19:00" },
    { name: "Housing & Land Use Committee",                         weekday: 4, nth: 3, time: "19:00" },
    { name: "Health & Social Services Committee",                   weekday: 2, nth: 2, time: "19:00" },
    { name: "Economic Development & Public Safety Committee",       weekday: 3, nth: 3, time: "19:00" },
    { name: "Education, Culture & Youth Services Committee",        weekday: 4, nth: 1, time: "19:00" },
    { name: "Parks, Recreation, Sanitation & Environment Committee",weekday: 3, nth: 1, time: "19:00" },
    { name: "Transportation Committee",                             weekday: 1, nth: 1, time: "19:00" },
    { name: "Community Development & Budget Committee",             weekday: 3, nth: 4, time: "19:00" },
    { name: "Bylaws & Ethics Committee",                            weekday: 1, nth: 3, time: "19:00" },
  ];
  return generateBronxRecurringMeetings(11, committees, "Bronx Community Board 11 Office", "https://www.nyc.gov/site/bronxcb11/index.page");
}

/**
 * Generate recurring meetings for Bronx CB12 (Williamsbridge, Wakefield, Woodlawn).
 * Schedule sourced from the calendar page committee table:
 *   Standing Committee 1 (Land Use/Housing/Economic Dev/Transportation): 2nd Monday
 *   Standing Committee 2 (Public Safety/Parks/Environmental):            1st Thursday
 *   Public Health & Education Committee:                                 3rd Thursday
 *   Full Board Meeting (from bronxBoardSchedules):                       4th Thursday
 */
function generateBX12Meetings(board) {
  const committees = [
    { name: "Land Use, Housing & Transportation Committee",  weekday: 1, nth: 2, time: "18:00" },
    { name: "Public Safety, Parks & Environment Committee",  weekday: 4, nth: 1, time: "18:00" },
    { name: "Public Health & Education Committee",           weekday: 4, nth: 3, time: "18:00" },
    { name: "Full Board Meeting",                            weekday: 4, nth: 4, time: "18:00" },
  ];
  return generateBronxRecurringMeetings(12, committees, "Bronx CB12 Office", board.url);
}

/**
 * Scrape Bronx CB4 (Highbridge, Concourse, Mount Eden) from /calendar/calendar.page.
 * Format: <li>Month DD [&nbsp; padding] Committee Name Meeting</li> — no year.
 * Year is inferred: current year, or next year if the month has already passed.
 */
async function scrapeBX4Calendar(board) {
  const LOCATION = "Bronx CB4 Office";
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    $("li").each((_, elem) => {
      // Collapse &nbsp; and extra whitespace, then split date from committee name
      const raw = $(elem).html() || "";
      const text = raw.replace(/&nbsp;| /g, " ").replace(/\s{2,}/g, "  ");
      const clean = text.replace(/<[^>]+>/g, "").replace(/\s{2,}/g, "|").trim();
      // Format: "Month DD|Committee Name"
      const m = clean.match(/^(\w+)\s+(\d{1,2})\s*\|(.+)$/);
      if (!m) return;

      const month = parseMonth(m[1]);
      if (month === -1) return;
      const day = parseInt(m[2]);
      const committeeName = m[3].replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/\|.*$/, "").trim();
      if (!committeeName || !isValidMeetingTitle(committeeName)) return;

      // Infer year
      let year = now.getFullYear();
      const testDate = new Date(year, month, day);
      if (testDate < new Date(now.getFullYear(), now.getMonth() - 1, 1)) year++;

      const meetingDate = new Date(year, month, day);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      const dateStr = formatDate(year, month, day);
      const meetingName = `CB4: ${committeeName}`;
      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) return; seen.add(key);
      meetings.push(createMeeting(4, meetingName, dateStr, "18:30", LOCATION, board.url, "bronx"));
    });
  } catch (err) { console.error("Error scraping BX4 calendar:", err.message); }
  return meetings.filter(Boolean);
}

/**
 * Scrape Bronx CB9 (Soundview, Parkchester, Castle Hill) from /calendar/calendar.page.
 * Format: <p>Day, Month DDth, H:MMpm<br/>Committee Name<br/>Location...</p>
 * Multiple meetings can appear within one <p>, separated by <br/>&nbsp;<br/>.
 * No year — inferred from current date.
 */
async function scrapeBX9Calendar(board) {
  const DEFAULT_LOCATION = "Bronx CB9 Office, 1967 Turnbull Ave. Suite 201, Bronx, NY";
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  // DATE_LINE: "Monday, June 1st, 7:00pm" or "Thursday, June 4th, 7:00pm"
  const DATE_LINE = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(\d{1,2}:\d{2}\s*[ap]m)/i;

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    $("p").each((_, elem) => {
      // Split paragraph on <br> to get individual lines
      const pHtml = $(elem).html() || "";
      const lines = pHtml.split(/<br\s*\/?>/i)
        .map(l => l.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;| /g, " ").trim())
        .filter(Boolean);

      let i = 0;
      while (i < lines.length) {
        const dateLine = lines[i].match(DATE_LINE);
        if (!dateLine) { i++; continue; }

        const month = parseMonth(dateLine[1]);
        if (month === -1) { i++; continue; }
        const day = parseInt(dateLine[2]);
        const time = parseTime(dateLine[3]) || "19:00";

        // Next non-empty line is the committee name — must look like a board meeting, not a venue
        const committeeName = lines[i + 1] ? lines[i + 1].trim() : "";
        const isBoardMeeting = /committee|board|meeting|commission|council|public safety|land use|zoning|planning|parks|transport|health|housing|education|youth|sanitation|environment/i.test(committeeName);
        if (!committeeName || !isValidMeetingTitle(committeeName) || !isBoardMeeting) { i++; continue; }

        // Location: line after committee (if it looks like an address)
        const locationLine = lines[i + 2] || "";
        const location = locationLine && !/^\d{4}/.test(locationLine) ? locationLine : DEFAULT_LOCATION;

        // Infer year
        let year = now.getFullYear();
        const testDate = new Date(year, month, day);
        if (testDate < new Date(now.getFullYear(), now.getMonth() - 1, 1)) year++;

        const meetingDate = new Date(year, month, day);
        if (meetingDate >= now && meetingDate <= sixMonthsLater) {
          const dateStr = formatDate(year, month, day);
          const meetingName = `CB9: ${committeeName}`;
          const key = `${dateStr}|${meetingName}`;
          if (!seen.has(key)) {
            seen.add(key);
            meetings.push(createMeeting(9, meetingName, dateStr, time, location || DEFAULT_LOCATION, board.url, "bronx"));
          }
        }
        i += 2;
      }
    });
  } catch (err) { console.error("Error scraping BX9 calendar:", err.message); }
  return meetings.filter(Boolean);
}

// ==================== BRONX SCRAPERS ====================

/**
 * Scrape Bronx boards from nyc.gov sites
 * Handles h3/h2-tracked committee names and matchAll for multi-date paragraphs.
 */
async function scrapeBronxNYCGov(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  let currentSection = "";

  const DATE_RE = /(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s*,?\s+)?(\w+)\s+(\d{1,2})\s*,?\s+(\d{4})/gi;
  const PATTERNS = [
    /(Full Board|General Board|Board Meeting|Monthly Meeting)/i,
    /(Executive Committee)/i,
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+Committee)/i,
    /(Land Use|Transportation|Parks|Public Safety|Housing|Health|Zoning|Environment)/i
  ];

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    $("h2, h3, tr, li, p, article").each((_, elem) => {
      const tag = elem.tagName.toLowerCase();
      const text = $(elem).text().trim();
      if (!text || text.length < 3 || text.length > 600) return;

      if (tag === "h2" || tag === "h3") {
        if (text.length < 120 && !text.match(/^\d{4}$/) && isValidMeetingTitle(text)) {
          currentSection = text;
        }
        return;
      }

      for (const dateMatch of text.matchAll(DATE_RE)) {
        const month = parseMonth(dateMatch[1]);
        if (month === -1) continue;

        const surrounding = text.slice(Math.max(0, dateMatch.index - 5), dateMatch.index + dateMatch[0].length + 20);
        if (/cancel|struck|strike/i.test(surrounding)) continue;

        const day = parseInt(dateMatch[2]);
        const year = parseInt(dateMatch[3]);
        const meetingDate = new Date(year, month, day);

        const sixMonthsLater = new Date();
        sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        let meetingName = "";

        if (currentSection) {
          meetingName = /community board.*meeting|general board|board meeting/i.test(currentSection)
            ? "Full Board Meeting" : currentSection;
        } else {
          const beforeDate = text.slice(0, dateMatch.index).trim();
          if (beforeDate && beforeDate.length < 80) {
            const nm = beforeDate.match(/^([A-Z][A-Za-z,\s&]+?)(?:\s*[-–]|\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))/i);
            if (nm) meetingName = nm[1].trim();
          }
          if (!meetingName) {
            for (const pattern of PATTERNS) {
              const match = text.match(pattern);
              if (match) { meetingName = match[1]; break; }
            }
          }
        }

        if (!meetingName || meetingName.length < 3 || !isValidMeetingTitle(meetingName)) continue;

        meetingName = `CB${board.id}: ${meetingName}`;

        const dateStr = formatDate(year, month, day);
        const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
        const time = timeMatch ? parseTime(timeMatch[1]) : "18:00";

        const key = `${dateStr}|${meetingName}`;
        if (seen.has(key)) continue;
        seen.add(key);

        meetings.push(createMeeting(board.id, meetingName, dateStr, time, `Bronx CB${board.id} Office`, board.url, "bronx"));
      }
    });
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape Bronx boards from cbbronx.cityofnewyork.us (CB6, CB8) via Tribe REST API.
 * Each board is a WP multisite subsite: /cbN/calendar/ → /cbN/wp-json/tribe/events/v1/events.
 * (The old /calendar/YYYY-MM/ month URLs 404 — /calendar/ is a shortcode page, not the Tribe archive.)
 * CB8's feed repeats some events (e.g. "Aging" ×5 per date), so dedupe on date+time+title.
 */
async function scrapeCBBronx(board) {
  const API_BASE = board.url.replace(/calendar\/?$/, "wp-json/tribe/events/v1/events");
  const meetings = [], seen = new Set();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date(); sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
  const startDate = formatDate(now.getFullYear(), now.getMonth(), now.getDate());

  try {
    let page = 1, totalPages = 1;
    while (page <= totalPages && page <= 5) {
      const text = await fetchHTML(`${API_BASE}?per_page=100&start_date=${startDate}&page=${page}`);
      const data = JSON.parse(text);
      totalPages = data.total_pages || 1;

      for (const event of data.events || []) {
        const title = (event.title || "")
          .replace(/&#038;|&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–").trim();
        if (!title || /office closed|holiday|cancel/i.test(title)) continue;

        const d = event.start_date_details;
        if (!d) continue;
        const year = parseInt(d.year), month = parseInt(d.month) - 1, day = parseInt(d.day);
        const meetingDate = new Date(year, month, day);
        if (meetingDate < now || meetingDate > sixMonthsLater) continue;

        const dateStr = formatDate(year, month, day);
        const time = `${d.hour}:${d.minutes}`;
        const key = `${dateStr}|${time}|${title.toLowerCase()}`;
        if (seen.has(key)) continue; seen.add(key);

        const venue = event.venue;
        const location = (venue && !Array.isArray(venue) && typeof venue === "object")
          ? [venue.venue, venue.address, venue.city].filter(Boolean).join(", ")
          : "";

        meetings.push(createMeeting(board.id, title, dateStr, time,
          location || board.location || `Bronx CB${board.id} Office`, board.url, "bronx"));
      }
      page++;
    }
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Generate recurring meetings for Bronx boards
 */
function generateBronxRecurringMeetings(boardId, committees, location, url) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  for (let monthOffset = 0; monthOffset <= 6; monthOffset++) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();

    if (month === 6 || month === 7) continue;

    for (const committee of committees) {
      let meetingDate;
      if (committee.last) {
        // Get last weekday of month
        const lastDay = new Date(year, month + 1, 0);
        let day = lastDay.getDate();
        while (new Date(year, month, day).getDay() !== committee.weekday) {
          day--;
        }
        meetingDate = new Date(year, month, day);
      } else {
        meetingDate = getNthWeekday(year, month, committee.weekday, committee.nth);
      }

      if (meetingDate >= now && meetingDate <= sixMonthsLater) {
        const dateStr = formatDate(year, month, meetingDate.getDate());
        const meetingName = `CB${boardId}: ${committee.name}`;
        meetings.push(createMeeting(boardId, meetingName, dateStr, committee.time, location, url, "bronx"));
      }
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape all Bronx community boards
 */
async function scrapeBronxCBs() {
  const allMeetings = [];

  // Bronx board meeting schedules (for fallback generation)
  const bronxBoardSchedules = {
    1: { weekday: 4, last: true, time: "18:00" },   // Last Thursday at 6pm
    2: { weekday: 3, last: true, time: "18:00" },   // Last Wednesday at 6pm
    3: { weekday: 2, nth: 2, time: "18:00" },       // 2nd Tuesday at 6pm
    4: { weekday: 3, nth: 4, time: "18:00" },       // 4th Wednesday at 6pm
    5: { weekday: 3, nth: 4, time: "18:00" },       // 4th Wednesday at 6pm
    6: { weekday: 3, nth: 3, time: "18:30" },       // 3rd Wednesday at 6:30pm
    7: { weekday: 1, nth: 3, time: "18:30" },       // 3rd Monday at 6:30pm
    8: { weekday: 2, nth: 2, time: "19:00" },       // 2nd Tuesday at 7pm
    9: { weekday: 4, nth: 3, time: "18:30" },       // 3rd Thursday at 6:30pm
    10: { weekday: 4, nth: 3, time: "19:00" },      // 3rd Thursday at 7pm
    11: { weekday: 4, nth: 4, time: "19:00" },      // 4th Thursday at 7pm
    12: { weekday: 4, nth: 4, time: "18:00" }       // 4th Thursday at 6pm
  };

  for (const board of BRONX_BOARDS) {
    console.log(`Scraping ${board.name}...`);

    let meetings = [];
    try {
      switch (board.type) {
        case "nyc-gov-bronx":
          meetings = await scrapeBronxNYCGov(board);
          break;
        case "cbbronx":
          meetings = await scrapeCBBronx(board);
          break;
        case "bronx-cb2-js":
          // Same calEvents format as Brooklyn CB18; the file also lists holidays and other groups' events
          meetings = await scrapeCalEventsJS(board, "bronx", {
            jsUrl: "https://www.nyc.gov/assets/bronxcb2/js/calendar-events.js",
            location: "Bronx Community Board 2 Office, 1029 East 163rd Street, Suite 202, Bronx, NY 10459",
            exclude: new RegExp(`${NOT_A_MEETING_RE.source}|${HOLIDAY_RE.source}|precinct|parade|vigil`, "i"),
            sectionLocation: true
          });
          break;
        case "bronx-cb4-calendar":
          meetings = await scrapeBX4Calendar(board);
          break;
        case "bronx-cb9-calendar":
          meetings = await scrapeBX9Calendar(board);
          break;
        case "bronx-cb12-generated":
          meetings = markEstimated(generateBX12Meetings(board));
          break;
        case "bronx-cb10-pdf":
          meetings = await scrapeBX10BronxPDF(board);
          break;
        case "bronx-cb11-generated":
          meetings = markEstimated(generateBX11BronxMeetings());
          break;
        default:
          console.log(`  Unknown type: ${board.type}`);
      }

      if (meetings.length < 2) {
        console.log(`  Low results (${meetings.length}), generating recurring meetings...`);
        const schedule = bronxBoardSchedules[board.id];
        const fallbackMeetings = generateBronxRecurringMeetings(
          board.id,
          [
            { name: "Full Board Meeting", weekday: schedule.weekday, nth: schedule.nth, last: schedule.last, time: schedule.time },
            { name: "Executive Committee", weekday: 2, nth: 1, time: "10:00" }
          ],
          `Bronx CB${board.id} Office`,
          board.url
        );
        meetings.push(...markEstimated(fallbackMeetings));
      }

      console.log(`  Found ${meetings.length} meetings`);
      allMeetings.push(...meetings);
    } catch (err) {
      console.error(`  Error: ${err.message}`);
    }
  }

  console.log(`Bronx CB scraper found ${allMeetings.length} total meetings`);
  return allMeetings;
}

// ==================== STATEN ISLAND SCRAPERS ====================

/**
 * Scrape Staten Island boards from nyc.gov sites
 */
async function scrapeStatenIslandNYCGov(board) {
  const meetings = [];
  const seen = new Set();
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  try {
    const html = await fetchHTML(board.url);
    const $ = cheerio.load(html);

    $("tr, li, p, div, article").each((_, elem) => {
      const text = $(elem).text().trim();
      if (!text || text.length < 10) return;

      const dateMatch = text.match(/(?:(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
      if (!dateMatch) return;

      const month = parseMonth(dateMatch[2]);
      if (month === -1) return;

      const day = parseInt(dateMatch[3]);
      const year = parseInt(dateMatch[4]);
      const meetingDate = new Date(year, month, day);

      const sixMonthsLater = new Date();
      sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
      if (meetingDate < now || meetingDate > sixMonthsLater) return;

      let meetingName = "";
      const nameMatch = text.match(/^([A-Z][A-Za-z,\s&]+?)(?:\s+[-–]|\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))/i);
      if (nameMatch) {
        meetingName = nameMatch[1].trim();
      }

      if (!meetingName) {
        const patterns = [
          /(Full Board|General Board|Board Meeting|Monthly Meeting)/i,
          /(Executive Committee)/i,
          /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+Committee)/i,
          /(Land Use|Transportation|Parks|Public Safety|Housing|Health|Zoning|Environment)/i
        ];
        for (const pattern of patterns) {
          const match = text.match(pattern);
          if (match) {
            meetingName = match[1];
            break;
          }
        }
      }

      if (!meetingName || meetingName.length < 3) return;
      if (!isValidMeetingTitle(meetingName)) return;

      meetingName = `CB${board.id}: ${meetingName}`;

      const dateStr = formatDate(year, month, day);
      const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
      const time = timeMatch ? parseTime(timeMatch[1]) : "19:00";

      const key = `${dateStr}|${meetingName}`;
      if (seen.has(key)) return;
      seen.add(key);

      meetings.push(createMeeting(board.id, meetingName, dateStr, time, `Staten Island CB${board.id} Office`, board.url, "staten-island"));
    });
  } catch (err) {
    console.error(`Error scraping ${board.name}:`, err.message);
  }

  return meetings.filter(Boolean);
}

/**
 * Generate recurring meetings for Staten Island boards
 */
function generateStatenIslandRecurringMeetings(boardId, committees, location, url) {
  const meetings = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  for (let monthOffset = 0; monthOffset <= 6; monthOffset++) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();

    if (month === 6 || month === 7) continue;

    for (const committee of committees) {
      const meetingDate = getNthWeekday(year, month, committee.weekday, committee.nth);

      if (meetingDate >= now && meetingDate <= sixMonthsLater) {
        const dateStr = formatDate(year, month, meetingDate.getDate());
        const meetingName = `CB${boardId}: ${committee.name}`;
        meetings.push(createMeeting(boardId, meetingName, dateStr, committee.time, location, url, "staten-island"));
      }
    }
  }

  return meetings.filter(Boolean);
}

/**
 * Scrape all Staten Island community boards
 */
async function scrapeStatenIslandCBs() {
  const allMeetings = [];

  // Staten Island board meeting schedules
  const siBoardSchedules = {
    1: { weekday: 2, nth: 2, time: "18:30" },  // 2nd Tuesday at 6:30pm
    2: { weekday: 2, nth: 3, time: "19:00" },  // 3rd Tuesday at 7pm
    3: { weekday: 2, nth: 4, time: "19:30" }   // 4th Tuesday at 7:30pm
  };

  for (const board of STATEN_ISLAND_BOARDS) {
    console.log(`Scraping ${board.name}...`);

    let meetings = [];
    try {
      // "pattern" boards have no calendar page; the recurring-meeting fallback below fills in
      if (board.type !== "pattern") meetings = await scrapeStatenIslandNYCGov(board);

      if (meetings.length < 2) {
        console.log(`  Low results (${meetings.length}), generating recurring meetings...`);
        const schedule = siBoardSchedules[board.id];
        const fallbackMeetings = generateStatenIslandRecurringMeetings(
          board.id,
          [
            { name: "Full Board Meeting", weekday: schedule.weekday, nth: schedule.nth, time: schedule.time },
            { name: "Executive Committee", weekday: 2, nth: 1, time: "19:00" }
          ],
          `Staten Island CB${board.id} Office`,
          board.url
        );
        meetings.push(...markEstimated(fallbackMeetings));
      }

      console.log(`  Found ${meetings.length} meetings`);
      allMeetings.push(...meetings);
    } catch (err) {
      console.error(`  Error: ${err.message}`);
    }
  }

  console.log(`Staten Island CB scraper found ${allMeetings.length} total meetings`);
  return allMeetings;
}

module.exports = {
  scrapeManhattanCBs,
  scrapeBrooklynCBs,
  scrapeQueensCBs,
  scrapeBronxCBs,
  scrapeStatenIslandCBs,
  MANHATTAN_BOARDS,
  BROOKLYN_BOARDS,
  QUEENS_BOARDS,
  BRONX_BOARDS,
  STATEN_ISLAND_BOARDS
};
