// Ben Day Board — a Scriptable widget fed by Ben (Evan's Muse agent).
//
// Ben refreshes a small JSON file every few hours with the next calendar
// event, the rest of today's events, and Prosper weather. This script just
// fetches that JSON and draws it. The JSON holds display data only — no
// accounts, tokens, or credentials of any kind.
//
// Works in two sizes:
//   • Medium Home Screen widget — full day board
//   • Lock Screen accessory (rectangular) — next event + temp only
//
// If the fetch fails, the last good data is shown from a local cache and
// the header is marked "· cached" so stale data never poses as fresh.

// The one URL this script reads. Unguessable path, read-only, public.
const DATA_URL = "https://haleyea4.github.io/ben-widget-stmhxnynflihynw6/data.json";

// Local cache of the last successfully fetched JSON (in Scriptable's
// documents folder, via FileManager).
const CACHE_NAME = "ben-day-board-cache.json";

// ---------- Colors (dark / light aware) ----------

const INK = Color.dynamic(new Color("#14181d"), new Color("#f2f4f6")); // main text
const FAINT = Color.dynamic(new Color("#6b7280"), new Color("#9aa1a9")); // secondary text
const ACCENT = Color.dynamic(new Color("#0b5cad"), new Color("#5eb1ef")); // leave-by line

// ---------- Data ----------

// Fetch fresh JSON; on any failure fall back to the cache.
// Returns { data, cached } — data is null only if both fetch and cache fail.
async function loadData() {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_NAME);

  try {
    const req = new Request(DATA_URL);
    req.timeoutInterval = 10;
    const data = await req.loadJSON();
    // Keep a copy for the next time the network lets us down.
    try {
      fm.writeString(cachePath, JSON.stringify(data));
    } catch (e) {
      /* cache write failing is not fatal */
    }
    return { data: data, cached: false };
  } catch (e) {
    if (fm.fileExists(cachePath)) {
      try {
        const data = JSON.parse(fm.readString(cachePath));
        return { data: data, cached: true };
      } catch (e2) {
        /* cache unreadable — fall through to null */
      }
    }
    return { data: null, cached: false };
  }
}

// Map a plain-English condition ("Rain", "Clear", …) to an SF Symbol name.
function weatherSymbol(cond) {
  const c = (cond || "").toLowerCase();
  if (c.indexOf("thunder") >= 0) return "cloud.bolt.rain.fill";
  if (c.indexOf("snow") >= 0) return "cloud.snow.fill";
  if (c.indexOf("rain") >= 0 || c.indexOf("shower") >= 0) return "cloud.rain.fill";
  if (c.indexOf("drizzle") >= 0) return "cloud.drizzle.fill";
  if (c.indexOf("fog") >= 0) return "cloud.fog.fill";
  if (c.indexOf("partly") >= 0 || c.indexOf("mostly") >= 0) return "cloud.sun.fill";
  if (c.indexOf("clear") >= 0 || c.indexOf("sunny") >= 0) return "sun.max.fill";
  return "cloud.fill";
}

function addText(stack, text, font, color, lineLimit) {
  const t = stack.addText(text);
  t.font = font;
  t.textColor = color;
  if (lineLimit) t.lineLimit = lineLimit;
  return t;
}

// ---------- Medium widget (Home Screen) ----------

function buildMedium(data, cached) {
  const w = new ListWidget();
  w.setPadding(14, 16, 14, 16);

  // Header: "Ben · Friday, Dec 11" left, "as of 2:47 PM" right.
  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();
  addText(header, "Ben · " + data.dayLabel, Font.semiboldSystemFont(13), INK, 1);
  header.addSpacer();
  const asOf = "as of " + data.updatedLabel + (cached ? " · cached" : "");
  addText(header, asOf, Font.systemFont(11), FAINT, 1);

  w.addSpacer(12);

  // NEXT event — the big block.
  if (data.nextEvent) {
    addText(w, "NEXT", Font.semiboldSystemFont(10), FAINT, 1);
    w.addSpacer(2);
    addText(w, data.nextEvent.title, Font.boldSystemFont(21), INK, 2);
    w.addSpacer(3);
    let meta = data.nextEvent.time;
    if (data.nextEvent.day) meta = data.nextEvent.day + " · " + meta;
    if (data.nextEvent.location) meta += " · " + data.nextEvent.location;
    addText(w, meta, Font.systemFont(14), FAINT, 1);
    if (data.nextEvent.leaveBy) {
      w.addSpacer(3);
      addText(w, "Leave by " + data.nextEvent.leaveBy, Font.semiboldSystemFont(14), ACCENT, 1);
    }
  } else {
    addText(w, "All clear", Font.boldSystemFont(21), INK, 1);
    w.addSpacer(3);
    addText(w, "Nothing left on the calendar today.", Font.systemFont(14), FAINT, 1);
  }

  // Up to 2 more of today's events.
  if (data.moreEvents && data.moreEvents.length > 0) {
    w.addSpacer(10);
    for (const ev of data.moreEvents) {
      addText(w, ev.time + "   " + ev.title, Font.systemFont(13), INK, 1);
      w.addSpacer(3);
    }
  }

  // Weather pinned to the bottom row.
  if (data.weather) {
    w.addSpacer();
    const row = w.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    const sym = SFSymbol.named(weatherSymbol(data.weather.cond));
    if (sym) {
      const img = row.addImage(sym.image);
      img.imageSize = new Size(15, 15);
      img.tintColor = FAINT;
      row.addSpacer(5);
    }
    const line =
      "Prosper  " +
      data.weather.now +
      "° " +
      data.weather.cond +
      "  ·  H " +
      data.weather.high +
      "° / L " +
      data.weather.low +
      "°";
    addText(row, line, Font.systemFont(12), FAINT, 1);
  }

  return w;
}

// ---------- Lock Screen widget (accessory rectangular) ----------

function buildLockScreen(data, cached) {
  const w = new ListWidget();
  w.setPadding(4, 6, 4, 6);

  if (data.nextEvent) {
    addText(w, data.nextEvent.title, Font.semiboldSystemFont(13), INK, 2);
    w.addSpacer(2);
    let line = data.nextEvent.time;
    if (data.nextEvent.day) line = data.nextEvent.day + " " + line;
    if (data.nextEvent.leaveBy) line += " · leave " + data.nextEvent.leaveBy;
    if (data.weather) line += " · " + data.weather.now + "°";
    if (cached) line += " · cached";
    addText(w, line, Font.systemFont(12), FAINT, 1);
  } else {
    addText(w, "All clear", Font.semiboldSystemFont(13), INK, 1);
    w.addSpacer(2);
    let line = "Nothing else today";
    if (data.weather) line += " · " + data.weather.now + "°";
    addText(w, line, Font.systemFont(12), FAINT, 1);
  }

  return w;
}

// ---------- Error widget (no data, no cache) ----------

function buildError() {
  const w = new ListWidget();
  w.setPadding(14, 16, 14, 16);
  addText(w, "Ben Day Board", Font.semiboldSystemFont(13), INK, 1);
  w.addSpacer(8);
  addText(w, "Couldn't load the day board.", Font.systemFont(14), FAINT, 2);
  addText(w, "It will retry on the next refresh.", Font.systemFont(12), FAINT, 2);
  return w;
}

// ---------- Main ----------

const result = await loadData();
let widget;

if (!result.data) {
  widget = buildError();
} else if (config.widgetFamily === "accessoryRectangular") {
  widget = buildLockScreen(result.data, result.cached);
} else {
  widget = buildMedium(result.data, result.cached);
}

// Ask iOS for another look in ~30 minutes (it decides the real schedule).
widget.refreshAfterDate = new Date(Date.now() + 1000 * 60 * 30);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  // Running inside the Scriptable app (the ▶ button) — preview the board.
  await widget.presentMedium();
}
Script.complete();
