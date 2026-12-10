/*!
id: webviewer-youtube-enhancer
name: Web Viewer YouTube Enhancer
icon: play-circle
description: Enhancer for YouTube inside Obsidian Web Viewer with speed/volume wheel controls, 600% volume booster, A-B & full loop, cinema mode, auto-quality, codec preferences, mini-player/PiP, video filters, screenshot capture, distraction hiding, and timestamped Obsidian note linking.
version: 1.0.1
readme: https://github.com/amarjt/sync-engine-modules
minPluginVersion: 3.3.0
*/

// Retrieve Obsidian & Sync Engine bridges
const obsidianApi =
  (typeof window !== "undefined" &&
    (window.syncEngineApiBridge ||
      (typeof require === "function" ? require("obsidian") : null) ||
      window.obsidian)) ||
  {};
const { Modal, Notice, Setting, PluginSettingTab, MarkdownView, setIcon, setTooltip } = obsidianApi;
const BaseModal = Modal || class {};
const BasePluginSettingTab = PluginSettingTab || class {};

const MODULE_ID = "webviewer-youtube-enhancer";
const DEFAULT_MODULE_NAME = "Web Viewer YouTube Enhancer";
const MODULE_VERSION = "1.0.1";

const DEFAULT_FILTERS = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  hueRotate: 0,
  grayscale: 0,
  sepia: 0,
  invert: 0,
  blur: 0,
  flipH: false
};

const FILTER_PRESETS = {
  normal: { ...DEFAULT_FILTERS },
  vivid: { ...DEFAULT_FILTERS, contrast: 112, saturate: 128, brightness: 104 },
  night: { ...DEFAULT_FILTERS, brightness: 88, contrast: 96, sepia: 24, saturate: 92 },
  crisp: { ...DEFAULT_FILTERS, contrast: 118, brightness: 102, saturate: 108 },
  grayscale: { ...DEFAULT_FILTERS, grayscale: 100, contrast: 110 }
};

const QUALITY_LABELS = {
  auto: "Auto (YouTube Default)",
  highres: "8K / Highest Available",
  hd2160: "2160p (4K)",
  hd1440: "1440p (2K)",
  hd1080: "1080p (Full HD)",
  hd720: "720p (HD)",
  large: "480p",
  medium: "360p",
  small: "240p"
};

const DEFAULT_SETTINGS = {
  enabled: true,
  showHeaderBadge: true,
  showPlayerBar: true,
  barCompact: false,

  // Playback & Audio
  defaultSpeed: 1.0,
  rememberSpeedPerSession: true,
  speedStep: 0.25,
  defaultBoostPercent: 100,
  maxBoostPercent: 600,
  audioNormalizer: false,
  preferredQuality: "hd1080",
  blockAv1: false,
  blockVp9: false,
  disableAutoplay: true,

  // Wheel & Shortcuts
  wheelVolume: true,
  wheelVolumeStep: 5,
  wheelAllowBoost: true,
  wheelSpeed: true,
  keyboardShortcuts: true,

  // Visuals & Distractions
  cinemaOpacity: 0.85,
  scrollMiniPlayer: false,
  redirectShortsToWatch: false,
  hideShorts: false,
  hideComments: false,
  hideRelated: false,
  hideEndScreens: false,
  hideMerchAndInfo: true,
  hideLiveChat: false,
  autoSkipAds: true,

  // Filters
  filters: { ...DEFAULT_FILTERS },

  // Obsidian Integration
  timestampTemplate: "- [{{time}}]({{url}}) — **{{title}}**",
  screenshotAction: "clipboard-and-save",
  screenshotFolder: "Attachments/YouTube Screenshots",
  insertScreenshotLink: false,

  // Backup & Config Sync
  syncConfigPath: "Sync Engine Config/webviewer-youtube-enhancer.json",
  autoSyncConfigFile: false,
  autoLoadConfigOnStartup: false
};

function setYouTubeIconSvg(containerEl) {
  if (!containerEl || typeof document === "undefined") return;
  const existingSvgs = containerEl.querySelectorAll?.("svg");
  if (existingSvgs) {
    for (const s of existingSvgs) s.remove();
  }
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("class", "svg-icon wv-yt-svg");

  const frame = document.createElementNS(ns, "rect");
  frame.setAttribute("x", "2");
  frame.setAttribute("y", "4");
  frame.setAttribute("width", "20");
  frame.setAttribute("height", "16");
  frame.setAttribute("rx", "5");
  svg.appendChild(frame);

  const play = document.createElementNS(ns, "polygon");
  play.setAttribute("points", "10 8.5 16 12 10 15.5 10 8.5");
  play.setAttribute("fill", "currentColor");
  svg.appendChild(play);

  containerEl.prepend ? containerEl.prepend(svg) : containerEl.appendChild(svg);
}

function applyTooltip(el, text) {
  if (!el) return;
  if (typeof setTooltip === "function") {
    setTooltip(el, text);
  } else {
    el.setAttribute("aria-label", text);
  }
}

function showNotice(message, timeout) {
  if (typeof Notice === "function") {
    new Notice(message, timeout);
  }
}

function getElectronClipboard() {
  try {
    if (typeof window !== "undefined" && typeof window.require === "function") {
      return window.require("electron")?.clipboard || null;
    }
    if (typeof require === "function") {
      return require("electron")?.clipboard || null;
    }
  } catch (_) {}
  return null;
}

function getElectronNativeImage() {
  try {
    if (typeof window !== "undefined" && typeof window.require === "function") {
      return window.require("electron")?.nativeImage || null;
    }
    if (typeof require === "function") {
      return require("electron")?.nativeImage || null;
    }
  } catch (_) {}
  return null;
}

function extractHostname(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch (_) {
    return "";
  }
}

function isYouTubeUrl(rawUrl) {
  const host = extractHostname(rawUrl);
  if (!host) return false;
  return (
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtu.be" ||
    host === "youtube-nocookie.com"
  );
}

function formatSeconds(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function sanitizeFilename(name) {
  return String(name || "youtube-frame")
    .replace(/[\\/:*?"<>|#^\[\]]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "youtube-frame";
}

function cloneDefaultSettings() {
  return {
    ...DEFAULT_SETTINGS,
    filters: { ...DEFAULT_FILTERS }
  };
}

function mergeSettings(raw) {
  const base = cloneDefaultSettings();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const merged = { ...base, ...raw };
  merged.filters = { ...DEFAULT_FILTERS, ...(raw.filters && typeof raw.filters === "object" ? raw.filters : {}) };
  merged.defaultSpeed = Math.min(16, Math.max(0.1, Number(merged.defaultSpeed) || 1.0));
  merged.speedStep = Math.min(2, Math.max(0.05, Number(merged.speedStep) || 0.25));
  merged.maxBoostPercent = Math.min(600, Math.max(100, Number(merged.maxBoostPercent) || 600));
  merged.cinemaOpacity = Math.min(0.98, Math.max(0.2, Number(merged.cinemaOpacity) || 0.85));
  return merged;
}

function normalizeImportedSettings(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Config JSON must be a JSON object.");
  }
  const source =
    parsed.settings && typeof parsed.settings === "object" && !Array.isArray(parsed.settings)
      ? parsed.settings
      : parsed;

  const mapped = { ...source };
  // Map common Enhancer for YouTube browser extension backup keys when native keys are absent
  if (mapped.defaultSpeed === undefined && typeof source.speed === "number") mapped.defaultSpeed = source.speed;
  if (mapped.speedStep === undefined && typeof source.speedvariation === "number") {
    mapped.speedStep = source.speedvariation;
  }
  if (mapped.preferredQuality === undefined && typeof source.quality === "string" && QUALITY_LABELS[source.quality]) {
    mapped.preferredQuality = source.quality;
  }
  if (mapped.hideShorts === undefined && typeof source.hideshorts === "boolean") mapped.hideShorts = source.hideshorts;
  if (mapped.hideComments === undefined && typeof source.hidecomments === "boolean") {
    mapped.hideComments = source.hidecomments;
  }
  if (mapped.hideRelated === undefined && typeof source.hiderelated === "boolean") {
    mapped.hideRelated = source.hiderelated;
  }
  if (mapped.disableAutoplay === undefined && typeof source.disableautoplay === "boolean") {
    mapped.disableAutoplay = source.disableautoplay;
  }
  if (mapped.cinemaOpacity === undefined && typeof source.backdropopacity === "number") {
    mapped.cinemaOpacity = source.backdropopacity > 1 ? source.backdropopacity / 100 : source.backdropopacity;
  }
  return mergeSettings(mapped);
}

function buildDistractionCss(settings) {
  const chunks = [];
  if (settings.hideShorts) {
    chunks.push(`
      ytd-rich-section-renderer:has(a[href*="/shorts/"]),
      ytd-reel-shelf-renderer,
      ytd-guide-entry-renderer:has(a[title="Shorts"]),
      ytd-mini-guide-entry-renderer:has(a[title="Shorts"]),
      ytd-video-renderer:has(a[href*="/shorts/"]),
      ytd-grid-video-renderer:has(a[href*="/shorts/"]) {
        display: none !important;
      }
    `);
  }
  if (settings.hideComments) {
    chunks.push(`#comments, ytd-comments { display: none !important; }`);
  }
  if (settings.hideRelated) {
    chunks.push(`#related, ytd-watch-next-secondary-results-renderer { display: none !important; }`);
  }
  if (settings.hideEndScreens) {
    chunks.push(`
      .ytp-endscreen-content,
      .ytp-ce-element,
      .ytp-cards-teaser,
      .ytp-cards-button {
        display: none !important;
      }
    `);
  }
  if (settings.hideMerchAndInfo) {
    chunks.push(`
      ytd-merch-shelf-renderer,
      #clarify-box,
      ytd-info-panel-container-renderer,
      ytd-donation-shelf-renderer {
        display: none !important;
      }
    `);
  }
  if (settings.hideLiveChat) {
    chunks.push(`#chat, ytd-live-chat-frame { display: none !important; }`);
  }
  return chunks.join("\n");
}

// Guest CSS injected via Electron webview.insertCSS (no <style> tags or inline styles)
const GUEST_STATIC_CSS = `
#__obs-yt-enhancer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  margin: 8px 0 6px 0;
  border-radius: 10px;
  background: rgba(24, 24, 28, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #f4f4f5;
  font-family: "Roboto", "YouTube Sans", system-ui, -apple-system, sans-serif;
  font-size: 12px;
  line-height: 1;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.22);
  position: relative;
  z-index: 20;
  user-select: none;
}
html:not([dark]) #__obs-yt-enhancer-bar {
  background: rgba(248, 248, 250, 0.96);
  border-color: rgba(0, 0, 0, 0.12);
  color: #18181b;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}
#__obs-yt-enhancer-bar.is-compact {
  padding: 4px 8px;
  gap: 4px;
}
#__obs-yt-enhancer-bar.is-hidden {
  display: none !important;
}
.obs-yt-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.obs-yt-sep {
  width: 1px;
  height: 18px;
  background: rgba(255, 255, 255, 0.14);
  margin: 0 3px;
}
html:not([dark]) .obs-yt-sep {
  background: rgba(0, 0, 0, 0.14);
}
.obs-yt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  min-width: 26px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  position: relative;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.obs-yt-btn:hover {
  background: rgba(255, 255, 255, 0.12);
}
html:not([dark]) .obs-yt-btn:hover {
  background: rgba(0, 0, 0, 0.08);
}
.obs-yt-btn.is-active {
  background: rgba(239, 68, 68, 0.22);
  border-color: rgba(239, 68, 68, 0.65);
  color: #fca5a5;
}
html:not([dark]) .obs-yt-btn.is-active {
  background: rgba(220, 38, 38, 0.14);
  border-color: rgba(220, 38, 38, 0.55);
  color: #b91c1c;
}
.obs-yt-btn.is-accent {
  background: rgba(139, 92, 246, 0.22);
  border-color: rgba(139, 92, 246, 0.6);
  color: #ddd6fe;
}
html:not([dark]) .obs-yt-btn.is-accent {
  background: rgba(124, 58, 237, 0.12);
  border-color: rgba(124, 58, 237, 0.5);
  color: #6d28d9;
}
.obs-yt-btn svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  pointer-events: none;
}
.obs-yt-btn[data-obs-tip]:hover::after {
  content: attr(data-obs-tip);
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 8px;
  border-radius: 5px;
  background: #09090b;
  color: #fafafa;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
  z-index: 99999;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
}
.obs-yt-spacer {
  flex: 1 1 auto;
}
.obs-yt-ab-tag {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.9;
  padding: 0 4px;
}

/* On-Player HUD Notification */
#__obs-yt-hud {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%) translateY(-6px);
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(15, 15, 18, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-family: "Roboto", system-ui, sans-serif;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.2px;
  pointer-events: none;
  opacity: 0;
  z-index: 9999;
  transition: opacity 150ms ease, transform 150ms ease;
}
#__obs-yt-hud.is-visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

/* Cinema Mode Backdrop */
#__obs-yt-cinema-backdrop {
  display: none;
  position: fixed;
  inset: 0;
  background: #000000;
  z-index: 2050;
  cursor: pointer;
}
html.obs-yt-cinema-active #__obs-yt-cinema-backdrop {
  display: block;
}
html.obs-yt-cinema-active #player,
html.obs-yt-cinema-active #player-full-bleed-container,
html.obs-yt-cinema-active #__obs-yt-enhancer-bar {
  position: relative !important;
  z-index: 2060 !important;
}
html.obs-yt-cinema-active #masthead-container {
  z-index: 2000 !important;
}

/* Scroll / Floating Mini Player */
html.obs-yt-mini-floating #movie_player {
  position: fixed !important;
  right: 20px !important;
  bottom: 20px !important;
  width: 400px !important;
  height: 225px !important;
  z-index: 2147483000 !important;
  border-radius: 10px !important;
  overflow: hidden !important;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.6) !important;
  border: 1px solid rgba(255, 255, 255, 0.18) !important;
}
html.obs-yt-mini-floating #movie_player video.html5-main-video {
  width: 100% !important;
  height: 100% !important;
  left: 0 !important;
  top: 0 !important;
}
`;

// Obsidian-side stylesheet registered cleanly via ctx.registerCss
const MODULE_CSS = `
.wv-yt-action {
  position: relative;
}
.wv-yt-action .wv-yt-svg {
  width: var(--icon-size, 18px);
  height: var(--icon-size, 18px);
  display: block;
}
.wv-yt-action.is-active {
  color: var(--color-red);
}
.wv-yt-badge {
  position: absolute;
  top: -3px;
  right: -5px;
  min-width: 16px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background-color: var(--color-red);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
  pointer-events: none;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}
.wv-yt-badge.is-hidden {
  display: none !important;
}
.wv-yt-modal {
  padding: 4px 2px;
}
.wv-yt-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  margin-bottom: 12px;
  max-width: 100%;
  box-sizing: border-box;
}
.wv-yt-header-left {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  flex: 1 1 auto;
  min-width: 0;
}
.wv-yt-header-text {
  flex: 1 1 auto;
  min-width: 0;
}
.wv-yt-settings-btn {
  flex-shrink: 0;
}
.wv-yt-status-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 8px;
  background: rgba(239, 68, 68, 0.14);
  color: var(--color-red);
}
.wv-yt-status-icon.is-idle {
  background: var(--background-modifier-hover);
  color: var(--text-muted);
}
.wv-yt-title {
  font-size: var(--font-ui-medium);
  font-weight: 600;
  line-height: 1.35;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.wv-yt-subtitle {
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
  margin-top: 2px;
  white-space: normal;
  overflow-wrap: anywhere;
}
.wv-yt-tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--background-modifier-border);
  padding-bottom: 8px;
}
.wv-yt-tab-btn {
  padding: 5px 12px;
  border-radius: 6px;
  font-size: var(--font-ui-small);
  font-weight: 500;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
}
.wv-yt-tab-btn.is-active {
  background: var(--interactive-accent);
  color: var(--text-on-accent);
}
.wv-yt-presets-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.wv-yt-chip-btn {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: var(--font-ui-smaller);
  cursor: pointer;
}
.wv-yt-chip-btn.is-active {
  background: var(--interactive-accent);
  color: var(--text-on-accent);
}
.wv-yt-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}
.wv-yt-stat-card {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  text-align: center;
}
.wv-yt-stat-val {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-normal);
  font-variant-numeric: tabular-nums;
}
.wv-yt-stat-label {
  font-size: var(--font-ui-smallest);
  color: var(--text-muted);
  margin-top: 2px;
}
.wv-yt-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.wv-yt-setting-textarea {
  width: 100%;
  min-height: 70px;
  font-family: var(--font-monospace);
  font-size: var(--font-ui-smaller);
}
.wv-yt-backup-textarea {
  width: 100%;
  min-height: 150px;
  font-family: var(--font-monospace);
  font-size: var(--font-ui-smaller);
}
.wv-yt-hidden-file-input {
  display: none !important;
}
`;

/**
 * Builds the self-contained YouTube Enhancer script executed inside the Web Viewer <webview>.
 * Strictly uses DOM APIs (createElement / createElementNS / textContent) for YouTube Trusted Types CSP,
 * and Constructable Stylesheets (document.adoptedStyleSheets) with zero inline styles.
 */
function buildGuestEnhancerPayload(config) {
  const serializedConfig = JSON.stringify(config);
  return `(() => {
    const cfg = ${serializedConfig};
    const state = window.__obsYtEnhancerState || {
      installed: false,
      config: cfg,
      currentSpeed: cfg.defaultSpeed || 1.0,
      boostPercent: cfg.defaultBoostPercent || 100,
      loopVideo: false,
      loopA: null,
      loopB: null,
      loopAbActive: false,
      cinemaMode: false,
      miniPinned: false,
      miniScrolled: false,
      reversePlaylist: false,
      filters: Object.assign({}, cfg.filters || {}),
      lastVideoId: null,
      qualityAppliedFor: null,
      autoplayHandledFor: null,
      pendingActions: [],
      audioGraphs: new WeakMap(),
      hookedVideos: new WeakSet(),
      codecPatched: false,
      origIsTypeSupported: null,
      origCanPlayType: null,
      styleSheet: null,
      hudTimer: null,
      isFullscreen: false
    };
    state.config = cfg;
    if (!cfg.rememberSpeedPerSession) {
      state.currentSpeed = cfg.defaultSpeed || 1.0;
    }
    if (cfg.filters) {
      state.filters = Object.assign({}, state.filters, cfg.filters);
    }
    window.__obsYtEnhancerState = state;

    const getHost = () => (location.hostname || "").toLowerCase().replace(/^www\\./, "");
    const isYtHost = () => {
      const h = getHost();
      return h === "youtube.com" || h.endsWith(".youtube.com") || h === "youtu.be" || h === "youtube-nocookie.com";
    };
    if (!isYtHost()) return false;

    const getVideo = () => document.querySelector("video.html5-main-video") || document.querySelector("video");
    const getPlayer = () => document.getElementById("movie_player");

    const getVideoId = () => {
      try {
        const u = new URL(location.href);
        if (u.pathname.startsWith("/shorts/")) return u.pathname.split("/")[2] || "";
        return u.searchParams.get("v") || "";
      } catch (_) {
        return "";
      }
    };

    const formatTime = (sec) => {
      const total = Math.max(0, Math.floor(Number(sec) || 0));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      const p = (n) => String(n).padStart(2, "0");
      return h > 0 ? h + ":" + p(m) + ":" + p(s) : m + ":" + p(s);
    };

    const queueAction = (type, payload) => {
      state.pendingActions.push({ type, payload: payload || {}, ts: Date.now() });
      if (state.pendingActions.length > 20) state.pendingActions.shift();
      try { console.debug("__OBS_YT_ENHANCER_WAKE__"); } catch (_) {}
    };

    const showHud = (text) => {
      const player = getPlayer() || document.body;
      if (!player) return;
      let hud = document.getElementById("__obs-yt-hud");
      if (!hud) {
        hud = document.createElement("div");
        hud.id = "__obs-yt-hud";
        player.appendChild(hud);
      } else if (hud.parentElement !== player) {
        player.appendChild(hud);
      }
      hud.textContent = text;
      hud.classList.add("is-visible");
      if (state.hudTimer) clearTimeout(state.hudTimer);
      state.hudTimer = setTimeout(() => {
        hud.classList.remove("is-visible");
      }, 1150);
    };

    // Dynamic CSS via Constructable Stylesheet (zero <style> tags, zero element.style)
    const syncDynamicSheet = () => {
      try {
        if (!state.styleSheet && typeof CSSStyleSheet === "function") {
          state.styleSheet = new CSSStyleSheet();
          document.adoptedStyleSheets = [...(document.adoptedStyleSheets || []), state.styleSheet];
        }
        if (!state.styleSheet) return;
        const f = state.filters || {};
        const filterParts = [];
        if ((f.brightness ?? 100) !== 100) filterParts.push("brightness(" + (f.brightness / 100).toFixed(2) + ")");
        if ((f.contrast ?? 100) !== 100) filterParts.push("contrast(" + (f.contrast / 100).toFixed(2) + ")");
        if ((f.saturate ?? 100) !== 100) filterParts.push("saturate(" + (f.saturate / 100).toFixed(2) + ")");
        if ((f.hueRotate ?? 0) !== 0) filterParts.push("hue-rotate(" + Number(f.hueRotate) + "deg)");
        if ((f.grayscale ?? 0) > 0) filterParts.push("grayscale(" + (f.grayscale / 100).toFixed(2) + ")");
        if ((f.sepia ?? 0) > 0) filterParts.push("sepia(" + (f.sepia / 100).toFixed(2) + ")");
        if ((f.invert ?? 0) > 0) filterParts.push("invert(" + (f.invert / 100).toFixed(2) + ")");
        if ((f.blur ?? 0) > 0) filterParts.push("blur(" + Number(f.blur).toFixed(1) + "px)");

        const rules = [];
        if (filterParts.length > 0 || f.flipH) {
          const filterVal = filterParts.length > 0 ? filterParts.join(" ") : "none";
          const transformVal = f.flipH ? "scaleX(-1)" : "none";
          rules.push(
            "video.html5-main-video { filter: " + filterVal + " !important; transform: " + transformVal + " !important; }"
          );
        }
        const opacity = Math.min(0.98, Math.max(0.2, Number(state.config.cinemaOpacity ?? 0.85)));
        rules.push("html.obs-yt-cinema-active #__obs-yt-cinema-backdrop { opacity: " + opacity.toFixed(2) + " !important; }");
        state.styleSheet.replaceSync(rules.join("\\n"));
      } catch (_) {}
    };

    // Codec preferences (block AV1 / VP9 -> H.264)
    const applyCodecPatch = () => {
      const blockAv1 = !!state.config.blockAv1;
      const blockVp9 = !!state.config.blockVp9;
      if (!state.codecPatched && (blockAv1 || blockVp9)) {
        state.codecPatched = true;
        if (typeof MediaSource !== "undefined" && typeof MediaSource.isTypeSupported === "function") {
          state.origIsTypeSupported = MediaSource.isTypeSupported.bind(MediaSource);
          MediaSource.isTypeSupported = function (mime) {
            const m = String(mime || "").toLowerCase();
            if (state.config.enabled && state.config.blockAv1 && (m.includes("av01") || m.includes("av1"))) return false;
            if (state.config.enabled && state.config.blockVp9 && (m.includes("vp9") || m.includes("vp09"))) return false;
            return state.origIsTypeSupported(mime);
          };
        }
        if (typeof HTMLMediaElement !== "undefined" && typeof HTMLMediaElement.prototype.canPlayType === "function") {
          state.origCanPlayType = HTMLMediaElement.prototype.canPlayType;
          HTMLMediaElement.prototype.canPlayType = function (mime) {
            const m = String(mime || "").toLowerCase();
            if (state.config.enabled && state.config.blockAv1 && (m.includes("av01") || m.includes("av1"))) return "";
            if (state.config.enabled && state.config.blockVp9 && (m.includes("vp9") || m.includes("vp09"))) return "";
            return state.origCanPlayType.apply(this, arguments);
          };
        }
      }
    };

    // Web Audio Volume Booster (lazy-attached when boost > 100% or normalizer active)
    const applyAudioBoost = (percent) => {
      const maxBoost = Math.max(100, Math.min(600, Number(state.config.maxBoostPercent) || 600));
      const clamped = Math.max(100, Math.min(maxBoost, Math.round(Number(percent) || 100)));
      state.boostPercent = clamped;
      const video = getVideo();
      if (!video) return;

      const needsGraph = clamped > 100 || !!state.config.audioNormalizer;
      let graph = state.audioGraphs.get(video);
      if (!graph && !needsGraph) return;

      try {
        if (!graph) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const source = ctx.createMediaElementSource(video);
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -14;
          compressor.knee.value = 18;
          compressor.ratio.value = 6;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.25;
          const gain = ctx.createGain();
          source.connect(compressor);
          compressor.connect(gain);
          gain.connect(ctx.destination);
          graph = { ctx, source, compressor, gain };
          state.audioGraphs.set(video, graph);
        }
        if (graph.ctx.state === "suspended") {
          void graph.ctx.resume();
        }
        graph.gain.gain.setTargetAtTime(clamped / 100, graph.ctx.currentTime, 0.02);
      } catch (_) {}
      updateToolbarUi();
    };

    const applyPlaybackSpeed = (rate, notify = false) => {
      const clamped = Math.max(0.1, Math.min(16, Math.round(Number(rate) * 100) / 100));
      state.currentSpeed = clamped;
      const video = getVideo();
      if (video && Math.abs(video.playbackRate - clamped) > 0.005) {
        video.playbackRate = clamped;
      }
      if (notify) showHud("Speed: " + clamped.toFixed(2).replace(/\\.00$/, "") + "x");
      updateToolbarUi();
    };

    const applyPreferredQuality = () => {
      const target = state.config.preferredQuality || "auto";
      if (target === "auto") return;
      const vid = getVideoId();
      if (!vid || state.qualityAppliedFor === vid) return;
      const player = getPlayer();
      if (!player || typeof player.getAvailableQualityLevels !== "function") return;
      try {
        const avail = player.getAvailableQualityLevels() || [];
        if (!avail.length) return;
        const order = ["highres", "hd2160", "hd1440", "hd1080", "hd720", "large", "medium", "small", "tiny"];
        const startIdx = Math.max(0, order.indexOf(target));
        let chosen = null;
        for (let i = startIdx; i < order.length; i++) {
          if (avail.includes(order[i])) {
            chosen = order[i];
            break;
          }
        }
        if (!chosen) chosen = avail[0];
        if (chosen && chosen !== "auto") {
          if (typeof player.setPlaybackQualityRange === "function") {
            player.setPlaybackQualityRange(chosen, chosen);
          }
          if (typeof player.setPlaybackQuality === "function") {
            player.setPlaybackQuality(chosen);
          }
          state.qualityAppliedFor = vid;
        }
      } catch (_) {}
    };

    const enforceDisableAutoplay = () => {
      if (!state.config.disableAutoplay) return;
      const vid = getVideoId();
      if (vid && state.autoplayHandledFor === vid) return;
      const btn = document.querySelector(".ytp-autonav-toggle-button");
      if (btn && btn.getAttribute("aria-checked") === "true") {
        btn.click();
        state.autoplayHandledFor = vid || "done";
      }
    };

    const toggleCinemaMode = (forceVal) => {
      const next = typeof forceVal === "boolean" ? forceVal : !state.cinemaMode;
      state.cinemaMode = next;
      let backdrop = document.getElementById("__obs-yt-cinema-backdrop");
      if (!backdrop) {
        backdrop = document.createElement("div");
        backdrop.id = "__obs-yt-cinema-backdrop";
        backdrop.addEventListener("click", () => toggleCinemaMode(false));
        document.body?.appendChild(backdrop);
      }
      document.documentElement.classList.toggle("obs-yt-cinema-active", next);
      syncDynamicSheet();
      showHud(next ? "Cinema Mode: ON" : "Cinema Mode: OFF");
      updateToolbarUi();
    };

    const syncMiniPlayerClass = () => {
      const active = (state.miniPinned || state.miniScrolled) && !state.isFullscreen && location.pathname === "/watch";
      document.documentElement.classList.toggle("obs-yt-mini-floating", active);
    };

    const togglePipOrMini = async (notify = true) => {
      const video = getVideo();
      if (!video) return;
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
          if (notify) showHud("PiP: OFF");
          updateToolbarUi();
          return;
        }
        if (document.pictureInPictureEnabled && !video.disablePictureInPicture) {
          await video.requestPictureInPicture();
          if (notify) showHud("Picture-in-Picture: ON");
          updateToolbarUi();
          return;
        }
      } catch (_) {}
      // Reliable fallback: floating in-tab mini-player
      state.miniPinned = !state.miniPinned;
      syncMiniPlayerClass();
      if (notify) showHud(state.miniPinned ? "Mini Player: ON" : "Mini Player: OFF");
      updateToolbarUi();
    };

    const toggleLoop = (forceVal) => {
      const next = typeof forceVal === "boolean" ? forceVal : !state.loopVideo;
      state.loopVideo = next;
      const video = getVideo();
      if (video) video.loop = next;
      showHud(next ? "Video Loop: ON" : "Video Loop: OFF");
      updateToolbarUi();
    };

    const setLoopPointA = () => {
      const video = getVideo();
      if (!video) return;
      state.loopA = Math.max(0, video.currentTime);
      if (state.loopB !== null && state.loopB <= state.loopA) {
        state.loopB = null;
        state.loopAbActive = false;
      } else if (state.loopB !== null) {
        state.loopAbActive = true;
      }
      showHud("Loop A set: " + formatTime(state.loopA));
      updateToolbarUi();
    };

    const setLoopPointB = () => {
      const video = getVideo();
      if (!video) return;
      const t = Math.max(0, video.currentTime);
      if (state.loopA === null) {
        state.loopA = 0;
      }
      if (t <= state.loopA + 0.25) {
        showHud("Loop B must be after A (" + formatTime(state.loopA) + ")");
        return;
      }
      state.loopB = t;
      state.loopAbActive = true;
      showHud("A-B Loop: " + formatTime(state.loopA) + " -> " + formatTime(state.loopB));
      updateToolbarUi();
    };

    const clearAbLoop = () => {
      state.loopA = null;
      state.loopB = null;
      state.loopAbActive = false;
      showHud("A-B Loop cleared");
      updateToolbarUi();
    };

    const getVideoMeta = () => {
      const video = getVideo();
      const player = getPlayer();
      const data = typeof player?.getVideoData === "function" ? player.getVideoData() : null;
      const titleEl =
        document.querySelector("h1.ytd-watch-metadata yt-formatted-string") ||
        document.querySelector("#title h1") ||
        document.querySelector("meta[name='title']");
      const channelEl =
        document.querySelector("#owner #channel-name a") ||
        document.querySelector("ytd-channel-name a");
      const rawTitle =
        (data && data.title) ||
        (titleEl ? (titleEl.textContent || titleEl.getAttribute("content") || "").trim() : "") ||
        document.title.replace(/ - YouTube$/, "");
      const channel = (data && data.author) || (channelEl ? channelEl.textContent.trim() : "");
      const vid = getVideoId();
      const timeSec = Math.floor(video?.currentTime || 0);
      const durationSec = Math.floor(video?.duration || 0);
      const baseUrl = vid ? "https://www.youtube.com/watch?v=" + vid : location.href;
      const tsUrl = vid ? baseUrl + "&t=" + timeSec + "s" : location.href;
      return {
        videoId: vid,
        title: rawTitle || "YouTube Video",
        channel,
        timeSec,
        durationSec,
        timeFormatted: formatTime(timeSec),
        durationFormatted: formatTime(durationSec),
        url: tsUrl,
        baseUrl
      };
    };

    const requestScreenshot = () => {
      const video = getVideo();
      if (!video) {
        showHud("No video element found");
        return;
      }
      const r = video.getBoundingClientRect();
      const meta = getVideoMeta();
      let fallbackDataUrl = "";
      try {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx2d = canvas.getContext("2d");
          ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
          fallbackDataUrl = canvas.toDataURL("image/png");
        }
      } catch (_) {}
      queueAction("capture-screenshot", {
        rect: {
          x: Math.max(0, Math.round(r.left)),
          y: Math.max(0, Math.round(r.top)),
          width: Math.max(1, Math.round(r.width)),
          height: Math.max(1, Math.round(r.height))
        },
        title: meta.title,
        timeFormatted: meta.timeFormatted,
        timeSec: meta.timeSec,
        fallbackDataUrl
      });
      showHud("Screenshot captured");
    };

    const requestTimestampNote = () => {
      const meta = getVideoMeta();
      queueAction("insert-timestamp", meta);
      showHud("Saved timestamp [" + meta.timeFormatted + "]");
    };

    const navigateReversedPlaylistIfEnded = () => {
      if (!state.reversePlaylist) return;
      const items = Array.from(document.querySelectorAll("#playlist ytd-playlist-panel-video-renderer"));
      if (items.length < 2) return;
      const selectedIdx = items.findIndex((el) => el.hasAttribute("selected"));
      if (selectedIdx > 0) {
        const prevLink = items[selectedIdx - 1].querySelector("a#wc-endpoint");
        if (prevLink) {
          prevLink.click();
          showHud("Reversed Playlist: Previous");
        }
      }
    };

    // SVG icon factory (strictly createElementNS, zero innerHTML)
    const SVG_NS = "http://www.w3.org/2000/svg";
    const makeIcon = (paths) => {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      for (const p of paths) {
        const el = document.createElementNS(SVG_NS, p.tag || "path");
        for (const [k, v] of Object.entries(p)) {
          if (k !== "tag") el.setAttribute(k, String(v));
        }
        svg.appendChild(el);
      }
      return svg;
    };

    const ICONS = {
      minus: [{ d: "M5 12h14" }],
      plus: [{ d: "M12 5v14" }, { d: "M5 12h14" }],
      volume: [
        { tag: "polygon", points: "11 5 6 9 2 9 2 15 6 15 11 19 11 5" },
        { d: "M15.54 8.46a5 5 0 0 1 0 7.07" },
        { d: "M19.07 4.93a10 10 0 0 1 0 14.14" }
      ],
      loop: [
        { d: "m17 2 4 4-4 4" },
        { d: "M3 11v-1a4 4 0 0 1 4-4h14" },
        { d: "m7 22-4-4 4-4" },
        { d: "M21 13v1a4 4 0 0 1-4 4H3" }
      ],
      cinema: [
        { tag: "rect", x: "2", y: "4", width: "20", height: "16", rx: "2" },
        { d: "M7 4v16" },
        { d: "M17 4v16" }
      ],
      pip: [
        { tag: "rect", x: "2", y: "4", width: "20", height: "15", rx: "2" },
        { tag: "rect", x: "12", y: "10", width: "7", height: "5", rx: "1" }
      ],
      filter: [
        { d: "M12 3v3" },
        { d: "M18.36 5.64l-2.12 2.12" },
        { d: "M21 12h-3" },
        { d: "M18.36 18.36l-2.12-2.12" },
        { d: "M12 18v3" },
        { d: "M7.76 16.24l-2.12 2.12" },
        { d: "M6 12H3" },
        { d: "M7.76 7.76 5.64 5.64" },
        { tag: "circle", cx: "12", cy: "12", r: "3" }
      ],
      camera: [
        { d: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" },
        { tag: "circle", cx: "12", cy: "13", r: "3" }
      ],
      bookmark: [
        { d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" },
        { d: "M12 7v6" },
        { d: "M9 10h6" }
      ],
      reverse: [
        { d: "m3 16 4 4 4-4" },
        { d: "M7 20V4" },
        { d: "m21 8-4-4-4 4" },
        { d: "M17 4v16" }
      ],
      sliders: [
        { d: "M4 21v-7" },
        { d: "M4 10V3" },
        { d: "M12 21v-9" },
        { d: "M12 8V3" },
        { d: "M20 21v-5" },
        { d: "M20 12V3" },
        { d: "M2 14h4" },
        { d: "M10 8h4" },
        { d: "M18 16h4" }
      ]
    };

    const mkBtn = (id, tip, iconKey, text, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.className = "obs-yt-btn";
      b.setAttribute("data-obs-tip", tip);
      if (iconKey && ICONS[iconKey]) {
        b.appendChild(makeIcon(ICONS[iconKey]));
      }
      if (text) {
        const sp = document.createElement("span");
        sp.className = "obs-yt-btn-label";
        sp.textContent = text;
        b.appendChild(sp);
      }
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      });
      return b;
    };

    const ensureToolbar = () => {
      if (location.pathname !== "/watch") {
        const old = document.getElementById("__obs-yt-enhancer-bar");
        if (old) old.classList.add("is-hidden");
        return;
      }
      const below = document.querySelector("ytd-watch-flexy #below");
      if (!below) return;

      let bar = document.getElementById("__obs-yt-enhancer-bar");
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "__obs-yt-enhancer-bar";

        // Speed group
        const speedGroup = document.createElement("div");
        speedGroup.className = "obs-yt-group";
        speedGroup.appendChild(
          mkBtn("__obs-yt-speed-down", "Slow down", "minus", "", () => {
            applyPlaybackSpeed(state.currentSpeed - (state.config.speedStep || 0.25), true);
          })
        );
        speedGroup.appendChild(
          mkBtn("__obs-yt-speed-val", "Reset speed to default", null, "1.0x", () => {
            applyPlaybackSpeed(state.config.defaultSpeed || 1.0, true);
          })
        );
        speedGroup.appendChild(
          mkBtn("__obs-yt-speed-up", "Speed up", "plus", "", () => {
            applyPlaybackSpeed(state.currentSpeed + (state.config.speedStep || 0.25), true);
          })
        );
        bar.appendChild(speedGroup);

        const sep1 = document.createElement("div");
        sep1.className = "obs-yt-sep";
        bar.appendChild(sep1);

        // Volume boost group
        const boostBtn = mkBtn("__obs-yt-boost", "Toggle Volume Boost (click: 100% / 200%, wheel for fine control)", "volume", "100%", () => {
          const next = state.boostPercent > 100 ? 100 : 200;
          applyAudioBoost(next);
          showHud("Volume Boost: " + next + "%");
        });
        bar.appendChild(boostBtn);

        const sep2 = document.createElement("div");
        sep2.className = "obs-yt-sep";
        bar.appendChild(sep2);

        // Loop & A-B group
        const loopGroup = document.createElement("div");
        loopGroup.className = "obs-yt-group";
        loopGroup.appendChild(mkBtn("__obs-yt-loop", "Toggle Loop Video", "loop", "Loop", () => toggleLoop()));
        loopGroup.appendChild(mkBtn("__obs-yt-loop-a", "Set Loop Start Point A", null, "A", () => setLoopPointA()));
        loopGroup.appendChild(mkBtn("__obs-yt-loop-b", "Set Loop End Point B", null, "B", () => setLoopPointB()));
        const abClear = mkBtn("__obs-yt-loop-clear", "Clear A-B Loop", null, "×", () => clearAbLoop());
        loopGroup.appendChild(abClear);
        bar.appendChild(loopGroup);

        const sep3 = document.createElement("div");
        sep3.className = "obs-yt-sep";
        bar.appendChild(sep3);

        // Cinema, PiP, Filters, Screenshot, Reverse Playlist
        bar.appendChild(mkBtn("__obs-yt-cinema", "Cinema Mode (Dim Page)", "cinema", "", () => toggleCinemaMode()));
        bar.appendChild(mkBtn("__obs-yt-pip", "Picture-in-Picture / Mini Player", "pip", "", () => void togglePipOrMini()));
        bar.appendChild(
          mkBtn("__obs-yt-filter", "Cycle Video Filter Preset", "filter", "", () => {
            const f = state.filters || {};
            const isActive =
              f.brightness !== 100 ||
              f.contrast !== 100 ||
              f.saturate !== 100 ||
              f.sepia !== 0 ||
              f.grayscale !== 0 ||
              f.invert !== 0 ||
              f.hueRotate !== 0 ||
              f.blur !== 0 ||
              f.flipH;
            if (isActive) {
              state.filters = Object.assign({}, ${JSON.stringify(DEFAULT_FILTERS)});
              showHud("Video Filters: Normal");
            } else {
              state.filters = Object.assign({}, ${JSON.stringify(FILTER_PRESETS.vivid)});
              showHud("Video Filters: Vivid");
            }
            syncDynamicSheet();
            updateToolbarUi();
          })
        );
        bar.appendChild(mkBtn("__obs-yt-shot", "Capture Clean Video Frame", "camera", "", () => requestScreenshot()));
        bar.appendChild(
          mkBtn("__obs-yt-rev-pl", "Reverse Playlist Playback Order", "reverse", "", () => {
            state.reversePlaylist = !state.reversePlaylist;
            showHud(state.reversePlaylist ? "Reverse Playlist: ON" : "Reverse Playlist: OFF");
            updateToolbarUi();
          })
        );

        const spacer = document.createElement("div");
        spacer.className = "obs-yt-spacer";
        bar.appendChild(spacer);

        // Obsidian Integration & Controls Modal
        bar.appendChild(
          mkBtn("__obs-yt-note", "Insert Timestamp Link into Obsidian Note", "bookmark", "Note", () => requestTimestampNote())
        );
        bar.appendChild(
          mkBtn("__obs-yt-controls", "Open YouTube Enhancer Controls", "sliders", "", () => queueAction("open-modal", {}))
        );

        below.prepend(bar);
      } else if (bar.parentElement !== below) {
        below.prepend(bar);
      }

      bar.classList.toggle("is-hidden", !state.config.enabled || state.config.showPlayerBar === false);
      bar.classList.toggle("is-compact", !!state.config.barCompact);
      updateToolbarUi();
    };

    const updateToolbarUi = () => {
      const bar = document.getElementById("__obs-yt-enhancer-bar");
      if (!bar) return;

      const speedBtn = document.getElementById("__obs-yt-speed-val");
      if (speedBtn) {
        const lbl = speedBtn.querySelector(".obs-yt-btn-label");
        const formatted = state.currentSpeed.toFixed(2).replace(/\\.00$/, "") + "x";
        if (lbl) lbl.textContent = formatted;
        speedBtn.classList.toggle("is-active", Math.abs(state.currentSpeed - 1.0) > 0.01);
      }

      const boostBtn = document.getElementById("__obs-yt-boost");
      if (boostBtn) {
        const lbl = boostBtn.querySelector(".obs-yt-btn-label");
        if (lbl) lbl.textContent = state.boostPercent + "%";
        boostBtn.classList.toggle("is-active", state.boostPercent > 100);
      }

      const loopBtn = document.getElementById("__obs-yt-loop");
      if (loopBtn) loopBtn.classList.toggle("is-active", !!state.loopVideo);

      const aBtn = document.getElementById("__obs-yt-loop-a");
      if (aBtn) {
        const lbl = aBtn.querySelector(".obs-yt-btn-label");
        if (lbl) lbl.textContent = state.loopA !== null ? "A:" + formatTime(state.loopA) : "A";
        aBtn.classList.toggle("is-active", state.loopA !== null);
      }

      const bBtn = document.getElementById("__obs-yt-loop-b");
      if (bBtn) {
        const lbl = bBtn.querySelector(".obs-yt-btn-label");
        if (lbl) lbl.textContent = state.loopB !== null ? "B:" + formatTime(state.loopB) : "B";
        bBtn.classList.toggle("is-active", state.loopB !== null);
      }

      const clearBtn = document.getElementById("__obs-yt-loop-clear");
      if (clearBtn) {
        clearBtn.classList.toggle("is-active", state.loopAbActive);
      }

      const cinemaBtn = document.getElementById("__obs-yt-cinema");
      if (cinemaBtn) cinemaBtn.classList.toggle("is-active", !!state.cinemaMode);

      const pipBtn = document.getElementById("__obs-yt-pip");
      if (pipBtn) {
        pipBtn.classList.toggle("is-active", Boolean(document.pictureInPictureElement || state.miniPinned));
      }

      const filterBtn = document.getElementById("__obs-yt-filter");
      if (filterBtn) {
        const f = state.filters || {};
        const on =
          f.brightness !== 100 ||
          f.contrast !== 100 ||
          f.saturate !== 100 ||
          f.sepia !== 0 ||
          f.grayscale !== 0 ||
          f.invert !== 0 ||
          f.hueRotate !== 0 ||
          f.blur !== 0 ||
          f.flipH;
        filterBtn.classList.toggle("is-active", !!on);
      }

      const revBtn = document.getElementById("__obs-yt-rev-pl");
      if (revBtn) {
        revBtn.classList.toggle("is-accent", !!state.reversePlaylist);
      }
    };

    const hookVideoElement = () => {
      const video = getVideo();
      if (!video) return;

      if (!state.hookedVideos.has(video)) {
        state.hookedVideos.add(video);

        video.addEventListener("loadedmetadata", () => {
          if (!state.config.enabled) return;
          applyPlaybackSpeed(state.currentSpeed, false);
          applyAudioBoost(state.boostPercent);
          applyPreferredQuality();
          enforceDisableAutoplay();
        });

        video.addEventListener("timeupdate", () => {
          if (!state.config.enabled) return;
          if (state.loopAbActive && state.loopA !== null && state.loopB !== null && state.loopB > state.loopA) {
            if (video.currentTime >= state.loopB || video.currentTime < state.loopA - 0.5) {
              video.currentTime = state.loopA;
            }
          }
        });

        video.addEventListener("ended", () => {
          if (!state.config.enabled) return;
          if (state.loopVideo) {
            video.currentTime = 0;
            void video.play();
            return;
          }
          navigateReversedPlaylistIfEnded();
        });
      }

      if (state.config.enabled) {
        applyPlaybackSpeed(state.currentSpeed, false);
        if (state.boostPercent > 100 || state.config.audioNormalizer) {
          applyAudioBoost(state.boostPercent);
        }
        video.loop = !!state.loopVideo;
      }
    };

    const handleNavigation = () => {
      if (!state.config.enabled) return;

      // Optional Shorts -> Watch redirect
      if (state.config.redirectShortsToWatch && location.pathname.startsWith("/shorts/")) {
        const sid = location.pathname.split("/")[2];
        if (sid) {
          location.replace("https://www.youtube.com/watch?v=" + sid);
          return;
        }
      }

      const vid = getVideoId();
      if (vid && vid !== state.lastVideoId) {
        state.lastVideoId = vid;
        state.qualityAppliedFor = null;
        state.autoplayHandledFor = null;
        state.loopA = null;
        state.loopB = null;
        state.loopAbActive = false;
        if (!state.config.rememberSpeedPerSession) {
          state.currentSpeed = state.config.defaultSpeed || 1.0;
        }
      }

      ensureToolbar();
      hookVideoElement();
      applyPreferredQuality();
      enforceDisableAutoplay();
      syncMiniPlayerClass();
    };

    const tickMaintenance = () => {
      if (!state.config.enabled) return;
      ensureToolbar();
      hookVideoElement();
      applyPreferredQuality();
      enforceDisableAutoplay();

      if (state.config.autoSkipAds) {
        try {
          const skip = document.querySelector(
            ".ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, button[id^='skip-button']"
          );
          if (skip) skip.click();
        } catch (_) {}
      }
    };

    if (!state.installed) {
      state.installed = true;

      // Mouse wheel over player for Volume / Boost & Speed
      document.addEventListener(
        "wheel",
        (e) => {
          if (!state.config.enabled) return;
          const playerEl = e.target && e.target.closest ? e.target.closest(".html5-video-player") : null;
          if (!playerEl) return;
          const video = getVideo();
          if (!video) return;

          if (e.shiftKey && state.config.wheelSpeed) {
            e.preventDefault();
            e.stopPropagation();
            const step = state.config.speedStep || 0.25;
            const dir = e.deltaY < 0 ? 1 : -1;
            applyPlaybackSpeed(state.currentSpeed + dir * step, true);
            return;
          }

          if (!e.shiftKey && state.config.wheelVolume) {
            e.preventDefault();
            e.stopPropagation();
            const step = (Number(state.config.wheelVolumeStep) || 5) / 100;
            const dir = e.deltaY < 0 ? 1 : -1;

            if (dir > 0) {
              if (video.volume < 0.999) {
                video.muted = false;
                video.volume = Math.min(1, video.volume + step);
                showHud("Volume: " + Math.round(video.volume * 100) + "%");
              } else if (state.config.wheelAllowBoost) {
                const maxB = Number(state.config.maxBoostPercent) || 600;
                const nextBoost = Math.min(maxB, state.boostPercent + 20);
                applyAudioBoost(nextBoost);
                showHud("Volume Boost: " + nextBoost + "%");
              } else {
                showHud("Volume: 100%");
              }
            } else {
              if (state.boostPercent > 100) {
                const nextBoost = Math.max(100, state.boostPercent - 20);
                applyAudioBoost(nextBoost);
                showHud(nextBoost > 100 ? "Volume Boost: " + nextBoost + "%" : "Volume: 100%");
              } else {
                video.volume = Math.max(0, video.volume - step);
                showHud("Volume: " + Math.round(video.volume * 100) + "%");
              }
            }
          }
        },
        { passive: false, capture: true }
      );

      // In-page keyboard shortcuts (ignored when typing in inputs/contenteditable)
      document.addEventListener(
        "keydown",
        (e) => {
          if (!state.config.enabled || !state.config.keyboardShortcuts) return;
          const t = e.target;
          if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
          if (e.ctrlKey || e.metaKey) return;

          if (e.key === "[" || (e.key === "-" && !e.shiftKey)) {
            e.preventDefault();
            applyPlaybackSpeed(state.currentSpeed - (state.config.speedStep || 0.25), true);
          } else if (e.key === "]" || (e.key === "=" && !e.shiftKey) || e.key === "+") {
            e.preventDefault();
            applyPlaybackSpeed(state.currentSpeed + (state.config.speedStep || 0.25), true);
          } else if (e.key === "\\\\") {
            e.preventDefault();
            applyPlaybackSpeed(state.config.defaultSpeed || 1.0, true);
          } else if (e.key.toLowerCase() === "c" && !e.altKey && !e.shiftKey) {
            toggleCinemaMode();
          } else if (e.key.toLowerCase() === "l" && e.shiftKey) {
            e.preventDefault();
            toggleLoop();
          } else if (e.key.toLowerCase() === "a" && e.shiftKey) {
            e.preventDefault();
            setLoopPointA();
          } else if (e.key.toLowerCase() === "b" && e.shiftKey) {
            e.preventDefault();
            setLoopPointB();
          } else if (e.key.toLowerCase() === "x" && e.shiftKey) {
            e.preventDefault();
            clearAbLoop();
          } else if (e.key.toLowerCase() === "p" && e.shiftKey) {
            e.preventDefault();
            void togglePipOrMini();
          } else if (e.key.toLowerCase() === "s" && e.altKey) {
            e.preventDefault();
            requestScreenshot();
          } else if (e.key.toLowerCase() === "n" && e.altKey) {
            e.preventDefault();
            requestTimestampNote();
          }
        },
        true
      );

      // Scroll Mini Player listener
      window.addEventListener(
        "scroll",
        () => {
          if (!state.config.enabled || !state.config.scrollMiniPlayer || location.pathname !== "/watch") {
            if (state.miniScrolled) {
              state.miniScrolled = false;
              syncMiniPlayerClass();
            }
            return;
          }
          const playerWrapper = document.querySelector("ytd-watch-flexy #player");
          if (!playerWrapper) return;
          const rect = playerWrapper.getBoundingClientRect();
          const shouldFloat = rect.bottom < 40;
          if (shouldFloat !== state.miniScrolled) {
            state.miniScrolled = shouldFloat;
            syncMiniPlayerClass();
          }
        },
        { passive: true }
      );

      document.addEventListener("fullscreenchange", () => {
        state.isFullscreen = !!document.fullscreenElement;
        syncMiniPlayerClass();
      });

      window.addEventListener("yt-navigate-finish", () => setTimeout(handleNavigation, 80));
      window.addEventListener("yt-page-data-updated", () => setTimeout(handleNavigation, 120));

      setInterval(tickMaintenance, 900);
    }

    applyCodecPatch();
    syncDynamicSheet();
    handleNavigation();

    // Guest control API invoked by Obsidian host
    window.__obsYtEnhancerApi = {
      getStateAndDrain: () => {
        const actions = state.pendingActions.splice(0, state.pendingActions.length);
        const video = getVideo();
        const meta = getVideoMeta();
        return {
          isWatch: location.pathname === "/watch",
          meta,
          speed: state.currentSpeed,
          boostPercent: state.boostPercent,
          volumePercent: video ? Math.round((video.muted ? 0 : video.volume) * 100) : 100,
          loopVideo: state.loopVideo,
          loopA: state.loopA,
          loopB: state.loopB,
          loopAbActive: state.loopAbActive,
          cinemaMode: state.cinemaMode,
          pipActive: Boolean(document.pictureInPictureElement || state.miniPinned),
          reversePlaylist: state.reversePlaylist,
          filters: state.filters,
          actions
        };
      },
      setSpeed: (val) => applyPlaybackSpeed(val, true),
      stepSpeed: (delta) => applyPlaybackSpeed(state.currentSpeed + delta, true),
      setBoost: (pct) => {
        applyAudioBoost(pct);
        showHud("Volume Boost: " + state.boostPercent + "%");
      },
      toggleCinema: () => toggleCinemaMode(),
      toggleLoop: () => toggleLoop(),
      setLoopA: () => setLoopPointA(),
      setLoopB: () => setLoopPointB(),
      clearAbLoop: () => clearAbLoop(),
      togglePip: () => void togglePipOrMini(),
      captureScreenshot: () => requestScreenshot(),
      insertTimestamp: () => requestTimestampNote(),
      toggleReversePlaylist: () => {
        state.reversePlaylist = !state.reversePlaylist;
        showHud(state.reversePlaylist ? "Reverse Playlist: ON" : "Reverse Playlist: OFF");
        updateToolbarUi();
      },
      setFilters: (nextFilters) => {
        state.filters = Object.assign({}, state.filters, nextFilters || {});
        syncDynamicSheet();
        updateToolbarUi();
      },
      disable: () => {
        state.config.enabled = false;
        const bar = document.getElementById("__obs-yt-enhancer-bar");
        if (bar) bar.classList.add("is-hidden");
        document.documentElement.classList.remove("obs-yt-cinema-active", "obs-yt-mini-floating");
      }
    };
    return true;
  })();`;
}

class YouTubeEnhancerModal extends BaseModal {
  constructor(app, moduleInstance, leafView) {
    super(app);
    this.module = moduleInstance;
    this.leafView = leafView;
    this.activeTab = "playback";
    this.guestState = null;
  }

  async onOpen() {
    await this.refreshState();
    this.render();
  }

  async refreshState() {
    this.guestState = await this.module.fetchGuestState(this.leafView);
  }

  render() {
    const { contentEl, titleEl } = this;
    contentEl.empty();
    contentEl.addClass("wv-yt-modal");
    titleEl.setText(this.module.getModuleName());

    const st = this.guestState;
    const rawUrl = this.module.getWebviewUrl(this.leafView);
    const isYt = isYouTubeUrl(rawUrl);

    // Header card
    const header = contentEl.createDiv({ cls: "wv-yt-header" });
    const left = header.createDiv({ cls: "wv-yt-header-left" });
    const iconBox = left.createDiv({ cls: `wv-yt-status-icon ${isYt ? "" : "is-idle"}` });
    setYouTubeIconSvg(iconBox);

    const textCol = left.createDiv({ cls: "wv-yt-header-text" });
    textCol.createDiv({
      cls: "wv-yt-title",
      text: st?.meta?.title || (isYt ? "YouTube in Web Viewer" : "Open a YouTube page in Web Viewer")
    });
    textCol.createDiv({
      cls: "wv-yt-subtitle",
      text: st?.meta?.channel
        ? `${st.meta.channel} · ${st.meta.timeFormatted} / ${st.meta.durationFormatted}`
        : isYt
          ? "Ready on YouTube"
          : "Navigate to youtube.com to activate player controls"
    });

    const settingsBtn = header.createEl("button", { cls: "wv-yt-settings-btn", text: "Settings" });
    applyTooltip(settingsBtn, "Open full Web Viewer YouTube Enhancer settings");
    settingsBtn.addEventListener("click", () => {
      this.close();
      this.module.openModuleSettings();
    });

    // Tabs
    const tabs = contentEl.createDiv({ cls: "wv-yt-tabs" });
    const tabDefs = [
      { id: "playback", label: "Playback & Loop" },
      { id: "filters", label: "Video Filters" },
      { id: "distractions", label: "Distractions" }
    ];
    for (const td of tabDefs) {
      const btn = tabs.createEl("button", {
        cls: `wv-yt-tab-btn ${this.activeTab === td.id ? "is-active" : ""}`,
        text: td.label
      });
      applyTooltip(btn, `Switch to ${td.label}`);
      btn.addEventListener("click", () => {
        this.activeTab = td.id;
        this.render();
      });
    }

    if (this.activeTab === "playback") {
      this.renderPlaybackTab(contentEl, st, isYt);
    } else if (this.activeTab === "filters") {
      this.renderFiltersTab(contentEl, st, isYt);
    } else {
      this.renderDistractionsTab(contentEl);
    }
  }

  renderPlaybackTab(container, st, isYt) {
    const speed = st?.speed ?? this.module.moduleSettings.defaultSpeed ?? 1.0;
    const boost = st?.boostPercent ?? this.module.moduleSettings.defaultBoostPercent ?? 100;
    const abText = st?.loopAbActive
      ? `${formatSeconds(st.loopA)}–${formatSeconds(st.loopB)}`
      : st?.loopVideo
        ? "Full Loop"
        : "Off";

    const grid = container.createDiv({ cls: "wv-yt-stats-grid" });
    const addCard = (val, lbl) => {
      const c = grid.createDiv({ cls: "wv-yt-stat-card" });
      c.createDiv({ cls: "wv-yt-stat-val", text: val });
      c.createDiv({ cls: "wv-yt-stat-label", text: lbl });
    };
    addCard(`${Number(speed).toFixed(2).replace(/\.00$/, "")}x`, "Speed");
    addCard(`${boost}%`, "Audio Gain");
    addCard(abText, "Loop State");

    // Quick speed chips
    const speedRow = container.createDiv({ cls: "wv-yt-presets-row" });
    for (const rate of [0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0]) {
      const chip = speedRow.createEl("button", {
        cls: `wv-yt-chip-btn ${Math.abs(speed - rate) < 0.02 ? "is-active" : ""}`,
        text: `${rate}x`
      });
      applyTooltip(chip, `Set playback speed to ${rate}x`);
      chip.addEventListener("click", async () => {
        await this.module.invokeGuestMethod(this.leafView, `setSpeed(${rate})`);
        await this.refreshState();
        this.render();
      });
    }

    new Setting(container)
      .setName("Playback Speed")
      .setDesc("Fine-grained video speed from 0.25x to 4.00x (up to 16x via keyboard/wheel).")
      .addSlider((s) =>
        s
          .setLimits(0.25, 4.0, 0.05)
          .setValue(Math.min(4.0, Math.max(0.25, speed)))
          .setDynamicTooltip()
          .onChange(async (val) => {
            await this.module.invokeGuestMethod(this.leafView, `setSpeed(${val})`);
          })
      );

    new Setting(container)
      .setName("Volume Booster (%)")
      .setDesc("Amplify quiet videos beyond 100% using Web Audio Gain + Dynamics Limiter.")
      .addSlider((s) =>
        s
          .setLimits(100, this.module.moduleSettings.maxBoostPercent || 600, 10)
          .setValue(boost)
          .setDynamicTooltip()
          .onChange(async (val) => {
            await this.module.invokeGuestMethod(this.leafView, `setBoost(${val})`);
          })
      );

    const actions = container.createDiv({ cls: "wv-yt-actions-row" });
    const addActionBtn = (label, tip, methodCall, cls = "") => {
      const b = actions.createEl("button", { cls, text: label });
      applyTooltip(b, tip);
      b.disabled = !isYt;
      b.addEventListener("click", async () => {
        await this.module.invokeGuestMethod(this.leafView, methodCall);
        await this.refreshState();
        this.render();
      });
    };

    addActionBtn(st?.cinemaMode ? "Exit Cinema" : "Cinema Mode", "Dim surrounding YouTube UI", "toggleCinema()", st?.cinemaMode ? "mod-cta" : "");
    addActionBtn(st?.pipActive ? "Exit PiP" : "Picture-in-Picture", "Pop video into PiP or floating mini-player", "togglePip()", st?.pipActive ? "mod-cta" : "");
    addActionBtn(st?.loopVideo ? "Loop: ON" : "Loop Video", "Toggle full video repeat", "toggleLoop()", st?.loopVideo ? "mod-cta" : "");
    addActionBtn("Set A", "Mark A-B loop start at current timestamp", "setLoopA()");
    addActionBtn("Set B", "Mark A-B loop end at current timestamp", "setLoopB()");
    addActionBtn("Clear A-B", "Clear A-B segment loop", "clearAbLoop()");
    addActionBtn("Reverse Playlist", "Play playlist items in reverse order", "toggleReversePlaylist()", st?.reversePlaylist ? "mod-cta" : "");
    addActionBtn("Screenshot", "Capture clean video frame", "captureScreenshot()");
    addActionBtn("Insert Timestamp Note", "Insert [MM:SS] link into active Obsidian note", "insertTimestamp()", "mod-cta");
  }

  renderFiltersTab(container, st) {
    const activeFilters = { ...DEFAULT_FILTERS, ...(this.module.moduleSettings.filters || {}), ...(st?.filters || {}) };

    const presetsRow = container.createDiv({ cls: "wv-yt-presets-row" });
    for (const [presetKey, presetVal] of Object.entries(FILTER_PRESETS)) {
      const btn = presetsRow.createEl("button", {
        cls: "wv-yt-chip-btn",
        text: presetKey.charAt(0).toUpperCase() + presetKey.slice(1)
      });
      applyTooltip(btn, `Apply ${presetKey} video filter preset`);
      btn.addEventListener("click", async () => {
        this.module.moduleSettings.filters = { ...presetVal };
        this.module.saveModuleSettings();
        await this.module.invokeGuestMethod(this.leafView, `setFilters(${JSON.stringify(presetVal)})`);
        await this.refreshState();
        this.render();
      });
    }

    const addFilterSlider = (name, key, min, max, step, unit = "%") => {
      new Setting(container)
        .setName(`${name} (${activeFilters[key]}${unit})`)
        .addSlider((s) =>
          s
            .setLimits(min, max, step)
            .setValue(activeFilters[key])
            .setDynamicTooltip()
            .onChange(async (val) => {
              activeFilters[key] = val;
              this.module.moduleSettings.filters[key] = val;
              this.module.saveModuleSettings();
              await this.module.invokeGuestMethod(this.leafView, `setFilters(${JSON.stringify({ [key]: val })})`);
            })
        );
    };

    addFilterSlider("Brightness", "brightness", 30, 200, 5);
    addFilterSlider("Contrast", "contrast", 30, 200, 5);
    addFilterSlider("Saturation", "saturate", 0, 250, 5);
    addFilterSlider("Hue Rotate", "hueRotate", 0, 360, 5, "deg");
    addFilterSlider("Sepia", "sepia", 0, 100, 5);
    addFilterSlider("Grayscale", "grayscale", 0, 100, 5);
    addFilterSlider("Invert", "invert", 0, 100, 10);

    new Setting(container)
      .setName("Mirror / Flip Horizontally")
      .setDesc("Flips the video horizontally (great for tutorials or dance/instrument practice).")
      .addToggle((t) =>
        t.setValue(!!activeFilters.flipH).onChange(async (val) => {
          activeFilters.flipH = val;
          this.module.moduleSettings.filters.flipH = val;
          this.module.saveModuleSettings();
          await this.module.invokeGuestMethod(this.leafView, `setFilters(${JSON.stringify({ flipH: val })})`);
        })
      );
  }

  renderDistractionsTab(container) {
    const s = this.module.moduleSettings;
    const addToggle = (name, desc, key) => {
      new Setting(container)
        .setName(name)
        .setDesc(desc)
        .addToggle((t) =>
          t.setValue(!!s[key]).onChange(async (val) => {
            s[key] = val;
            this.module.saveModuleSettings();
            await this.module.applyEnhancerToLeaf(this.leafView);
          })
        );
    };

    addToggle("Hide YouTube Shorts", "Hides Shorts shelves, search Shorts, and Shorts navigation items.", "hideShorts");
    addToggle("Redirect Shorts to Standard Player", "Automatically opens /shorts/ links in the full /watch player.", "redirectShortsToWatch");
    addToggle("Hide Comments", "Collapses the comments section below the video.", "hideComments");
    addToggle("Hide Related Videos (Up Next)", "Hides the right-hand recommendation sidebar for distraction-free focus.", "hideRelated");
    addToggle("Hide End Screens & Info Cards", "Removes clickable end-screen video overlays and teaser cards.", "hideEndScreens");
    addToggle("Hide Live Chat", "Hides the live chat frame on streams and premieres.", "hideLiveChat");
    addToggle("Disable YouTube Autoplay", "Automatically turns off Up Next autoplay.", "disableAutoplay");
  }
}

class YouTubeEnhancerSettingTab extends BasePluginSettingTab {
  constructor(app, pluginProxy, moduleInstance) {
    const id = moduleInstance ? moduleInstance.getModuleId() : MODULE_ID;
    const proxy = pluginProxy || {
      manifest: {
        id,
        name: moduleInstance ? moduleInstance.getModuleName() : DEFAULT_MODULE_NAME,
        version: MODULE_VERSION,
        minAppVersion: "1.8.0",
        description: "Enhancer for YouTube in Obsidian Web Viewer"
      }
    };
    super(app, proxy);
    this.module = moduleInstance;
    this._id = id;
    this._customName = moduleInstance ? moduleInstance.getModuleName() : DEFAULT_MODULE_NAME;
    this.icon = "play-circle";
  }

  get id() {
    return this.module ? this.module.getModuleId() : this._id || MODULE_ID;
  }

  set id(val) {
    this._id = val;
  }

  get name() {
    return this.module ? this.module.getModuleName() : this._customName || DEFAULT_MODULE_NAME;
  }

  set name(val) {
    this._customName = val;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.module.moduleSettings;

    containerEl.createEl("h1", { text: this.module.getModuleName() });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "Enhancer for YouTube controls inside Obsidian Web Viewer: speed/volume wheel, audio booster, A-B loop, cinema mode, quality/codec control, filters, screenshots, and Obsidian timestamp links."
    });

    const addToggle = (parent, name, desc, key, refresh = true) => {
      new Setting(parent)
        .setName(name)
        .setDesc(desc)
        .addToggle((t) =>
          t.setValue(!!s[key]).onChange(async (val) => {
            s[key] = val;
            this.module.saveModuleSettings();
            if (refresh) await this.module.refreshAllWebViews();
            else this.module.updateAllBadges();
          })
        );
    };

    containerEl.createEl("h2", { text: "General & Interface" });
    addToggle(containerEl, "Enable YouTube Enhancer", "Master switch for all YouTube enhancements in Web Viewer.", "enabled");
    addToggle(containerEl, "Show Player Control Bar", "Injects the compact Enhancer toolbar directly below the YouTube video player.", "showPlayerBar");
    addToggle(containerEl, "Compact Toolbar Mode", "Reduces padding and spacing on the in-page player toolbar.", "barCompact");
    addToggle(containerEl, "Show Web Viewer Header Badge", "Displays speed or boost indicator on the Web Viewer tab action button.", "showHeaderBadge", false);

    containerEl.createEl("h2", { text: "Playback, Audio & Codecs" });
    new Setting(containerEl)
      .setName("Default Playback Speed")
      .setDesc("Initial playback speed applied to YouTube videos (0.25x to 4.00x).")
      .addSlider((sl) =>
        sl
          .setLimits(0.25, 4.0, 0.05)
          .setValue(s.defaultSpeed ?? 1.0)
          .setDynamicTooltip()
          .onChange(async (val) => {
            s.defaultSpeed = val;
            this.module.saveModuleSettings();
            await this.module.refreshAllWebViews();
          })
      );

    new Setting(containerEl)
      .setName("Speed Step Size")
      .setDesc("Increment/decrement step for +/- buttons, Shift+Wheel, and commands.")
      .addDropdown((dd) =>
        dd
          .addOptions({ "0.1": "0.10x", "0.25": "0.25x", "0.5": "0.50x" })
          .setValue(String(s.speedStep ?? 0.25))
          .onChange(async (val) => {
            s.speedStep = parseFloat(val) || 0.25;
            this.module.saveModuleSettings();
            await this.module.refreshAllWebViews();
          })
      );

    addToggle(containerEl, "Remember Speed Across Videos", "Keep your adjusted speed while navigating between videos in a session.", "rememberSpeedPerSession");

    new Setting(containerEl)
      .setName("Maximum Volume Boost (%)")
      .setDesc("Upper limit for Web Audio volume amplification (up to 600%).")
      .addSlider((sl) =>
        sl
          .setLimits(100, 600, 50)
          .setValue(s.maxBoostPercent ?? 600)
          .setDynamicTooltip()
          .onChange(async (val) => {
            s.maxBoostPercent = val;
            this.module.saveModuleSettings();
            await this.module.refreshAllWebViews();
          })
      );

    addToggle(containerEl, "Enable Audio Normalizer (Dynamics Compressor)", "Smooths loud peaks and quiet dialogue via a Web Audio DynamicsCompressor.", "audioNormalizer");

    new Setting(containerEl)
      .setName("Preferred Video Quality")
      .setDesc("Automatically selects the closest available resolution when a video loads.")
      .addDropdown((dd) =>
        dd
          .addOptions(QUALITY_LABELS)
          .setValue(s.preferredQuality || "hd1080")
          .onChange(async (val) => {
            s.preferredQuality = val;
            this.module.saveModuleSettings();
            await this.module.refreshAllWebViews();
          })
      );

    addToggle(containerEl, "Block AV1 Codec (Prefer H.264 / VP9)", "Disables AV1 streams to reduce CPU load on devices without AV1 hardware decode.", "blockAv1");
    addToggle(containerEl, "Block VP9 Codec (Force H.264 / AVC)", "Forces lightweight H.264 MP4 streams when paired with Block AV1.", "blockVp9");
    addToggle(containerEl, "Disable YouTube Autoplay", "Automatically turns off Up Next autoplay on watch pages.", "disableAutoplay");

    containerEl.createEl("h2", { text: "Mouse Wheel & Keyboard Shortcuts" });
    addToggle(containerEl, "Mouse Wheel Volume Control", "Scroll mouse wheel over the video player to adjust volume.", "wheelVolume");
    addToggle(containerEl, "Allow Wheel to Enter Volume Boost", "Continue scrolling up past 100% volume to boost audio gain.", "wheelAllowBoost");
    addToggle(containerEl, "Shift + Mouse Wheel Speed Control", "Hold Shift and scroll over the video player to adjust playback speed.", "wheelSpeed");
    addToggle(containerEl, "In-Page Keyboard Shortcuts", "Enable [ / ] (speed), \\ (reset), C (cinema), Shift+L (loop), Shift+A/B/X (A-B loop), Shift+P (PiP), Alt+S (screenshot), Alt+N (note).", "keyboardShortcuts");

    containerEl.createEl("h2", { text: "Visuals, Mini-Player & Distraction Hiding" });
    new Setting(containerEl)
      .setName("Cinema Mode Backdrop Opacity")
      .setDesc("Darkness level around the player when Cinema Mode is active.")
      .addSlider((sl) =>
        sl
          .setLimits(0.3, 0.98, 0.05)
          .setValue(s.cinemaOpacity ?? 0.85)
          .setDynamicTooltip()
          .onChange(async (val) => {
            s.cinemaOpacity = val;
            this.module.saveModuleSettings();
            await this.module.refreshAllWebViews();
          })
      );

    addToggle(containerEl, "Auto Floating Mini-Player on Scroll", "Pins the video player to the bottom-right corner when scrolling down to read comments.", "scrollMiniPlayer");
    addToggle(containerEl, "Redirect Shorts to Standard Watch Player", "Converts /shorts/ URLs into full /watch?v= player pages.", "redirectShortsToWatch");
    addToggle(containerEl, "Hide YouTube Shorts", "Hides Shorts shelves and sidebar items.", "hideShorts");
    addToggle(containerEl, "Hide Comments", "Hides the comments section.", "hideComments");
    addToggle(containerEl, "Hide Related Videos Sidebar", "Hides the Up Next recommendations panel.", "hideRelated");
    addToggle(containerEl, "Hide End Screens & Cards", "Hides end-of-video cards and interactive info teasers.", "hideEndScreens");
    addToggle(containerEl, "Hide Merch, Donation & Info Panels", "Hides promotional merch shelves and clarify boxes.", "hideMerchAndInfo");
    addToggle(containerEl, "Hide Live Chat", "Hides live chat panels on streams.", "hideLiveChat");
    addToggle(containerEl, "Auto-Click Skip Ad Button", "Automatically clicks YouTube's Skip Ad button if an ad appears.", "autoSkipAds");

    containerEl.createEl("h2", { text: "Obsidian Note & Screenshot Integration" });
    new Setting(containerEl)
      .setName("Timestamp Link Template")
      .setDesc("Variables: {{time}}, {{seconds}}, {{url}}, {{baseUrl}}, {{title}}, {{channel}}.")
      .addTextArea((ta) => {
        ta.inputEl.addClass("wv-yt-setting-textarea");
        ta.setValue(s.timestampTemplate || DEFAULT_SETTINGS.timestampTemplate);
        ta.inputEl.addEventListener("blur", () => {
          s.timestampTemplate = ta.getValue() || DEFAULT_SETTINGS.timestampTemplate;
          this.module.saveModuleSettings();
        });
      });

    new Setting(containerEl)
      .setName("Screenshot Capture Action")
      .setDesc("Choose whether captured video frames copy to clipboard, save into the vault, or both.")
      .addDropdown((dd) =>
        dd
          .addOptions({
            "clipboard-and-save": "Copy to Clipboard & Save PNG to Vault",
            clipboard: "Copy to Clipboard Only",
            save: "Save PNG to Vault Only"
          })
          .setValue(s.screenshotAction || "clipboard-and-save")
          .onChange((val) => {
            s.screenshotAction = val;
            this.module.saveModuleSettings();
          })
      );

    new Setting(containerEl)
      .setName("Vault Screenshot Folder")
      .setDesc("Vault path where captured video frame PNGs are saved.")
      .addText((txt) => {
        txt.setPlaceholder("Attachments/YouTube Screenshots");
        txt.setValue(s.screenshotFolder || DEFAULT_SETTINGS.screenshotFolder);
        txt.inputEl.addEventListener("blur", () => {
          s.screenshotFolder = txt.getValue().trim() || DEFAULT_SETTINGS.screenshotFolder;
          this.module.saveModuleSettings();
        });
      });

    addToggle(containerEl, "Insert Screenshot Embed into Active Note", "Automatically embeds ![[screenshot.png]] into your active/last Markdown note after saving.", "insertScreenshotLink", false);

    containerEl.createEl("h2", { text: "Backup & Restore (Import / Export Config JSON)" });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "Export, import, or sync your Web Viewer YouTube Enhancer configuration JSON across devices (saved outside .obsidian so Sync Engine syncs it across vaults)."
    });

    new Setting(containerEl)
      .setName("Vault Config Sync JSON Path")
      .setDesc("Vault-relative path for syncing your settings JSON file across devices.")
      .addText((txt) => {
        txt.setPlaceholder(DEFAULT_SETTINGS.syncConfigPath);
        txt.setValue(s.syncConfigPath || DEFAULT_SETTINGS.syncConfigPath);
        txt.inputEl.addEventListener("blur", () => {
          s.syncConfigPath = txt.getValue().trim() || DEFAULT_SETTINGS.syncConfigPath;
          this.module.saveModuleSettings(false);
        });
      });

    addToggle(
      containerEl,
      "Auto-Save Config JSON on Change",
      "Automatically updates the Vault Config Sync JSON file whenever you change settings.",
      "autoSyncConfigFile",
      false
    );
    addToggle(
      containerEl,
      "Auto-Load Config JSON on Startup",
      "Loads settings from the Vault Config Sync JSON file when Obsidian starts (if the file exists).",
      "autoLoadConfigOnStartup",
      false
    );

    let jsonArea = null;
    const refreshJsonPreview = () => {
      if (jsonArea) jsonArea.setValue(this.module.exportSettingsJson());
    };

    new Setting(containerEl)
      .setName("Sync Vault Config JSON File")
      .setDesc("Manually push current settings to or restore settings from the Vault Config Sync JSON file.")
      .addButton((btn) =>
        btn
          .setButtonText("Save to Vault JSON")
          .setCta()
          .onClick(async () => {
            await this.module.saveConfigToVaultFile(true);
          })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Load from Vault JSON")
          .onClick(async () => {
            const res = await this.module.loadConfigFromVaultFile(true);
            if (res?.ok) this.display();
          })
      );

    const fileInput = containerEl.createEl("input", {
      cls: "wv-yt-hidden-file-input",
      attr: { type: "file", accept: ".json,application/json" }
    });
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        const res = await this.module.importSettingsJson(text, { notify: true, syncFile: true });
        if (res.ok) this.display();
      } catch (err) {
        showNotice(`${this.module.getModuleName()}: Failed to read file: ${err.message}`);
      }
    });

    new Setting(containerEl)
      .setName("Export / Import Backup File (.json)")
      .setDesc("Download a portable .json backup, copy JSON to clipboard, or import a .json config file.")
      .addButton((btn) =>
        btn.setButtonText("Download .json").onClick(() => {
          this.module.downloadSettingsJson();
        })
      )
      .addButton((btn) =>
        btn.setButtonText("Copy JSON").onClick(async () => {
          try {
            await navigator.clipboard.writeText(this.module.exportSettingsJson());
            showNotice(`${this.module.getModuleName()}: Config JSON copied to clipboard.`);
          } catch (_) {
            showNotice(`${this.module.getModuleName()}: Could not access clipboard.`);
          }
        })
      )
      .addButton((btn) =>
        btn.setButtonText("Import .json File").onClick(() => {
          fileInput.click();
        })
      );

    new Setting(containerEl)
      .setName("Raw Config JSON")
      .setDesc("Inspect, copy, or paste a config JSON payload below, then click Apply Imported JSON.")
      .addTextArea((ta) => {
        jsonArea = ta;
        ta.inputEl.addClass("wv-yt-backup-textarea");
        ta.setValue(this.module.exportSettingsJson());
      });

    new Setting(containerEl)
      .addButton((btn) =>
        btn.setButtonText("Refresh JSON Preview").onClick(() => {
          refreshJsonPreview();
        })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Apply Imported JSON")
          .setCta()
          .onClick(async () => {
            if (!jsonArea) return;
            const res = await this.module.importSettingsJson(jsonArea.getValue(), { notify: true, syncFile: true });
            if (res.ok) this.display();
          })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Reset Defaults")
          .setWarning()
          .onClick(async () => {
            await this.module.resetToDefaultSettings(true);
            this.display();
          })
      );
  }
}

class WebViewerYouTubeEnhancerModule {
  constructor(ctx) {
    this.ctx = ctx;
    this.cleanups = [];
    this.settingTab = null;
    this.viewBindings = new WeakMap();
    this.webviewCssKeys = new WeakMap();
    this.tabStates = new WeakMap();
    this.trackedViews = new Set();
    this.registeredCommands = [];
    this.lastMarkdownLeaf = null;
    this.moduleSettings = cloneDefaultSettings();
  }

  getModuleId() {
    if (this.ctx.loadedModules) {
      for (const [id, modClass] of this.ctx.loadedModules.entries()) {
        if (modClass === this.constructor) return id;
      }
    }
    return MODULE_ID;
  }

  getModuleName() {
    const myId = this.getModuleId();
    const meta = this.ctx.discoveredModules?.get(myId);
    return meta?.name || DEFAULT_MODULE_NAME;
  }

  saveModuleSettings(allowFileSync = true) {
    try {
      this.moduleSettings = mergeSettings(this.moduleSettings);
      if (this.ctx.saveSettings) this.ctx.saveSettings();
      if (allowFileSync && this.moduleSettings.autoSyncConfigFile && this.moduleSettings.syncConfigPath) {
        void this.saveConfigToVaultFile(false);
      }
    } catch (_) {}
  }

  exportSettingsJson() {
    return JSON.stringify(
      {
        moduleId: this.getModuleId(),
        version: MODULE_VERSION,
        exportedAt: new Date().toISOString(),
        settings: mergeSettings(this.moduleSettings)
      },
      null,
      2
    );
  }

  downloadSettingsJson() {
    try {
      const json = this.exportSettingsJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `${MODULE_ID}-config-${dateStr}.json`;
      document.body?.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(`${this.getModuleName()}: Downloaded config JSON backup.`);
    } catch (err) {
      showNotice(`${this.getModuleName()}: Download failed: ${err.message}`);
    }
  }

  async importSettingsJson(rawJson, { notify = true, syncFile = true } = {}) {
    try {
      const parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
      this.moduleSettings = normalizeImportedSettings(parsed);
      this.saveModuleSettings(syncFile);
      await this.refreshAllWebViews();
      this.updateAllBadges();
      if (notify) {
        showNotice(`${this.getModuleName()}: Imported and applied config JSON.`);
      }
      return { ok: true };
    } catch (err) {
      if (notify) {
        showNotice(`${this.getModuleName()}: Invalid config JSON (${err.message}).`);
      }
      return { ok: false, error: err.message };
    }
  }

  async saveConfigToVaultFile(notify = true) {
    const adapter = this.ctx.app?.vault?.adapter;
    const rawPath = (this.moduleSettings.syncConfigPath || DEFAULT_SETTINGS.syncConfigPath)
      .replace(/\\/g, "/")
      .replace(/^\/+/, "");
    if (!adapter || !rawPath) {
      if (notify) showNotice(`${this.getModuleName()}: Vault adapter or config path unavailable.`);
      return { ok: false };
    }
    const lastSlash = rawPath.lastIndexOf("/");
    if (lastSlash > 0) {
      await this.ensureVaultFolder(rawPath.slice(0, lastSlash));
    }
    try {
      await adapter.write(rawPath, this.exportSettingsJson());
      if (notify) showNotice(`${this.getModuleName()}: Saved config JSON to "${rawPath}".`);
      return { ok: true, path: rawPath };
    } catch (err) {
      if (notify) showNotice(`${this.getModuleName()}: Failed saving config JSON: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async loadConfigFromVaultFile(notify = true) {
    const adapter = this.ctx.app?.vault?.adapter;
    const rawPath = (this.moduleSettings.syncConfigPath || DEFAULT_SETTINGS.syncConfigPath)
      .replace(/\\/g, "/")
      .replace(/^\/+/, "");
    if (!adapter || !rawPath) {
      if (notify) showNotice(`${this.getModuleName()}: Vault adapter or config path unavailable.`);
      return { ok: false };
    }
    try {
      if (!(await adapter.exists(rawPath))) {
        if (notify) showNotice(`${this.getModuleName()}: No config JSON found at "${rawPath}".`);
        return { ok: false };
      }
      const text = await adapter.read(rawPath);
      return await this.importSettingsJson(text, { notify, syncFile: false });
    } catch (err) {
      if (notify) showNotice(`${this.getModuleName()}: Failed loading config JSON: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async resetToDefaultSettings(notify = true) {
    this.moduleSettings = cloneDefaultSettings();
    this.saveModuleSettings(true);
    await this.refreshAllWebViews();
    this.updateAllBadges();
    if (notify) showNotice(`${this.getModuleName()}: Settings reset to defaults.`);
  }

  openModuleSettings() {
    const app = this.ctx.app;
    if (app?.setting) {
      app.setting.open();
      app.setting.openTabById(this.getModuleId());
    }
  }

  getWebviewUrl(view) {
    if (!view) return "";
    try {
      if (typeof view.webview?.getURL === "function") {
        const u = view.webview.getURL();
        if (u) return u;
      }
    } catch (_) {}
    return view.url || view.webview?.getAttribute?.("src") || "";
  }

  getActiveWebViewerView() {
    const activeLeaf = this.ctx.app?.workspace?.activeLeaf;
    const v = activeLeaf?.view;
    if (v && (v.getViewType?.() === "webviewer" || v.webview)) return v;
    return null;
  }

  start = async () => {
    const { app, registerCss, addCommand } = this.ctx;
    this.moduleSettings = mergeSettings(this.moduleSettings);
    if (this.moduleSettings.autoLoadConfigOnStartup && this.moduleSettings.syncConfigPath) {
      await this.loadConfigFromVaultFile(false);
    }

    if (registerCss) {
      this.cleanups.push(registerCss(MODULE_CSS));
    }

    // Settings tab registration
    try {
      if (app?.setting && PluginSettingTab) {
        const myId = this.getModuleId();
        const existingTab = app.setting.pluginTabs?.find((t) => t.id === myId);
        if (existingTab) {
          try {
            app.setting.removeSettingTab(existingTab);
          } catch (_) {}
        }
        this.settingTab = new YouTubeEnhancerSettingTab(app, null, this);
        app.setting.addSettingTab(this.settingTab);
        if (typeof app.setting.updatePluginSection === "function") {
          try {
            app.setting.updatePluginSection();
          } catch (_) {}
        }
        this.cleanups.push(() => {
          try {
            if (this.settingTab) app.setting.removeSettingTab(this.settingTab);
          } catch (_) {}
          this.settingTab = null;
        });
      }
    } catch (err) {
      console.error("[webviewer-youtube-enhancer] Settings tab error:", err);
    }

    // Register Obsidian Command Palette commands
    const regCmd = (cmd) => {
      if (typeof addCommand !== "function") return;
      const fullId = `${this.getModuleId()}-${cmd.id}`;
      addCommand({ ...cmd, id: fullId });
      this.registeredCommands.push(fullId);
    };

    const withActiveYt = (checking, actionFn) => {
      const view = this.getActiveWebViewerView();
      if (!view || !isYouTubeUrl(this.getWebviewUrl(view))) return false;
      if (!checking) void actionFn(view);
      return true;
    };

    regCmd({
      id: "open-controls",
      name: "YouTube Enhancer: Open controls for active Web Viewer tab",
      icon: "play-circle",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => new YouTubeEnhancerModal(app, this, v).open())
    });
    regCmd({
      id: "speed-up",
      name: "YouTube Enhancer: Increase playback speed",
      icon: "fast-forward",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, `stepSpeed(${this.moduleSettings.speedStep || 0.25})`))
    });
    regCmd({
      id: "speed-down",
      name: "YouTube Enhancer: Decrease playback speed",
      icon: "rewind",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, `stepSpeed(${-(this.moduleSettings.speedStep || 0.25)})`))
    });
    regCmd({
      id: "speed-reset",
      name: "YouTube Enhancer: Reset playback speed",
      icon: "rotate-ccw",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, `setSpeed(${this.moduleSettings.defaultSpeed || 1.0})`))
    });
    regCmd({
      id: "toggle-cinema",
      name: "YouTube Enhancer: Toggle Cinema Mode",
      icon: "tv",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "toggleCinema()"))
    });
    regCmd({
      id: "toggle-loop",
      name: "YouTube Enhancer: Toggle Video Loop",
      icon: "repeat",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "toggleLoop()"))
    });
    regCmd({
      id: "set-loop-a",
      name: "YouTube Enhancer: Set A-B Loop Start (Point A)",
      icon: "bookmark",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "setLoopA()"))
    });
    regCmd({
      id: "set-loop-b",
      name: "YouTube Enhancer: Set A-B Loop End (Point B)",
      icon: "bookmark",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "setLoopB()"))
    });
    regCmd({
      id: "clear-ab-loop",
      name: "YouTube Enhancer: Clear A-B Loop",
      icon: "x-circle",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "clearAbLoop()"))
    });
    regCmd({
      id: "toggle-pip",
      name: "YouTube Enhancer: Toggle Picture-in-Picture / Mini Player",
      icon: "picture-in-picture-2",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "togglePip()"))
    });
    regCmd({
      id: "capture-screenshot",
      name: "YouTube Enhancer: Capture clean video screenshot",
      icon: "camera",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "captureScreenshot()"))
    });
    regCmd({
      id: "insert-timestamp",
      name: "YouTube Enhancer: Insert timestamp link into active note",
      icon: "link",
      checkCallback: (checking) =>
        withActiveYt(checking, (v) => this.invokeGuestMethod(v, "insertTimestamp()"))
    });
    regCmd({
      id: "save-config-backup",
      name: "YouTube Enhancer: Save config backup to vault JSON file",
      icon: "download",
      callback: () => void this.saveConfigToVaultFile(true)
    });
    regCmd({
      id: "load-config-backup",
      name: "YouTube Enhancer: Load config backup from vault JSON file",
      icon: "upload",
      callback: () => void this.loadConfigFromVaultFile(true)
    });

    if (typeof this.ctx.removeCommand === "function") {
      this.cleanups.push(() => {
        for (const cid of this.registeredCommands) {
          try {
            this.ctx.removeCommand(cid);
          } catch (_) {}
        }
        this.registeredCommands = [];
      });
    }

    // Track Web Viewer leaves + last active Markdown leaf
    if (app?.workspace) {
      const onWorkspaceChange = () => {
        const active = app.workspace.activeLeaf;
        if (active?.view?.getViewType?.() === "markdown") {
          this.lastMarkdownLeaf = active;
        }
        this.scanAllLeaves();
      };
      const layoutRef = app.workspace.on("layout-change", onWorkspaceChange);
      const activeRef = app.workspace.on("active-leaf-change", onWorkspaceChange);
      this.cleanups.push(() => app.workspace.offref(layoutRef));
      this.cleanups.push(() => app.workspace.offref(activeRef));
      onWorkspaceChange();
    }

    // Lightweight active-tab state & pending action polling
    const timerScope = typeof window !== "undefined" ? window : globalThis;
    const pollTimer = timerScope.setInterval(() => {
      void this.pollActiveWebViewer();
    }, 900);
    this.cleanups.push(() => timerScope.clearInterval(pollTimer));
  };

  dispose = () => {
    for (const view of this.trackedViews) {
      this.detachFromView(view);
    }
    this.trackedViews.clear();
    for (const cleanup of this.cleanups) {
      try {
        cleanup();
      } catch (e) {
        console.error("[webviewer-youtube-enhancer] cleanup error:", e);
      }
    }
    this.cleanups.length = 0;
  };

  scanAllLeaves() {
    const workspace = this.ctx.app?.workspace;
    if (!workspace) return;
    workspace.iterateAllLeaves((leaf) => {
      const view = leaf?.view;
      if (view && (view.getViewType?.() === "webviewer" || view.webview)) {
        this.attachToView(view);
      }
    });
  }

  attachToView(view) {
    if (!view) return;
    const existing = this.viewBindings.get(view);
    if (existing && existing.webview === view.webview) return;
    if (existing) this.detachFromView(view);

    this.trackedViews.add(view);
    const viewCleanups = [];

    let actionBtn = null;
    let badgeEl = null;
    if (typeof view.addAction === "function") {
      actionBtn = view.addAction("play-circle", this.getModuleName(), () => {
        new YouTubeEnhancerModal(this.ctx.app, this, view).open();
      });
      setYouTubeIconSvg(actionBtn);
      actionBtn.addClass("wv-yt-action");
      applyTooltip(actionBtn, this.getModuleName());
      badgeEl = actionBtn.createSpan({ cls: "wv-yt-badge is-hidden", text: "" });
      viewCleanups.push(() => actionBtn?.remove());
    }

    const webview = view.webview;
    if (webview) {
      const onApply = () => {
        void this.applyEnhancerToLeaf(view);
      };
      const onConsole = (e) => {
        if (e?.message === "__OBS_YT_ENHANCER_WAKE__") {
          void this.syncFromWebview(view);
        }
      };

      webview.addEventListener("dom-ready", onApply);
      webview.addEventListener("did-navigate", onApply);
      webview.addEventListener("did-finish-load", onApply);
      webview.addEventListener("did-navigate-in-page", onApply);
      webview.addEventListener("console-message", onConsole);

      viewCleanups.push(() => {
        webview.removeEventListener("dom-ready", onApply);
        webview.removeEventListener("did-navigate", onApply);
        webview.removeEventListener("did-finish-load", onApply);
        webview.removeEventListener("did-navigate-in-page", onApply);
        webview.removeEventListener("console-message", onConsole);
      });
    }

    this.viewBindings.set(view, {
      webview,
      actionBtn,
      badgeEl,
      cleanups: viewCleanups
    });

    if (webview) {
      void this.applyEnhancerToLeaf(view);
    }
    this.updateViewBadge(view);
  }

  detachFromView(view) {
    const binding = this.viewBindings.get(view);
    if (!binding) return;
    for (const fn of binding.cleanups) {
      try {
        fn();
      } catch (_) {}
    }
    if (binding.webview) {
      const oldKey = this.webviewCssKeys.get(binding.webview);
      if (oldKey) {
        this.webviewCssKeys.delete(binding.webview);
        try {
          void binding.webview.removeInsertedCSS?.(oldKey);
        } catch (_) {}
      }
      try {
        void binding.webview.executeJavaScript?.("window.__obsYtEnhancerApi?.disable()");
      } catch (_) {}
    }
    this.viewBindings.delete(view);
  }

  async applyEnhancerToLeaf(view) {
    const webview = view?.webview;
    if (!webview) return;

    const url = this.getWebviewUrl(view);
    const isYt = isYouTubeUrl(url);

    // Clear previous inserted CSS if present
    const prevKey = this.webviewCssKeys.get(webview);
    if (prevKey && typeof webview.removeInsertedCSS === "function") {
      try {
        await webview.removeInsertedCSS(prevKey);
      } catch (_) {}
      this.webviewCssKeys.delete(webview);
    }

    if (!isYt || !this.moduleSettings.enabled) {
      if (typeof webview.executeJavaScript === "function") {
        try {
          await webview.executeJavaScript("window.__obsYtEnhancerApi?.disable()");
        } catch (_) {}
      }
      this.updateViewBadge(view);
      return;
    }

    if (typeof webview.insertCSS === "function") {
      const fullCss = `${GUEST_STATIC_CSS}\n${buildDistractionCss(this.moduleSettings)}`;
      try {
        const cssKey = await webview.insertCSS(fullCss);
        if (typeof cssKey === "string") {
          this.webviewCssKeys.set(webview, cssKey);
        }
      } catch (_) {}
    }

    if (typeof webview.executeJavaScript === "function") {
      const payload = buildGuestEnhancerPayload(this.moduleSettings);
      try {
        await webview.executeJavaScript(payload);
      } catch (_) {}
    }

    this.updateViewBadge(view);
  }

  async invokeGuestMethod(view, callExpr) {
    const webview = view?.webview;
    if (!webview || typeof webview.executeJavaScript !== "function") return null;
    try {
      const res = await webview.executeJavaScript(`window.__obsYtEnhancerApi?.${callExpr}`);
      await this.syncFromWebview(view);
      return res;
    } catch (_) {
      return null;
    }
  }

  async fetchGuestState(view) {
    return this.syncFromWebview(view);
  }

  async syncFromWebview(view) {
    const webview = view?.webview;
    if (!webview || typeof webview.executeJavaScript !== "function") return null;
    if (!isYouTubeUrl(this.getWebviewUrl(view))) return null;

    try {
      const state = await webview.executeJavaScript(
        "window.__obsYtEnhancerApi ? window.__obsYtEnhancerApi.getStateAndDrain() : null"
      );
      if (!state) return null;
      this.tabStates.set(webview, state);
      this.updateViewBadge(view);

      if (Array.isArray(state.actions) && state.actions.length > 0) {
        for (const act of state.actions) {
          await this.handleGuestAction(view, act);
        }
      }
      return state;
    } catch (_) {
      return null;
    }
  }

  async handleGuestAction(view, act) {
    if (!act || !act.type) return;
    if (act.type === "open-modal") {
      new YouTubeEnhancerModal(this.ctx.app, this, view).open();
    } else if (act.type === "open-settings") {
      this.openModuleSettings();
    } else if (act.type === "insert-timestamp") {
      await this.handleInsertTimestamp(act.payload);
    } else if (act.type === "capture-screenshot") {
      await this.handleCaptureScreenshot(view, act.payload);
    }
  }

  getTargetMarkdownView() {
    const app = this.ctx.app;
    if (!app?.workspace) return null;
    if (MarkdownView) {
      const activeMd = app.workspace.getActiveViewOfType?.(MarkdownView);
      if (activeMd?.editor) return activeMd;
    }
    const activeView = app.workspace.activeLeaf?.view;
    if (activeView?.getViewType?.() === "markdown" && activeView?.editor) {
      return activeView;
    }
    if (this.lastMarkdownLeaf?.view?.editor) {
      return this.lastMarkdownLeaf.view;
    }
    const mdLeaves = app.workspace.getLeavesOfType?.("markdown") || [];
    for (const leaf of mdLeaves) {
      if (leaf?.view?.editor) return leaf.view;
    }
    return null;
  }

  insertTextIntoTargetNote(text) {
    const mdView = this.getTargetMarkdownView();
    if (!mdView?.editor) return null;
    const editor = mdView.editor;
    editor.replaceSelection(`${text}\n`);
    return mdView.file?.basename || "active note";
  }

  async handleInsertTimestamp(meta) {
    if (!meta) return;
    const tpl = this.moduleSettings.timestampTemplate || DEFAULT_SETTINGS.timestampTemplate;
    const line = tpl
      .replace(/\{\{time\}\}/g, meta.timeFormatted || "0:00")
      .replace(/\{\{seconds\}\}/g, String(meta.timeSec || 0))
      .replace(/\{\{url\}\}/g, meta.url || "")
      .replace(/\{\{baseUrl\}\}/g, meta.baseUrl || "")
      .replace(/\{\{title\}\}/g, meta.title || "YouTube Video")
      .replace(/\{\{channel\}\}/g, meta.channel || "");

    const targetName = this.insertTextIntoTargetNote(line);
    if (targetName) {
      showNotice(`${this.getModuleName()}: Inserted [${meta.timeFormatted}] into "${targetName}".`);
      return;
    }
    try {
      await navigator.clipboard.writeText(line);
      showNotice(`${this.getModuleName()}: Copied timestamp [${meta.timeFormatted}] to clipboard.`);
    } catch (_) {
      showNotice(`${this.getModuleName()}: Could not insert or copy timestamp.`);
    }
  }

  async ensureVaultFolder(folderPath) {
    const adapter = this.ctx.app?.vault?.adapter;
    if (!adapter || !folderPath) return false;
    const parts = folderPath.replace(/\\/g, "/").split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      try {
        if (!(await adapter.exists(current))) {
          await adapter.mkdir(current);
        }
      } catch (_) {
        return false;
      }
    }
    return true;
  }

  async handleCaptureScreenshot(view, payload) {
    const webview = view?.webview;
    const actionMode = this.moduleSettings.screenshotAction || "clipboard-and-save";
    let pngBuffer = null;
    let nativeImg = null;

    // Preferred: Electron <webview>.capturePage(rect) avoids cross-origin canvas taint
    if (webview && typeof webview.capturePage === "function" && payload?.rect?.width > 0 && payload?.rect?.height > 0) {
      try {
        const rect = {
          x: Math.max(0, Math.round(payload.rect.x)),
          y: Math.max(0, Math.round(payload.rect.y)),
          width: Math.max(1, Math.round(payload.rect.width)),
          height: Math.max(1, Math.round(payload.rect.height))
        };
        nativeImg = await webview.capturePage(rect);
        if (nativeImg && !nativeImg.isEmpty?.()) {
          pngBuffer = nativeImg.toPNG();
        }
      } catch (_) {}
    }

    // Fallback to guest canvas DataURL if available
    if (!pngBuffer && payload?.fallbackDataUrl && payload.fallbackDataUrl.startsWith("data:image/png;base64,")) {
      try {
        const b64 = payload.fallbackDataUrl.slice("data:image/png;base64,".length);
        const raw = atob(b64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        pngBuffer = bytes;
        const nImgApi = getElectronNativeImage();
        if (nImgApi?.createFromDataURL) {
          nativeImg = nImgApi.createFromDataURL(payload.fallbackDataUrl);
        }
      } catch (_) {}
    }

    if (!pngBuffer) {
      showNotice(`${this.getModuleName()}: Unable to capture video frame.`);
      return;
    }

    let copied = false;
    if (actionMode === "clipboard" || actionMode === "clipboard-and-save") {
      try {
        const clip = getElectronClipboard();
        if (clip && nativeImg) {
          clip.writeImage(nativeImg);
          copied = true;
        } else if (typeof navigator !== "undefined" && navigator.clipboard?.write && typeof ClipboardItem === "function") {
          const blob = new Blob([pngBuffer], { type: "image/png" });
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          copied = true;
        }
      } catch (_) {}
    }

    let savedPath = "";
    if (actionMode === "save" || actionMode === "clipboard-and-save") {
      const adapter = this.ctx.app?.vault?.adapter;
      const folder = (this.moduleSettings.screenshotFolder || DEFAULT_SETTINGS.screenshotFolder).replace(/^\/+|\/+$/g, "");
      if (adapter && (await this.ensureVaultFolder(folder))) {
        const safeTitle = sanitizeFilename(payload?.title);
        const tsSlug = (payload?.timeFormatted || "0-00").replace(/:/g, "-");
        const fileName = `${safeTitle} (${tsSlug})-${Date.now().toString().slice(-4)}.png`;
        const fullPath = `${folder}/${fileName}`;
        try {
          const ab = pngBuffer.buffer.slice(pngBuffer.byteOffset, pngBuffer.byteOffset + pngBuffer.byteLength);
          await adapter.writeBinary(fullPath, ab);
          savedPath = fullPath;
          if (this.moduleSettings.insertScreenshotLink) {
            this.insertTextIntoTargetNote(`![[${fileName}]]`);
          }
        } catch (_) {}
      }
    }

    if (copied && savedPath) {
      showNotice(`${this.getModuleName()}: Screenshot copied & saved to ${savedPath}.`);
    } else if (savedPath) {
      showNotice(`${this.getModuleName()}: Screenshot saved to ${savedPath}.`);
    } else if (copied) {
      showNotice(`${this.getModuleName()}: Screenshot copied to clipboard.`);
    }
  }

  async pollActiveWebViewer() {
    const view = this.getActiveWebViewerView();
    if (view) {
      await this.syncFromWebview(view);
    }
  }

  updateViewBadge(view) {
    const binding = this.viewBindings.get(view);
    if (!binding || !binding.actionBtn || !binding.badgeEl) return;

    const isYt = isYouTubeUrl(this.getWebviewUrl(view)) && this.moduleSettings.enabled;
    const st = binding.webview ? this.tabStates.get(binding.webview) : null;

    binding.actionBtn.toggleClass("is-active", isYt);

    let badgeText = "";
    if (isYt && this.moduleSettings.showHeaderBadge !== false && st) {
      if (st.boostPercent > 100) {
        badgeText = `${st.boostPercent}%`;
      } else if (st.loopAbActive) {
        badgeText = "A-B";
      } else if (Math.abs((st.speed || 1) - 1) > 0.01) {
        badgeText = `${Number(st.speed).toFixed(2).replace(/\.00$/, "")}x`;
      }
    }

    binding.badgeEl.setText(badgeText);
    binding.badgeEl.toggleClass("is-hidden", !badgeText);

    if (isYt && st) {
      applyTooltip(
        binding.actionBtn,
        `${this.getModuleName()}: ${Number(st.speed || 1).toFixed(2).replace(/\.00$/, "")}x · Boost ${st.boostPercent || 100}%`
      );
    } else {
      applyTooltip(binding.actionBtn, this.getModuleName());
    }
  }

  updateAllBadges() {
    for (const view of this.trackedViews) {
      this.updateViewBadge(view);
    }
  }

  async refreshAllWebViews() {
    const tasks = [];
    for (const view of this.trackedViews) {
      tasks.push(this.applyEnhancerToLeaf(view));
    }
    await Promise.all(tasks);
  }
}

export {
  WebViewerYouTubeEnhancerModule as default,
  DEFAULT_SETTINGS,
  DEFAULT_FILTERS,
  FILTER_PRESETS,
  buildDistractionCss,
  buildGuestEnhancerPayload,
  normalizeImportedSettings,
  isYouTubeUrl,
  formatSeconds
};
