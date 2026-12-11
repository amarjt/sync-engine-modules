/*!
id: webviewer-youtube-enhancer
name: Web Viewer YouTube Enhancer
icon: play-circle
description: Enhancer for YouTube inside Obsidian Web Viewer with speed/volume wheel controls, A-B & full loop, cinema mode, auto-quality, codec preferences, mini-player/PiP, video filters, screenshot capture, distraction hiding, and timestamped Obsidian note linking.
version: 1.2.0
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
const MODULE_VERSION = "1.2.0";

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

const YOUTUBE_THEMES = {
  none: "YouTube Default",
  amoled: "AMOLED Pure Black",
  dracula: "Dracula",
  nord: "Nord",
  solarized: "Solarized Dark",
  obsidian: "Obsidian Dark"
};

const YOUTUBE_THEME_PALETTES = {
  amoled: { bg: "#000000", bg2: "#0a0a0c", text: "#f4f4f5", muted: "#a1a1aa", accent: "#ef4444" },
  dracula: { bg: "#282a36", bg2: "#21222c", text: "#f8f8f2", muted: "#6272a4", accent: "#bd93f9" },
  nord: { bg: "#2e3440", bg2: "#242933", text: "#eceff4", muted: "#9aa5b8", accent: "#88c0d0" },
  solarized: { bg: "#002b36", bg2: "#073642", text: "#eee8d5", muted: "#93a1a1", accent: "#268bd2" },
  obsidian: { bg: "#141418", bg2: "#1c1c22", text: "#e4e4e7", muted: "#9ca3af", accent: "#8b5cf6" }
};

const DEFAULT_SETTINGS = {
  enabled: true,
  showHeaderBadge: true,
  showPlayerBar: true,
  barPosition: "player",
  barCompact: false,
  barAutoCollapse: false,
  barShowSpeed: true,
  barShowLoop: true,
  barShowCinema: true,
  barShowPip: true,
  barShowFilters: true,
  barShowScreenshot: true,
  barShowReversePlaylist: true,
  barShowNote: true,

  // Playback & Audio
  autoApplySpeed: true,
  defaultSpeed: 1.0,
  rememberSpeedPerSession: true,
  speedStep: 0.25,
  autoVolumeEnabled: false,
  defaultVolumePercent: 80,
  defaultBoostPercent: 100,
  maxBoostPercent: 600,
  audioNormalizer: false,
  preferredQuality: "hd1080",
  blockAv1: false,
  blockVp9: false,
  disableAutoplay: true,
  autoLoop: false,
  autoPauseOnLoad: false,
  pauseOtherTabs: false,
  skipContinueWatching: true,

  // Wheel & Shortcuts
  wheelVolume: true,
  wheelVolumeStep: 5,
  wheelAllowBoost: false,
  wheelSpeed: true,
  keyboardShortcuts: true,
  ensureNativeShortcuts: true,

  // Visuals, Themes, Automation & Distractions
  youtubeTheme: "none",
  customYoutubeCss: "",
  autoCinemaMode: false,
  autoTheaterMode: false,
  autoExpandDescription: false,
  cinemaOpacity: 0.85,
  scrollMiniPlayer: false,
  redirectShortsToWatch: false,
  hideShorts: false,
  hideComments: false,
  hideRelated: false,
  hideEndScreens: false,
  hideMerchAndInfo: true,
  hideLiveChat: false,
  hideHeader: false,
  disableAmbientMode: true,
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
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("class", "svg-icon wv-yt-svg");

  const outer = document.createElementNS(ns, "path");
  outer.setAttribute(
    "d",
    "M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"
  );
  svg.appendChild(outer);

  const play = document.createElementNS(ns, "polygon");
  play.setAttribute("points", "10 9 15 12 10 15 10 9");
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

function extractYouTubeHostKind(rawUrl) {
  const host = extractHostname(rawUrl);
  if (!host) return null;
  if (host === "music.youtube.com" || host.endsWith(".music.youtube.com")) return "music";
  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtu.be" ||
    host === "youtube-nocookie.com"
  ) {
    return "youtube";
  }
  return null;
}

function isYouTubeUrl(rawUrl) {
  return extractYouTubeHostKind(rawUrl) === "youtube";
}

function isYouTubeMusicUrl(rawUrl) {
  return extractYouTubeHostKind(rawUrl) === "music";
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
  merged.defaultVolumePercent = Math.min(100, Math.max(0, Number(merged.defaultVolumePercent) ?? 80));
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
  if (settings.hideHeader) {
    chunks.push(`#masthead-container { display: none !important; } ytd-page-manager { margin-top: 0 !important; }`);
  }
  if (settings.disableAmbientMode !== false) {
    chunks.push(`#cinematics, #cinematics-container, ytd-watch-flexy #cinematics { display: none !important; }`);
  }
  const palette = YOUTUBE_THEME_PALETTES[settings.youtubeTheme];
  if (palette) {
    chunks.push(`
      html[dark], ytd-app, #page-manager, #columns, #primary, #secondary, #masthead-container, ytd-masthead {
        --yt-spec-base-background: ${palette.bg} !important;
        --yt-spec-raised-background: ${palette.bg2} !important;
        --yt-spec-menu-background: ${palette.bg2} !important;
        --yt-spec-text-primary: ${palette.text} !important;
        --yt-spec-text-secondary: ${palette.muted} !important;
        --yt-spec-call-to-action: ${palette.accent} !important;
        background-color: ${palette.bg} !important;
      }
      #__obs-yt-enhancer-bar:not(.is-player-pos) {
        background: ${palette.bg2} !important;
        border-color: rgba(255, 255, 255, 0.14) !important;
        color: ${palette.text} !important;
      }
    `);
  }
  if (settings.customYoutubeCss && typeof settings.customYoutubeCss === "string") {
    chunks.push(settings.customYoutubeCss);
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
html:not([dark]) #__obs-yt-enhancer-bar:not(.is-player-pos) {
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
html:not([dark]) #__obs-yt-enhancer-bar:not(.is-player-pos) .obs-yt-sep {
  background: rgba(0, 0, 0, 0.14);
}
.obs-yt-btn.is-btn-hidden,
.obs-yt-group.is-btn-hidden,
.obs-yt-sep.is-btn-hidden {
  display: none !important;
}
#movie_player .ytp-right-controls:has(#__obs-yt-enhancer-bar.is-player-pos:not(.is-hidden)) {
  width: auto !important;
  max-width: none !important;
  flex: 0 0 auto !important;
}
#movie_player .ytp-right-controls:has(#__obs-yt-enhancer-bar.is-player-pos:not(.is-hidden)) .ytp-right-controls-left,
#movie_player .ytp-right-controls:has(#__obs-yt-enhancer-bar.is-player-pos:not(.is-hidden)) .ytp-right-controls-right {
  height: 100% !important;
  align-items: center !important;
}
#movie_player .ytp-right-controls:has(#__obs-yt-enhancer-bar.is-player-pos:not(.is-hidden)) .ytp-button {
  height: 100% !important;
}
#movie_player .ytp-chrome-controls:has(#__obs-yt-enhancer-bar.is-player-pos:not(.is-hidden)) .ytp-left-controls {
  flex: 1 1 auto !important;
  min-width: 0 !important;
}
#__obs-yt-enhancer-bar.is-player-pos {
  display: inline-flex !important;
  flex-wrap: nowrap;
  align-items: stretch;
  gap: 0;
  height: 100%;
  margin: 0 4px 0 0 !important;
  padding: 0 4px 0 0 !important;
  border: none !important;
  border-radius: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
  color: #ffffff !important;
  font-family: "YouTube Noto", "YouTube Sans", "Roboto", Arial, Helvetica, sans-serif;
  font-size: 13px;
  font-weight: 500;
  z-index: 60;
  position: relative;
}
#__obs-yt-enhancer-bar.is-player-pos::after {
  content: "";
  width: 1px;
  height: 20px;
  align-self: center;
  margin-left: 6px;
  background: rgba(255, 255, 255, 0.22);
  pointer-events: none;
}
#__obs-yt-enhancer-bar.is-player-pos.is-compact {
  margin-right: 2px !important;
  padding-right: 2px !important;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-spacer,
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-sep {
  display: none !important;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn.obs-yt-has-icon .obs-yt-btn-label {
  display: none;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-group {
  gap: 0;
  height: 100%;
  align-items: center;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn {
  position: relative;
  height: 100%;
  min-width: 36px;
  padding: 0 6px;
  border: none;
  border-radius: 0;
  background: transparent;
  color: #ffffff;
  opacity: 0.94;
  font-size: 13px;
  font-weight: 500;
  text-shadow: 0 0 2px rgba(0, 0, 0, 0.8);
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.8));
  transition: opacity 0.2s cubic-bezier(0.05, 0, 0, 1), color 0.2s ease;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn::before {
  content: "";
  position: absolute;
  inset: 4px 1px;
  border-radius: 40px;
  background-color: transparent;
  pointer-events: none;
  transition: background-color 0.2s cubic-bezier(0.05, 0, 0, 1);
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn:hover {
  opacity: 1;
  color: #ffffff;
  background: transparent;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn:hover::before {
  background-color: var(--yt-sys-color-baseline--overlay-button-secondary, rgba(255, 255, 255, 0.1));
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn:active::before {
  background-color: var(--yt-sys-color-baseline--overlay-tonal-hover, rgba(255, 255, 255, 0.2));
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn svg {
  width: 21px;
  height: 21px;
}
#__obs-yt-enhancer-bar.is-player-pos.is-auto-collapse:not(:hover) > *:not(#__obs-yt-controls) {
  display: none !important;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn.is-active {
  background: transparent;
  border-color: transparent;
  color: #ff6b6b;
  opacity: 1;
  box-shadow: none;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn.is-active::before {
  background-color: rgba(255, 78, 69, 0.22);
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn.is-accent {
  background: transparent;
  border-color: transparent;
  color: #ddd6fe;
  opacity: 1;
  box-shadow: none;
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn.is-accent::before {
  background-color: rgba(167, 139, 250, 0.22);
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn[data-obs-tip]::after {
  bottom: calc(100% + 16px);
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
html:not([dark]) #__obs-yt-enhancer-bar:not(.is-player-pos) .obs-yt-btn:hover {
  background: rgba(0, 0, 0, 0.08);
}
.obs-yt-btn.is-active {
  background: rgba(239, 68, 68, 0.22);
  border-color: rgba(239, 68, 68, 0.65);
  color: #fca5a5;
}
html:not([dark]) #__obs-yt-enhancer-bar:not(.is-player-pos) .obs-yt-btn.is-active {
  background: rgba(220, 38, 38, 0.14);
  border-color: rgba(220, 38, 38, 0.55);
  color: #b91c1c;
}
.obs-yt-btn.is-accent {
  background: rgba(139, 92, 246, 0.22);
  border-color: rgba(139, 92, 246, 0.6);
  color: #ddd6fe;
}
html:not([dark]) #__obs-yt-enhancer-bar:not(.is-player-pos) .obs-yt-btn.is-accent {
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
.obs-yt-btn[data-obs-tip]::after {
  content: attr(data-obs-tip);
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%) translateY(3px);
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(28, 28, 28, 0.9);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  color: #eeeeee;
  font-family: "YouTube Noto", "YouTube Sans", "Roboto", Arial, Helvetica, sans-serif;
  font-size: 13px;
  font-weight: 500;
  line-height: 15px;
  text-shadow: 0 0 2px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  z-index: 99999;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.32);
  transition: opacity 0.15s cubic-bezier(0.05, 0, 0, 1), transform 0.15s cubic-bezier(0.05, 0, 0, 1);
}
.obs-yt-btn[data-obs-tip]:hover::after {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
#__obs-yt-enhancer-bar.is-player-pos .obs-yt-btn[data-obs-tip]::after {
  box-shadow: none;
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
.clickable-icon.wv-yt-action.is-active,
.view-action.wv-yt-action.is-active,
.wv-yt-action.is-active {
  color: var(--color-red);
  background-color: transparent !important;
  box-shadow: none !important;
}
.clickable-icon.wv-yt-action.is-active:hover,
.view-action.wv-yt-action.is-active:hover,
.wv-yt-action.is-active:hover {
  background-color: var(--background-modifier-hover) !important;
}
.wv-yt-action.is-non-yt {
  display: none !important;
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
.wv-yt-modal-shell {
  width: min(680px, 92vw) !important;
  max-width: 92vw !important;
}
.wv-yt-modal {
  padding: 6px 4px;
}
.wv-yt-card {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  margin-bottom: 12px;
}
.wv-yt-card-title {
  font-size: var(--font-ui-smaller);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  margin-bottom: 10px;
}
.wv-yt-quick-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.wv-yt-ab-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.wv-yt-settings-tab {
  box-sizing: border-box;
  display: block;
}
.modal.mod-settings .wv-yt-settings-tab {
  box-sizing: border-box;
  display: block;
}
.wv-yt-modal .setting-item {
  border-top: 1px solid var(--background-modifier-border);
  padding: 10px 0;
}
.wv-yt-modal .setting-item:first-child {
  border-top: none;
  padding-top: 2px;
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
.wv-yt-gpu-warning {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 8px;
  margin-bottom: 12px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.45);
  font-size: var(--font-ui-smaller);
  line-height: 1.35;
}
.wv-yt-gpu-warning-btn {
  flex-shrink: 0;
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
      qualityLockedTarget: null,
      qualityLockUntil: 0,
      qualityWaitCount: 0,
      autoplayHandledFor: null,
      cinemaAppliedFor: null,
      theaterAppliedFor: null,
      descExpandedFor: null,
      pausedOnLoadFor: null,
      volumeAppliedFor: null,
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
      if (h === "music.youtube.com" || h.endsWith(".music.youtube.com")) return false;
      return h === "youtube.com" || h === "m.youtube.com" || h === "youtu.be" || h === "youtube-nocookie.com";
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
          const transformVal = f.flipH ? "scaleX(-1) translateZ(0)" : "translateZ(0)";
          rules.push(
            "video.html5-main-video { filter: " + filterVal + " !important; transform: " + transformVal + " !important; }"
          );
        } else {
          rules.push("video.html5-main-video { transform: translateZ(0); backface-visibility: hidden; }");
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

    const QUALITY_PIXELS = {
      highres: 4320,
      hd2160: 2160,
      hd1440: 1440,
      hd1080: 1080,
      hd720: 720,
      large: 480,
      medium: 360,
      small: 240,
      tiny: 144
    };

    const applyPreferredQuality = () => {
      const target = state.config.preferredQuality || "auto";
      const vid = getVideoId();
      if (!vid) return;
      const key = vid + "|" + target;
      const player = getPlayer();
      if (!player || typeof player.getAvailableQualityLevels !== "function") return;

      if (target === "auto") {
        if (state.qualityAppliedFor !== key) {
          try {
            if (typeof player.setPlaybackQualityRange === "function") {
              player.setPlaybackQualityRange("tiny", "highres");
            }
            if (typeof player.setPlaybackQuality === "function") {
              player.setPlaybackQuality("auto");
            }
          } catch (_) {}
          state.qualityAppliedFor = key;
          state.qualityLockedTarget = null;
          state.qualityLockUntil = 0;
        }
        return;
      }

      if (state.qualityAppliedFor === key) {
        // Guard first 5 seconds after load against YouTube reverting preferred quality to Auto/highres
        if (state.qualityLockedTarget && state.qualityLockUntil > Date.now()) {
          try {
            const curPref = typeof player.getPreferredQuality === "function" ? player.getPreferredQuality() : "";
            if (curPref && curPref !== state.qualityLockedTarget && (curPref === "auto" || curPref === "highres")) {
              player.setPlaybackQualityRange?.(state.qualityLockedTarget, state.qualityLockedTarget);
              player.setPlaybackQuality?.(state.qualityLockedTarget);
            }
          } catch (_) {}
        }
        return;
      }

      try {
        const avail = player.getAvailableQualityLevels() || [];
        if (!avail.length) return;
        const order = ["highres", "hd2160", "hd1440", "hd1080", "hd720", "large", "medium", "small", "tiny"];
        const startIdx = Math.max(0, order.indexOf(target));
        const targetIsHd = startIdx >= 0 && startIdx <= 4;
        const hasHdReady = avail.some((q) => ["highres", "hd2160", "hd1440", "hd1080", "hd720"].includes(q));
        if (targetIsHd && !hasHdReady && (state.qualityWaitCount || 0) < 8) {
          state.qualityWaitCount = (state.qualityWaitCount || 0) + 1;
          return;
        }
        let chosen = null;
        for (let i = startIdx; i < order.length; i++) {
          if (avail.includes(order[i])) {
            chosen = order[i];
            break;
          }
        }
        if (!chosen) chosen = avail.find((q) => q !== "auto") || avail[0];
        if (chosen && chosen !== "auto") {
          try {
            const px = QUALITY_PIXELS[chosen] || 1080;
            const now = Date.now();
            localStorage.setItem(
              "yt-player-quality",
              JSON.stringify({
                data: JSON.stringify({ quality: px, previousQuality: 0 }),
                expiration: now + 2592000000,
                creation: now
              })
            );
          } catch (_) {}
          if (typeof player.setPlaybackQualityRange === "function") {
            player.setPlaybackQualityRange(chosen, chosen);
          }
          if (typeof player.setPlaybackQuality === "function") {
            player.setPlaybackQuality(chosen);
          }
          state.qualityAppliedFor = key;
          state.qualityLockedTarget = chosen;
          state.qualityLockUntil = Date.now() + 5000;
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

    const toggleCinemaMode = (forceVal, notify = true) => {
      const next = typeof forceVal === "boolean" ? forceVal : !state.cinemaMode;
      state.cinemaMode = next;
      let backdrop = document.getElementById("__obs-yt-cinema-backdrop");
      if (!backdrop) {
        backdrop = document.createElement("div");
        backdrop.id = "__obs-yt-cinema-backdrop";
        backdrop.addEventListener("click", () => toggleCinemaMode(false, true));
        document.body?.appendChild(backdrop);
      }
      document.documentElement.classList.toggle("obs-yt-cinema-active", next);
      syncDynamicSheet();
      if (notify) showHud(next ? "Cinema Mode: ON" : "Cinema Mode: OFF");
      updateToolbarUi();
    };

    const enforceWatchAutomations = () => {
      if (location.pathname !== "/watch") return;
      const vid = getVideoId() || "watch";

      if (state.config.autoCinemaMode && state.cinemaAppliedFor !== vid) {
        state.cinemaAppliedFor = vid;
        toggleCinemaMode(true, false);
      }

      if (state.config.autoTheaterMode && state.theaterAppliedFor !== vid) {
        const flexy = document.querySelector("ytd-watch-flexy");
        if (flexy) {
          if (!flexy.hasAttribute("theater")) {
            const sizeBtn = document.querySelector(".ytp-size-button");
            if (sizeBtn) {
              sizeBtn.click();
              state.theaterAppliedFor = vid;
            }
          } else {
            state.theaterAppliedFor = vid;
          }
        }
      }

      if (state.config.autoExpandDescription && state.descExpandedFor !== vid) {
        const expander = document.querySelector("#description-inline-expander, ytd-text-inline-expander");
        if (expander) {
          if (expander.hasAttribute("is-expanded")) {
            state.descExpandedFor = vid;
          } else {
            const expandBtn = expander.querySelector("#expand, tp-yt-paper-button#expand");
            if (expandBtn) {
              expandBtn.click();
              state.descExpandedFor = vid;
            }
          }
        }
      }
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
      settings: [
        { d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" },
        { tag: "circle", cx: "12", cy: "12", r: "3" }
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
      if (iconKey && text) {
        b.classList.add("obs-yt-has-icon");
      }
      if (text) {
        const sp = document.createElement("span");
        sp.className = "obs-yt-btn-label";
        sp.textContent = text;
        b.appendChild(sp);
      }
      b.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      b.addEventListener("mouseup", (e) => {
        e.stopPropagation();
      });
      b.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.blur();
        onClick(e);
        getPlayer()?.focus?.({ preventScroll: true });
      });
      return b;
    };

    const ensureToolbar = () => {
      if (location.pathname !== "/watch") {
        const old = document.getElementById("__obs-yt-enhancer-bar");
        if (old) old.classList.add("is-hidden");
        return;
      }
      const barPos = state.config.barPosition || (state.config.showPlayerBar === false ? "hidden" : "player");
      const rightControls = document.querySelector("#movie_player .ytp-right-controls, #movie_player .ytp-chrome-controls .ytp-right-controls");
      const below = document.querySelector("ytd-watch-flexy #below");
      const wantPlayerBar = barPos === "player" && !!rightControls;
      const targetParent = wantPlayerBar ? rightControls : below;
      if (!targetParent) return;

      const barVer = "v4";
      let bar = document.getElementById("__obs-yt-enhancer-bar");
      if (bar && bar.getAttribute("data-obs-bar-ver") !== barVer) {
        bar.remove();
        bar = null;
      }
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "__obs-yt-enhancer-bar";
        bar.setAttribute("data-obs-bar-ver", barVer);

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
          mkBtn("__obs-yt-controls", "Open YouTube Enhancer Settings & Controls", "settings", "", () => queueAction("open-modal", {}))
        );

        targetParent.prepend(bar);
      } else if (bar.parentElement !== targetParent || (wantPlayerBar && targetParent.firstElementChild !== bar)) {
        targetParent.prepend(bar);
      }

      const shouldHideBar =
        !state.config.enabled || state.config.showPlayerBar === false || barPos === "hidden";
      bar.classList.toggle("is-hidden", shouldHideBar);
      bar.classList.toggle("is-compact", !!state.config.barCompact);
      bar.classList.toggle("is-player-pos", wantPlayerBar);
      bar.classList.toggle("is-auto-collapse", wantPlayerBar && !!state.config.barAutoCollapse);

      const setVis = (id, show) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle("is-btn-hidden", show === false);
      };
      const sg = document.getElementById("__obs-yt-speed-val")?.parentElement;
      if (sg) sg.classList.toggle("is-btn-hidden", state.config.barShowSpeed === false);
      const lg = document.getElementById("__obs-yt-loop")?.parentElement;
      if (lg) lg.classList.toggle("is-btn-hidden", state.config.barShowLoop === false);
      setVis("__obs-yt-cinema", state.config.barShowCinema);
      setVis("__obs-yt-pip", state.config.barShowPip);
      setVis("__obs-yt-filter", state.config.barShowFilters);
      setVis("__obs-yt-shot", state.config.barShowScreenshot);
      setVis("__obs-yt-rev-pl", state.config.barShowReversePlaylist);
      setVis("__obs-yt-note", state.config.barShowNote);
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
          if (state.config.autoApplySpeed !== false) {
            applyPlaybackSpeed(state.currentSpeed, false);
          }
          if (state.config.autoVolumeEnabled) {
            const vid = getVideoId() || "watch";
            if (state.volumeAppliedFor !== vid) {
              state.volumeAppliedFor = vid;
              video.volume = Math.min(1, Math.max(0, (Number(state.config.defaultVolumePercent) || 80) / 100));
            }
          }
          applyPreferredQuality();
          enforceDisableAutoplay();
          enforceWatchAutomations();
        });

        video.addEventListener("playing", () => {
          if (!state.config.enabled) return;
          if (state.config.autoPauseOnLoad) {
            const vid = getVideoId() || "watch";
            if (state.pausedOnLoadFor !== vid) {
              state.pausedOnLoadFor = vid;
              video.pause();
              showHud("Auto-Paused");
            }
          }
          applyPreferredQuality();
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
        if (state.config.autoApplySpeed !== false) {
          applyPlaybackSpeed(state.currentSpeed, false);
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
        state.qualityWaitCount = 0;
        state.autoplayHandledFor = null;
        state.cinemaAppliedFor = null;
        state.theaterAppliedFor = null;
        state.descExpandedFor = null;
        state.pausedOnLoadFor = null;
        state.volumeAppliedFor = null;
        state.loopA = null;
        state.loopB = null;
        state.loopAbActive = false;
        state.loopVideo = !!state.config.autoLoop;
        if (state.config.autoApplySpeed !== false && !state.config.rememberSpeedPerSession) {
          state.currentSpeed = state.config.defaultSpeed || 1.0;
        }
      }

      ensureToolbar();
      hookVideoElement();
      applyPreferredQuality();
      enforceDisableAutoplay();
      enforceWatchAutomations();
      syncMiniPlayerClass();
    };

    const tickMaintenance = () => {
      if (!state.config.enabled) return;
      ensureToolbar();
      hookVideoElement();
      applyPreferredQuality();
      enforceDisableAutoplay();
      enforceWatchAutomations();

      if (state.config.autoSkipAds) {
        try {
          const skip = document.querySelector(
            ".ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, button[id^='skip-button']"
          );
          if (skip) skip.click();
        } catch (_) {}
      }

      if (state.config.skipContinueWatching !== false) {
        try {
          const confirmBtn = document.querySelector(
            "yt-confirm-dialog-renderer #confirm-button button, yt-confirm-dialog-renderer tp-yt-paper-button#confirm-button"
          );
          const dialog = confirmBtn?.closest?.("yt-confirm-dialog-renderer");
          if (dialog && dialog.offsetParent !== null) {
            confirmBtn.click();
          }
        } catch (_) {}
      }
    };

    const handleGuestEnhancerKey = (key, shiftKey, altKey) => {
      if (!state.config.enabled || !state.config.keyboardShortcuts) return false;
      const k = String(key || "");
      const low = k.toLowerCase();
      if (k === "[" && !altKey && !shiftKey) {
        applyPlaybackSpeed(state.currentSpeed - (state.config.speedStep || 0.25), true);
        return true;
      }
      if (k === "]" && !altKey && !shiftKey) {
        applyPlaybackSpeed(state.currentSpeed + (state.config.speedStep || 0.25), true);
        return true;
      }
      if (k === "\\\\" && !altKey && !shiftKey) {
        applyPlaybackSpeed(state.config.defaultSpeed || 1.0, true);
        return true;
      }
      if (low === "c" && altKey && !shiftKey) {
        toggleCinemaMode();
        return true;
      }
      if (low === "l" && shiftKey && !altKey) {
        toggleLoop();
        return true;
      }
      if (low === "a" && shiftKey && !altKey) {
        setLoopPointA();
        return true;
      }
      if (low === "b" && shiftKey && !altKey) {
        setLoopPointB();
        return true;
      }
      if (low === "x" && shiftKey && !altKey) {
        clearAbLoop();
        return true;
      }
      if (low === "p" && altKey && !shiftKey) {
        void togglePipOrMini();
        return true;
      }
      if (low === "s" && altKey && !shiftKey) {
        requestScreenshot();
        return true;
      }
      if (low === "n" && altKey && !shiftKey) {
        requestTimestampNote();
        return true;
      }
      return false;
    };

    const handleGuestNativeKey = (key, shiftKey) => {
      const player = getPlayer();
      const video = getVideo();
      if (!video) return false;
      const k = String(key || "");
      const low = k.toLowerCase();
      player?.focus?.({ preventScroll: true });
      if ((k === " " || low === "k") && !shiftKey) {
        if (video.paused) void video.play();
        else video.pause();
        return true;
      }
      if (k === "ArrowLeft" && !shiftKey) {
        video.currentTime = Math.max(0, video.currentTime - 5);
        return true;
      }
      if (k === "ArrowRight" && !shiftKey) {
        video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 5);
        return true;
      }
      if (low === "j" && !shiftKey) {
        video.currentTime = Math.max(0, video.currentTime - 10);
        return true;
      }
      if (low === "l" && !shiftKey) {
        video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10);
        return true;
      }
      if (k === "ArrowUp" && !shiftKey) {
        video.muted = false;
        video.volume = Math.min(1, video.volume + 0.05);
        showHud("Volume: " + Math.round(video.volume * 100) + "%");
        return true;
      }
      if (k === "ArrowDown" && !shiftKey) {
        video.volume = Math.max(0, video.volume - 0.05);
        showHud("Volume: " + Math.round(video.volume * 100) + "%");
        return true;
      }
      if (k === "Home" && !shiftKey) {
        video.currentTime = 0;
        return true;
      }
      if (k === "End" && !shiftKey && Number.isFinite(video.duration)) {
        video.currentTime = video.duration;
        return true;
      }
      if (low === "m" && !shiftKey) {
        video.muted = !video.muted;
        showHud(video.muted ? "Muted" : "Unmuted");
        return true;
      }
      if (low === "f" && !shiftKey) {
        document.querySelector(".ytp-fullscreen-button")?.click();
        setTimeout(() => getPlayer()?.focus?.({ preventScroll: true }), 40);
        return true;
      }
      if (k === "Escape" && !shiftKey) {
        if (document.fullscreenElement) {
          void document.exitFullscreen?.();
          return true;
        }
        if (player?.classList?.contains("ytp-fullscreen")) {
          document.querySelector(".ytp-fullscreen-button")?.click();
          setTimeout(() => getPlayer()?.focus?.({ preventScroll: true }), 40);
          return true;
        }
        return false;
      }
      if (low === "t" && !shiftKey) {
        document.querySelector(".ytp-size-button")?.click();
        return true;
      }
      if (low === "c" && !shiftKey) {
        document.querySelector(".ytp-subtitles-button")?.click();
        return true;
      }
      if (low === "i" && !shiftKey) {
        document.querySelector(".ytp-miniplayer-button")?.click();
        return true;
      }
      if (k.length === 1 && k >= "0" && k <= "9" && !shiftKey && Number.isFinite(video.duration)) {
        video.currentTime = (Number(k) / 10) * video.duration;
        return true;
      }
      if (k === "<" || (k === "," && shiftKey)) {
        applyPlaybackSpeed(state.currentSpeed - 0.25, true);
        return true;
      }
      if (k === ">" || (k === "." && shiftKey)) {
        applyPlaybackSpeed(state.currentSpeed + 0.25, true);
        return true;
      }
      return false;
    };

    state.handlers = {
      handleNavigation,
      tickMaintenance,
      syncMiniPlayerClass,
      applyPlaybackSpeed,
      toggleCinemaMode,
      toggleLoop,
      setLoopPointA,
      setLoopPointB,
      clearAbLoop,
      togglePipOrMini,
      requestScreenshot,
      requestTimestampNote,
      handleGuestNativeKey,
      handleGuestEnhancerKey,
      getPlayer,
      getVideo,
      showHud
    };

    if (!state.installed) {
      state.installed = true;

      // Mouse wheel over player for Volume / Boost & Speed
      document.addEventListener(
        "wheel",
        (e) => {
          const h = state.handlers;
          if (!state.config.enabled || !h) return;
          const playerEl = e.target && e.target.closest ? e.target.closest(".html5-video-player") : null;
          if (!playerEl) return;
          const video = h.getVideo();
          if (!video) return;

          if (e.shiftKey && state.config.wheelSpeed) {
            e.preventDefault();
            e.stopPropagation();
            const step = state.config.speedStep || 0.25;
            const dir = e.deltaY < 0 ? 1 : -1;
            h.applyPlaybackSpeed(state.currentSpeed + dir * step, true);
            return;
          }

          if (!e.shiftKey && state.config.wheelVolume) {
            e.preventDefault();
            e.stopPropagation();
            const step = (Number(state.config.wheelVolumeStep) || 5) / 100;
            const dir = e.deltaY < 0 ? 1 : -1;
            if (dir > 0) {
              video.muted = false;
              video.volume = Math.min(1, video.volume + step);
            } else {
              video.volume = Math.max(0, video.volume - step);
            }
            h.showHud("Volume: " + Math.round((video.muted ? 0 : video.volume) * 100) + "%");
          }
        },
        { passive: false, capture: true }
      );

      // In-page keyboard shortcuts (non-conflicting with YouTube native keys + fullscreen/focus rescue)
      document.addEventListener(
        "keydown",
        (e) => {
          const h = state.handlers;
          if (!state.config.enabled || !h) return;
          const t = e.target;
          if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
          if (e.ctrlKey || e.metaKey) return;

          if (h.handleGuestEnhancerKey?.(e.key, e.shiftKey, e.altKey)) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }

          if (e.altKey) return;

          if (state.config.ensureNativeShortcuts !== false && location.pathname === "/watch") {
            const player = h.getPlayer();
            const video = h.getVideo();
            if (player && video) {
              const focusedOnPlayer = t === player || document.activeElement === player;
              const inVolPanel = Boolean(t && t.closest && t.closest(".ytp-volume-panel"));
              const isFullscreen =
                Boolean(document.fullscreenElement) || state.isFullscreen || player.classList.contains("ytp-fullscreen");
              // Rescue native shortcuts when focus drifted onto inner divs, toolbar buttons, or fullscreen chrome
              if ((!focusedOnPlayer && !inVolPanel) || (e.key === "Escape" && isFullscreen && !document.fullscreenElement)) {
                if (h.handleGuestNativeKey?.(e.key, e.shiftKey)) {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }
            }
          }
        },
        true
      );

      // Keep focus on #movie_player when clicking the Fullscreen toggle button
      document.addEventListener(
        "click",
        (e) => {
          if (e.target && e.target.closest && e.target.closest(".ytp-fullscreen-button")) {
            setTimeout(() => state.handlers?.getPlayer?.()?.focus?.({ preventScroll: true }), 40);
            setTimeout(() => state.handlers?.getPlayer?.()?.focus?.({ preventScroll: true }), 180);
          }
        },
        true
      );

      // Scroll Mini Player listener
      window.addEventListener(
        "scroll",
        () => {
          const h = state.handlers;
          if (!state.config.enabled || !state.config.scrollMiniPlayer || location.pathname !== "/watch") {
            if (state.miniScrolled) {
              state.miniScrolled = false;
              h?.syncMiniPlayerClass?.();
            }
            return;
          }
          const playerWrapper = document.querySelector("ytd-watch-flexy #player");
          if (!playerWrapper) return;
          const rect = playerWrapper.getBoundingClientRect();
          const shouldFloat = rect.bottom < 40;
          if (shouldFloat !== state.miniScrolled) {
            state.miniScrolled = shouldFloat;
            h?.syncMiniPlayerClass?.();
          }
        },
        { passive: true }
      );

      document.addEventListener("fullscreenchange", () => {
        state.isFullscreen = !!document.fullscreenElement;
        state.handlers?.syncMiniPlayerClass?.();
        setTimeout(() => state.handlers?.getPlayer?.()?.focus?.({ preventScroll: true }), 40);
        setTimeout(() => state.handlers?.getPlayer?.()?.focus?.({ preventScroll: true }), 180);
      });

      window.addEventListener("yt-navigate-finish", () => setTimeout(() => state.handlers?.handleNavigation?.(), 80));
      window.addEventListener("yt-page-data-updated", () => setTimeout(() => state.handlers?.handleNavigation?.(), 120));
    }

    if (state.maintTimer) clearInterval(state.maintTimer);
    state.maintTimer = setInterval(() => state.handlers?.tickMaintenance?.(), 900);

    applyCodecPatch();
    syncDynamicSheet();
    handleNavigation();

    const detectSoftwareRenderer = () => {
      if (typeof state.isSoftwareRenderer === "boolean") return state.isSoftwareRenderer;
      try {
        const c = document.createElement("canvas");
        const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
        if (!gl) {
          state.isSoftwareRenderer = true;
          return true;
        }
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        const r = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
        state.isSoftwareRenderer = /swiftshader|llvmpipe|software|microsoft basic render/i.test(r);
      } catch (_) {
        state.isSoftwareRenderer = false;
      }
      return state.isSoftwareRenderer;
    };

    // Guest control API invoked by Obsidian host
    window.__obsYtEnhancerApi = {
      getStateAndDrain: () => {
        const actions = state.pendingActions.splice(0, state.pendingActions.length);
        const video = getVideo();
        const player = getPlayer();
        const meta = getVideoMeta();
        const pq = typeof video?.getVideoPlaybackQuality === "function" ? video.getVideoPlaybackQuality() : null;
        const qualityLabel = typeof player?.getPlaybackQualityLabel === "function" ? player.getPlaybackQualityLabel() : "";
        return {
          isWatch: location.pathname === "/watch",
          playing: Boolean(video && !video.paused && !video.ended),
          meta,
          videoWidth: video?.videoWidth || 0,
          videoHeight: video?.videoHeight || 0,
          qualityLabel: qualityLabel || "",
          droppedFrames: pq?.droppedVideoFrames || 0,
          totalFrames: pq?.totalVideoFrames || 0,
          isSoftwareRenderer: detectSoftwareRenderer(),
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
      pause: () => {
        const v = getVideo();
        if (v && !v.paused) v.pause();
      },
      focusPlayer: () => getPlayer()?.focus?.({ preventScroll: true }),
      handleNativeKey: (key, shiftKey) => state.handlers?.handleGuestNativeKey?.(key, shiftKey) || false,
      handleEnhancerKey: (key, shiftKey, altKey) =>
        state.handlers?.handleGuestEnhancerKey?.(key, shiftKey, altKey) || false,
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

  onClose() {
    const wv = this.module.resolveWebview(this.leafView);
    if (wv && typeof wv.focus === "function") {
      try {
        wv.focus();
      } catch (_) {}
    }
  }

  async refreshState() {
    this.guestState = await this.module.fetchGuestState(this.leafView);
  }

  render() {
    const { contentEl, titleEl, modalEl } = this;
    this.module.ensureCssInDocument(contentEl?.ownerDocument);
    modalEl?.addClass?.("wv-yt-modal-shell");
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
    const resStr =
      st?.videoWidth && st?.videoHeight
        ? `${st.videoWidth}×${st.videoHeight}${st.qualityLabel ? ` (${st.qualityLabel})` : ""} · ${st.droppedFrames || 0} dropped`
        : "";
    textCol.createDiv({
      cls: "wv-yt-subtitle",
      text: st?.meta?.channel
        ? `${st.meta.channel}${resStr ? ` · ${resStr}` : ""} · ${st.meta.timeFormatted} / ${st.meta.durationFormatted}`
        : isYt
          ? resStr || "Ready on YouTube"
          : "Navigate to youtube.com to activate player controls"
    });

    const settingsBtn = header.createEl("button", {
      cls: "clickable-icon wv-yt-settings-btn",
      attr: { "aria-label": "Open Web Viewer YouTube Enhancer settings" }
    });
    if (typeof setIcon === "function") {
      setIcon(settingsBtn, "settings");
    } else {
      settingsBtn.setText("Settings");
    }
    applyTooltip(settingsBtn, "Open full Web Viewer YouTube Enhancer settings");
    settingsBtn.addEventListener("click", () => {
      this.close();
      this.module.openModuleSettings();
    });

    if (st?.isSoftwareRenderer) {
      const warn = contentEl.createDiv({ cls: "wv-yt-gpu-warning" });
      warn.createDiv({
        text: "Software GPU rendering detected (Obsidian Hardware Acceleration is OFF). Enable Hardware Acceleration in Obsidian Settings and restart for sharp 60fps playback, or force lightweight H.264."
      });
      const h264Active = !!(this.module.moduleSettings.blockAv1 && this.module.moduleSettings.blockVp9);
      const fixBtn = warn.createEl("button", {
        cls: `wv-yt-gpu-warning-btn ${h264Active ? "" : "mod-cta"}`,
        text: h264Active ? "H.264 Active" : "Use Smooth H.264"
      });
      applyTooltip(fixBtn, "Block AV1 & VP9 codecs so CPU decodes H.264 smoothly");
      fixBtn.disabled = h264Active;
      fixBtn.addEventListener("click", async () => {
        this.module.moduleSettings.blockAv1 = true;
        this.module.moduleSettings.blockVp9 = true;
        this.module.saveModuleSettings();
        await this.module.refreshAllWebViews();
        try {
          this.module.resolveWebview(this.leafView)?.reload?.();
        } catch (_) {}
        this.render();
      });
    }

    // Tabs
    const tabs = contentEl.createDiv({ cls: "wv-yt-tabs" });
    const tabDefs = [
      { id: "playback", label: "Controls" },
      { id: "automation", label: "Automation" },
      { id: "filters", label: "Themes & Filters" },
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
    } else if (this.activeTab === "automation") {
      this.renderAutomationTab(contentEl);
    } else if (this.activeTab === "filters") {
      this.renderFiltersTab(contentEl, st, isYt);
    } else {
      this.renderDistractionsTab(contentEl);
    }
  }

  renderAutomationTab(container) {
    const s = this.module.moduleSettings;
    const card = container.createDiv({ cls: "wv-yt-card" });
    card.createDiv({ cls: "wv-yt-card-title", text: "Automatic Behavior" });
    const addToggle = (name, desc, key) => {
      new Setting(card)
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

    addToggle("Auto Cinema Mode", "Automatically dim the page around the player when a video loads.", "autoCinemaMode");
    addToggle("Auto Theater Mode", "Automatically expand YouTube's player to wide Theater Mode on watch pages.", "autoTheaterMode");
    addToggle("Auto Loop Videos", "Automatically enable video Loop whenever a video loads.", "autoLoop");
    addToggle("Auto Pause on Video Load", "Automatically pause videos when opened until you press Play.", "autoPauseOnLoad");
    addToggle("Pause Other YouTube Tabs", "Pause playback in other YouTube Web Viewer tabs when a video plays.", "pauseOtherTabs");
    addToggle("Skip \"Continue Watching?\" Dialog", "Automatically dismiss YouTube's idle pause confirmation prompt.", "skipContinueWatching");
    addToggle("Auto Expand Description", "Automatically expand the video description and chapters on watch pages.", "autoExpandDescription");
    addToggle("Auto Apply Default Speed", "Automatically set your preferred default speed when videos load.", "autoApplySpeed");
    addToggle("Auto Apply Default Volume", "Automatically set starting volume (%) when videos load.", "autoVolumeEnabled");
    addToggle("Auto Floating Mini-Player on Scroll", "Pin player to bottom-right when scrolling down.", "scrollMiniPlayer");
    addToggle("Disable YouTube Autoplay", "Automatically turn off Up Next autoplay.", "disableAutoplay");
  }

  renderPlaybackTab(container, st, isYt) {
    const speed = st?.speed ?? this.module.moduleSettings.defaultSpeed ?? 1.0;
    const vol = st?.volumePercent ?? 100;
    const abText = st?.loopAbActive
      ? `${formatSeconds(st.loopA)}–${formatSeconds(st.loopB)}`
      : st?.loopVideo
        ? "Full Loop"
        : "Off";

    const grid = container.createDiv({ cls: "wv-yt-stats-grid" });
    const addCardStat = (val, lbl) => {
      const c = grid.createDiv({ cls: "wv-yt-stat-card" });
      c.createDiv({ cls: "wv-yt-stat-val", text: val });
      c.createDiv({ cls: "wv-yt-stat-label", text: lbl });
    };
    addCardStat(`${Number(speed).toFixed(2).replace(/\.00$/, "")}x`, "Speed");
    addCardStat(`${vol}%`, "Volume");
    addCardStat(abText, "Loop State");

    // Card 1: Playback Speed
    const speedCard = container.createDiv({ cls: "wv-yt-card" });
    speedCard.createDiv({ cls: "wv-yt-card-title", text: "Playback Speed" });
    const speedRow = speedCard.createDiv({ cls: "wv-yt-presets-row" });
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

    new Setting(speedCard)
      .setName("Fine Speed Slider")
      .setDesc("Adjust speed from 0.25x to 4.00x (up to 16x via Shift+Wheel or [ / ]). ")
      .addSlider((s) =>
        s
          .setLimits(0.25, 4.0, 0.05)
          .setValue(Math.min(4.0, Math.max(0.25, speed)))
          .setDynamicTooltip()
          .onChange(async (val) => {
            await this.module.invokeGuestMethod(this.leafView, `setSpeed(${val})`);
          })
      );

    // Card 2: Quick Player Actions
    const actionsCard = container.createDiv({ cls: "wv-yt-card" });
    actionsCard.createDiv({ cls: "wv-yt-card-title", text: "Player & Obsidian Actions" });
    const quickGrid = actionsCard.createDiv({ cls: "wv-yt-quick-grid" });
    const addActionBtn = (parent, label, tip, methodCall, cls = "") => {
      const b = parent.createEl("button", { cls, text: label });
      applyTooltip(b, tip);
      b.disabled = !isYt;
      b.addEventListener("click", async () => {
        await this.module.invokeGuestMethod(this.leafView, methodCall);
        await this.refreshState();
        this.render();
      });
    };

    addActionBtn(quickGrid, st?.cinemaMode ? "Exit Cinema" : "Cinema Mode", "Dim surrounding YouTube UI", "toggleCinema()", st?.cinemaMode ? "mod-cta" : "");
    addActionBtn(quickGrid, st?.pipActive ? "Exit PiP" : "Mini-Player / PiP", "Pop video into PiP or floating mini-player", "togglePip()", st?.pipActive ? "mod-cta" : "");
    addActionBtn(quickGrid, st?.loopVideo ? "Loop: ON" : "Loop Video", "Toggle full video repeat", "toggleLoop()", st?.loopVideo ? "mod-cta" : "");
    addActionBtn(quickGrid, st?.reversePlaylist ? "Reverse List: ON" : "Reverse Playlist", "Play playlist items in reverse order", "toggleReversePlaylist()", st?.reversePlaylist ? "mod-cta" : "");
    addActionBtn(quickGrid, "Screenshot Frame", "Capture clean video frame", "captureScreenshot()");
    addActionBtn(quickGrid, "Timestamp Note", "Insert [MM:SS] link into active Obsidian note", "insertTimestamp()", "mod-cta");

    // Card 3: A-B Segment Loop
    const abCard = container.createDiv({ cls: "wv-yt-card" });
    abCard.createDiv({ cls: "wv-yt-card-title", text: "A-B Segment Loop" });
    const abRow = abCard.createDiv({ cls: "wv-yt-ab-row" });
    addActionBtn(abRow, st?.loopA != null ? `Set A (${formatSeconds(st.loopA)})` : "Set Point A", "Mark A-B loop start at current timestamp", "setLoopA()", st?.loopA != null ? "mod-cta" : "");
    addActionBtn(abRow, st?.loopB != null ? `Set B (${formatSeconds(st.loopB)})` : "Set Point B", "Mark A-B loop end at current timestamp", "setLoopB()", st?.loopB != null ? "mod-cta" : "");
    addActionBtn(abRow, "Clear A-B", "Clear A-B segment loop", "clearAbLoop()");
  }

  renderFiltersTab(container, st) {
    const activeFilters = { ...DEFAULT_FILTERS, ...(this.module.moduleSettings.filters || {}), ...(st?.filters || {}) };

    const themeCard = container.createDiv({ cls: "wv-yt-card" });
    themeCard.createDiv({ cls: "wv-yt-card-title", text: "YouTube Theme" });
    new Setting(themeCard)
      .setName("Theme Palette")
      .setDesc("Apply an Enhancer for YouTube dark theme inside Web Viewer.")
      .addDropdown((dd) =>
        dd
          .addOptions(YOUTUBE_THEMES)
          .setValue(this.module.moduleSettings.youtubeTheme || "none")
          .onChange(async (val) => {
            this.module.moduleSettings.youtubeTheme = val;
            this.module.saveModuleSettings();
            await this.module.applyEnhancerToLeaf(this.leafView);
          })
      );

    const filterCard = container.createDiv({ cls: "wv-yt-card" });
    filterCard.createDiv({ cls: "wv-yt-card-title", text: "Video Filters" });
    const presetsRow = filterCard.createDiv({ cls: "wv-yt-presets-row" });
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
      new Setting(filterCard)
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

    new Setting(filterCard)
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
    const card = container.createDiv({ cls: "wv-yt-card" });
    card.createDiv({ cls: "wv-yt-card-title", text: "Clutter & Distraction Removal" });
    const addToggle = (name, desc, key) => {
      new Setting(card)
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
    addToggle("Hide Merch, Donation & Info Panels", "Hides promotional merch shelves and clarify boxes.", "hideMerchAndInfo");
    addToggle("Hide Live Chat", "Hides the live chat frame on streams and premieres.", "hideLiveChat");
    addToggle("Hide Top Navigation Header", "Hides the YouTube search/masthead bar for pure focus.", "hideHeader");
    addToggle("Disable YouTube Ambient Mode", "Removes blurred background glow behind the player for better FPS.", "disableAmbientMode");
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

  getControlValue(key) {
    const s = this.module?.moduleSettings || {};
    if (typeof key === "string" && key.startsWith("filters.")) {
      const subKey = key.slice("filters.".length);
      return s.filters?.[subKey] ?? DEFAULT_FILTERS[subKey];
    }
    return s[key];
  }

  async setControlValue(key, val) {
    const s = this.module?.moduleSettings;
    if (!s) return;
    if (typeof key === "string" && key.startsWith("filters.")) {
      const subKey = key.slice("filters.".length);
      s.filters = s.filters || { ...DEFAULT_FILTERS };
      s.filters[subKey] = val;
    } else {
      s[key] = val;
      if (key === "barPosition") {
        s.showPlayerBar = val !== "hidden";
      } else if (key === "screenshotFolder") {
        s.screenshotFolder = String(val || "").trim() || DEFAULT_SETTINGS.screenshotFolder;
      } else if (key === "syncConfigPath") {
        s.syncConfigPath = String(val || "").trim() || DEFAULT_SETTINGS.syncConfigPath;
      }
    }

    const noWebviewRefreshKeys = new Set([
      "showHeaderBadge",
      "syncConfigPath",
      "autoSyncConfigFile",
      "autoLoadConfigOnStartup",
      "timestampTemplate",
      "screenshotAction",
      "screenshotFolder",
      "insertScreenshotLink"
    ]);
    this.module.saveModuleSettings(key !== "syncConfigPath");
    if (key === "showHeaderBadge") {
      this.module.updateAllBadges();
    } else if (!noWebviewRefreshKeys.has(key)) {
      await this.module.refreshAllWebViews();
    }
  }

  getSettingDefinitions() {
    this.containerEl?.addClass?.("wv-yt-settings-tab");
    const s = this.module.moduleSettings;

    const toggleDef = (key, name, desc, aliases = []) => ({
      name,
      desc,
      aliases: [key, ...aliases],
      control: { type: "toggle", key }
    });

    const dropdownDef = (key, name, desc, options, aliases = []) => ({
      name,
      desc,
      aliases: [key, ...aliases],
      control: { type: "dropdown", key, options }
    });

    const textDef = (key, name, desc, placeholder = "", aliases = []) => ({
      name,
      desc,
      aliases: [key, ...aliases],
      control: { type: "text", key, placeholder }
    });

    const sliderDef = (key, name, desc, min, max, step, unit = "") => ({
      name,
      desc,
      aliases: [key],
      render: (setting) => {
        const formatVal = (v) => (unit === "x" ? `${Number(v).toFixed(2).replace(/\.00$/, "")}x` : `${v}${unit}`);
        setting.setName(`${name} (${formatVal(this.getControlValue(key))})`);
        setting.addSlider((sl) =>
          sl
            .setLimits(min, max, step)
            .setValue(Number(this.getControlValue(key) ?? min))
            .setDynamicTooltip()
            .onChange(async (val) => {
              await this.setControlValue(key, val);
              setting.setName(`${name} (${formatVal(val)})`);
            })
        );
      }
    });

    const page = (name, desc, items, displayValue) => ({
      type: "page",
      name,
      desc,
      ...(typeof displayValue === "function" ? { displayValue } : {}),
      items
    });

    const group = (heading, items) => ({
      type: "group",
      ...(heading ? { heading } : {}),
      items
    });

    const rerenderSelf = () => {
      if (typeof this.update === "function") {
        this.update();
      } else {
        this.display();
      }
    };

    const barPlacementMap = {
      player: "Inside Player Controls (Original)",
      below: "Below Player",
      hidden: "Hidden"
    };

    const controlsPage = page(
      "Controls & Toolbar",
      "Control bar placement, compact spacing, and visible toolbar buttons.",
      [
        group("Player Control Bar", [
          dropdownDef(
            "barPosition",
            "Control Bar Placement",
            "Choose where the Enhancer player toolbar appears on watch pages.",
            {
              player: "Inside Player Controls (Original Default)",
              below: "Below Player",
              hidden: "Hidden"
            },
            ["toolbar", "placement"]
          ),
          toggleDef("barAutoCollapse", "Collapse Player Bar Until Hover", "Shows only the gear icon inside YouTube controls until hovered."),
          toggleDef("barCompact", "Compact Toolbar Mode", "Reduces padding and spacing on the player toolbar.")
        ]),
        group("Visible Toolbar Buttons", [
          toggleDef("barShowSpeed", "Playback Speed Controls (- / 1.0x / +)", "Show speed step and reset buttons on the bar."),
          toggleDef("barShowLoop", "Loop & A-B Segment Controls", "Show Loop, A, B, and Clear buttons on the bar."),
          toggleDef("barShowCinema", "Cinema Mode Button", "Show Cinema Mode toggle on the bar."),
          toggleDef("barShowPip", "Picture-in-Picture / Mini-Player Button", "Show PiP toggle on the bar."),
          toggleDef("barShowFilters", "Video Filter Preset Button", "Show quick Video Filter preset button on the bar."),
          toggleDef("barShowScreenshot", "Screenshot Button", "Show frame capture button on the bar."),
          toggleDef("barShowReversePlaylist", "Reverse Playlist Button", "Show Reverse Playlist toggle on the bar."),
          toggleDef("barShowNote", "Obsidian Timestamp Note Button", "Show 1-click Timestamp Note insertion button on the bar.")
        ])
      ],
      () => barPlacementMap[s.barPosition || "below"] || "Below Player"
    );

    const playbackPage = page(
      "Playback & Quality",
      "Default speed, starting volume, codecs, and preferred video quality.",
      [
        group("Playback Speed", [
          toggleDef("autoApplySpeed", "Auto Apply Default Speed", "Automatically apply your default playback speed when videos load."),
          sliderDef("defaultSpeed", "Default Playback Speed", "Initial playback speed applied to YouTube videos (0.25x to 4.00x).", 0.25, 4.0, 0.05, "x"),
          dropdownDef("speedStep", "Speed Step Size", "Increment/decrement step for +/- buttons, Shift+Wheel, and commands.", {
            "0.1": "0.10x",
            "0.25": "0.25x",
            "0.5": "0.50x"
          }),
          toggleDef("rememberSpeedPerSession", "Remember Speed Across Videos", "Keep your adjusted speed while navigating between videos in a session.")
        ]),
        group("Starting Volume", [
          toggleDef("autoVolumeEnabled", "Auto Apply Default Volume", "Automatically set starting video volume when a video loads."),
          sliderDef("defaultVolumePercent", "Default Starting Volume", "Initial video volume applied when Auto Apply Default Volume is enabled.", 0, 100, 5, "%")
        ]),
        group("Video Quality & Codecs", [
          dropdownDef("preferredQuality", "Preferred Video Quality", "Automatically selects the closest available HD/4K resolution when a video loads.", QUALITY_LABELS),
          toggleDef("blockAv1", "Block AV1 Codec (Prefer H.264 / VP9)", "Disables AV1 streams to reduce CPU load on devices without AV1 hardware decode."),
          toggleDef("blockVp9", "Block VP9 Codec (Force H.264 / AVC)", "Forces lightweight H.264 MP4 streams when paired with Block AV1.")
        ])
      ],
      () => `${Number(s.defaultSpeed ?? 1.0).toFixed(2).replace(/\.00$/, "")}x · ${QUALITY_LABELS[s.preferredQuality || "hd1080"] || s.preferredQuality || "Auto"}`
    );

    const automationPage = page(
      "Automation",
      "Auto cinema mode, theater mode, loop, pause, and scroll mini-player.",
      [
        group("Watch Page Layout", [
          toggleDef("autoCinemaMode", "Auto Cinema Mode", "Automatically dim everything around the player when a YouTube watch page loads."),
          toggleDef("autoTheaterMode", "Auto Theater Mode", "Automatically switch the player to wide Theater Mode on watch pages."),
          toggleDef("scrollMiniPlayer", "Auto Floating Mini-Player on Scroll", "Pins the video player to the bottom-right corner when scrolling down."),
          toggleDef("redirectShortsToWatch", "Redirect Shorts to Standard Player", "Converts /shorts/ URLs into full /watch?v= player pages.")
        ]),
        group("Playback & Idle Prompts", [
          toggleDef("autoLoop", "Auto Loop Videos", "Automatically enable Loop on every video loaded."),
          toggleDef("autoPauseOnLoad", "Auto Pause on Video Load", "Automatically pause videos on initial page load until you press Play."),
          toggleDef("pauseOtherTabs", "Pause Other YouTube Tabs", "Automatically pause playback in other YouTube Web Viewer tabs when a video starts playing."),
          toggleDef("disableAutoplay", "Disable YouTube Autoplay", "Automatically turns off Up Next autoplay on watch pages."),
          toggleDef("skipContinueWatching", "Skip \"Continue Watching?\" Dialog", "Automatically dismisses idle pause confirmation prompts."),
          toggleDef("autoExpandDescription", "Auto Expand Video Description", "Automatically expands descriptions and chapters on watch pages."),
          toggleDef("autoSkipAds", "Auto-Click Skip Ad Button", "Automatically clicks YouTube's Skip Ad button if an ad appears.")
        ])
      ],
      () => {
        const activeCount = [
          "autoCinemaMode",
          "autoTheaterMode",
          "autoLoop",
          "autoPauseOnLoad",
          "pauseOtherTabs",
          "scrollMiniPlayer",
          "redirectShortsToWatch",
          "disableAutoplay",
          "skipContinueWatching",
          "autoExpandDescription",
          "autoSkipAds"
        ].filter((k) => !!s[k]).length;
        return `${activeCount} active`;
      }
    );

    const appearancePage = page(
      "Appearance & Themes",
      "YouTube dark themes, cinema backdrop opacity, video filters, and custom CSS.",
      [
        group("Themes & Custom CSS", [
          dropdownDef("youtubeTheme", "YouTube Dark Theme", "Choose a curated Enhancer for YouTube color palette for Web Viewer.", YOUTUBE_THEMES),
          sliderDef("cinemaOpacity", "Cinema Mode Backdrop Opacity", "Darkness level around the player when Cinema Mode is active.", 0.3, 0.98, 0.05),
          {
            name: "Custom CSS for YouTube",
            desc: "Optional CSS rules injected cleanly into YouTube Web Viewer pages.",
            aliases: ["customYoutubeCss", "css", "theme"],
            render: (setting) => {
              setting.addTextArea((ta) => {
                ta.inputEl.addClass("wv-yt-setting-textarea");
                ta.setPlaceholder("/* Example: #related { opacity: 0.7; } */");
                ta.setValue(s.customYoutubeCss || "");
                ta.inputEl.addEventListener("blur", async () => {
                  s.customYoutubeCss = ta.getValue();
                  this.module.saveModuleSettings();
                  await this.module.refreshAllWebViews();
                });
              });
            }
          }
        ]),
        group("Filter Presets", [
          {
            name: "Quick Filter Preset",
            desc: "Apply one-click color and lighting presets across YouTube videos.",
            render: (setting) => {
              const row = setting.controlEl.createDiv({ cls: "wv-yt-presets-row" });
              for (const [presetKey, presetVal] of Object.entries(FILTER_PRESETS)) {
                const btn = row.createEl("button", {
                  cls: "wv-yt-chip-btn",
                  text: presetKey.charAt(0).toUpperCase() + presetKey.slice(1)
                });
                applyTooltip(btn, `Apply ${presetKey} filter preset`);
                btn.addEventListener("click", async () => {
                  s.filters = { ...presetVal };
                  this.module.saveModuleSettings();
                  await this.module.refreshAllWebViews();
                  rerenderSelf();
                });
              }
            }
          }
        ]),
        group("Video Filter Adjustments", [
          sliderDef("filters.brightness", "Brightness", "Adjust video brightness percentage.", 30, 200, 5, "%"),
          sliderDef("filters.contrast", "Contrast", "Adjust video contrast percentage.", 30, 200, 5, "%"),
          sliderDef("filters.saturate", "Saturation", "Adjust video color saturation.", 0, 250, 5, "%"),
          sliderDef("filters.hueRotate", "Hue Rotate", "Shift video hue angle in degrees.", 0, 360, 5, "deg"),
          sliderDef("filters.sepia", "Sepia", "Apply warm sepia tone percentage.", 0, 100, 5, "%"),
          sliderDef("filters.grayscale", "Grayscale", "Desaturate video toward monochrome.", 0, 100, 5, "%"),
          sliderDef("filters.invert", "Invert Colors", "Invert video colors percentage.", 0, 100, 10, "%"),
          toggleDef("filters.flipH", "Mirror / Flip Horizontally", "Flips the video horizontally (great for tutorials or instrument practice).")
        ])
      ],
      () => YOUTUBE_THEMES[s.youtubeTheme || "none"] || "YouTube Default"
    );

    const distractionsPage = page(
      "Distraction Removal",
      "Hide Shorts, comments, recommendations, end screens, live chat, and header.",
      [
        group("Player Overlays & Frame Rate", [
          toggleDef("disableAmbientMode", "Disable YouTube Ambient Mode", "Hides blurred background glow behind the player to improve frame rate and sharpness."),
          toggleDef("hideEndScreens", "Hide End Screens & Cards", "Removes clickable end-of-video recommendations and info cards."),
          toggleDef("hideHeader", "Hide Top Navigation Header", "Hides the YouTube search bar and masthead for focus mode.")
        ]),
        group("Feeds & Sidebars", [
          toggleDef("hideShorts", "Hide YouTube Shorts", "Hides Shorts shelves, search Shorts, and Shorts navigation items."),
          toggleDef("hideRelated", "Hide Related Videos Sidebar", "Hides the Up Next recommendation sidebar."),
          toggleDef("hideComments", "Hide Comments", "Hides the comments section below videos."),
          toggleDef("hideLiveChat", "Hide Live Chat", "Hides live chat frames on streams and premieres."),
          toggleDef("hideMerchAndInfo", "Hide Merch & Info Panels", "Hides promotional merch shelves and clarify panels.")
        ])
      ],
      () => {
        const hiddenCount = [
          "disableAmbientMode",
          "hideEndScreens",
          "hideHeader",
          "hideShorts",
          "hideRelated",
          "hideComments",
          "hideLiveChat",
          "hideMerchAndInfo"
        ].filter((k) => !!s[k]).length;
        return `${hiddenCount} enabled`;
      }
    );

    const shortcutsObsidianPage = page(
      "Shortcuts & Obsidian",
      "Native YouTube keys, mouse wheel gestures, timestamp templates, and screenshots.",
      [
        group("Mouse Wheel & Keyboard", [
          toggleDef("wheelVolume", "Mouse Wheel Volume Control", "Scroll mouse wheel over the video player to adjust volume (0%–100%)."),
          toggleDef("wheelSpeed", "Shift + Mouse Wheel Speed Control", "Hold Shift and scroll over the video player to adjust playback speed."),
          toggleDef(
            "ensureNativeShortcuts",
            "Ensure YouTube Native Shortcuts Work",
            "Prevents toolbar clicks from stealing focus and routes Space/Arrows/J/K/L/C/F/M/0-9/Shift+N/Shift+P straight to YouTube."
          ),
          toggleDef(
            "keyboardShortcuts",
            "In-Page Enhancer Shortcuts",
            "Enable [ / ] (speed), \\ (reset), Alt+C (cinema), Shift+L (loop), Shift+A/B/X (A-B loop), Alt+P (PiP), Alt+S (screenshot), Alt+N (note)."
          )
        ]),
        group("Obsidian Note & Screenshots", [
          {
            name: "Timestamp Link Template",
            desc: "Variables: {{time}}, {{seconds}}, {{url}}, {{baseUrl}}, {{title}}, {{channel}}.",
            aliases: ["timestampTemplate", "note"],
            render: (setting) => {
              setting.addTextArea((ta) => {
                ta.inputEl.addClass("wv-yt-setting-textarea");
                ta.setValue(s.timestampTemplate || DEFAULT_SETTINGS.timestampTemplate);
                ta.inputEl.addEventListener("blur", () => {
                  s.timestampTemplate = ta.getValue() || DEFAULT_SETTINGS.timestampTemplate;
                  this.module.saveModuleSettings();
                });
              });
            }
          },
          dropdownDef("screenshotAction", "Screenshot Capture Action", "Choose whether captured video frames copy to clipboard, save into the vault, or both.", {
            "clipboard-and-save": "Copy to Clipboard & Save PNG to Vault",
            clipboard: "Copy to Clipboard Only",
            save: "Save PNG to Vault Only"
          }),
          textDef("screenshotFolder", "Vault Screenshot Folder", "Vault path where captured video frame PNGs are saved.", DEFAULT_SETTINGS.screenshotFolder),
          toggleDef("insertScreenshotLink", "Insert Screenshot Embed into Active Note", "Automatically embeds ![[screenshot.png]] into your active or last Markdown note.")
        ])
      ]
    );

    const backupPage = page(
      "Backup & Sync",
      "Sync settings JSON across devices, import/export config files, and reset defaults.",
      [
        group("Vault Config Sync JSON", [
          textDef("syncConfigPath", "Vault Config Sync JSON Path", "Saved outside .obsidian so Sync Engine syncs your config JSON across devices.", DEFAULT_SETTINGS.syncConfigPath),
          toggleDef("autoSyncConfigFile", "Auto-Save Config JSON on Change", "Automatically updates the Vault Config Sync JSON file whenever you change settings."),
          toggleDef("autoLoadConfigOnStartup", "Auto-Load Config JSON on Startup", "Loads settings from the Vault Config Sync JSON file when Obsidian starts (if present)."),
          {
            name: "Sync Vault Config JSON File",
            desc: "Manually push current settings to or restore settings from the Vault Config Sync JSON file.",
            render: (setting) => {
              setting
                .addButton((btn) =>
                  btn
                    .setButtonText("Save to Vault JSON")
                    .setCta()
                    .onClick(async () => {
                      await this.module.saveConfigToVaultFile(true);
                    })
                )
                .addButton((btn) =>
                  btn.setButtonText("Load from Vault JSON").onClick(async () => {
                    const res = await this.module.loadConfigFromVaultFile(true);
                    if (res?.ok) rerenderSelf();
                  })
                );
            }
          }
        ]),
        group("Import / Export Backup (.json)", [
          {
            name: "Portable JSON File",
            desc: "Download a .json backup, copy JSON to clipboard, or import a .json config file.",
            render: (setting) => {
              const fileInput = setting.settingEl.createEl("input", {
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
                  if (res.ok) rerenderSelf();
                } catch (err) {
                  showNotice(`${this.module.getModuleName()}: Failed to read file: ${err.message}`);
                }
              });

              setting
                .addButton((btn) => btn.setButtonText("Download .json").onClick(() => this.module.downloadSettingsJson()))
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
                .addButton((btn) => btn.setButtonText("Import .json File").onClick(() => fileInput.click()));
            }
          },
          {
            name: "Raw Config JSON",
            desc: "Inspect, copy, or paste a config JSON payload, then click Apply Imported JSON.",
            render: (setting) => {
              let jsonArea = null;
              setting.addTextArea((ta) => {
                jsonArea = ta;
                ta.inputEl.addClass("wv-yt-backup-textarea");
                ta.setValue(this.module.exportSettingsJson());
              });
              setting
                .addButton((btn) =>
                  btn.setButtonText("Refresh").onClick(() => {
                    if (jsonArea) jsonArea.setValue(this.module.exportSettingsJson());
                  })
                )
                .addButton((btn) =>
                  btn
                    .setButtonText("Apply Imported JSON")
                    .setCta()
                    .onClick(async () => {
                      if (!jsonArea) return;
                      const res = await this.module.importSettingsJson(jsonArea.getValue(), { notify: true, syncFile: true });
                      if (res.ok) rerenderSelf();
                    })
                );
            }
          }
        ]),
        group("Danger Zone", [
          {
            name: "Reset Settings to Defaults",
            desc: "Restore all YouTube Enhancer settings to factory defaults.",
            render: (setting) => {
              setting.addButton((btn) =>
                btn
                  .setButtonText("Reset Defaults")
                  .setWarning()
                  .onClick(async () => {
                    await this.module.resetToDefaultSettings(true);
                    rerenderSelf();
                  })
              );
            }
          }
        ])
      ],
      () => (s.autoSyncConfigFile ? "Auto-sync" : "Manual")
    );

    return [
      group("General", [
        toggleDef("enabled", "Enable YouTube Enhancer", "Master switch for all YouTube enhancements inside Obsidian Web Viewer.", ["master", "enable"]),
        toggleDef("showHeaderBadge", "Show Web Viewer Header Badge", "Displays active speed or A-B loop indicator on the Web Viewer tab action icon.")
      ]),
      controlsPage,
      playbackPage,
      automationPage,
      appearancePage,
      distractionsPage,
      shortcutsObsidianPage,
      backupPage,
      group(undefined, [
        {
          name: "Open Player Controls Modal",
          desc: "Open quick playback controls for the active YouTube Web Viewer tab.",
          action: () => {
            const view = this.module.getActiveWebViewerView();
            if (view && isYouTubeUrl(this.module.getWebviewUrl(view))) {
              this.app?.setting?.close?.();
              new YouTubeEnhancerModal(this.app, this.module, view).open();
            } else {
              showNotice(`${this.module.getModuleName()}: Open a YouTube tab in Web Viewer first.`);
            }
          }
        },
        {
          name: "Module Version",
          desc: `v${MODULE_VERSION} · Enhancer for YouTube™ for Obsidian Web Viewer`,
          render: () => {}
        }
      ])
    ];
  }

  display() {
    if (typeof super.loadSettingItems === "function" && typeof super.getSettingDefinitions === "function") {
      this.loadSettingItems();
      super.display();
      return;
    }

    // Fallback for older Obsidian APIs without getSettingDefinitions()
    const { containerEl } = this;
    containerEl.empty();
    const s = this.module.moduleSettings;
    new Setting(containerEl).setName("Enable YouTube Enhancer").addToggle((t) =>
      t.setValue(!!s.enabled).onChange(async (val) => {
        await this.setControlValue("enabled", val);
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
    this.injectedDocs = new WeakSet();
    this.hookedWindows = new WeakSet();
    this.trackedViews = new Set();
    this.registeredCommands = [];
    this.lastMarkdownLeaf = null;
    this.lastYouTubeView = null;
    this.lastPlayingView = null;
    this.fullscreenView = null;
    this.moduleSettings = cloneDefaultSettings();
  }

  resolveWebview(view) {
    if (!view) return null;
    if (view.webview) return view.webview;
    const container = view.containerEl || view.contentEl;
    if (container && typeof container.querySelector === "function") {
      return container.querySelector("webview");
    }
    return null;
  }

  ensureCssInDocument(doc) {
    if (!doc || this.injectedDocs.has(doc)) return;
    const win = doc.defaultView;
    if (!win || typeof win.CSSStyleSheet !== "function" || !Array.isArray(doc.adoptedStyleSheets)) return;
    try {
      const sheet = new win.CSSStyleSheet();
      sheet.replaceSync(MODULE_CSS);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      this.injectedDocs.add(doc);
      this.cleanups.push(() => {
        try {
          if (Array.isArray(doc.adoptedStyleSheets)) {
            doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
          }
        } catch (_) {}
      });
    } catch (_) {}
  }

  isYouTubeNativeKeyEvent(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return false;
    const k = e.key || "";
    const low = k.toLowerCase();
    if (e.shiftKey) {
      return low === "n" || low === "p" || k === "<" || k === ">" || k === "," || k === "." || k === "?" || k === "+";
    }
    if (
      k === " " ||
      k === "ArrowLeft" ||
      k === "ArrowRight" ||
      k === "ArrowUp" ||
      k === "ArrowDown" ||
      k === "Home" ||
      k === "End" ||
      k === "Escape"
    ) {
      return true;
    }
    if (k.length === 1 && k >= "0" && k <= "9") return true;
    return ["k", "j", "l", "m", "f", "t", "c", "i", ",", ".", "-", "=", "+"].includes(low);
  }

  isYouTubeEnhancerKeyEvent(e) {
    if (!e || e.ctrlKey || e.metaKey || !this.moduleSettings.keyboardShortcuts) return false;
    const k = e.key || "";
    const low = k.toLowerCase();
    if (!e.altKey && !e.shiftKey) {
      return k === "[" || k === "]" || k === "\\";
    }
    if (e.shiftKey && !e.altKey) {
      return low === "l" || low === "a" || low === "b" || low === "x";
    }
    if (e.altKey && !e.shiftKey) {
      return low === "c" || low === "p" || low === "s" || low === "n";
    }
    return false;
  }

  findYouTubeViewForWindow(win) {
    const doc = win?.document;
    const fsEl = doc?.fullscreenElement || null;
    if (fsEl) {
      for (const view of this.trackedViews) {
        const wv = this.resolveWebview(view);
        if (wv && (fsEl === wv || fsEl.contains?.(wv) || wv.contains?.(fsEl)) && isYouTubeUrl(this.getWebviewUrl(view))) {
          return view;
        }
      }
    }
    if (this.fullscreenView && this.trackedViews.has(this.fullscreenView)) {
      const fsDoc = this.fullscreenView.containerEl?.ownerDocument;
      if (!doc || fsDoc === doc) {
        if (isYouTubeUrl(this.getWebviewUrl(this.fullscreenView))) return this.fullscreenView;
      }
    }
    const activeView = this.ctx.app?.workspace?.activeLeaf?.view;
    if (activeView) {
      const viewDoc = activeView.containerEl?.ownerDocument;
      if (
        (!viewDoc || !doc || viewDoc === doc) &&
        (activeView.getViewType?.() === "webviewer" || this.resolveWebview(activeView)) &&
        isYouTubeUrl(this.getWebviewUrl(activeView))
      ) {
        return activeView;
      }
    }
    return null;
  }

  attachWindowKeyOverride(win) {
    if (!win || this.hookedWindows.has(win) || typeof win.addEventListener !== "function") return;
    this.hookedWindows.add(win);

    const onKeyDown = (e) => {
      if (!this.moduleSettings.enabled || this.moduleSettings.ensureNativeShortcuts === false) return;
      const isNative = this.isYouTubeNativeKeyEvent(e);
      const isEnhancer = this.isYouTubeEnhancerKeyEvent(e);
      if (!isNative && !isEnhancer) return;

      const activeView = this.findYouTubeViewForWindow(win);
      if (!activeView) return;

      const target = e.target;
      const activeEl = win.document?.activeElement;
      const isEditable = (el) =>
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable ||
          !!el.closest?.(".cm-editor, .modal-container, .menu, .suggestion-container, .prompt"));
      if (isEditable(target) || isEditable(activeEl)) return;

      const wv = this.resolveWebview(activeView);
      if (!wv) return;
      const isFsHost = Boolean(win.document?.fullscreenElement === wv || this.fullscreenView === activeView);

      if (e.key === "Escape" && !isFsHost) return;

      if (target === wv || activeEl === wv) {
        // Let <webview> handle the key directly without Obsidian global/plugin hotkeys swallowing it
        e.stopPropagation();
        return;
      }

      // Focus landed on Web Viewer leaf wrapper/fullscreen host: route straight into YouTube
      e.preventDefault();
      e.stopPropagation();
      try {
        wv.focus?.();
      } catch (_) {}

      if (isEnhancer && typeof wv.executeJavaScript === "function") {
        try {
          void wv.executeJavaScript(
            `window.__obsYtEnhancerApi?.handleEnhancerKey(${JSON.stringify(e.key)}, ${Boolean(e.shiftKey)}, ${Boolean(e.altKey)})`
          );
          return;
        } catch (_) {}
      }

      const isPunct = ["<", ">", ",", ".", "[", "]", "\\", "-", "=", "+"].includes(e.key);
      if (isPunct && typeof wv.executeJavaScript === "function") {
        try {
          void wv.executeJavaScript(
            `window.__obsYtEnhancerApi?.handleNativeKey(${JSON.stringify(e.key)}, ${Boolean(e.shiftKey)})`
          );
          return;
        } catch (_) {}
      }

      if (typeof wv.sendInputEvent === "function") {
        const keyMap = {
          " ": "Space",
          ArrowLeft: "Left",
          ArrowRight: "Right",
          ArrowUp: "Up",
          ArrowDown: "Down"
        };
        const keyCode = keyMap[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : e.key);
        const modifiers = e.shiftKey ? ["shift"] : [];
        try {
          wv.sendInputEvent({ type: "keyDown", keyCode, modifiers });
          if (e.key.length === 1) {
            wv.sendInputEvent({ type: "char", keyCode: e.key, modifiers });
          }
          wv.sendInputEvent({ type: "keyUp", keyCode, modifiers });
          return;
        } catch (_) {}
      }

      if (typeof wv.executeJavaScript === "function") {
        try {
          void wv.executeJavaScript(
            `window.__obsYtEnhancerApi?.handleNativeKey(${JSON.stringify(e.key)}, ${Boolean(e.shiftKey)})`
          );
        } catch (_) {}
      }
    };

    win.addEventListener("keydown", onKeyDown, true);
    this.cleanups.push(() => {
      try {
        win.removeEventListener("keydown", onKeyDown, true);
      } catch (_) {}
    });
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

  loadSettings(saved) {
    Object.assign(this.moduleSettings, mergeSettings(saved));
  }

  saveModuleSettings(allowFileSync = true) {
    try {
      Object.assign(this.moduleSettings, mergeSettings(this.moduleSettings));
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
      Object.assign(this.moduleSettings, normalizeImportedSettings(parsed));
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
    Object.assign(this.moduleSettings, cloneDefaultSettings());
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
    const webview = this.resolveWebview(view);
    try {
      if (typeof webview?.getURL === "function") {
        const u = webview.getURL();
        if (u) return u;
      }
    } catch (_) {}
    return view.url || webview?.getAttribute?.("src") || "";
  }

  getActiveWebViewerView() {
    const activeLeaf = this.ctx.app?.workspace?.activeLeaf;
    const v = activeLeaf?.view;
    if (v && (v.getViewType?.() === "webviewer" || this.resolveWebview(v))) {
      return v;
    }
    if (this.lastYouTubeView && this.trackedViews.has(this.lastYouTubeView) && isYouTubeUrl(this.getWebviewUrl(this.lastYouTubeView))) {
      return this.lastYouTubeView;
    }
    for (const view of this.trackedViews) {
      if (isYouTubeUrl(this.getWebviewUrl(view))) return view;
    }
    return null;
  }

  start = async () => {
    const { app, registerCss, addCommand } = this.ctx;
    Object.assign(this.moduleSettings, mergeSettings(this.moduleSettings));
    if (this.moduleSettings.autoLoadConfigOnStartup && this.moduleSettings.syncConfigPath) {
      await this.loadConfigFromVaultFile(false);
    }

    if (registerCss) {
      this.cleanups.push(registerCss(MODULE_CSS));
    }
    if (typeof window !== "undefined") {
      this.attachWindowKeyOverride(window);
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

    // Track Web Viewer leaves across main & moved popout windows + last active Markdown leaf
    if (app?.workspace) {
      const timerScope = typeof window !== "undefined" ? window : globalThis;
      const pendingTimers = new Set();
      const scheduleRescan = (delayMs) => {
        const tid = timerScope.setTimeout(() => {
          pendingTimers.delete(tid);
          this.scanAllLeaves();
        }, delayMs);
        pendingTimers.add(tid);
      };
      this.cleanups.push(() => {
        for (const tid of pendingTimers) timerScope.clearTimeout(tid);
        pendingTimers.clear();
      });

      const onWorkspaceChange = () => {
        const active = app.workspace.activeLeaf;
        if (active?.view?.getViewType?.() === "markdown") {
          this.lastMarkdownLeaf = active;
        } else if (active?.view && (active.view.getViewType?.() === "webviewer" || this.resolveWebview(active.view))) {
          if (isYouTubeUrl(this.getWebviewUrl(active.view))) {
            this.lastYouTubeView = active.view;
            const activeDoc = active.view.containerEl?.ownerDocument;
            const focusedEl = activeDoc?.activeElement;
            const typingInAddressBar =
              focusedEl && (focusedEl.tagName === "INPUT" || focusedEl.tagName === "TEXTAREA" || focusedEl.isContentEditable);
            if (!typingInAddressBar && this.moduleSettings.ensureNativeShortcuts !== false) {
              try {
                this.resolveWebview(active.view)?.focus?.();
              } catch (_) {}
            }
          }
        }
        this.scanAllLeaves();
      };
      const onWindowOpen = (_wsWin, win) => {
        if (win?.document) {
          this.ensureCssInDocument(win.document);
        }
        if (win) {
          this.attachWindowKeyOverride(win);
        }
        this.scanAllLeaves();
        scheduleRescan(150);
        scheduleRescan(500);
      };

      const layoutRef = app.workspace.on("layout-change", onWorkspaceChange);
      const activeRef = app.workspace.on("active-leaf-change", onWorkspaceChange);
      const winOpenRef = app.workspace.on("window-open", onWindowOpen);
      this.cleanups.push(() => app.workspace.offref(layoutRef));
      this.cleanups.push(() => app.workspace.offref(activeRef));
      this.cleanups.push(() => app.workspace.offref(winOpenRef));
      onWorkspaceChange();
    }

    // Lightweight state sync & self-healing across all Web Viewer tabs (main + popout windows)
    const timerScope = typeof window !== "undefined" ? window : globalThis;
    const pollTimer = timerScope.setInterval(() => {
      void this.pollAllWebViewers();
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
      if (view && (view.getViewType?.() === "webviewer" || this.resolveWebview(view))) {
        this.attachToView(view);
      }
    });
  }

  attachToView(view) {
    if (!view) return;
    const webview = this.resolveWebview(view);
    const viewDoc = view.containerEl?.ownerDocument || null;
    if (viewDoc) {
      this.ensureCssInDocument(viewDoc);
      if (viewDoc.defaultView) {
        this.attachWindowKeyOverride(viewDoc.defaultView);
      }
    }

    const existing = this.viewBindings.get(view);
    if (existing && existing.webview === webview && existing.doc === viewDoc) return;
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

    if (webview) {
      const onApply = () => {
        void this.applyEnhancerToLeaf(view);
      };
      const onConsole = (e) => {
        if (e?.message === "__OBS_YT_ENHANCER_WAKE__") {
          void this.syncFromWebview(view);
        }
      };

      const onEnterHtmlFs = () => {
        this.fullscreenView = view;
        const focusBoth = () => {
          try {
            webview.focus?.();
          } catch (_) {}
          try {
            void webview.executeJavaScript?.("window.__obsYtEnhancerApi?.focusPlayer?.()");
          } catch (_) {}
        };
        focusBoth();
        setTimeout(focusBoth, 50);
        setTimeout(focusBoth, 180);
        setTimeout(focusBoth, 350);
      };
      const onLeaveHtmlFs = () => {
        if (this.fullscreenView === view) this.fullscreenView = null;
        setTimeout(() => {
          try {
            webview.focus?.();
            void webview.executeJavaScript?.("window.__obsYtEnhancerApi?.focusPlayer?.()");
          } catch (_) {}
        }, 60);
      };

      webview.addEventListener("did-attach", onApply);
      webview.addEventListener("dom-ready", onApply);
      webview.addEventListener("did-navigate", onApply);
      webview.addEventListener("did-finish-load", onApply);
      webview.addEventListener("did-navigate-in-page", onApply);
      webview.addEventListener("enter-html-full-screen", onEnterHtmlFs);
      webview.addEventListener("leave-html-full-screen", onLeaveHtmlFs);
      webview.addEventListener("console-message", onConsole);

      viewCleanups.push(() => {
        webview.removeEventListener("did-attach", onApply);
        webview.removeEventListener("dom-ready", onApply);
        webview.removeEventListener("did-navigate", onApply);
        webview.removeEventListener("did-finish-load", onApply);
        webview.removeEventListener("did-navigate-in-page", onApply);
        webview.removeEventListener("enter-html-full-screen", onEnterHtmlFs);
        webview.removeEventListener("leave-html-full-screen", onLeaveHtmlFs);
        webview.removeEventListener("console-message", onConsole);
      });
    }

    this.viewBindings.set(view, {
      webview,
      doc: viewDoc,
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
    const webview = this.resolveWebview(view);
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
    const webview = this.resolveWebview(view);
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
    const webview = this.resolveWebview(view);
    if (!webview || typeof webview.executeJavaScript !== "function") return null;
    if (!isYouTubeUrl(this.getWebviewUrl(view))) return null;

    try {
      const state = await webview.executeJavaScript(
        "window.__obsYtEnhancerApi ? window.__obsYtEnhancerApi.getStateAndDrain() : null"
      );
      if (!state) return null;
      this.tabStates.set(webview, state);
      this.lastYouTubeView = view;
      this.updateViewBadge(view);

      if (state.playing && this.moduleSettings.pauseOtherTabs && this.lastPlayingView !== view) {
        this.lastPlayingView = view;
        for (const otherView of this.trackedViews) {
          if (otherView !== view && isYouTubeUrl(this.getWebviewUrl(otherView))) {
            const otherWv = this.resolveWebview(otherView);
            try {
              void otherWv?.executeJavaScript?.("window.__obsYtEnhancerApi?.pause()");
            } catch (_) {}
          }
        }
      } else if (!state.playing && this.lastPlayingView === view) {
        this.lastPlayingView = null;
      }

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
    const webview = this.resolveWebview(view);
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

  async pollAllWebViewers() {
    this.scanAllLeaves();
    for (const view of Array.from(this.trackedViews)) {
      if (view.containerEl && view.containerEl.isConnected === false) {
        this.detachFromView(view);
        this.trackedViews.delete(view);
        continue;
      }
      const webview = this.resolveWebview(view);
      const binding = this.viewBindings.get(view);
      const viewDoc = view.containerEl?.ownerDocument || null;
      if (binding && (binding.webview !== webview || binding.doc !== viewDoc)) {
        this.attachToView(view);
      }
      if (!webview || !this.moduleSettings.enabled || !isYouTubeUrl(this.getWebviewUrl(view))) {
        continue;
      }
      const st = await this.syncFromWebview(view);
      // Self-heal if <webview> reloaded/reattached during move to popout window
      if (!st) {
        await this.applyEnhancerToLeaf(view);
      }
    }
  }

  updateViewBadge(view) {
    const binding = this.viewBindings.get(view);
    if (!binding || !binding.actionBtn || !binding.badgeEl) return;

    const rawUrl = this.getWebviewUrl(view);
    const isYt = isYouTubeUrl(rawUrl) && this.moduleSettings.enabled;
    const st = binding.webview ? this.tabStates.get(binding.webview) : null;

    binding.actionBtn.toggleClass("is-active", isYt);
    binding.actionBtn.toggleClass("is-non-yt", Boolean(rawUrl && !isYt));

    let badgeText = "";
    if (isYt && this.moduleSettings.showHeaderBadge !== false && st) {
      if (st.loopAbActive) {
        badgeText = "A-B";
      } else if (Math.abs((st.speed || 1) - 1) > 0.01) {
        badgeText = `${Number(st.speed).toFixed(2).replace(/\.00$/, "")}x`;
      }
    }

    binding.badgeEl.setText(badgeText);
    binding.badgeEl.toggleClass("is-hidden", !badgeText);

    if (isYt && st) {
      const qTxt = st.qualityLabel ? ` · ${st.qualityLabel}` : "";
      applyTooltip(
        binding.actionBtn,
        `${this.getModuleName()}: ${Number(st.speed || 1).toFixed(2).replace(/\.00$/, "")}x${qTxt}`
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
  extractYouTubeHostKind,
  isYouTubeUrl,
  isYouTubeMusicUrl,
  formatSeconds
};
