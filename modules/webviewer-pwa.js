/*!
id: webviewer-pwa
name: Web Viewer PWA Installer
icon: app-window
description: Install any website opened in Obsidian Web Viewer as a distraction-free standalone PWA app window with monochrome webpage favicons, Ribbon launchers, Bookmark interception, minimal app header controls, and Single/Multi window reuse.
version: 1.0.0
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
const { Modal, Notice, Setting, SettingGroup, PluginSettingTab, Menu, setIcon, setTooltip } = obsidianApi;
const BaseModal = Modal || class {};
const BasePluginSettingTab = PluginSettingTab || class {};

const MODULE_ID = "webviewer-pwa";
const DEFAULT_MODULE_NAME = "Web Viewer PWA Installer";
const MODULE_VERSION = "1.0.0";

const QUICK_PRESETS = [
  {
    id: "youtube",
    name: "YouTube",
    url: "https://www.youtube.com",
    scopePattern: "youtube.com",
    faviconUrl: "https://www.youtube.com/favicon.ico",
    themeColor: "#0f0f0f",
    openMode: "default",
    windowReuse: "default",
    minimalHeader: "default",
    showInRibbon: true,
    interceptBookmarks: true
  },
  {
    id: "youtube-music",
    name: "YouTube Music",
    url: "https://music.youtube.com",
    scopePattern: "music.youtube.com",
    faviconUrl: "https://music.youtube.com/favicon.ico",
    themeColor: "#030303",
    openMode: "default",
    windowReuse: "default",
    minimalHeader: "default",
    showInRibbon: true,
    interceptBookmarks: true
  }
];

const DEFAULT_SETTINGS = {
  enabled: true,
  initializedDefaults: false,
  defaultOpenMode: "window", // "window" | "tab"
  defaultWindowReuse: "single", // "single" | "multi"
  showAddressBarInstallBtn: true,
  interceptBookmarks: true,
  showMinimalHeader: true,
  monochromeFavicons: true,
  apps: [],
  syncConfigPath: "Sync Engine Config/webviewer-pwa.json",
  autoSyncConfigFile: false,
  autoLoadConfigOnStartup: false
};

function applyTooltip(el, text) {
  if (!el || !text) return;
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

function safeParseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u;
  } catch (_) {
    return null;
  }
}

function normalizeScopePattern(rawScope, fallbackUrl) {
  const src = String(rawScope || "").trim();
  if (!src) {
    const parsed = safeParseUrl(fallbackUrl);
    if (!parsed) return "";
    return parsed.hostname.replace(/^www\./i, "").toLowerCase();
  }
  if (/^https?:\/\//i.test(src)) {
    const parsed = safeParseUrl(src);
    if (!parsed) return src.toLowerCase();
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const pathPart = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.replace(/\/+$/, "") : "";
    return pathPart ? `${host}${pathPart}` : host;
  }
  return src.replace(/^www\./i, "").replace(/\/+$/, "").toLowerCase();
}

function slugifyId(text, existingIds = new Set()) {
  const base =
    String(text || "web-app")
      .toLowerCase()
      .replace(/^www\./i, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "web-app";
  if (!existingIds.has(base)) return base;
  let n = 2;
  while (existingIds.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

function normalizeAppRecord(raw, existingIds = new Set()) {
  if (!raw || typeof raw !== "object") return null;
  const parsedUrl = safeParseUrl(raw.url);
  if (!parsedUrl) return null;
  const cleanUrl = parsedUrl.href;
  const hostFallback = parsedUrl.hostname.replace(/^www\./i, "");
  const name = String(raw.name || hostFallback || "Web App").trim().slice(0, 80) || "Web App";
  const scopePattern = normalizeScopePattern(raw.scopePattern, cleanUrl);
  const id = String(raw.id || "").trim() || slugifyId(name || scopePattern, existingIds);
  existingIds.add(id);

  const openMode = ["default", "window", "tab"].includes(raw.openMode) ? raw.openMode : "default";
  const windowReuse = ["default", "single", "multi"].includes(raw.windowReuse) ? raw.windowReuse : "default";
  const minimalHeader = ["default", "show", "hide"].includes(raw.minimalHeader) ? raw.minimalHeader : "default";

  return {
    id,
    name,
    url: cleanUrl,
    scopePattern,
    faviconDataUrl: typeof raw.faviconDataUrl === "string" && raw.faviconDataUrl.startsWith("data:") ? raw.faviconDataUrl : "",
    faviconUrl: typeof raw.faviconUrl === "string" ? raw.faviconUrl.trim() : `${parsedUrl.origin}/favicon.ico`,
    themeColor: typeof raw.themeColor === "string" ? raw.themeColor.trim() : "",
    openMode,
    windowReuse,
    minimalHeader,
    showInRibbon: raw.showInRibbon !== false,
    interceptBookmarks: raw.interceptBookmarks !== false,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString()
  };
}

function cloneDefaultSettings(seedPresets = false) {
  const usedIds = new Set();
  const seeded = seedPresets ? QUICK_PRESETS.map((p) => normalizeAppRecord(p, usedIds)).filter(Boolean) : [];
  return {
    ...DEFAULT_SETTINGS,
    initializedDefaults: seedPresets,
    apps: seeded
  };
}

function mergeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const hasSavedApps = Array.isArray(src.apps);
  const initializedDefaults = src.initializedDefaults === true || (hasSavedApps && src.apps.length > 0);
  const base = cloneDefaultSettings(!initializedDefaults && !hasSavedApps);

  const out = {
    ...base,
    enabled: typeof src.enabled === "boolean" ? src.enabled : base.enabled,
    initializedDefaults: initializedDefaults || src.initializedDefaults === true || true,
    defaultOpenMode: src.defaultOpenMode === "tab" ? "tab" : "window",
    defaultWindowReuse: src.defaultWindowReuse === "multi" ? "multi" : "single",
    showAddressBarInstallBtn:
      typeof src.showAddressBarInstallBtn === "boolean" ? src.showAddressBarInstallBtn : base.showAddressBarInstallBtn,
    interceptBookmarks:
      typeof src.interceptBookmarks === "boolean" ? src.interceptBookmarks : base.interceptBookmarks,
    showMinimalHeader: typeof src.showMinimalHeader === "boolean" ? src.showMinimalHeader : base.showMinimalHeader,
    monochromeFavicons:
      typeof src.monochromeFavicons === "boolean" ? src.monochromeFavicons : base.monochromeFavicons,
    syncConfigPath: String(src.syncConfigPath || base.syncConfigPath).trim() || base.syncConfigPath,
    autoSyncConfigFile:
      typeof src.autoSyncConfigFile === "boolean" ? src.autoSyncConfigFile : base.autoSyncConfigFile,
    autoLoadConfigOnStartup:
      typeof src.autoLoadConfigOnStartup === "boolean" ? src.autoLoadConfigOnStartup : base.autoLoadConfigOnStartup
  };

  if (hasSavedApps) {
    const usedIds = new Set();
    out.apps = src.apps.map((a) => normalizeAppRecord(a, usedIds)).filter(Boolean);
  }
  return out;
}

function normalizeImportedSettings(parsed) {
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Root JSON value must be an object");
  }
  const inner = parsed.settings && typeof parsed.settings === "object" ? parsed.settings : parsed;
  return mergeSettings({ ...inner, initializedDefaults: true });
}

function scoreAppUrlMatch(rawUrl, app) {
  const u = safeParseUrl(rawUrl);
  if (!u || !app) return 0;
  const scope = normalizeScopePattern(app.scopePattern, app.url);
  if (!scope) return 0;

  const slashIdx = scope.indexOf("/");
  const scopeHost = (slashIdx === -1 ? scope : scope.slice(0, slashIdx)).toLowerCase();
  const scopePath = (slashIdx === -1 ? "" : scope.slice(slashIdx)).toLowerCase();

  const urlHost = u.hostname.replace(/^www\./i, "").toLowerCase();
  const rawHost = u.hostname.toLowerCase();

  let hostScore = 0;
  if (rawHost === scopeHost || urlHost === scopeHost) {
    hostScore = 1000 + scopeHost.length * 10;
  } else if (urlHost.endsWith(`.${scopeHost}`)) {
    // Subdomain under matched root scope (lower specificity than exact subdomain match)
    hostScore = 300 + scopeHost.length * 5;
  } else {
    return 0;
  }

  if (scopePath) {
    const urlPath = (u.pathname || "/").toLowerCase();
    if (!urlPath.startsWith(scopePath)) return 0;
    return hostScore + 500 + scopePath.length * 10;
  }

  return hostScore;
}

function findMatchingApp(rawUrl, apps) {
  if (!Array.isArray(apps) || !apps.length) return null;
  let best = null;
  let bestScore = 0;
  for (const app of apps) {
    const sc = scoreAppUrlMatch(rawUrl, app);
    if (sc > bestScore) {
      bestScore = sc;
      best = app;
    }
  }
  return best;
}

async function fetchUrlAsDataUrl(iconUrl) {
  if (!iconUrl || typeof fetch !== "function" || typeof FileReader === "undefined") return "";
  try {
    const resp = await fetch(iconUrl);
    if (!resp.ok) return "";
    const blob = await resp.blob();
    if (!blob || blob.size === 0 || blob.size > 512 * 1024) return "";
    if (!blob.type.startsWith("image/") && !blob.type.includes("icon") && !blob.type.includes("xml")) {
      return "";
    }
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = typeof reader.result === "string" ? reader.result : "";
        resolve(res.startsWith("data:") ? res : "");
      };
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
  } catch (_) {
    return "";
  }
}

function renderAppIcon(containerEl, app, { monochrome = true, sizeClass = "wv-pwa-size-18", fallbackIcon = "app-window" } = {}) {
  if (!containerEl || typeof document === "undefined") return;
  const doc = containerEl.ownerDocument || document;
  const existingImgs = containerEl.querySelectorAll?.(".wv-pwa-favicon-img");
  if (existingImgs) {
    for (const img of existingImgs) img.remove();
  }

  const iconSrc = app?.faviconDataUrl || app?.faviconUrl || "";
  if (iconSrc) {
    containerEl.classList?.add("wv-pwa-has-favicon");
    containerEl.classList?.remove("wv-pwa-no-favicon");
    const img = doc.createElement("img");
    img.className = `wv-pwa-favicon-img ${sizeClass}${monochrome ? " is-monochrome" : ""}`;
    img.alt = "";
    img.decoding = "async";
    img.src = iconSrc;
    img.addEventListener("error", () => {
      if (app?.faviconDataUrl && app?.faviconUrl && img.src !== app.faviconUrl) {
        img.src = app.faviconUrl;
        return;
      }
      img.remove();
      containerEl.classList?.remove("wv-pwa-has-favicon");
      containerEl.classList?.add("wv-pwa-no-favicon");
      if (typeof setIcon === "function") {
        setIcon(containerEl, fallbackIcon);
      }
    });
    if (containerEl.prepend) {
      containerEl.prepend(img);
    } else {
      containerEl.appendChild(img);
    }
  } else {
    containerEl.classList?.remove("wv-pwa-has-favicon");
    containerEl.classList?.add("wv-pwa-no-favicon");
    if (typeof setIcon === "function") {
      setIcon(containerEl, fallbackIcon);
    }
  }
}

const GUEST_SCRAPE_SCRIPT = `(async () => {
  const result = {
    url: location.href,
    origin: location.origin,
    host: location.hostname,
    title: document.title || location.hostname,
    siteName: "",
    themeColor: "",
    manifestUrl: "",
    faviconUrl: "",
    faviconDataUrl: ""
  };

  try {
    const appName = document.querySelector('meta[name="application-name"]')?.getAttribute("content");
    const ogName = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content");
    const metaTheme = document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
    result.siteName = (appName || ogName || "").trim();
    result.themeColor = (metaTheme || "").trim();
  } catch (_) {}

  const candidates = [];
  try {
    const manifestEl = document.querySelector('link[rel="manifest"]');
    if (manifestEl?.href) {
      result.manifestUrl = manifestEl.href;
      try {
        const mRes = await fetch(manifestEl.href, { credentials: "same-origin" });
        if (mRes.ok) {
          const manifest = await mRes.json();
          if (manifest.short_name || manifest.name) {
            result.siteName = String(manifest.short_name || manifest.name).trim();
          }
          if (manifest.theme_color && !result.themeColor) {
            result.themeColor = String(manifest.theme_color).trim();
          }
          if (Array.isArray(manifest.icons)) {
            for (const ic of manifest.icons) {
              if (!ic?.src) continue;
              const abs = new URL(ic.src, manifestEl.href).href;
              const sizeStr = String(ic.sizes || "0").split("x")[0];
              const sz = parseInt(sizeStr, 10) || 48;
              candidates.push({ url: abs, score: 200 + Math.min(sz, 512) });
            }
          }
        }
      } catch (_) {}
    }
  } catch (_) {}

  try {
    const iconLinks = document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="shortcut icon"]');
    for (const el of iconLinks) {
      if (!el.href) continue;
      const rel = (el.rel || "").toLowerCase();
      const sizeStr = String(el.getAttribute("sizes") || "0").split("x")[0];
      const sz = parseInt(sizeStr, 10) || (rel.includes("apple-touch") ? 180 : 32);
      const bonus = rel.includes("svg") ? 350 : rel.includes("apple-touch") ? 180 : 120;
      candidates.push({ url: el.href, score: bonus + Math.min(sz, 512) });
    }
  } catch (_) {}

  candidates.push({ url: location.origin + "/favicon.ico", score: 10 });
  candidates.sort((a, b) => b.score - a.score);
  result.faviconUrl = candidates[0]?.url || "";

  for (const c of candidates.slice(0, 3)) {
    try {
      const resp = await fetch(c.url, { credentials: "same-origin" });
      if (!resp.ok) continue;
      const blob = await resp.blob();
      if (!blob || blob.size === 0 || blob.size > 512 * 1024) continue;
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
      });
      if (dataUrl && dataUrl.startsWith("data:")) {
        result.faviconDataUrl = dataUrl;
        result.faviconUrl = c.url;
        break;
      }
    } catch (_) {}
  }

  return result;
})()`;

const MODULE_CSS = `
.wv-pwa-action {
  position: relative;
  transition: color 0.15s ease, opacity 0.15s ease;
}
.wv-pwa-action.is-installed {
  color: var(--interactive-accent);
}
.wv-pwa-action.is-hidden-btn {
  display: none !important;
}
.wv-pwa-action.wv-pwa-has-favicon > svg,
.wv-pwa-ribbon-icon.wv-pwa-has-favicon > svg {
  display: none !important;
}
.wv-pwa-favicon-img {
  display: block;
  object-fit: contain;
  border-radius: 3px;
  pointer-events: none;
  flex-shrink: 0;
}
.wv-pwa-favicon-img.wv-pwa-size-14 {
  width: 14px;
  height: 14px;
}
.wv-pwa-favicon-img.wv-pwa-size-16 {
  width: 16px;
  height: 16px;
}
.wv-pwa-favicon-img.wv-pwa-size-18 {
  width: 18px;
  height: 18px;
}
.wv-pwa-favicon-img.wv-pwa-size-22 {
  width: 22px;
  height: 22px;
}
.wv-pwa-favicon-img.is-monochrome {
  filter: grayscale(100%) contrast(1.25) brightness(1.06);
  opacity: var(--icon-opacity, 0.85);
}
.wv-pwa-ribbon-icon:hover .wv-pwa-favicon-img.is-monochrome,
.wv-pwa-action:hover .wv-pwa-favicon-img.is-monochrome,
.wv-pwa-mini-btn:hover .wv-pwa-favicon-img {
  opacity: 1;
}
.wv-pwa-badge-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--interactive-accent);
  pointer-events: none;
}
.wv-pwa-badge-dot.is-hidden {
  display: none !important;
}

/* Distraction-Free PWA Leaf & Popout App Window */
.wv-pwa-leaf {
  display: flex !important;
  flex-direction: column !important;
}
.wv-pwa-leaf .view-header {
  display: none !important;
}
.wv-pwa-leaf .view-content {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  height: 100% !important;
  display: flex !important;
  flex-direction: column !important;
}
.wv-pwa-leaf .webviewer-content {
  flex: 1 1 auto !important;
  padding: 0 !important;
  margin: 0 !important;
  height: 100% !important;
}
.wv-pwa-leaf webview {
  width: 100% !important;
  height: 100% !important;
  border: none !important;
}

/* Popout App Window Tab-Strip Cleanup */
.wv-pwa-window .titlebar {
  height: 30px !important;
  min-height: 30px !important;
  border-bottom: 1px solid var(--background-modifier-border);
}
.wv-pwa-window .workspace-tab-header-container {
  height: 30px !important;
  min-height: 30px !important;
  padding: 0 8px !important;
  border-bottom: 1px solid var(--background-modifier-border) !important;
  -webkit-app-region: drag;
}
.wv-pwa-window .workspace-tab-header-container-inner,
.wv-pwa-window .workspace-tab-header-new-tab,
.wv-pwa-window .workspace-tab-header-tab-list {
  display: none !important;
}
.wv-pwa-window .titlebar-button-container {
  height: 30px !important;
}

/* Minimal App Window Header */
.wv-pwa-mini-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  background: var(--background-secondary);
  border-bottom: 1px solid var(--background-modifier-border);
  font-size: 12px;
  color: var(--text-muted);
  user-select: none;
  flex-shrink: 0;
}
.wv-pwa-mini-header.is-hidden-header {
  display: none !important;
}
.wv-pwa-mini-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}
.wv-pwa-mini-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.wv-pwa-mini-icon svg {
  width: 14px;
  height: 14px;
}
.wv-pwa-mini-title {
  font-weight: 600;
  color: var(--text-normal);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wv-pwa-mini-host {
  font-size: 11px;
  color: var(--text-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wv-pwa-mini-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.wv-pwa-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}
.wv-pwa-mini-btn:hover {
  background: var(--background-modifier-hover);
  color: var(--text-normal);
}
.wv-pwa-mini-btn svg {
  width: 14px;
  height: 14px;
}

/* Modals & Settings */
.wv-pwa-modal {
  width: min(560px, 92vw);
}
.wv-pwa-preview-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 10px;
  border: 1px solid var(--background-modifier-border);
  background: var(--background-secondary);
}
.wv-pwa-preview-icon {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: var(--background-primary);
  border: 1px solid var(--background-modifier-border);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.wv-pwa-preview-icon svg {
  width: 18px;
  height: 18px;
}
.wv-pwa-preview-meta {
  min-width: 0;
  flex: 1 1 auto;
}
.wv-pwa-preview-name {
  font-weight: 600;
  color: var(--text-normal);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wv-pwa-preview-url {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wv-pwa-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}
.wv-pwa-launcher-search {
  width: 100%;
  margin-bottom: 10px;
}
.wv-pwa-launcher-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 340px;
  overflow-y: auto;
  margin-bottom: 12px;
}
.wv-pwa-launcher-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--background-modifier-border);
  background: var(--background-secondary);
}
.wv-pwa-launcher-item:hover {
  border-color: var(--interactive-accent);
}
.wv-pwa-launcher-info {
  flex: 1 1 auto;
  min-width: 0;
  cursor: pointer;
}
.wv-pwa-launcher-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-normal);
}
.wv-pwa-launcher-sub {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wv-pwa-launcher-btns {
  display: flex;
  align-items: center;
  gap: 4px;
}
.wv-pwa-settings-tab .setting-item-name {
  word-break: break-word;
}
.wv-pwa-app-row-icon {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: 8px;
  background: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  vertical-align: middle;
}
.wv-pwa-json-area {
  width: 100%;
  min-height: 150px;
  font-family: var(--font-monospace);
  font-size: 11px;
}
`;

class InstallOrEditAppModal extends BaseModal {
  constructor(app, moduleInstance, initialDraft = {}, { existingAppId = null, sourceView = null, onSaved = null } = {}) {
    super(app);
    this.module = moduleInstance;
    this.existingAppId = existingAppId;
    this.sourceView = sourceView;
    this.onSaved = onSaved;
    this.launchOnSave = !existingAppId;
    this.draft = {
      name: initialDraft.name || "",
      url: initialDraft.url || "",
      scopePattern: initialDraft.scopePattern || normalizeScopePattern("", initialDraft.url),
      faviconUrl: initialDraft.faviconUrl || "",
      faviconDataUrl: initialDraft.faviconDataUrl || "",
      themeColor: initialDraft.themeColor || "",
      openMode: initialDraft.openMode || "default",
      windowReuse: initialDraft.windowReuse || "default",
      minimalHeader: initialDraft.minimalHeader || "default",
      showInRibbon: initialDraft.showInRibbon !== false,
      interceptBookmarks: initialDraft.interceptBookmarks !== false
    };
  }

  refreshPreview(previewIconEl, previewTitleEl, previewUrlEl) {
    renderAppIcon(previewIconEl, this.draft, {
      monochrome: this.module.moduleSettings.monochromeFavicons !== false,
      sizeClass: "wv-pwa-size-22"
    });
    previewTitleEl?.setText?.(this.draft.name || "Untitled Web App");
    previewUrlEl?.setText?.(this.draft.url || "https://...");
  }

  onOpen() {
    this.module.ensureCssInDocument(this.contentEl?.ownerDocument);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("wv-pwa-modal");
    this.setTitle(this.existingAppId ? `Edit Web App: ${this.draft.name}` : "Install Site as Web App (PWA)");

    const previewRow = contentEl.createDiv({ cls: "wv-pwa-preview-row" });
    const previewIcon = previewRow.createDiv({ cls: "wv-pwa-preview-icon" });
    const previewMeta = previewRow.createDiv({ cls: "wv-pwa-preview-meta" });
    const previewTitle = previewMeta.createDiv({ cls: "wv-pwa-preview-name" });
    const previewUrl = previewMeta.createDiv({ cls: "wv-pwa-preview-url" });
    this.refreshPreview(previewIcon, previewTitle, previewUrl);

    const refreshBtn = previewRow.createEl("button", { text: "Fetch Icon" });
    applyTooltip(refreshBtn, "Fetch and cache webpage favicon locally");
    refreshBtn.addEventListener("click", async () => {
      refreshBtn.disabled = true;
      refreshBtn.setText("Fetching...");
      try {
        if (this.sourceView) {
          const wv = this.module.resolveWebview(this.sourceView);
          const meta = await this.module.scrapeWebviewMetadata(wv);
          if (meta) {
            if (meta.faviconUrl) this.draft.faviconUrl = meta.faviconUrl;
            if (meta.faviconDataUrl) this.draft.faviconDataUrl = meta.faviconDataUrl;
          }
        }
        if (!this.draft.faviconDataUrl && (this.draft.faviconUrl || this.draft.url)) {
          const parsed = safeParseUrl(this.draft.url);
          const targetFav = this.draft.faviconUrl || (parsed ? `${parsed.origin}/favicon.ico` : "");
          if (targetFav) {
            this.draft.faviconUrl = targetFav;
            const cached = await fetchUrlAsDataUrl(targetFav);
            if (cached) this.draft.faviconDataUrl = cached;
          }
        }
        this.refreshPreview(previewIcon, previewTitle, previewUrl);
      } finally {
        refreshBtn.disabled = false;
        refreshBtn.setText("Fetch Icon");
      }
    });

    new Setting(contentEl)
      .setName("App Name")
      .setDesc("Shown in Obsidian Ribbon tooltip, Command Palette, and App Window header.")
      .addText((t) =>
        t.setValue(this.draft.name).onChange((v) => {
          this.draft.name = v;
          this.refreshPreview(previewIcon, previewTitle, previewUrl);
        })
      );

    new Setting(contentEl)
      .setName("Start URL")
      .setDesc("URL opened when launching this PWA from Ribbon or Commands.")
      .addText((t) =>
        t.setValue(this.draft.url).onChange((v) => {
          this.draft.url = v;
          if (!this.existingAppId) {
            this.draft.scopePattern = normalizeScopePattern("", v);
          }
          this.refreshPreview(previewIcon, previewTitle, previewUrl);
        })
      );

    new Setting(contentEl)
      .setName("Match Scope (Host / Path)")
      .setDesc("Bookmarks and Web Viewer URLs matching this host/path open in this PWA (e.g. youtube.com or music.youtube.com).")
      .addText((t) =>
        t.setValue(this.draft.scopePattern).onChange((v) => {
          this.draft.scopePattern = v;
        })
      );

    new Setting(contentEl)
      .setName("Presentation Mode")
      .setDesc("Open in a standalone Popout App Window or a Distraction-Free Tab.")
      .addDropdown((d) =>
        d
          .addOption("default", "Use Global Default")
          .addOption("window", "Separate App Window (Popout)")
          .addOption("tab", "Distraction-Free Tab")
          .setValue(this.draft.openMode)
          .onChange((v) => {
            this.draft.openMode = v;
          })
      );

    new Setting(contentEl)
      .setName("Window Reuse Behavior")
      .setDesc("Focus existing PWA window on launch or open a fresh window each time.")
      .addDropdown((d) =>
        d
          .addOption("default", "Use Global Default")
          .addOption("single", "Single Instance (Focus Existing Window)")
          .addOption("multi", "Multi Window (Always Open New)")
          .setValue(this.draft.windowReuse)
          .onChange((v) => {
            this.draft.windowReuse = v;
          })
      );

    new Setting(contentEl)
      .setName("Minimal App Header")
      .setDesc("Show slim Back / Reload / Copy URL header strip inside this PWA.")
      .addDropdown((d) =>
        d
          .addOption("default", "Use Global Default")
          .addOption("show", "Show Minimal Header")
          .addOption("hide", "Ultra-Clean (Hide Header)")
          .setValue(this.draft.minimalHeader)
          .onChange((v) => {
            this.draft.minimalHeader = v;
          })
      );

    new Setting(contentEl)
      .setName("Pin to Left Ribbon")
      .setDesc("Display monochrome webpage favicon launcher in Obsidian's left ribbon.")
      .addToggle((t) =>
        t.setValue(this.draft.showInRibbon).onChange((v) => {
          this.draft.showInRibbon = v;
        })
      );

    new Setting(contentEl)
      .setName("Intercept Obsidian Bookmarks")
      .setDesc("Open matching Obsidian Bookmarks directly in this distraction-free PWA.")
      .addToggle((t) =>
        t.setValue(this.draft.interceptBookmarks).onChange((v) => {
          this.draft.interceptBookmarks = v;
        })
      );

    if (!this.existingAppId) {
      new Setting(contentEl)
        .setName("Launch App Immediately")
        .setDesc("Open the new distraction-free PWA window right after installing.")
        .addToggle((t) =>
          t.setValue(this.launchOnSave).onChange((v) => {
            this.launchOnSave = v;
          })
        );
    }

    const footer = contentEl.createDiv({ cls: "wv-pwa-modal-footer" });
    if (this.existingAppId) {
      const delBtn = footer.createEl("button", { text: "Uninstall App", cls: "mod-warning" });
      delBtn.addEventListener("click", () => {
        this.module.uninstallApp(this.existingAppId);
        this.close();
        this.onSaved?.();
      });
    }
    const cancelBtn = footer.createEl("button", { text: "Cancel" });
    cancelBtn.addEventListener("click", () => this.close());

    const saveBtn = footer.createEl("button", {
      text: this.existingAppId ? "Save Changes" : "Install Web App",
      cls: "mod-cta"
    });
    saveBtn.addEventListener("click", async () => {
      const parsed = safeParseUrl(this.draft.url);
      if (!parsed) {
        showNotice(`${this.module.getModuleName()}: Please enter a valid http(s) URL.`);
        return;
      }
      if (!this.draft.faviconDataUrl && this.draft.faviconUrl) {
        const cached = await fetchUrlAsDataUrl(this.draft.faviconUrl);
        if (cached) this.draft.faviconDataUrl = cached;
      }
      const saved = this.module.upsertApp({
        ...this.draft,
        id: this.existingAppId || undefined,
        url: parsed.href
      });
      this.close();
      this.onSaved?.(saved);
      if (this.launchOnSave && saved) {
        await this.module.launchApp(saved.id, { targetUrl: parsed.href });
      }
    });
  }
}

class AppLauncherModal extends BaseModal {
  constructor(app, moduleInstance) {
    super(app);
    this.module = moduleInstance;
    this.query = "";
  }

  renderList(listEl) {
    listEl.empty();
    const q = this.query.trim().toLowerCase();
    const apps = (this.module.moduleSettings.apps || []).filter((a) => {
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.url.toLowerCase().includes(q) || a.scopePattern.toLowerCase().includes(q);
    });

    if (!apps.length) {
      listEl.createDiv({ cls: "setting-item-description", text: "No matching installed web apps." });
      return;
    }

    for (const item of apps) {
      const row = listEl.createDiv({ cls: "wv-pwa-launcher-item" });
      const iconBox = row.createDiv({ cls: "wv-pwa-preview-icon" });
      renderAppIcon(iconBox, item, {
        monochrome: this.module.moduleSettings.monochromeFavicons !== false,
        sizeClass: "wv-pwa-size-18"
      });

      const info = row.createDiv({ cls: "wv-pwa-launcher-info" });
      info.createDiv({ cls: "wv-pwa-launcher-title", text: item.name });
      info.createDiv({ cls: "wv-pwa-launcher-sub", text: `${item.scopePattern || item.url}` });
      info.addEventListener("click", (e) => {
        this.close();
        void this.module.launchApp(item.id, { forceNew: Boolean(e.shiftKey) });
      });

      const btns = row.createDiv({ cls: "wv-pwa-launcher-btns" });
      const openBtn = btns.createEl("button", { cls: "wv-pwa-mini-btn" });
      setIcon?.(openBtn, "external-link");
      applyTooltip(openBtn, `Launch ${item.name} (Shift+Click for new window)`);
      openBtn.addEventListener("click", (e) => {
        this.close();
        void this.module.launchApp(item.id, { forceNew: Boolean(e.shiftKey) });
      });

      const editBtn = btns.createEl("button", { cls: "wv-pwa-mini-btn" });
      setIcon?.(editBtn, "sliders-horizontal");
      applyTooltip(editBtn, `Edit ${item.name}`);
      editBtn.addEventListener("click", () => {
        new InstallOrEditAppModal(this.app, this.module, item, {
          existingAppId: item.id,
          onSaved: () => this.renderList(listEl)
        }).open();
      });
    }
  }

  onOpen() {
    this.module.ensureCssInDocument(this.contentEl?.ownerDocument);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("wv-pwa-modal");
    this.setTitle("Web Apps (PWA) Launcher");

    const search = contentEl.createEl("input", {
      type: "search",
      cls: "wv-pwa-launcher-search",
      placeholder: "Filter installed web apps..."
    });
    const listEl = contentEl.createDiv({ cls: "wv-pwa-launcher-list" });
    search.addEventListener("input", () => {
      this.query = search.value;
      this.renderList(listEl);
    });
    this.renderList(listEl);

    const footer = contentEl.createDiv({ cls: "wv-pwa-modal-footer" });
    const activeView = this.module.getActiveWebViewerView();
    if (activeView && !this.module.leafToApp.has(activeView.leaf)) {
      const installActiveBtn = footer.createEl("button", { text: "Install Active Site", cls: "mod-cta" });
      installActiveBtn.addEventListener("click", () => {
        this.close();
        void this.module.promptInstallFromView(activeView);
      });
    }
    const addCustomBtn = footer.createEl("button", { text: "Add Custom URL" });
    addCustomBtn.addEventListener("click", () => {
      new InstallOrEditAppModal(this.app, this.module, {}, { onSaved: () => this.renderList(listEl) }).open();
    });
    const settingsBtn = footer.createEl("button", { text: "Settings" });
    settingsBtn.addEventListener("click", () => {
      this.close();
      this.module.openModuleSettings();
    });

    setTimeout(() => search.focus(), 20);
  }
}

class PwaBackupJsonModal extends BaseModal {
  constructor(app, moduleInstance, onImported) {
    super(app);
    this.module = moduleInstance;
    this.onImported = onImported;
  }

  onOpen() {
    this.module.ensureCssInDocument(this.contentEl?.ownerDocument);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("wv-pwa-modal");
    this.setTitle("Web Viewer PWA Installer — Backup & Import JSON");

    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "Copy JSON below to back up your installed web apps and favicons, or paste exported JSON to restore."
    });

    const area = contentEl.createEl("textarea", { cls: "wv-pwa-json-area" });
    area.value = this.module.exportSettingsJson();

    const footer = contentEl.createDiv({ cls: "wv-pwa-modal-footer" });
    const copyBtn = footer.createEl("button", { text: "Copy JSON" });
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard?.writeText(area.value);
        showNotice(`${this.module.getModuleName()}: Copied config JSON.`);
      } catch (_) {}
    });
    const dlBtn = footer.createEl("button", { text: "Download File" });
    dlBtn.addEventListener("click", () => this.module.downloadSettingsJson());

    const importBtn = footer.createEl("button", { text: "Import & Apply JSON", cls: "mod-cta" });
    importBtn.addEventListener("click", async () => {
      const res = await this.module.importSettingsJson(area.value, { notify: true, syncFile: true });
      if (res.ok) {
        this.close();
        this.onImported?.();
      }
    });
  }
}

class WebViewerPwaSettingTab extends BasePluginSettingTab {
  constructor(app, pluginProxy, moduleInstance) {
    const id = moduleInstance ? moduleInstance.getModuleId() : MODULE_ID;
    const proxy = pluginProxy || {
      manifest: {
        id,
        name: moduleInstance ? moduleInstance.getModuleName() : DEFAULT_MODULE_NAME,
        version: MODULE_VERSION,
        minAppVersion: "1.8.0",
        description: "Universal PWA Installer for Obsidian Web Viewer"
      }
    };
    super(app, proxy);
    this.module = moduleInstance;
    this._id = id;
    this._customName = moduleInstance ? moduleInstance.getModuleName() : DEFAULT_MODULE_NAME;
    this.icon = "app-window";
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

  refreshDisplay() {
    if (typeof super.loadSettingItems === "function" && typeof super.getSettingDefinitions === "function") {
      this.loadSettingItems();
      super.display();
      return;
    }
    this.display();
  }

  getControlValue(key) {
    return this.module.moduleSettings[key];
  }

  async setControlValue(key, val) {
    const s = this.module.moduleSettings;
    if (key in s) {
      s[key] = typeof val === "string" ? val.trim() || DEFAULT_SETTINGS[key] : val;
    }
    this.module.saveModuleSettings(key !== "syncConfigPath");
    if (key === "enabled" || key === "monochromeFavicons") {
      this.module.syncRibbonIcons();
      this.module.refreshAllChrome();
      this.module.syncDynamicCommands();
    } else if (key === "showAddressBarInstallBtn") {
      this.module.updateAllActionButtons();
    } else if (key === "showMinimalHeader" || key === "defaultOpenMode" || key === "defaultWindowReuse") {
      this.module.refreshAllChrome();
    }
  }

  getSettingDefinitions() {
    this.containerEl?.addClass?.("wv-pwa-settings-tab");
    const s = this.module.moduleSettings;
    const rerenderSelf = () => this.refreshDisplay();

    const page = (name, desc, children, summaryFn) => ({
      name,
      desc,
      children,
      ...(summaryFn ? { summary: summaryFn } : {})
    });
    const group = (title, children) => ({ title, children });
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

    const installedItems = (s.apps || []).map((appItem) => ({
      name: appItem.name,
      desc: `${appItem.scopePattern || appItem.url} · ${appItem.openMode === "default" ? s.defaultOpenMode : appItem.openMode} · ${appItem.windowReuse === "default" ? s.defaultWindowReuse : appItem.windowReuse}`,
      render: (setting) => {
        const iconHolder = setting.nameEl?.createSpan({ cls: "wv-pwa-app-row-icon" });
        if (iconHolder) {
          setting.nameEl.prepend(iconHolder);
          renderAppIcon(iconHolder, appItem, {
            monochrome: s.monochromeFavicons !== false,
            sizeClass: "wv-pwa-size-16"
          });
        }
        setting.addExtraButton((btn) =>
          btn
            .setIcon("external-link")
            .setTooltip(`Launch ${appItem.name}`)
            .onClick(() => {
              this.app?.setting?.close?.();
              void this.module.launchApp(appItem.id);
            })
        );
        setting.addExtraButton((btn) =>
          btn
            .setIcon("sliders-horizontal")
            .setTooltip(`Configure ${appItem.name}`)
            .onClick(() => {
              new InstallOrEditAppModal(this.app, this.module, appItem, {
                existingAppId: appItem.id,
                onSaved: rerenderSelf
              }).open();
            })
        );
        setting.addExtraButton((btn) =>
          btn
            .setIcon("trash-2")
            .setTooltip(`Uninstall ${appItem.name}`)
            .onClick(() => {
              this.module.uninstallApp(appItem.id);
              rerenderSelf();
            })
        );
      }
    }));

    const installedAppsPage = page(
      "Installed Web Apps",
      "Manage installed PWAs, launch modes, monochrome favicons, Ribbon pins, and custom scopes.",
      [
        group("Add & Presets", [
          {
            name: "Install Custom Web App URL",
            desc: "Install any website URL or scrape the active Web Viewer tab as a standalone PWA.",
            render: (setting) => {
              setting.addButton((btn) =>
                btn
                  .setButtonText("Add Custom App")
                  .setCta()
                  .onClick(() => {
                    new InstallOrEditAppModal(this.app, this.module, {}, { onSaved: rerenderSelf }).open();
                  })
              );
            }
          },
          ...QUICK_PRESETS.filter((p) => !s.apps.some((a) => a.id === p.id)).map((preset) => ({
            name: `Quick Add Preset: ${preset.name}`,
            desc: `${preset.url} (${preset.scopePattern})`,
            render: (setting) => {
              setting.addButton((btn) =>
                btn.setButtonText(`Install ${preset.name}`).onClick(async () => {
                  const cached = preset.faviconUrl ? await fetchUrlAsDataUrl(preset.faviconUrl) : "";
                  this.module.upsertApp({ ...preset, faviconDataUrl: cached });
                  rerenderSelf();
                })
              );
            }
          }))
        ]),
        group(`Installed Apps (${installedItems.length})`, installedItems.length ? installedItems : [
          {
            name: "No Web Apps Installed",
            desc: "Use the Install App icon in Web Viewer's address bar or Add Custom App above.",
            render: () => {}
          }
        ])
      ],
      () => `${(s.apps || []).length} installed`
    );

    const backupPage = page(
      "Backup & Vault JSON Sync",
      "Export, import, or sync your installed PWA registry and cached favicons via vault JSON.",
      [
        group("Vault Sync JSON", [
          {
            name: "Vault Config Sync JSON Path",
            desc: "Saved inside your vault so Sync Engine mirrors installed PWAs across devices.",
            control: { type: "text", key: "syncConfigPath", placeholder: DEFAULT_SETTINGS.syncConfigPath }
          },
          toggleDef("autoSyncConfigFile", "Auto-Save Config to Vault JSON", "Update vault JSON automatically whenever PWAs are installed or changed."),
          toggleDef("autoLoadConfigOnStartup", "Auto-Load Config on Startup", "Restore installed PWAs from vault JSON when module loads.")
        ]),
        group("Import / Export", [
          {
            name: "Save Config JSON Now",
            desc: "Write current installed PWAs and settings to Vault JSON immediately.",
            render: (setting) =>
              setting.addButton((btn) =>
                btn.setButtonText("Save JSON").setCta().onClick(() => void this.module.saveConfigToVaultFile(true))
              )
          },
          {
            name: "Load Config JSON Now",
            desc: "Restore installed PWAs from the configured Vault JSON file.",
            render: (setting) =>
              setting.addButton((btn) =>
                btn.setButtonText("Load JSON").onClick(async () => {
                  await this.module.loadConfigFromVaultFile(true);
                  rerenderSelf();
                })
              )
          },
          {
            name: "Open Import / Export Modal",
            desc: "Copy, download, or paste JSON configuration directly.",
            render: (setting) =>
              setting.addButton((btn) =>
                btn.setButtonText("Open JSON Modal").onClick(() => {
                  new PwaBackupJsonModal(this.app, this.module, rerenderSelf).open();
                })
              )
          }
        ])
      ],
      () => (s.autoSyncConfigFile ? "Auto-sync" : "Manual")
    );

    return [
      group("General", [
        toggleDef("enabled", "Enable Web Viewer PWA Installer", "Master switch for PWA omnibox installation, Ribbon icons, and Bookmark routing."),
        dropdownDef("defaultOpenMode", "Default Presentation Mode", "Default display style when launching installed PWAs.", {
          window: "Separate App Window (Popout)",
          tab: "Distraction-Free Tab"
        }),
        dropdownDef("defaultWindowReuse", "Default Window Reuse", "Focus an existing window for that app or open a new window every time.", {
          single: "Single Instance (Focus Existing Window)",
          multi: "Multi Window (Always Open New)"
        }),
        toggleDef("showAddressBarInstallBtn", "Web Viewer Address-Bar Install Button", "Show the Install / Open App button inside every Web Viewer toolbar."),
        toggleDef("interceptBookmarks", "Intercept Matching Obsidian Bookmarks", "Automatically open matching bookmark URLs inside their installed PWA view."),
        toggleDef("showMinimalHeader", "Show Minimal App Window Header", "Show a compact slim header bar (Back, Forward, Reload, Copy URL, Open in Tab) inside PWA views."),
        toggleDef("monochromeFavicons", "Monochrome Webpage Favicons", "Render webpage favicons in monochrome matching Obsidian's icon aesthetic.")
      ]),
      installedAppsPage,
      backupPage,
      group(undefined, [
        {
          name: "Open App Launcher",
          desc: "Open the quick searchable launcher for all installed web apps.",
          action: () => {
            this.app?.setting?.close?.();
            new AppLauncherModal(this.app, this.module).open();
          }
        },
        {
          name: "Module Version",
          desc: `v${MODULE_VERSION} · Universal PWA Installer for Obsidian Web Viewer`,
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
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName("Enable Web Viewer PWA Installer").addToggle((t) =>
      t.setValue(!!this.module.moduleSettings.enabled).onChange(async (val) => {
        await this.setControlValue("enabled", val);
      })
    );
  }
}

class WebViewerPwaModule {
  constructor(ctx) {
    this.ctx = ctx;
    this.cleanups = [];
    this.settingTab = null;
    this.injectedDocs = new WeakSet();
    this.trackedViews = new Set();
    this.viewBindings = new WeakMap();
    this.leafToApp = new WeakMap();
    this.appLeaves = new Map();
    this.ribbonEls = [];
    this.ribbonObservers = [];
    this.dynamicCmdIds = [];
    this.staticCmdIds = [];
    this.moduleSettings = cloneDefaultSettings(true);
  }

  getModuleId() {
    if (this.ctx.loadedModules) {
      for (const [id, modClass] of this.ctx.loadedModules.entries()) {
        if (modClass === this.constructor) return id;
      }
    }
    return this.ctx.manifest?.id || MODULE_ID;
  }

  getModuleName() {
    return this.ctx.manifest?.name || DEFAULT_MODULE_NAME;
  }

  resolveWebview(view) {
    if (!view) return null;
    if (view.webview) return view.webview;
    const container = view.containerEl || view.contentEl;
    return container?.querySelector?.("webview") || null;
  }

  getWebviewUrl(view) {
    if (!view) return "";
    const wv = this.resolveWebview(view);
    try {
      const u = wv?.getURL?.();
      if (u) return u;
    } catch (_) {}
    return view.url || view.getState?.()?.url || wv?.getAttribute?.("src") || "";
  }

  getActiveWebViewerView() {
    const active = this.ctx.app?.workspace?.activeLeaf?.view;
    if (active && (active.getViewType?.() === "webviewer" || this.resolveWebview(active))) {
      return active;
    }
    for (const v of this.trackedViews) {
      if (v?.containerEl?.isConnected) return v;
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

  saveModuleSettings(syncVaultFile = false) {
    try {
      const id = this.getModuleId();
      if (this.ctx.plugin?.settings?.moduleConfigs) {
        this.ctx.plugin.settings.moduleConfigs[id] = { ...this.moduleSettings };
      }
      this.ctx.saveSettings?.();
    } catch (e) {
      console.error("[webviewer-pwa] Save settings error:", e);
    }
    if (syncVaultFile && this.moduleSettings.autoSyncConfigFile && this.moduleSettings.syncConfigPath) {
      void this.saveConfigToVaultFile(false);
    }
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
      a.href = url;
      a.download = `${MODULE_ID}-config-${new Date().toISOString().slice(0, 10)}.json`;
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
      this.syncRibbonIcons();
      this.syncDynamicCommands();
      this.refreshAllChrome();
      this.updateAllActionButtons();
      if (notify) showNotice(`${this.getModuleName()}: Imported and applied config JSON.`);
      return { ok: true };
    } catch (err) {
      if (notify) showNotice(`${this.getModuleName()}: Invalid config JSON (${err.message}).`);
      return { ok: false, error: err.message };
    }
  }

  async saveConfigToVaultFile(notify = true) {
    const adapter = this.ctx.app?.vault?.adapter;
    const rawPath = (this.moduleSettings.syncConfigPath || DEFAULT_SETTINGS.syncConfigPath).replace(/^\/+/, "");
    if (!adapter || !rawPath) return false;
    try {
      const parts = rawPath.split("/");
      if (parts.length > 1) {
        const folder = parts.slice(0, -1).join("/");
        if (!(await adapter.exists(folder))) {
          await adapter.mkdir(folder);
        }
      }
      await adapter.write(rawPath, this.exportSettingsJson());
      if (notify) showNotice(`${this.getModuleName()}: Saved config JSON to "${rawPath}".`);
      return true;
    } catch (err) {
      if (notify) showNotice(`${this.getModuleName()}: Failed saving config JSON: ${err.message}`);
      return false;
    }
  }

  async loadConfigFromVaultFile(notify = true) {
    const adapter = this.ctx.app?.vault?.adapter;
    const rawPath = (this.moduleSettings.syncConfigPath || DEFAULT_SETTINGS.syncConfigPath).replace(/^\/+/, "");
    if (!adapter || !rawPath) return { ok: false };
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

  openModuleSettings() {
    const app = this.ctx.app;
    if (app?.setting) {
      app.setting.open();
      app.setting.openTabById(this.getModuleId());
    }
  }

  async scrapeWebviewMetadata(webview) {
    if (!webview || typeof webview.executeJavaScript !== "function") return null;
    try {
      const meta = await webview.executeJavaScript(GUEST_SCRAPE_SCRIPT);
      if (meta && !meta.faviconDataUrl && meta.faviconUrl) {
        meta.faviconDataUrl = await fetchUrlAsDataUrl(meta.faviconUrl);
      }
      return meta;
    } catch (_) {
      return null;
    }
  }

  async promptInstallFromView(view) {
    const url = this.getWebviewUrl(view);
    const parsed = safeParseUrl(url);
    const wv = this.resolveWebview(view);
    const scraped = wv ? await this.scrapeWebviewMetadata(wv) : null;
    const draftUrl = scraped?.url || parsed?.href || "";
    const draftHost = safeParseUrl(draftUrl)?.hostname?.replace(/^www\./i, "") || "";
    const draftName = scraped?.siteName || (scraped?.title ? scraped.title.split(" - ").pop().trim() : draftHost);
    const draft = {
      name: draftName || draftHost || "Web App",
      url: parsed?.origin || draftUrl,
      scopePattern: draftHost,
      faviconUrl: scraped?.faviconUrl || (parsed ? `${parsed.origin}/favicon.ico` : ""),
      faviconDataUrl: scraped?.faviconDataUrl || "",
      themeColor: scraped?.themeColor || ""
    };
    new InstallOrEditAppModal(this.ctx.app, this, draft, { sourceView: view }).open();
  }

  upsertApp(rawApp) {
    const apps = [...(this.moduleSettings.apps || [])];
    const existingIdx = rawApp.id ? apps.findIndex((a) => a.id === rawApp.id) : -1;
    const usedIds = new Set(apps.map((a) => a.id));
    if (existingIdx !== -1) usedIds.delete(apps[existingIdx].id);
    const normalized = normalizeAppRecord(rawApp, usedIds);
    if (!normalized) return null;

    if (existingIdx !== -1) {
      apps[existingIdx] = normalized;
    } else {
      apps.push(normalized);
    }
    this.moduleSettings.apps = apps;
    this.moduleSettings.initializedDefaults = true;
    this.saveModuleSettings(true);
    this.syncRibbonIcons();
    this.syncDynamicCommands();
    this.refreshAllChrome();
    this.updateAllActionButtons();
    return normalized;
  }

  uninstallApp(appId) {
    const before = (this.moduleSettings.apps || []).length;
    this.moduleSettings.apps = (this.moduleSettings.apps || []).filter((a) => a.id !== appId);
    if (this.moduleSettings.apps.length !== before) {
      this.moduleSettings.initializedDefaults = true;
      this.saveModuleSettings(true);
      const leaves = this.appLeaves.get(appId);
      if (leaves) {
        for (const leaf of leaves) {
          this.clearPwaChrome(leaf);
        }
        this.appLeaves.delete(appId);
      }
      this.syncRibbonIcons();
      this.syncDynamicCommands();
      this.updateAllActionButtons();
      showNotice(`${this.getModuleName()}: Uninstalled app.`);
    }
  }

  clearRibbonIcons() {
    for (const obs of this.ribbonObservers) {
      try {
        obs?.disconnect?.();
      } catch (_) {}
    }
    this.ribbonObservers = [];
    for (const el of this.ribbonEls) {
      try {
        el?.remove?.();
      } catch (_) {}
    }
    this.ribbonEls = [];
  }

  syncRibbonIcons() {
    this.clearRibbonIcons();
    if (!this.moduleSettings.enabled || typeof this.ctx.addRibbonIcon !== "function") return;
    const mono = this.moduleSettings.monochromeFavicons !== false;

    for (const appItem of this.moduleSettings.apps || []) {
      if (appItem.showInRibbon === false) continue;
      const rib = this.ctx.addRibbonIcon("app-window", `Open ${appItem.name}`, (evt) => {
        void this.launchApp(appItem.id, { forceNew: Boolean(evt?.shiftKey) });
      });
      if (rib) {
        rib.addClass?.("wv-pwa-ribbon-icon");
        const ensureIcon = () => {
          renderAppIcon(rib, appItem, { monochrome: mono, sizeClass: "wv-pwa-size-18", fallbackIcon: "app-window" });
        };
        ensureIcon();
        if (typeof MutationObserver === "function" && (appItem.faviconDataUrl || appItem.faviconUrl)) {
          let restoring = false;
          const obs = new MutationObserver(() => {
            if (restoring) return;
            if (!rib.querySelector?.(".wv-pwa-favicon-img")) {
              restoring = true;
              try {
                ensureIcon();
              } finally {
                restoring = false;
              }
            }
          });
          try {
            obs.observe(rib, { childList: true });
            this.ribbonObservers.push(obs);
          } catch (_) {}
        }
        applyTooltip(rib, `${appItem.name} (Click: Open PWA · Shift+Click: New Window)`);
        this.ribbonEls.push(rib);
      }
    }
  }

  async hydrateMissingFavicons() {
    let updated = false;
    for (const appItem of this.moduleSettings.apps || []) {
      if (!appItem.faviconDataUrl && appItem.faviconUrl) {
        const cached = await fetchUrlAsDataUrl(appItem.faviconUrl);
        if (cached) {
          appItem.faviconDataUrl = cached;
          updated = true;
        }
      }
    }
    if (updated) {
      this.saveModuleSettings(true);
      this.syncRibbonIcons();
      this.refreshAllChrome();
      this.updateAllActionButtons();
    }
  }

  syncDynamicCommands() {
    if (typeof this.ctx.removeCommand === "function") {
      for (const cid of this.dynamicCmdIds) {
        try {
          this.ctx.removeCommand(cid);
        } catch (_) {}
      }
    }
    this.dynamicCmdIds = [];
    if (!this.moduleSettings.enabled || typeof this.ctx.addCommand !== "function") return;

    for (const appItem of this.moduleSettings.apps || []) {
      const fullId = `${this.getModuleId()}-launch-${appItem.id}`;
      this.ctx.addCommand({
        id: fullId,
        name: `Open App: ${appItem.name}`,
        icon: "app-window",
        callback: () => void this.launchApp(appItem.id)
      });
      this.dynamicCmdIds.push(fullId);
    }
  }

  installBookmarkHook() {
    const bm = this.ctx.app?.internalPlugins?.plugins?.bookmarks?.instance;
    if (!bm || typeof bm.openBookmark !== "function" || bm.openBookmark.__obsWvPwaWrapped) return;
    const origOpenBookmark = bm.openBookmark;
    const self = this;
    const wrapped = function (item, newLeaf, ...rest) {
      if (self.moduleSettings.enabled && self.moduleSettings.interceptBookmarks !== false && item?.type === "url") {
        const matched = findMatchingApp(item.url, self.moduleSettings.apps);
        if (matched && matched.interceptBookmarks !== false) {
          void self.launchApp(matched.id, { targetUrl: item.url });
          return Promise.resolve();
        }
      }
      return origOpenBookmark.call(this, item, newLeaf, ...rest);
    };
    wrapped.__obsWvPwaWrapped = true;
    bm.openBookmark = wrapped;
    this.cleanups.push(() => {
      if (bm.openBookmark === wrapped) {
        bm.openBookmark = origOpenBookmark;
      }
    });
  }

  getTrackedAppForLeaf(leaf) {
    if (!leaf) return null;
    const appId = this.leafToApp.get(leaf);
    if (!appId) return null;
    return (this.moduleSettings.apps || []).find((a) => a.id === appId) || null;
  }

  clearPwaChrome(leaf) {
    if (!leaf?.view?.containerEl) return;
    const container = leaf.view.containerEl;
    container.removeClass?.("wv-pwa-leaf");
    container.querySelector?.(":scope > .wv-pwa-mini-header")?.remove?.();
    const doc = container.ownerDocument;
    if (doc && typeof window !== "undefined" && doc !== window.document && doc.body) {
      const hasOtherPwaInWin = Array.from(doc.querySelectorAll(".wv-pwa-leaf")).some((el) => el !== container);
      if (!hasOtherPwaInWin) {
        doc.body.classList.remove("wv-pwa-window");
      }
    }
    this.leafToApp.delete(leaf);
  }

  ensureMiniHeader(leaf, appItem) {
    const view = leaf?.view;
    const container = view?.containerEl;
    if (!container) return;
    const doc = container.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") return;
    const shouldShow =
      appItem.minimalHeader === "show" ||
      (appItem.minimalHeader !== "hide" && this.moduleSettings.showMinimalHeader !== false);

    let bar = container.querySelector?.(":scope > .wv-pwa-mini-header");
    if (!shouldShow) {
      bar?.classList?.add("is-hidden-header");
      return;
    }

    if (!bar) {
      bar = doc.createElement("div");
      bar.className = "wv-pwa-mini-header";
      const left = doc.createElement("div");
      left.className = "wv-pwa-mini-left";
      const iconEl = doc.createElement("span");
      iconEl.className = "wv-pwa-mini-icon";
      const titleEl = doc.createElement("span");
      titleEl.className = "wv-pwa-mini-title";
      const hostEl = doc.createElement("span");
      hostEl.className = "wv-pwa-mini-host";
      left.appendChild(iconEl);
      left.appendChild(titleEl);
      left.appendChild(hostEl);

      const actions = doc.createElement("div");
      actions.className = "wv-pwa-mini-actions";

      const makeBtn = (iconName, tooltip, onClick) => {
        const b = doc.createElement("button");
        b.type = "button";
        b.className = "wv-pwa-mini-btn";
        setIcon?.(b, iconName);
        applyTooltip(b, tooltip);
        b.addEventListener("mousedown", (e) => e.preventDefault());
        b.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick();
        });
        actions.appendChild(b);
        return b;
      };

      makeBtn("arrow-left", "Back", () => this.resolveWebview(view)?.goBack?.());
      makeBtn("arrow-right", "Forward", () => this.resolveWebview(view)?.goForward?.());
      makeBtn("rotate-cw", "Reload Page", () => this.resolveWebview(view)?.reload?.());
      makeBtn("link", "Copy Current URL", async () => {
        const cur = this.getWebviewUrl(view);
        if (!cur) return;
        try {
          await doc.defaultView?.navigator?.clipboard?.writeText(cur);
          showNotice(`${appItem.name}: Copied URL.`);
        } catch (_) {}
      });
      makeBtn("external-link", "Open in Normal Web Viewer Tab", () => {
        void this.openInNormalBrowserTab(view);
      });
      makeBtn("sliders-horizontal", `Configure ${appItem.name}`, () => {
        new InstallOrEditAppModal(this.ctx.app, this, appItem, { existingAppId: appItem.id }).open();
      });

      bar.appendChild(left);
      bar.appendChild(actions);
      container.prepend(bar);
    }

    bar.classList.remove("is-hidden-header");
    const iconEl = bar.querySelector(".wv-pwa-mini-icon");
    const titleEl = bar.querySelector(".wv-pwa-mini-title");
    const hostEl = bar.querySelector(".wv-pwa-mini-host");
    if (iconEl) {
      renderAppIcon(iconEl, appItem, {
        monochrome: this.moduleSettings.monochromeFavicons !== false,
        sizeClass: "wv-pwa-size-14",
        fallbackIcon: "app-window"
      });
    }
    titleEl?.setText?.(appItem.name);
    const liveUrl = safeParseUrl(this.getWebviewUrl(view));
    hostEl?.setText?.(liveUrl ? liveUrl.hostname : appItem.scopePattern || "");
  }

  applyPwaChrome(leaf, appItem) {
    if (!leaf?.view?.containerEl || !appItem) return;
    const el = leaf.view.containerEl;
    const doc = el.ownerDocument;
    if (doc) this.ensureCssInDocument(doc);
    el.addClass?.("wv-pwa-leaf");
    if (doc && typeof window !== "undefined" && doc !== window.document && doc.body) {
      doc.body.classList.add("wv-pwa-window");
      doc.title = appItem.name;
    }
    this.ensureMiniHeader(leaf, appItem);
  }

  refreshAllChrome() {
    for (const [appId, setOfLeaves] of Array.from(this.appLeaves.entries())) {
      const appItem = (this.moduleSettings.apps || []).find((a) => a.id === appId);
      for (const leaf of Array.from(setOfLeaves)) {
        if (!leaf?.view?.containerEl?.isConnected || !appItem) {
          setOfLeaves.delete(leaf);
          continue;
        }
        this.applyPwaChrome(leaf, appItem);
      }
    }
  }

  async openInNormalBrowserTab(pwaView) {
    const url = this.getWebviewUrl(pwaView) || "about:blank";
    const workspace = this.ctx.app?.workspace;
    if (!workspace) return null;
    const leaf = workspace.getLeaf("tab");
    if (!leaf) return null;
    await leaf.setViewState({
      type: "webviewer",
      active: true,
      state: { url }
    });
    workspace.setActiveLeaf(leaf, { focus: true });
    return leaf;
  }

  async launchApp(appIdOrItem, { targetUrl = "", forceNew = false, openModeOverride = "" } = {}) {
    const workspace = this.ctx.app?.workspace;
    if (!workspace) return null;
    const appItem =
      typeof appIdOrItem === "string"
        ? (this.moduleSettings.apps || []).find((a) => a.id === appIdOrItem)
        : appIdOrItem;
    if (!appItem) return null;

    const finalUrl = targetUrl || appItem.url;
    const effectiveMode =
      openModeOverride || (appItem.openMode !== "default" ? appItem.openMode : this.moduleSettings.defaultOpenMode);
    const effectiveReuse = forceNew
      ? "multi"
      : appItem.windowReuse !== "default"
        ? appItem.windowReuse
        : this.moduleSettings.defaultWindowReuse;

    let setOfLeaves = this.appLeaves.get(appItem.id);
    if (!setOfLeaves) {
      setOfLeaves = new Set();
      this.appLeaves.set(appItem.id, setOfLeaves);
    }

    let existingLeaf = null;
    for (const l of Array.from(setOfLeaves)) {
      if (!l?.view?.containerEl?.isConnected) {
        setOfLeaves.delete(l);
      } else if (!existingLeaf) {
        existingLeaf = l;
      }
    }

    let leaf = null;
    if (effectiveReuse === "single" && existingLeaf) {
      leaf = existingLeaf;
      const doc = leaf.view?.containerEl?.ownerDocument;
      try {
        doc?.defaultView?.focus?.();
      } catch (_) {}
      workspace.setActiveLeaf(leaf, { focus: true });
      const curUrl = this.getWebviewUrl(leaf.view);
      if (targetUrl && curUrl !== targetUrl) {
        if (typeof leaf.view?.navigate === "function") {
          leaf.view.navigate(targetUrl);
        } else {
          await leaf.setViewState({ type: "webviewer", active: true, state: { url: targetUrl } });
        }
      }
    } else {
      const useWindow = effectiveMode !== "tab" && typeof workspace.openPopoutLeaf === "function";
      leaf = useWindow
        ? workspace.openPopoutLeaf({ size: { width: 1180, height: 760 } })
        : workspace.getLeaf("tab");
      if (!leaf) return null;
      setOfLeaves.add(leaf);
      this.leafToApp.set(leaf, appItem.id);
      await leaf.setViewState({
        type: "webviewer",
        active: true,
        state: { url: finalUrl }
      });
    }

    this.applyPwaChrome(leaf, appItem);
    this.scanAllLeaves();
    setTimeout(() => {
      if (leaf?.view?.containerEl?.isConnected) {
        this.applyPwaChrome(leaf, appItem);
        try {
          this.resolveWebview(leaf.view)?.focus?.();
        } catch (_) {}
      }
    }, 180);
    return leaf;
  }

  async syncAppFaviconFromView(view) {
    const url = this.getWebviewUrl(view);
    const matched = findMatchingApp(url, this.moduleSettings.apps);
    if (!matched || matched.faviconDataUrl) return;
    const wv = this.resolveWebview(view);
    const meta = wv ? await this.scrapeWebviewMetadata(wv) : null;
    if (meta?.faviconDataUrl) {
      matched.faviconDataUrl = meta.faviconDataUrl;
      if (meta.faviconUrl) matched.faviconUrl = meta.faviconUrl;
      if (meta.themeColor && !matched.themeColor) matched.themeColor = meta.themeColor;
      this.saveModuleSettings(true);
      this.syncRibbonIcons();
      this.refreshAllChrome();
      this.updateAllActionButtons();
    }
  }

  updateViewAction(view) {
    const binding = this.viewBindings.get(view);
    if (!binding || !binding.actionBtn) return;
    const isPwaLeaf = Boolean(view.leaf && this.leafToApp.has(view.leaf));
    if (!this.moduleSettings.enabled || !this.moduleSettings.showAddressBarInstallBtn || isPwaLeaf) {
      binding.actionBtn.addClass("is-hidden-btn");
      return;
    }

    const url = this.getWebviewUrl(view);
    const parsed = safeParseUrl(url);
    if (!parsed) {
      binding.actionBtn.addClass("is-hidden-btn");
      return;
    }

    binding.actionBtn.removeClass("is-hidden-btn");
    const matched = findMatchingApp(url, this.moduleSettings.apps);
    if (matched) {
      binding.actionBtn.addClass("is-installed");
      binding.dotEl?.removeClass("is-hidden");
      renderAppIcon(binding.actionBtn, matched, {
        monochrome: this.moduleSettings.monochromeFavicons !== false,
        sizeClass: "wv-pwa-size-16",
        fallbackIcon: "app-window"
      });
      applyTooltip(binding.actionBtn, `Open "${matched.name}" in PWA Window (Right-click for options)`);
    } else {
      binding.actionBtn.removeClass("is-installed");
      binding.dotEl?.addClass("is-hidden");
      binding.actionBtn.classList?.remove("wv-pwa-has-favicon");
      binding.actionBtn.querySelector?.(".wv-pwa-favicon-img")?.remove?.();
      setIcon?.(binding.actionBtn, "monitor-down");
      applyTooltip(binding.actionBtn, `Install ${parsed.hostname} as Web App (PWA)`);
    }
  }

  updateAllActionButtons() {
    for (const v of this.trackedViews) {
      this.updateViewAction(v);
    }
  }

  attachToView(view) {
    if (!view) return;
    const webview = this.resolveWebview(view);
    const viewDoc = view.containerEl?.ownerDocument || null;
    if (viewDoc) this.ensureCssInDocument(viewDoc);

    const existing = this.viewBindings.get(view);
    if (existing && existing.webview === webview && existing.doc === viewDoc) return;
    if (existing) this.detachFromView(view);

    this.trackedViews.add(view);
    const viewCleanups = [];

    let actionBtn = null;
    let dotEl = null;
    if (typeof view.addAction === "function") {
      actionBtn = view.addAction("monitor-down", "Install Web App (PWA)", () => {
        const curUrl = this.getWebviewUrl(view);
        const matched = findMatchingApp(curUrl, this.moduleSettings.apps);
        if (matched) {
          void this.launchApp(matched.id, { targetUrl: curUrl });
        } else {
          void this.promptInstallFromView(view);
        }
      });
      actionBtn.addClass("wv-pwa-action");
      dotEl = actionBtn.createSpan({ cls: "wv-pwa-badge-dot is-hidden" });
      actionBtn.addEventListener("contextmenu", (e) => {
        if (typeof Menu !== "function") return;
        e.preventDefault();
        const curUrl = this.getWebviewUrl(view);
        const matched = findMatchingApp(curUrl, this.moduleSettings.apps);
        const menu = new Menu();
        if (matched) {
          menu.addItem((it) =>
            it.setTitle(`Open in ${matched.name} PWA`).setIcon("external-link").onClick(() => {
              void this.launchApp(matched.id, { targetUrl: curUrl });
            })
          );
          menu.addItem((it) =>
            it.setTitle(`Open in New ${matched.name} Window`).setIcon("plus-square").onClick(() => {
              void this.launchApp(matched.id, { targetUrl: curUrl, forceNew: true });
            })
          );
          menu.addItem((it) =>
            it.setTitle(`Configure ${matched.name}`).setIcon("sliders-horizontal").onClick(() => {
              new InstallOrEditAppModal(this.ctx.app, this, matched, { existingAppId: matched.id, sourceView: view }).open();
            })
          );
          menu.addItem((it) =>
            it.setTitle(`Uninstall ${matched.name}`).setIcon("trash-2").onClick(() => {
              this.uninstallApp(matched.id);
            })
          );
          menu.addSeparator();
        }
        menu.addItem((it) =>
          it.setTitle("Install Page as New Web App...").setIcon("monitor-down").onClick(() => {
            void this.promptInstallFromView(view);
          })
        );
        menu.addItem((it) =>
          it.setTitle("Open App Launcher").setIcon("layout-grid").onClick(() => {
            new AppLauncherModal(this.ctx.app, this).open();
          })
        );
        menu.showAtMouseEvent(e);
      });
      viewCleanups.push(() => actionBtn?.remove());
    }

    if (webview) {
      const onLoadEvent = () => {
        this.updateViewAction(view);
        const appItem = this.getTrackedAppForLeaf(view.leaf);
        if (appItem) this.applyPwaChrome(view.leaf, appItem);
        void this.syncAppFaviconFromView(view);
      };
      webview.addEventListener("did-attach", onLoadEvent);
      webview.addEventListener("dom-ready", onLoadEvent);
      webview.addEventListener("did-navigate", onLoadEvent);
      webview.addEventListener("did-finish-load", onLoadEvent);
      webview.addEventListener("did-navigate-in-page", onLoadEvent);
      viewCleanups.push(() => {
        webview.removeEventListener("did-attach", onLoadEvent);
        webview.removeEventListener("dom-ready", onLoadEvent);
        webview.removeEventListener("did-navigate", onLoadEvent);
        webview.removeEventListener("did-finish-load", onLoadEvent);
        webview.removeEventListener("did-navigate-in-page", onLoadEvent);
      });
    }

    this.viewBindings.set(view, {
      webview,
      doc: viewDoc,
      actionBtn,
      dotEl,
      cleanups: viewCleanups
    });
    this.updateViewAction(view);
    if (webview) {
      void this.syncAppFaviconFromView(view);
    }
  }

  detachFromView(view) {
    const binding = this.viewBindings.get(view);
    if (!binding) return;
    for (const fn of binding.cleanups) {
      try {
        fn();
      } catch (_) {}
    }
    this.viewBindings.delete(view);
  }

  scanAllLeaves() {
    const workspace = this.ctx.app?.workspace;
    if (!workspace) return;
    workspace.iterateAllLeaves((leaf) => {
      const view = leaf?.view;
      if (view && (view.getViewType?.() === "webviewer" || this.resolveWebview(view))) {
        this.attachToView(view);
        const appItem = this.getTrackedAppForLeaf(leaf);
        if (appItem) this.applyPwaChrome(leaf, appItem);
      }
    });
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
    this.syncRibbonIcons();
    this.installBookmarkHook();
    void this.hydrateMissingFavicons();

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
        this.settingTab = new WebViewerPwaSettingTab(app, null, this);
        app.setting.addSettingTab(this.settingTab);
        app.setting.updatePluginSection?.();
        this.cleanups.push(() => {
          try {
            if (this.settingTab) app.setting.removeSettingTab(this.settingTab);
          } catch (_) {}
          this.settingTab = null;
        });
      }
    } catch (err) {
      console.error("[webviewer-pwa] Settings tab error:", err);
    }

    // Core commands
    const regStatic = (cmd) => {
      if (typeof addCommand !== "function") return;
      const fullId = `${this.getModuleId()}-${cmd.id}`;
      addCommand({ ...cmd, id: fullId });
      this.staticCmdIds.push(fullId);
    };

    regStatic({
      id: "open-launcher",
      name: "Web Apps (PWA): Open App Launcher",
      icon: "layout-grid",
      callback: () => new AppLauncherModal(app, this).open()
    });
    regStatic({
      id: "install-current",
      name: "Web Apps (PWA): Install active Web Viewer site as App",
      icon: "monitor-down",
      checkCallback: (checking) => {
        const view = this.getActiveWebViewerView();
        if (!view) return false;
        if (!checking) void this.promptInstallFromView(view);
        return true;
      }
    });
    regStatic({
      id: "open-in-normal-tab",
      name: "Web Apps (PWA): Open current PWA page in normal browser tab",
      icon: "external-link",
      checkCallback: (checking) => {
        const activeLeaf = app?.workspace?.activeLeaf;
        if (!activeLeaf || !this.leafToApp.has(activeLeaf)) return false;
        if (!checking) void this.openInNormalBrowserTab(activeLeaf.view);
        return true;
      }
    });

    this.syncDynamicCommands();
    if (typeof this.ctx.removeCommand === "function") {
      this.cleanups.push(() => {
        for (const cid of [...this.staticCmdIds, ...this.dynamicCmdIds]) {
          try {
            this.ctx.removeCommand(cid);
          } catch (_) {}
        }
        this.staticCmdIds = [];
        this.dynamicCmdIds = [];
      });
    }

    if (app?.workspace) {
      const timerScope = typeof window !== "undefined" ? window : globalThis;
      const pendingTimers = new Set();
      const scheduleRescan = (delayMs) => {
        const tid = timerScope.setTimeout(() => {
          pendingTimers.delete(tid);
          this.scanAllLeaves();
          this.refreshAllChrome();
        }, delayMs);
        pendingTimers.add(tid);
      };
      this.cleanups.push(() => {
        for (const tid of pendingTimers) timerScope.clearTimeout(tid);
        pendingTimers.clear();
      });

      const onWorkspaceChange = () => {
        this.scanAllLeaves();
        this.installBookmarkHook();
        this.refreshAllChrome();
        this.updateAllActionButtons();
      };
      const onWindowOpen = (_wsWin, win) => {
        if (win?.document) this.ensureCssInDocument(win.document);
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
  };

  dispose = () => {
    this.clearRibbonIcons();
    for (const setOfLeaves of this.appLeaves.values()) {
      for (const leaf of setOfLeaves) {
        this.clearPwaChrome(leaf);
      }
    }
    this.appLeaves.clear();
    for (const view of this.trackedViews) {
      this.detachFromView(view);
    }
    this.trackedViews.clear();
    for (const cleanup of this.cleanups) {
      try {
        cleanup();
      } catch (e) {
        console.error("[webviewer-pwa] cleanup error:", e);
      }
    }
    this.cleanups.length = 0;
  };
}

export {
  WebViewerPwaModule as default,
  DEFAULT_SETTINGS,
  QUICK_PRESETS,
  normalizeScopePattern,
  normalizeAppRecord,
  mergeSettings,
  normalizeImportedSettings,
  scoreAppUrlMatch,
  findMatchingApp
};
