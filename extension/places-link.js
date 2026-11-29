"use strict";

/**
 * Cartewei Places connector, v0 (YTT-472).
 *
 * On a YouTube video page, the side panel can open Cartewei Places' share
 * target (`GET /share?url=...`) in a new tab. Places signs the user in and
 * saves the video. The extension holds no Cartewei credentials and makes no
 * network call itself: it only builds a URL and opens a tab.
 *
 * Off by default. The owner turns it on in Settings.
 */

const PLACES_DEFAULT_BASE_URL = "https://cartewei-places.vercel.app";
const PLACES_ENABLED_KEY = "carteweiPlacesEnabled";
const PLACES_BASE_URL_KEY = "carteweiPlacesBaseUrl";

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "m.youtube.com"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MAX_TITLE = 300;

/**
 * The canonical URL of the YouTube video on this page, or null when the page
 * is not a single video. Matches the forms Places accepts: watch, shorts,
 * youtu.be and m.youtube.com. Drops every other query param (playlist, si, t, and
 * anything secret) so only the video identity leaves the extension.
 * @param {string} pageUrl
 * @returns {string | null}
 */
function toYouTubeVideoUrl(pageUrl) {
  if (typeof pageUrl !== "string" || pageUrl.length > 4096) return null;
  let u;
  try {
    u = new URL(pageUrl.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");

  let id = null;
  let shorts = false;
  if (host === "youtu.be") {
    id = u.pathname.split("/")[1] || null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (u.pathname === "/watch") {
      id = u.searchParams.get("v");
    } else if (u.pathname.startsWith("/shorts/")) {
      id = u.pathname.split("/")[2] || null;
      shorts = true;
    }
  }
  if (!id || !YOUTUBE_ID_RE.test(id)) return null;
  return shorts
    ? `https://www.youtube.com/shorts/${id}`
    : `https://www.youtube.com/watch?v=${id}`;
}

/**
 * The Places origin to open. Accepts https on any host, or plain http only on
 * loopback (a local Places dev server). Anything else falls back to the
 * production URL.
 * @param {unknown} value
 * @returns {string}
 */
function normalizePlacesBaseUrl(value) {
  if (typeof value !== "string" || !value.trim()) return PLACES_DEFAULT_BASE_URL;
  let u;
  try {
    u = new URL(value.trim());
  } catch {
    return PLACES_DEFAULT_BASE_URL;
  }
  if (u.username || u.password) return PLACES_DEFAULT_BASE_URL;
  const loopback = LOOPBACK_HOSTS.has(u.hostname.toLowerCase());
  if (u.protocol === "https:" || (u.protocol === "http:" && loopback)) {
    return u.origin;
  }
  return PLACES_DEFAULT_BASE_URL;
}

/**
 * The video title from a YouTube tab title: drops the "(3) " notification
 * count and the " - YouTube" suffix.
 * @param {unknown} tabTitle
 * @returns {string}
 */
function cleanVideoTitle(tabTitle) {
  if (typeof tabTitle !== "string") return "";
  return tabTitle
    .trim()
    .replace(/^\(\d+\)\s+/, "")
    .replace(/\s+-\s+YouTube$/, "")
    .trim()
    .slice(0, MAX_TITLE);
}

/**
 * The Places share URL for this page, or null when the page is not a video.
 * @param {string} pageUrl
 * @param {{ baseUrl?: string, title?: string }} [options]
 * @returns {string | null}
 */
function buildPlacesShareUrl(pageUrl, options = {}) {
  const videoUrl = toYouTubeVideoUrl(pageUrl);
  if (!videoUrl) return null;
  const base = normalizePlacesBaseUrl(options.baseUrl);
  const fields = { url: videoUrl };
  const title = cleanVideoTitle(options.title);
  if (title) fields.title = title;
  return `${base}/share?${new URLSearchParams(fields).toString()}`;
}

/**
 * Whether the side panel shows "Send to Cartewei Places".
 * @param {{ enabled?: unknown, pageUrl?: string, settingsOpen?: boolean }} state
 * @returns {boolean}
 */
function shouldShowPlacesButton(state = {}) {
  if (state.enabled !== true) return false;
  if (state.settingsOpen) return false;
  return toYouTubeVideoUrl(state.pageUrl) !== null;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PLACES_DEFAULT_BASE_URL,
    PLACES_ENABLED_KEY,
    PLACES_BASE_URL_KEY,
    toYouTubeVideoUrl,
    normalizePlacesBaseUrl,
    cleanVideoTitle,
    buildPlacesShareUrl,
    shouldShowPlacesButton,
  };
}
