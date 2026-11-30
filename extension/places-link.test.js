const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  PLACES_DEFAULT_BASE_URL,
  toYouTubeVideoUrl,
  normalizePlacesBaseUrl,
  cleanVideoTitle,
  buildPlacesShareUrl,
  shouldShowPlacesButton,
} = require("./places-link.js");

const ID = "qXk-tMM7T_U";

test("watch, shorts, youtu.be and m.youtube.com map to a canonical video URL", () => {
  assert.equal(
    toYouTubeVideoUrl(`https://www.youtube.com/watch?v=${ID}&t=42s&list=PL123&si=abc`),
    `https://www.youtube.com/watch?v=${ID}`
  );
  assert.equal(
    toYouTubeVideoUrl(`https://www.youtube.com/shorts/${ID}?feature=share`),
    `https://www.youtube.com/shorts/${ID}`
  );
  assert.equal(
    toYouTubeVideoUrl(`https://youtu.be/${ID}?si=xyz`),
    `https://www.youtube.com/watch?v=${ID}`
  );
  assert.equal(
    toYouTubeVideoUrl(`https://m.youtube.com/watch?v=${ID}`),
    `https://www.youtube.com/watch?v=${ID}`
  );
});

test("non-video pages are not videos", () => {
  for (const url of [
    "https://www.youtube.com/",
    "https://www.youtube.com/results?search_query=pizza",
    "https://www.youtube.com/@somechannel",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com.evil.example/watch?v=" + ID,
    "https://open.spotify.com/episode/abcdefghijklmnopqrstuv",
    "javascript:alert(1)",
    "not a url",
    "",
    null,
    undefined,
  ]) {
    assert.equal(toYouTubeVideoUrl(url), null, String(url));
  }
});

test("share URL uses Places' GET /share target with the url param", () => {
  const share = new URL(buildPlacesShareUrl(`https://www.youtube.com/shorts/${ID}?t=3`));
  assert.equal(share.origin, PLACES_DEFAULT_BASE_URL);
  assert.equal(share.origin, "https://cartewei-places.vercel.app");
  assert.equal(share.pathname, "/share");
  assert.equal(share.searchParams.get("url"), `https://www.youtube.com/shorts/${ID}`);
  assert.equal(share.searchParams.has("title"), false);
  assert.equal(share.searchParams.has("text"), false);
});

test("share URL carries the cleaned video title", () => {
  const share = new URL(
    buildPlacesShareUrl(`https://www.youtube.com/watch?v=${ID}`, {
      title: "(3) Sanyuu West & friends - YouTube",
    })
  );
  assert.equal(share.searchParams.get("title"), "Sanyuu West & friends");
  assert.equal(share.searchParams.get("url"), `https://www.youtube.com/watch?v=${ID}`);
});

test("share URL is null off a video page", () => {
  assert.equal(buildPlacesShareUrl("https://www.youtube.com/feed/subscriptions"), null);
  assert.equal(buildPlacesShareUrl(undefined), null);
});

test("base URL is configurable for a local Places dev server", () => {
  const share = new URL(
    buildPlacesShareUrl(`https://youtu.be/${ID}`, { baseUrl: "http://localhost:5173/" })
  );
  assert.equal(share.origin, "http://localhost:5173");
  assert.equal(share.pathname, "/share");
  assert.equal(normalizePlacesBaseUrl("http://127.0.0.1:4173/inbox"), "http://127.0.0.1:4173");
  assert.equal(
    normalizePlacesBaseUrl("https://preview-abc.vercel.app"),
    "https://preview-abc.vercel.app"
  );
});

test("unsafe or empty base URLs fall back to production", () => {
  for (const value of [
    "",
    "   ",
    null,
    undefined,
    42,
    "http://example.com",
    "javascript:alert(1)",
    "ftp://localhost",
    "https://user:pass@example.com",
    "nonsense",
  ]) {
    assert.equal(normalizePlacesBaseUrl(value), PLACES_DEFAULT_BASE_URL, String(value));
  }
});

test("title cleanup handles missing and plain titles", () => {
  assert.equal(cleanVideoTitle(undefined), "");
  assert.equal(cleanVideoTitle("Plain title"), "Plain title");
  assert.equal(cleanVideoTitle("x".repeat(400)).length, 300);
});

test("button shows only when the connector is on and the page is a video", () => {
  const watch = `https://www.youtube.com/watch?v=${ID}`;
  assert.equal(shouldShowPlacesButton({ enabled: true, pageUrl: watch }), true);
  assert.equal(shouldShowPlacesButton({ enabled: false, pageUrl: watch }), false);
  assert.equal(shouldShowPlacesButton({ pageUrl: watch }), false, "default is off");
  assert.equal(shouldShowPlacesButton({ enabled: "true", pageUrl: watch }), false);
  assert.equal(shouldShowPlacesButton({ enabled: true, pageUrl: watch, settingsOpen: true }), false);
  assert.equal(
    shouldShowPlacesButton({ enabled: true, pageUrl: "https://www.youtube.com/" }),
    false
  );
  assert.equal(shouldShowPlacesButton(), false);
});

test("panel wiring: button hidden by default, toggle off by default, script loaded", () => {
  const html = fs.readFileSync(path.join(__dirname, "popup.html"), "utf8");
  assert.match(html, /<div id="placesAction" class="places-action" hidden>/);
  assert.match(html, /Send to Cartewei Places/);
  assert.match(html, /aria-checked="false"[^>]*id="placesToggle"/);
  assert.ok(
    html.indexOf('src="places-link.js"') < html.indexOf('src="popup.js"'),
    "places-link.js must load before popup.js"
  );
  const build = fs.readFileSync(path.join(__dirname, "build.js"), "utf8");
  assert.match(build, /"places-link\.js"/);
});

test("Places connector holds no credentials and adds no permissions", () => {
  const src = fs.readFileSync(path.join(__dirname, "places-link.js"), "utf8");
  assert.doesNotMatch(src, /fetch\(|Authorization|Bearer|token|apiKey|chrome\.storage/i);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, "manifests", "local.json"), "utf8")
  );
  const hosts = manifest.host_permissions || [];
  assert.equal(hosts.some((h) => h.includes("cartewei")), false);
  const popup = fs.readFileSync(path.join(__dirname, "popup.js"), "utf8");
  assert.doesNotMatch(popup, /creator-video/);
});
