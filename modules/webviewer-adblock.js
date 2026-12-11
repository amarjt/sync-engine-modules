/*!
id: webviewer-adblock
name: Web Viewer AdBlock
icon: shield-check
description: Full-featured AdBlock engine for Obsidian Web Viewer with EasyList/AdGuard filter lists, cosmetic element hiding, YouTube & video ad blocking, popup/anti-adblock defense, per-site allowlisting, and visual ad zapper.
version: 1.0.2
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
const { Modal, Notice, Platform, Setting, PluginSettingTab, requestUrl, setIcon, setTooltip } = obsidianApi;
const BaseModal = Modal || class {};
const BasePluginSettingTab = PluginSettingTab || class {};

const MODULE_ID = "webviewer-adblock";
const DEFAULT_MODULE_NAME = "Web Viewer AdBlock";
const DATA_DIR = ".obsidian/plugins/sync-engine/module-data/webviewer-adblock";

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

function getElectronIpc() {
  try {
    if (typeof window !== "undefined" && typeof window.require === "function") {
      const el = window.require("electron");
      if (el?.ipcRenderer) return el.ipcRenderer;
    }
    if (typeof require === "function") {
      const el = require("electron");
      if (el?.ipcRenderer) return el.ipcRenderer;
    }
  } catch (_) {}
  return null;
}

function extractHostname(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const u = new URL(rawUrl);
    return (u.hostname || "").toLowerCase().replace(/^www\./, "");
  } catch (_) {
    return "";
  }
}

function getDomainHierarchy(hostname) {
  const clean = (hostname || "").toLowerCase().replace(/^\.+|\.+$/g, "");
  if (!clean) return [];
  const parts = clean.split(".");
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    out.push(parts.slice(i).join("."));
  }
  return out;
}

const MULTI_PART_TLDS = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "co.in", "net.in", "org.in",
  "com.au", "net.au", "org.au", "co.jp", "ne.jp", "or.jp", "com.br",
  "com.cn", "com.tw", "co.kr", "com.mx", "co.nz", "co.za", "com.sg"
]);

function getBaseDomain(hostname) {
  const clean = (hostname || "").toLowerCase().replace(/^\.+|\.+$/g, "");
  if (!clean) return "";
  const parts = clean.split(".");
  if (parts.length <= 2) return clean;
  const lastTwo = parts.slice(-2).join(".");
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return lastTwo;
}

function matchDomainList(hostname, domainSpec) {
  if (!domainSpec || domainSpec.length === 0) return true;
  const hierarchy = getDomainHierarchy(hostname);
  let hasPositive = false;
  let positiveMatched = false;

  for (const entry of domainSpec) {
    if (entry.negated) {
      if (hierarchy.includes(entry.domain)) return false;
    } else {
      hasPositive = true;
      if (hierarchy.includes(entry.domain)) positiveMatched = true;
    }
  }
  return hasPositive ? positiveMatched : true;
}

// Curated built-in filter lists modeled after AdBlock browser extension presets
const BUILTIN_FILTER_LISTS = [
  {
    id: "easylist",
    name: "EasyList (Ads)",
    description: "Primary ad-blocking filter list covering display ads, banners, and ad networks.",
    url: "https://easylist.to/easylist/easylist.txt",
    defaultEnabled: true
  },
  {
    id: "easyprivacy",
    name: "EasyPrivacy (Trackers)",
    description: "Blocks analytics beacons, telemetry scripts, and cross-site tracking pixels.",
    url: "https://easylist.to/easylist/easyprivacy.txt",
    defaultEnabled: true
  },
  {
    id: "peterlowe",
    name: "Peter Lowe's Ad & Tracking List",
    description: "Compact, high-precision host list of known ad and tracking servers.",
    url: "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext",
    defaultEnabled: true
  },
  {
    id: "ublock-filters",
    name: "uBlock Filters (Ads & Anti-Adblock)",
    description: "Modern cosmetic rules, YouTube/streaming ad defenses, and anti-adblock bypasses.",
    url: "https://ublockorigin.github.io/uAssetsCDN/filters/filters.min.txt",
    defaultEnabled: true
  },
  {
    id: "fanboy-annoyance",
    name: "Fanboy's Annoyance & Cookie Notices",
    description: "Hides cookie consent banners, newsletter modals, and floating social widgets.",
    url: "https://secure.fanboy.co.nz/fanboy-annoyance.txt",
    defaultEnabled: false
  },
  {
    id: "acceptable-ads",
    name: "Allow Acceptable Ads (AdBlock Allowlist)",
    description: "Mirrors AdBlock's optional Acceptable Ads allowlist for non-intrusive ads.",
    url: "https://easylist-downloads.adblockplus.org/exceptionrules.txt",
    defaultEnabled: false
  }
];

// Built-in baseline rules ensure immediate blocking offline or before remote lists finish downloading
const BASELINE_BUILTIN_RULES = [
  "||doubleclick.net^",
  "||googlesyndication.com^",
  "||googleadservices.com^",
  "||googletagservices.com^",
  "||googletagmanager.com/gtm.js$third-party",
  "||adservice.google.com^",
  "||pagead2.googlesyndication.com^",
  "||tpc.googlesyndication.com^",
  "||securepubads.g.doubleclick.net^",
  "||ads.pubmatic.com^",
  "||adnxs.com^",
  "||criteo.com^",
  "||criteo.net^",
  "||outbrain.com^",
  "||taboola.com^",
  "||rubiconproject.com^",
  "||openx.net^",
  "||casalemedia.com^",
  "||advertising.com^",
  "||amazon-adsystem.com^",
  "||moatads.com^",
  "||scorecardresearch.com^",
  "||quantserve.com^",
  "||zedo.com^",
  "||bidswitch.net^",
  "||sharethrough.com^",
  "||mediavine.com^",
  "||adthrive.com^",
  "||cafemedia.com^",
  "||revcontent.com^",
  "||mgid.com^",
  "||propellerads.com^",
  "||popads.net^",
  "||popcash.net^",
  "||adsterra.com^",
  "||exoclick.com^",
  "||juicyads.com^",
  "||trafficjunky.net^",
  "||ads-twitter.com^",
  "||analytics.tiktok.com^",
  "||ads.linkedin.com^",
  "||bat.bing.com^",
  "||connect.facebook.net/signals/$third-party",
  "||youtube.com/api/stats/ads^",
  "||youtube.com/pagead/^",
  "||youtube.com/ptracking^",
  "||youtube.com/get_midroll_info^",
  "||googlevideo.com/videoplayback*&oad=",
  "||googlevideo.com/videoplayback*&ctier=L",
  // Generic cosmetic selectors
  "##ins.adsbygoogle",
  "##[id^=\"google_ads_iframe_\"]",
  "##[id^=\"div-gpt-ad\"]",
  "##.adsbygoogle",
  "##.ad-banner",
  "##.ad-container",
  "##.ad-wrapper",
  "##.ad-slot",
  "##.ad-unit",
  "##.sponsored-content",
  "##.OUTBRAIN",
  "##.taboola-widget",
  "##[id^=\"taboola-\"]",
  "##[data-ad-slot]",
  "##[data-google-query-id]",
  // Search & platform specific cosmetic selectors
  "google.com###tads",
  "google.com###tadsb",
  "google.com##.commercial-unit-desktop-top",
  "bing.com##.b_ad",
  "bing.com##li.b_ad",
  "duckduckgo.com##.results--ads",
  "duckduckgo.com##[data-testid=\"ad\"]",
  "youtube.com###masthead-ad",
  "youtube.com###player-ads",
  "youtube.com##ytd-ad-slot-renderer",
  "youtube.com##ytd-banner-promo-renderer",
  "youtube.com##ytd-promoted-sparkles-web-renderer",
  "youtube.com##ytd-display-ad-renderer",
  "youtube.com##ytd-companion-slot-renderer",
  "youtube.com##.ytp-ad-module",
  "youtube.com##.ytp-ad-overlay-container",
  "youtube.com##ytd-enforcement-message-view-model",
  "reddit.com##shreddit-ad-post",
  "reddit.com##.promotedlink"
];

const ANNOYANCE_BUILTIN_SELECTORS = [
  "#onetrust-banner-sdk",
  "#onetrust-consent-sdk",
  "#CybotCookiebotDialog",
  ".fc-consent-root",
  ".qc-cmp2-container",
  "[id*=\"cookie-banner\"][role=\"dialog\"]",
  "[class*=\"cookie-consent\"]"
];

const UNSUPPORTED_ABP_COSMETIC_RE = /(:-abp-|:has-text\(|:xpath\(|:matches-css\(|:style\(|:remove\(|:upward\(|:nth-ancestor\(|:min-text-length\()/i;

function isSafeCssSelector(selector) {
  if (!selector || selector.length > 500) return false;
  if (UNSUPPORTED_ABP_COSMETIC_RE.test(selector)) return false;
  if (/[{}\\]/.test(selector)) return false;
  // Verify balanced brackets/parens and reject unclosed quotes
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = "";
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === "\"" || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      parenDepth++;
    } else if (ch === ")") {
      if (--parenDepth < 0) return false;
    } else if (ch === "[") {
      bracketDepth++;
    } else if (ch === "]") {
      if (--bracketDepth < 0) return false;
    }
  }
  return !quote && parenDepth === 0 && bracketDepth === 0;
}

function parseDomainSpec(raw) {
  if (!raw) return [];
  const out = [];
  for (const part of raw.split(/[|,]/)) {
    const trimmed = part.trim().toLowerCase();
    if (!trimmed) continue;
    if (trimmed.startsWith("~")) {
      const dom = trimmed.slice(1).replace(/^www\./, "");
      if (dom) out.push({ domain: dom, negated: true });
    } else {
      const dom = trimmed.replace(/^www\./, "");
      if (dom) out.push({ domain: dom, negated: false });
    }
  }
  return out;
}

function extractLongestToken(pattern) {
  const matches = pattern.match(/[a-z0-9]{4,}/gi);
  if (!matches || matches.length === 0) return "";
  let best = "";
  for (const m of matches) {
    if (m.length > best.length) best = m.toLowerCase();
  }
  return best;
}

function compileAbpPatternToRegex(pattern, anchorStart, anchorEnd, isDomainAnchor) {
  let src = pattern.replace(/[.+?${}()|[\]\\]/g, "\\$&");
  src = src.replace(/\*/g, ".*");
  src = src.replace(/\^/g, "(?:[^a-zA-Z0-9_.%-]|$)");
  if (isDomainAnchor) {
    src = "^https?:\\/\\/(?:[^/?#]+\\.)?" + src;
  } else if (anchorStart) {
    src = "^" + src;
  }
  if (anchorEnd) {
    src = src + "$";
  }
  try {
    return new RegExp(src, "i");
  } catch (_) {
    return null;
  }
}

/**
 * High-speed AdBlock Plus / EasyList filter compiler and matcher.
 * Supports:
 * - Host-anchored rules (||domain.com^) in O(1) Set lookup
 * - Hosts-file lines (0.0.0.0 domain.com / 127.0.0.1 domain.com)
 * - Wildcards (*), separator (^), start/end anchors (|), regex (/.../)
 * - Exceptions (@@||allowed.com^)
 * - Rule options ($third-party, ~third-party, script, image, stylesheet, xmlhttprequest, subdocument, media, font, popup, document, domain=...)
 * - Cosmetic hiding (##selector, domain.com##selector) & exceptions (#@#selector, domain.com#@#selector)
 */
class AdBlockFilterEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.blockedHosts = new Set();
    this.allowedHosts = new Set();
    this.blockedTokenRules = new Map();
    this.blockedFallbackRules = [];
    this.allowedTokenRules = new Map();
    this.allowedFallbackRules = [];
    this.genericCosmetic = new Set();
    this.genericCosmeticExceptions = new Set();
    this.domainCosmetic = new Map();
    this.domainCosmeticExceptions = new Map();
    this.negatedDomainCosmetic = [];
    this.stats = {
      totalRawLines: 0,
      networkBlockRules: 0,
      networkAllowRules: 0,
      cosmeticRules: 0,
      cosmeticExceptionRules: 0
    };
  }

  addCosmeticToMap(map, domain, selector) {
    let set = map.get(domain);
    if (!set) {
      set = new Set();
      map.set(domain, set);
    }
    set.add(selector);
  }

  parseLine(rawLine) {
    if (!rawLine) return;
    let line = rawLine.trim();
    if (!line || line[0] === "!" || line[0] === "[") return;
    if (line[0] === "#" && !line.startsWith("##") && !line.startsWith("#@#") && !line.startsWith("#?#")) {
      // Hosts-file comment (# ...)
      return;
    }
    this.stats.totalRawLines++;

    // 1. Check cosmetic rules: ##, #@#, #?#, #$#
    const cosmeticMatch = line.match(/^([^#]*?)(#@\?#|#@#|#\?#|##)(.+)$/);
    if (cosmeticMatch) {
      const domainsPart = cosmeticMatch[1].trim();
      const marker = cosmeticMatch[2];
      const selector = cosmeticMatch[3].trim();

      if (marker === "#?#" || marker === "#@?#") return;
      if (selector.startsWith("+js(")) return;
      if (!isSafeCssSelector(selector)) return;

      const isException = marker === "#@#";
      if (!domainsPart) {
        if (isException) {
          this.genericCosmeticExceptions.add(selector);
          this.stats.cosmeticExceptionRules++;
        } else {
          this.genericCosmetic.add(selector);
          this.stats.cosmeticRules++;
        }
        return;
      }

      const spec = parseDomainSpec(domainsPart);
      if (spec.length === 0) return;

      const allNegated = spec.every((d) => d.negated);
      if (allNegated && !isException) {
        this.negatedDomainCosmetic.push({ selector, excluded: spec.map((d) => d.domain) });
        this.stats.cosmeticRules++;
        return;
      }

      for (const entry of spec) {
        if (entry.negated) continue;
        if (isException) {
          this.addCosmeticToMap(this.domainCosmeticExceptions, entry.domain, selector);
          this.stats.cosmeticExceptionRules++;
        } else {
          this.addCosmeticToMap(this.domainCosmetic, entry.domain, selector);
          this.stats.cosmeticRules++;
        }
      }
      return;
    }

    // 2. Check hosts-file syntax: "0.0.0.0 ads.example.com" or "127.0.0.1 ads.example.com"
    if (/^(?:0\.0\.0\.0|127\.0\.0\.1)\s+/.test(line)) {
      const cleaned = line.replace(/#.*$/, "").trim();
      const parts = cleaned.split(/\s+/);
      if (parts.length >= 2) {
        const host = parts[1].toLowerCase().replace(/^www\./, "");
        if (host && host !== "localhost" && host.includes(".")) {
          this.blockedHosts.add(host);
          this.stats.networkBlockRules++;
        }
      }
      return;
    }

    // 3. Network rules (ABP syntax)
    let isAllow = false;
    if (line.startsWith("@@")) {
      isAllow = true;
      line = line.slice(2);
    }
    if (!line) return;

    // Split options after last $ (unless regex rule /.../ where $ may be regex anchor)
    let patternPart = line;
    let optionsPart = "";
    const isRegexRule = line.startsWith("/") && line.lastIndexOf("/") > 0;
    if (!isRegexRule) {
      const dollarIdx = line.lastIndexOf("$");
      if (dollarIdx > 0) {
        patternPart = line.slice(0, dollarIdx);
        optionsPart = line.slice(dollarIdx + 1);
      }
    } else {
      const lastSlash = line.lastIndexOf("/");
      const afterSlash = line.slice(lastSlash + 1);
      if (afterSlash.includes("$")) {
        const dIdx = afterSlash.indexOf("$");
        patternPart = line.slice(0, lastSlash + 1 + dIdx);
        optionsPart = afterSlash.slice(dIdx + 1);
      }
    }

    // Parse options
    const opts = this.parseOptions(optionsPart);
    if (opts.skipRule) return;

    // Fast path: plain host rule "||domain.com^" with no extra path/wildcards and no site/type restrictions
    if (
      !opts.hasRestrictions &&
      patternPart.startsWith("||") &&
      patternPart.endsWith("^") &&
      !patternPart.slice(2, -1).includes("/") &&
      !patternPart.slice(2, -1).includes("*") &&
      !patternPart.slice(2, -1).includes("^")
    ) {
      const host = patternPart.slice(2, -1).toLowerCase().replace(/^www\./, "");
      if (host && host.includes(".")) {
        if (isAllow) {
          this.allowedHosts.add(host);
          this.stats.networkAllowRules++;
        } else {
          this.blockedHosts.add(host);
          this.stats.networkBlockRules++;
        }
        return;
      }
    }

    let regex = null;
    let token = "";
    if (patternPart.startsWith("/") && patternPart.endsWith("/") && patternPart.length > 2) {
      try {
        regex = new RegExp(patternPart.slice(1, -1), "i");
      } catch (_) {
        return;
      }
    } else {
      let pat = patternPart;
      let isDomainAnchor = false;
      let anchorStart = false;
      let anchorEnd = false;
      if (pat.startsWith("||")) {
        isDomainAnchor = true;
        pat = pat.slice(2);
      } else if (pat.startsWith("|")) {
        anchorStart = true;
        pat = pat.slice(1);
      }
      if (pat.endsWith("|")) {
        anchorEnd = true;
        pat = pat.slice(0, -1);
      }
      if (!pat || pat.length < 3) return;
      token = extractLongestToken(pat);
      regex = compileAbpPatternToRegex(pat, anchorStart, anchorEnd, isDomainAnchor);
      if (!regex) return;
    }

    const rule = {
      regex,
      thirdParty: opts.thirdParty,
      types: opts.types,
      negatedTypes: opts.negatedTypes,
      domains: opts.domains
    };

    const targetMap = isAllow ? this.allowedTokenRules : this.blockedTokenRules;
    const fallbackArr = isAllow ? this.allowedFallbackRules : this.blockedFallbackRules;

    if (token) {
      let arr = targetMap.get(token);
      if (!arr) {
        arr = [];
        targetMap.set(token, arr);
      }
      arr.push(rule);
    } else {
      fallbackArr.push(rule);
    }

    if (isAllow) this.stats.networkAllowRules++;
    else this.stats.networkBlockRules++;
  }

  parseOptions(optionsPart) {
    const result = {
      thirdParty: null, // true = 3p only, false = 1p only, null = both
      types: null,
      negatedTypes: null,
      domains: null,
      hasRestrictions: false,
      skipRule: false
    };
    if (!optionsPart) return result;

    const TYPE_MAP = {
      script: "script",
      image: "image",
      stylesheet: "stylesheet",
      css: "stylesheet",
      xmlhttprequest: "xmlhttprequest",
      xhr: "xmlhttprequest",
      subdocument: "subdocument",
      frame: "subdocument",
      media: "media",
      font: "font",
      ping: "ping",
      beacon: "ping",
      popup: "popup",
      popunder: "popup",
      websocket: "websocket",
      other: "other"
    };

    for (const rawOpt of optionsPart.split(",")) {
      const opt = rawOpt.trim().toLowerCase();
      if (!opt) continue;

      if (opt === "third-party" || opt === "3p") {
        result.thirdParty = true;
        result.hasRestrictions = true;
      } else if (opt === "~third-party" || opt === "1p" || opt === "~3p" || opt === "first-party") {
        result.thirdParty = false;
        result.hasRestrictions = true;
      } else if (opt.startsWith("domain=")) {
        result.domains = parseDomainSpec(opt.slice(7));
        result.hasRestrictions = true;
      } else if (opt.startsWith("csp=") || opt.startsWith("redirect=") || opt.startsWith("rewrite=") || opt === "badfilter") {
        result.skipRule = true;
        return result;
      } else if (opt === "document" || opt === "doc" || opt === "elemhide" || opt === "generichide") {
        // Document-level exception options are handled separately or ignored for subresource block rules
        if (!opt.startsWith("~")) {
          result.types = result.types || new Set();
          result.types.add("document");
          result.hasRestrictions = true;
        }
      } else if (opt.startsWith("~")) {
        const mapped = TYPE_MAP[opt.slice(1)];
        if (mapped) {
          result.negatedTypes = result.negatedTypes || new Set();
          result.negatedTypes.add(mapped);
          result.hasRestrictions = true;
        }
      } else if (TYPE_MAP[opt]) {
        result.types = result.types || new Set();
        result.types.add(TYPE_MAP[opt]);
        result.hasRestrictions = true;
      }
    }
    return result;
  }

  async addLinesAsync(lines, yieldEvery = 6000) {
    for (let i = 0; i < lines.length; i++) {
      this.parseLine(lines[i]);
      if (yieldEvery > 0 && i > 0 && i % yieldEvery === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }

  addLinesSync(lines) {
    for (let i = 0; i < lines.length; i++) {
      this.parseLine(lines[i]);
    }
  }

  matchesRule(rule, url, isThirdParty, resourceType, pageHostname) {
    if (rule.thirdParty !== null && rule.thirdParty !== isThirdParty) return false;
    if (rule.types && !rule.types.has(resourceType)) return false;
    if (rule.negatedTypes && rule.negatedTypes.has(resourceType)) return false;
    if (rule.domains && !matchDomainList(pageHostname, rule.domains)) return false;
    return rule.regex.test(url);
  }

  matchesBucket(url, isThirdParty, resourceType, pageHostname, tokenMap, fallbackArr) {
    const lowerUrl = url.toLowerCase();
    const tokens = lowerUrl.match(/[a-z0-9]{4,}/g);
    if (tokens) {
      const checked = new Set();
      for (const tok of tokens) {
        if (checked.has(tok)) continue;
        checked.add(tok);
        const bucket = tokenMap.get(tok);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          if (this.matchesRule(bucket[i], url, isThirdParty, resourceType, pageHostname)) {
            return true;
          }
        }
      }
    }
    for (let i = 0; i < fallbackArr.length; i++) {
      if (this.matchesRule(fallbackArr[i], url, isThirdParty, resourceType, pageHostname)) {
        return true;
      }
    }
    return false;
  }

  shouldBlockUrl(url, pageHostname, resourceType = "other") {
    if (!url || !url.startsWith("http")) return false;
    const targetHost = extractHostname(url);
    if (!targetHost) return false;

    const pageBase = getBaseDomain(pageHostname);
    const targetBase = getBaseDomain(targetHost);
    const targetHierarchy = getDomainHierarchy(targetHost);
    const isThirdParty = Boolean(pageBase && targetBase && pageBase !== targetBase);

    // 1. Check allowlist hosts first
    for (const h of targetHierarchy) {
      if (this.allowedHosts.has(h)) return false;
    }

    // 2. Check allowlist pattern rules
    if (
      this.matchesBucket(
        url,
        isThirdParty,
        resourceType,
        pageHostname,
        this.allowedTokenRules,
        this.allowedFallbackRules
      )
    ) {
      return false;
    }

    // 3. Check blocked hosts (O(1) Set lookup)
    for (const h of targetHierarchy) {
      if (this.blockedHosts.has(h)) return true;
    }

    // 4. Check blocked pattern rules
    return this.matchesBucket(
      url,
      isThirdParty,
      resourceType,
      pageHostname,
      this.blockedTokenRules,
      this.blockedFallbackRules
    );
  }

  buildCosmeticCssForHost(pageHostname, extraSelectors = []) {
    const hierarchy = getDomainHierarchy(pageHostname);
    const excluded = new Set(this.genericCosmeticExceptions);

    for (const h of hierarchy) {
      const ex = this.domainCosmeticExceptions.get(h);
      if (ex) {
        for (const sel of ex) excluded.add(sel);
      }
    }

    const selectors = [];
    for (const sel of this.genericCosmetic) {
      if (!excluded.has(sel)) selectors.push(sel);
    }

    for (const entry of this.negatedDomainCosmetic) {
      if (excluded.has(entry.selector)) continue;
      if (!entry.excluded.some((exDom) => hierarchy.includes(exDom))) {
        selectors.push(entry.selector);
      }
    }

    for (const h of hierarchy) {
      const domSels = this.domainCosmetic.get(h);
      if (domSels) {
        for (const sel of domSels) {
          if (!excluded.has(sel)) selectors.push(sel);
        }
      }
    }

    for (const sel of extraSelectors) {
      if (isSafeCssSelector(sel) && !excluded.has(sel)) {
        selectors.push(sel);
      }
    }

    if (selectors.length === 0) return "";

    // Chunk selectors so one invalid selector never breaks the entire stylesheet
    const chunks = [];
    const CHUNK_SIZE = 50;
    for (let i = 0; i < selectors.length; i += CHUNK_SIZE) {
      const slice = selectors.slice(i, i + CHUNK_SIZE);
      chunks.push(`${slice.join(",\n")} { display: none !important; visibility: hidden !important; height: 0 !important; min-height: 0 !important; }`);
    }
    return chunks.join("\n");
  }

  exportCompactGuestBundle(maxPatternRules = 3500) {
    const hosts = Array.from(this.blockedHosts);
    const allowHosts = Array.from(this.allowedHosts);
    const patterns = [];

    const serializeRules = (map, fallback) => {
      const out = [];
      for (const arr of map.values()) {
        for (const r of arr) {
          if (out.length >= maxPatternRules) return out;
          out.push({
            s: r.regex.source,
            f: r.regex.flags,
            tp: r.thirdParty,
            t: r.types ? Array.from(r.types) : null,
            nt: r.negatedTypes ? Array.from(r.negatedTypes) : null,
            d: r.domains
          });
        }
      }
      for (const r of fallback) {
        if (out.length >= maxPatternRules) break;
        out.push({
          s: r.regex.source,
          f: r.regex.flags,
          tp: r.thirdParty,
          t: r.types ? Array.from(r.types) : null,
          nt: r.negatedTypes ? Array.from(r.negatedTypes) : null,
          d: r.domains
        });
      }
      return out;
    };

    return {
      hostsStr: hosts.join("\n"),
      allowHostsStr: allowHosts.join("\n"),
      blockPatterns: serializeRules(this.blockedTokenRules, this.blockedFallbackRules),
      allowPatterns: serializeRules(this.allowedTokenRules, this.allowedFallbackRules),
      genericSelectors: Array.from(this.genericCosmetic).slice(0, 1200)
    };
  }
}

/**
 * Generates the self-contained, TrustedHTML-safe JS payload injected into Web Viewer <webview> pages.
 * Handles:
 * - fetch / XMLHttpRequest / navigator.sendBeacon ad & tracker blocking
 * - YouTube player JSON ad pruning & video ad auto-skip/mute
 * - Popup / popunder window.open interception
 * - Dynamic <script>, <iframe>, <img>, <ins.adsbygoogle> blocking via MutationObserver
 * - Cosmetic element counting + anti-adblock defusal
 * - Visual Element Picker ("Block an ad on this page") without innerHTML
 */
function buildGuestShieldPayload(config) {
  const serializedConfig = JSON.stringify(config);
  return `(() => {
    const cfg = ${serializedConfig};
    const state = window.__obsAdblockState || {
      installed: false,
      blockedCount: 0,
      recentBlocked: [],
      hiddenTracked: new WeakSet(),
      pickerActive: false,
      pickerPickedSelector: null,
      pickerCancelled: false,
      wasAdPlaying: false,
      preAdMuted: null,
      lastSkippedAdKey: "",
      config: cfg
    };
    state.config = cfg;
    window.__obsAdblockState = state;

    const blockedHostSet = new Set(cfg.hostsStr ? cfg.hostsStr.split("\\n") : []);
    const allowHostSet = new Set(cfg.allowHostsStr ? cfg.allowHostsStr.split("\\n") : []);
    const compileList = (arr) => (arr || []).map((r) => {
      try {
        return { re: new RegExp(r.s, r.f), tp: r.tp, t: r.t, nt: r.nt, d: r.d };
      } catch (_) { return null; }
    }).filter(Boolean);
    state.blockPatterns = compileList(cfg.blockPatterns);
    state.allowPatterns = compileList(cfg.allowPatterns);

    const pageHost = (location.hostname || "").toLowerCase().replace(/^www\\./, "");
    const getHierarchy = (h) => {
      const c = (h || "").toLowerCase().replace(/^\\.+|\\.+$/g, "");
      if (!c) return [];
      const p = c.split(".");
      const out = [];
      for (let i = 0; i < p.length; i++) out.push(p.slice(i).join("."));
      return out;
    };
    const getBaseDom = (h) => {
      const c = (h || "").toLowerCase().replace(/^\\.+|\\.+$/g, "");
      if (!c) return "";
      const p = c.split(".");
      if (p.length <= 2) return c;
      const two = p.slice(-2).join(".");
      if (["co.uk","org.uk","co.in","com.au","co.jp","com.br","co.nz","co.za"].includes(two) && p.length >= 3) {
        return p.slice(-3).join(".");
      }
      return two;
    };
    const pageBase = getBaseDom(pageHost);
    const pageHierarchy = getHierarchy(pageHost);
    const getHost = (u) => {
      try { return new URL(u, location.href).hostname.toLowerCase().replace(/^www\\./, ""); } catch (_) { return ""; }
    };
    const absUrl = (u) => {
      try { return new URL(u, location.href).href; } catch (_) { return String(u || ""); }
    };

    const matchDomains = (domains) => {
      if (!domains || !domains.length) return true;
      let hasPos = false, posOk = false;
      for (const entry of domains) {
        if (entry.negated) {
          if (pageHierarchy.includes(entry.domain)) return false;
        } else {
          hasPos = true;
          if (pageHierarchy.includes(entry.domain)) posOk = true;
        }
      }
      return hasPos ? posOk : true;
    };

    const shouldBlock = (rawUrl, resType) => {
      if (!state.config.enabled) return false;
      const url = absUrl(rawUrl);
      if (!url.startsWith("http")) return false;
      const targetHost = getHost(url);
      if (!targetHost) return false;

      const targetBase = getBaseDom(targetHost);
      const targetHierarchy = getHierarchy(targetHost);
      const is3p = Boolean(pageBase && targetBase && pageBase !== targetBase);

      for (const h of targetHierarchy) {
        if (allowHostSet.has(h)) return false;
      }
      for (const r of state.allowPatterns) {
        if (r.tp !== null && r.tp !== is3p) continue;
        if (r.t && !r.t.includes(resType)) continue;
        if (r.nt && r.nt.includes(resType)) continue;
        if (r.d && !matchDomains(r.d)) continue;
        if (r.re.test(url)) return false;
      }
      for (const h of targetHierarchy) {
        if (blockedHostSet.has(h)) return true;
      }
      for (const r of state.blockPatterns) {
        if (r.tp !== null && r.tp !== is3p) continue;
        if (r.t && !r.t.includes(resType)) continue;
        if (r.nt && r.nt.includes(resType)) continue;
        if (r.d && !matchDomains(r.d)) continue;
        if (r.re.test(url)) return true;
      }
      return false;
    };

    const recordBlock = (kind, detail) => {
      state.blockedCount++;
      state.recentBlocked.push({
        kind,
        detail: String(detail || "").slice(0, 140),
        ts: Date.now()
      });
      if (state.recentBlocked.length > 40) state.recentBlocked.shift();
    };

    const isYouTube = pageHost === "youtube.com" || pageHost.endsWith(".youtube.com") || pageHost === "youtu.be";

    const pruneYouTubeJson = (obj) => {
      if (!obj || typeof obj !== "object") return false;
      let pruned = false;
      const keys = ["adPlacements", "playerAds", "adSlots", "adBreakHeartbeatParams"];
      for (const k of keys) {
        if (k in obj) {
          delete obj[k];
          pruned = true;
        }
      }
      if (obj.playerResponse && typeof obj.playerResponse === "object") {
        if (pruneYouTubeJson(obj.playerResponse)) pruned = true;
      }
      return pruned;
    };

    const tickYouTubeAds = () => {
      if (!isYouTube || !state.config.enabled || !state.config.youtubeAdShield) return;
      try {
        if (window.ytInitialPlayerResponse) {
          if (pruneYouTubeJson(window.ytInitialPlayerResponse)) {
            recordBlock("youtube", "Pruned ytInitialPlayerResponse ads");
          }
        }
        const skipBtns = document.querySelectorAll(
          ".ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, button[id^='skip-button']"
        );
        skipBtns.forEach((btn) => {
          btn.click();
          recordBlock("youtube", "Auto-clicked Skip Ad");
        });
        const player = document.querySelector("#movie_player") || document.querySelector(".html5-video-player");
        const video = document.querySelector("video.html5-main-video");
        let urlVid = "";
        try {
          urlVid = new URL(location.href).searchParams.get("v") || "";
        } catch (_) {}
        const playerVid =
          player && typeof player.getVideoData === "function" ? String(player.getVideoData()?.video_id || "") : "";
        const adUi = player?.querySelector?.(
          ".ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-preview-container, .ytp-ad-simple-ad-badge, .ytp-ad-duration-remaining"
        );
        const hasVisibleAdUi = Boolean(adUi && (adUi.offsetParent !== null || adUi.getBoundingClientRect?.().height > 0));
        const hasVisibleSkip = Array.from(skipBtns).some(
          (btn) => btn.offsetParent !== null || btn.getBoundingClientRect?.().height > 0
        );
        const hasAdClass = Boolean(
          player && (player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting"))
        );
        const notUnstarted = !player?.classList?.contains("unstarted-mode");
        const isMainWatchVideo = Boolean(urlVid && playerVid && playerVid === urlVid);
        const isRealVideoAd = hasAdClass && notUnstarted && !isMainWatchVideo && (hasVisibleAdUi || hasVisibleSkip);

        if (isRealVideoAd && video && video.readyState >= 2) {
          if (!state.wasAdPlaying) {
            state.preAdMuted = video.muted;
            state.wasAdPlaying = true;
          }
          video.muted = true;
          if (Number.isFinite(video.duration) && video.duration > 0 && video.duration <= 180) {
            const adKey = (video.currentSrc || "") + "|" + Math.round(video.duration);
            if (state.lastSkippedAdKey !== adKey && video.currentTime < video.duration - 0.1) {
              state.lastSkippedAdKey = adKey;
              video.currentTime = video.duration;
              recordBlock("youtube", "Fast-forwarded video ad");
            }
          }
        } else if (state.wasAdPlaying && (!hasAdClass || isMainWatchVideo)) {
          if (video && typeof state.preAdMuted === "boolean") {
            video.muted = state.preAdMuted;
          }
          state.wasAdPlaying = false;
          state.preAdMuted = null;
          state.lastSkippedAdKey = "";
        }
        const closeOverlay = document.querySelectorAll(".ytp-ad-overlay-close-button");
        closeOverlay.forEach((btn) => {
          btn.click();
          recordBlock("youtube", "Closed video overlay ad");
        });
      } catch (_) {}
    };

    state.tickYouTubeAds = tickYouTubeAds;

    if (!state.installed) {
      state.installed = true;

      // 1. Intercept fetch()
      const origFetch = window.fetch;
      if (typeof origFetch === "function") {
        window.fetch = async function (input, init) {
          const url = typeof input === "string" ? input : (input && input.url) || "";
          if (state.config.enabled && state.config.networkBlock && shouldBlock(url, "xmlhttprequest")) {
            recordBlock("network", url);
            return new Response("", { status: 204, statusText: "Blocked by Web Viewer AdBlock" });
          }
          const resp = await origFetch.apply(this, arguments);
          if (
            isYouTube &&
            state.config.enabled &&
            state.config.youtubeAdShield &&
            url.includes("/youtubei/v1/player")
          ) {
            try {
              const cloned = resp.clone();
              const data = await cloned.json();
              if (pruneYouTubeJson(data)) {
                recordBlock("youtube", "Pruned YouTube player API ads");
                return new Response(JSON.stringify(data), {
                  status: resp.status,
                  statusText: resp.statusText,
                  headers: resp.headers
                });
              }
            } catch (_) {}
          }
          return resp;
        };
      }

      // 2. Intercept XMLHttpRequest
      const origXhrOpen = XMLHttpRequest.prototype.open;
      const origXhrSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (method, url) {
        this.__obsAbUrl = absUrl(url);
        return origXhrOpen.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function () {
        if (
          state.config.enabled &&
          state.config.networkBlock &&
          this.__obsAbUrl &&
          shouldBlock(this.__obsAbUrl, "xmlhttprequest")
        ) {
          recordBlock("xhr", this.__obsAbUrl);
          try {
            Object.defineProperty(this, "readyState", { value: 4, configurable: true });
            Object.defineProperty(this, "status", { value: 204, configurable: true });
            Object.defineProperty(this, "responseText", { value: "", configurable: true });
            this.dispatchEvent(new Event("readystatechange"));
            this.dispatchEvent(new Event("load"));
          } catch (_) {}
          return;
        }
        return origXhrSend.apply(this, arguments);
      };

      // 3. Intercept navigator.sendBeacon
      if (typeof navigator.sendBeacon === "function") {
        const origBeacon = navigator.sendBeacon.bind(navigator);
        navigator.sendBeacon = function (url, data) {
          if (state.config.enabled && state.config.networkBlock && shouldBlock(url, "ping")) {
            recordBlock("beacon", url);
            return true;
          }
          return origBeacon(url, data);
        };
      }

      // 4. Intercept window.open (popup / popunder blocker)
      const origWindowOpen = window.open;
      if (typeof origWindowOpen === "function") {
        window.open = function (url, target, features) {
          if (state.config.enabled && state.config.popupBlock) {
            if (!url || url === "about:blank" || shouldBlock(url, "popup")) {
              recordBlock("popup", url || "about:blank");
              return null;
            }
          }
          return origWindowOpen.apply(this, arguments);
        };
      }

      // 5. Anti-adblock variable defusal
      if (state.config.antiAdblock) {
        try {
          Object.defineProperty(window, "canRunAds", { get: () => true, set: () => {}, configurable: true });
          Object.defineProperty(window, "isAdBlockActive", { get: () => false, set: () => {}, configurable: true });
        } catch (_) {}
      }

      // 6. DOM MutationObserver for dynamic scripts/iframes/ad containers
      const inspectNode = (node) => {
        if (!state.config.enabled || !node || node.nodeType !== 1) return;
        const tag = node.tagName;
        if (tag === "SCRIPT" || tag === "IFRAME" || tag === "IMG") {
          const src = node.getAttribute("src");
          const rType = tag === "SCRIPT" ? "script" : tag === "IFRAME" ? "subdocument" : "image";
          if (src && state.config.networkBlock && shouldBlock(src, rType)) {
            recordBlock(rType, src);
            node.removeAttribute("src");
            if (tag === "IFRAME" || tag === "IMG") {
              node.setAttribute("hidden", "true");
            }
            node.remove();
            return;
          }
        }
        if (tag === "INS" && node.classList.contains("adsbygoogle")) {
          if (!state.hiddenTracked.has(node)) {
            state.hiddenTracked.add(node);
            recordBlock("cosmetic", "ins.adsbygoogle");
          }
          node.remove();
          return;
        }
        if (tag === "YTD-AD-SLOT-RENDERER" || tag === "SHREDDIT-AD-POST") {
          if (!state.hiddenTracked.has(node)) {
            state.hiddenTracked.add(node);
            recordBlock("cosmetic", tag.toLowerCase());
          }
          node.remove();
        }
      };

      const scanDocumentAds = () => {
        if (!state.config.enabled) return;
        const sels = state.config.siteSelectors || [];
        if (sels.length > 0) {
          const combined = sels.slice(0, 120).join(",");
          try {
            const matched = document.querySelectorAll(combined);
            matched.forEach((el) => {
              if (!state.hiddenTracked.has(el)) {
                state.hiddenTracked.add(el);
                recordBlock("cosmetic", el.tagName.toLowerCase() + (el.id ? "#" + el.id : ""));
              }
            });
          } catch (_) {}
        }
        if (isYouTube) tickYouTubeAds();
      };

      const mo = new MutationObserver((mutations) => {
        if (!state.config.enabled) return;
        for (const mut of mutations) {
          for (const added of mut.addedNodes) {
            if (added.nodeType === 1) {
              inspectNode(added);
              if (added.querySelectorAll) {
                added.querySelectorAll("script[src],iframe[src],ins.adsbygoogle,ytd-ad-slot-renderer,shreddit-ad-post").forEach(inspectNode);
              }
            }
          }
        }
        if (isYouTube) state.tickYouTubeAds?.();
      });

      const rootTarget = document.documentElement || document;
      if (rootTarget) {
        mo.observe(rootTarget, { childList: true, subtree: true });
      }
      setTimeout(scanDocumentAds, 300);
    } else if (isYouTube) {
      tickYouTubeAds();
    }

    if (state.ytInterval) clearInterval(state.ytInterval);
    state.ytInterval = setInterval(() => {
      if (isYouTube) state.tickYouTubeAds?.();
    }, 650);

    // Helper API polled safely by Obsidian module
    window.__obsAdblockApi = {
      getStats: () => ({
        blockedCount: state.blockedCount,
        recentBlocked: state.recentBlocked.slice(-15)
      }),
      startPicker: () => {
        if (state.pickerActive) return true;
        state.pickerActive = true;
        state.pickerPickedSelector = null;
        state.pickerCancelled = false;

        const banner = document.createElement("div");
        banner.id = "__obs-adblock-picker-banner";
        banner.textContent = "Web Viewer AdBlock Picker: Click any element to block it (Esc to cancel)";
        document.documentElement.appendChild(banner);

        let hoveredEl = null;
        const buildSelector = (el) => {
          if (!el || el === document.body || el === document.documentElement) return "";
          if (el.id && /^[a-zA-Z][\\w-]*$/.test(el.id)) {
            return "#" + el.id;
          }
          const tag = el.tagName.toLowerCase();
          const classes = Array.from(el.classList || [])
            .filter((c) => c && !c.startsWith("__obs-adblock") && /^[a-zA-Z_-][\\w-]*$/.test(c))
            .slice(0, 2);
          if (classes.length > 0) {
            return tag + "." + classes.join(".");
          }
          if (el.parentElement && el.parentElement !== document.documentElement) {
            const siblings = Array.from(el.parentElement.children);
            const idx = siblings.indexOf(el) + 1;
            return el.parentElement.tagName.toLowerCase() + " > " + tag + ":nth-child(" + idx + ")";
          }
          return tag;
        };

        const cleanupPicker = () => {
          state.pickerActive = false;
          if (hoveredEl) hoveredEl.classList.remove("__obs-adblock-picker-hover");
          hoveredEl = null;
          banner.remove();
          document.removeEventListener("mousemove", onMove, true);
          document.removeEventListener("click", onClick, true);
          document.removeEventListener("keydown", onKey, true);
        };

        const onMove = (e) => {
          const target = e.target;
          if (!target || target === banner) return;
          if (hoveredEl && hoveredEl !== target) {
            hoveredEl.classList.remove("__obs-adblock-picker-hover");
          }
          hoveredEl = target;
          hoveredEl.classList.add("__obs-adblock-picker-hover");
          const preview = buildSelector(target);
          banner.textContent = "Click to block: " + (preview || target.tagName.toLowerCase()) + " (Esc to cancel)";
        };

        const onClick = (e) => {
          const target = e.target;
          if (!target || target === banner) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const sel = buildSelector(target);
          cleanupPicker();
          if (sel) {
            target.classList.add("__obs-adblock-picked-hidden");
            state.pickerPickedSelector = sel;
          } else {
            state.pickerCancelled = true;
          }
        };

        const onKey = (e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cleanupPicker();
            state.pickerCancelled = true;
          }
        };

        document.addEventListener("mousemove", onMove, true);
        document.addEventListener("click", onClick, true);
        document.addEventListener("keydown", onKey, true);
        return true;
      },
      pollPicker: () => {
        if (state.pickerPickedSelector) {
          const sel = state.pickerPickedSelector;
          state.pickerPickedSelector = null;
          return { status: "picked", selector: sel };
        }
        if (state.pickerCancelled) {
          state.pickerCancelled = false;
          return { status: "cancelled" };
        }
        return { status: state.pickerActive ? "active" : "idle" };
      }
    };
    return true;
  })();`;
}

const GUEST_PICKER_CSS = `
.__obs-adblock-picker-hover {
  outline: 3px solid #ef4444 !important;
  outline-offset: -2px !important;
  background-color: rgba(239, 68, 68, 0.14) !important;
  cursor: crosshair !important;
}
.__obs-adblock-picked-hidden {
  display: none !important;
}
#__obs-adblock-picker-banner {
  position: fixed !important;
  top: 12px !important;
  left: 50% !important;
  transform: translateX(-50%) !important;
  z-index: 2147483647 !important;
  background: #18181b !important;
  color: #fafafa !important;
  border: 1px solid #ef4444 !important;
  border-radius: 8px !important;
  padding: 8px 14px !important;
  font-family: system-ui, -apple-system, sans-serif !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45) !important;
  pointer-events: none !important;
}
`;

// All Obsidian-side UI styling lives strictly in MODULE_CSS (zero inline styles)
const MODULE_CSS = `
.wv-adblock-action {
  position: relative;
}
.wv-adblock-action.is-paused {
  opacity: 0.65;
  color: var(--text-muted);
}
.clickable-icon.wv-adblock-action.is-active,
.view-action.wv-adblock-action.is-active,
.wv-adblock-action.is-active {
  color: var(--color-red);
  background-color: transparent !important;
  box-shadow: none !important;
}
.clickable-icon.wv-adblock-action.is-active:hover,
.view-action.wv-adblock-action.is-active:hover,
.wv-adblock-action.is-active:hover {
  background-color: var(--background-modifier-hover) !important;
}
.wv-adblock-badge {
  position: absolute;
  top: -3px;
  right: -4px;
  min-width: 15px;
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
.wv-adblock-badge.is-zero {
  background-color: var(--color-green);
}
.wv-adblock-badge.is-paused {
  background-color: var(--text-muted);
}
.wv-adblock-hidden {
  display: none !important;
}
.wv-adblock-modal {
  padding: 4px 2px;
}
.wv-adblock-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  margin-bottom: 14px;
}
.wv-adblock-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}
.wv-adblock-status-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: rgba(239, 68, 68, 0.14);
  color: var(--color-red);
}
.wv-adblock-status-icon.is-paused {
  background: var(--background-modifier-hover);
  color: var(--text-muted);
}
.wv-adblock-title {
  font-size: var(--font-ui-medium);
  font-weight: 600;
}
.wv-adblock-subtitle {
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}
.wv-adblock-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}
.wv-adblock-stat-card {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  text-align: center;
}
.wv-adblock-stat-value {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-normal);
  line-height: 1.2;
}
.wv-adblock-stat-label {
  font-size: var(--font-ui-smallest);
  color: var(--text-muted);
  margin-top: 3px;
}
.wv-adblock-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.wv-adblock-log-box {
  max-height: 150px;
  overflow-y: auto;
  border-radius: 8px;
  border: 1px solid var(--background-modifier-border);
  background: var(--background-primary-alt);
  padding: 8px 10px;
  font-size: var(--font-ui-smaller);
}
.wv-adblock-log-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
  border-bottom: 1px solid var(--background-modifier-border);
}
.wv-adblock-log-row:last-child {
  border-bottom: none;
}
.wv-adblock-log-tag {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  background: rgba(239, 68, 68, 0.14);
  color: var(--color-red);
}
.wv-adblock-log-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
}
.wv-adblock-textarea {
  width: 100%;
  min-height: 110px;
  font-family: var(--font-monospace);
  font-size: var(--font-ui-smaller);
}
.wv-adblock-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: var(--font-ui-smallest);
  background: var(--background-modifier-hover);
  color: var(--text-muted);
}
`;

class AdBlockControlModal extends BaseModal {
  constructor(app, moduleInstance, leafView) {
    super(app);
    this.module = moduleInstance;
    this.leafView = leafView;
  }

  onOpen() {
    const { contentEl, titleEl } = this;
    this.module.ensureCssInDocument?.(contentEl?.ownerDocument);
    contentEl.empty();
    contentEl.addClass("wv-adblock-modal");
    titleEl.setText(this.module.getModuleName());

    const webview = this.module.resolveWebview(this.leafView);
    const rawUrl = this.module.getWebviewUrl(this.leafView);
    const hostname = extractHostname(rawUrl);
    const isGlobalPaused = !!this.module.moduleSettings.globalPaused;
    const isSitePaused = hostname ? this.module.isDomainAllowlisted(hostname) : false;
    const effectivePaused = isGlobalPaused || isSitePaused;

    const tabStats = webview ? this.module.tabStats.get(webview) : null;
    const pageBlocked = tabStats?.blockedCount || 0;
    const domainBlocked = hostname ? (this.module.moduleSettings.domainStats?.[hostname] || 0) : 0;
    const totalBlocked = this.module.moduleSettings.totalBlocked || 0;

    // Header card
    const header = contentEl.createDiv({ cls: "wv-adblock-header" });
    const left = header.createDiv({ cls: "wv-adblock-header-left" });
    const iconBox = left.createDiv({
      cls: `wv-adblock-status-icon ${effectivePaused ? "is-paused" : ""}`
    });
    if (typeof setIcon === "function") {
      setIcon(iconBox, effectivePaused ? "shield-off" : "shield-check");
    }
    const textCol = left.createDiv();
    textCol.createDiv({
      cls: "wv-adblock-title",
      text: effectivePaused
        ? isGlobalPaused
          ? "AdBlock is paused on all sites"
          : `Paused on ${hostname || "this site"}`
        : `Protecting ${hostname || "Web Viewer"}`
    });
    textCol.createDiv({
      cls: "wv-adblock-subtitle",
      text: `${this.module.getRuleSummaryText()}`
    });

    // Stats grid
    const grid = contentEl.createDiv({ cls: "wv-adblock-stats-grid" });
    const addStat = (val, label) => {
      const card = grid.createDiv({ cls: "wv-adblock-stat-card" });
      card.createDiv({ cls: "wv-adblock-stat-value", text: String(val) });
      card.createDiv({ cls: "wv-adblock-stat-label", text: label });
    };
    addStat(pageBlocked, "On this page");
    addStat(domainBlocked, hostname ? `On ${hostname}` : "On this site");
    addStat(totalBlocked, "Total blocked");

    // Quick Action Buttons (AdBlock extension style)
    const actionsRow = contentEl.createDiv({ cls: "wv-adblock-actions-row" });

    if (hostname) {
      const siteBtn = actionsRow.createEl("button", {
        cls: isSitePaused ? "mod-cta" : "",
        text: isSitePaused ? `Resume on ${hostname}` : `Pause on ${hostname}`
      });
      applyTooltip(siteBtn, "Toggle AdBlock allowlist for this website");
      siteBtn.addEventListener("click", async () => {
        await this.module.toggleDomainAllowlist(hostname, this.leafView);
        this.onOpen();
      });
    }

    const globalBtn = actionsRow.createEl("button", {
      cls: isGlobalPaused ? "mod-cta" : "",
      text: isGlobalPaused ? "Resume on all sites" : "Pause on all sites"
    });
    applyTooltip(globalBtn, "Temporarily pause or resume AdBlock across all Web Viewer tabs");
    globalBtn.addEventListener("click", async () => {
      await this.module.toggleGlobalPause();
      this.onOpen();
    });

    if (webview && hostname) {
      const zapBtn = actionsRow.createEl("button", {
        cls: "mod-warning",
        text: "Block an ad on this page"
      });
      applyTooltip(zapBtn, "Click any element on the webpage to hide it permanently");
      zapBtn.addEventListener("click", async () => {
        this.close();
        await this.module.startElementPicker(this.leafView);
      });
    }

    const settingsBtn = actionsRow.createEl("button", { text: "Filter Lists & Settings" });
    applyTooltip(settingsBtn, "Open Web Viewer AdBlock settings");
    settingsBtn.addEventListener("click", () => {
      this.close();
      this.module.openModuleSettings();
    });

    // Protection toggles
    new Setting(contentEl)
      .setName("YouTube & Video Ad Shield")
      .setDesc("Prunes YouTube player ad payloads, hides sponsor slots, and auto-skips video ads.")
      .addToggle((t) =>
        t.setValue(this.module.moduleSettings.youtubeAdShield !== false).onChange(async (val) => {
          this.module.moduleSettings.youtubeAdShield = val;
          this.module.saveModuleSettings();
          await this.module.applyProtectionToLeaf(this.leafView);
        })
      );

    new Setting(contentEl)
      .setName("Hide Cookie & Annoyance Banners")
      .setDesc("Applies built-in cosmetic rules to collapse cookie consent walls and newsletter overlays.")
      .addToggle((t) =>
        t.setValue(!!this.module.moduleSettings.hideAnnoyances).onChange(async (val) => {
          this.module.moduleSettings.hideAnnoyances = val;
          this.module.saveModuleSettings();
          await this.module.applyProtectionToLeaf(this.leafView);
        })
      );

    // Recent blocked activity
    const recent = tabStats?.recentBlocked || [];
    contentEl.createEl("h4", { text: "Recent Blocked Activity" });
    const logBox = contentEl.createDiv({ cls: "wv-adblock-log-box" });
    if (recent.length === 0) {
      logBox.createDiv({
        cls: "wv-adblock-subtitle",
        text: "No blocked requests or elements recorded yet on this page."
      });
    } else {
      for (let i = recent.length - 1; i >= 0; i--) {
        const entry = recent[i];
        const row = logBox.createDiv({ cls: "wv-adblock-log-row" });
        row.createSpan({ cls: "wv-adblock-log-tag", text: entry.kind || "ad" });
        row.createSpan({ cls: "wv-adblock-log-text", text: entry.detail || "" });
      }
    }
  }
}

class WebViewerAdBlockSettingTab extends BasePluginSettingTab {
  constructor(app, pluginProxy, moduleInstance) {
    const id = moduleInstance ? moduleInstance.getModuleId() : MODULE_ID;
    const proxy = pluginProxy || {
      manifest: {
        id,
        name: moduleInstance ? moduleInstance.getModuleName() : DEFAULT_MODULE_NAME,
        version: "1.0.2",
        minAppVersion: "1.8.0",
        description: "Full-featured AdBlock engine for Obsidian Web Viewer"
      }
    };
    super(app, proxy);
    this.module = moduleInstance;
    this._id = id;
    this._customName = moduleInstance ? moduleInstance.getModuleName() : DEFAULT_MODULE_NAME;
    this.icon = "shield-check";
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

    const settings = this.module.moduleSettings;
    containerEl.createEl("h1", { text: this.module.getModuleName() });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: `Active engine: ${this.module.getRuleSummaryText()} | Total lifetime blocked: ${settings.totalBlocked || 0}`
    });

    // Global Controls
    new Setting(containerEl)
      .setName("Enable Web Viewer AdBlock")
      .setDesc("Master switch for network, cosmetic, scriptlet, and popup ad blocking across Web Viewer.")
      .addToggle((t) =>
        t.setValue(!settings.globalPaused).onChange(async (val) => {
          settings.globalPaused = !val;
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
          this.display();
        })
      );

    new Setting(containerEl)
      .setName("Show Blocked Badge on Web Viewer Toolbar")
      .setDesc("Displays a live shield icon and blocked ads counter in each Web Viewer tab header.")
      .addToggle((t) =>
        t.setValue(settings.showBadge !== false).onChange((val) => {
          settings.showBadge = val;
          this.module.saveModuleSettings();
          this.module.updateAllBadges();
        })
      );

    new Setting(containerEl)
      .setName("Cosmetic Element Hiding")
      .setDesc("Collapses empty ad frames, sponsored cards, and banner placeholders via CSS rules.")
      .addToggle((t) =>
        t.setValue(settings.cosmeticFiltering !== false).onChange(async (val) => {
          settings.cosmeticFiltering = val;
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
        })
      );

    new Setting(containerEl)
      .setName("In-Page Network & Script Blocker")
      .setDesc("Intercepts fetch, XMLHttpRequest, beacons, and dynamic ad scripts/iframes using full EasyList rules.")
      .addToggle((t) =>
        t.setValue(settings.networkBlock !== false).onChange(async (val) => {
          settings.networkBlock = val;
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
        })
      );

    new Setting(containerEl)
      .setName("YouTube & Video Ad Shield")
      .setDesc("Strips adPlacements from player payloads, hides sponsored cards, and auto-skips video ads.")
      .addToggle((t) =>
        t.setValue(settings.youtubeAdShield !== false).onChange(async (val) => {
          settings.youtubeAdShield = val;
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
        })
      );

    new Setting(containerEl)
      .setName("Popup & Anti-Adblock Defense")
      .setDesc("Blocks ad popups/popunders via window.open and neutralizes common anti-adblock detection variables.")
      .addToggle((t) =>
        t.setValue(settings.popupBlock !== false).onChange(async (val) => {
          settings.popupBlock = val;
          settings.antiAdblock = val;
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
        })
      );

    new Setting(containerEl)
      .setName("Hide Cookie & Annoyance Banners")
      .setDesc("Adds built-in cosmetic selectors to hide common GDPR/cookie overlays.")
      .addToggle((t) =>
        t.setValue(!!settings.hideAnnoyances).onChange(async (val) => {
          settings.hideAnnoyances = val;
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
        })
      );

    // Filter Lists Section
    containerEl.createEl("h2", { text: "Filter Lists" });

    new Setting(containerEl)
      .setName("Update Filter Lists")
      .setDesc(
        settings.lastUpdatedAt
          ? `Last updated: ${new Date(settings.lastUpdatedAt).toLocaleString()}`
          : "Using built-in baseline rules until remote lists are fetched."
      )
      .addButton((btn) =>
        btn
          .setButtonText(this.module.isUpdatingLists ? "Updating..." : "Update Now")
          .setCta()
          .setDisabled(this.module.isUpdatingLists)
          .onClick(async () => {
            await this.module.updateFilterLists(true);
            this.display();
          })
      )
      .addButton((btn) =>
        btn
          .setButtonText("Sync URLs to Obsidian Native Adblock")
          .onClick(() => {
            this.module.syncNativeObsidianAdblockLists();
          })
      );

    new Setting(containerEl)
      .setName("Auto-Update Interval (Hours)")
      .setDesc("How often enabled filter lists refresh in the background (0 disables auto-update).")
      .addSlider((slider) =>
        slider
          .setLimits(0, 72, 6)
          .setValue(settings.updateIntervalHours ?? 24)
          .setDynamicTooltip()
          .onChange((val) => {
            settings.updateIntervalHours = val;
            this.module.saveModuleSettings();
          })
      );

    for (const list of BUILTIN_FILTER_LISTS) {
      const enabled = settings.enabledLists?.[list.id] ?? list.defaultEnabled;
      const meta = settings.listMeta?.[list.id];
      const metaSuffix = meta?.count ? ` (${meta.count} lines)` : "";
      new Setting(containerEl)
        .setName(`${list.name}${metaSuffix}`)
        .setDesc(list.description)
        .addToggle((t) =>
          t.setValue(!!enabled).onChange(async (val) => {
            settings.enabledLists = settings.enabledLists || {};
            settings.enabledLists[list.id] = val;
            this.module.saveModuleSettings();
            await this.module.recompileAndRefresh(val);
          })
        );
    }

    // Custom Filter Lists URLs
    new Setting(containerEl)
      .setName("Custom Filter List URLs")
      .setDesc("One EasyList/AdBlock-compatible URL per line.")
      .addTextArea((ta) => {
        ta.inputEl.addClass("wv-adblock-textarea");
        ta.setPlaceholder("https://example.com/custom-filters.txt");
        ta.setValue((settings.customListUrls || []).join("\n"));
        ta.inputEl.addEventListener("blur", async () => {
          settings.customListUrls = ta
            .getValue()
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter((s) => /^https?:\/\//i.test(s));
          this.module.saveModuleSettings();
          await this.module.recompileAndRefresh(true);
        });
      });

    // Custom Filter Rules
    containerEl.createEl("h2", { text: "Custom Filter Rules & Allowlist" });

    new Setting(containerEl)
      .setName("Custom Filter Rules (ABP Syntax)")
      .setDesc("Supports ||domain.com^, @@||allow.com^, domain.com##.selector, and ##.global-ad. Elements blocked with the picker are saved here.")
      .addTextArea((ta) => {
        ta.inputEl.addClass("wv-adblock-textarea");
        ta.setPlaceholder("||ads.example.com^\nexample.com##.promo-banner");
        ta.setValue(settings.customRules || "");
        ta.inputEl.addEventListener("blur", async () => {
          settings.customRules = ta.getValue();
          this.module.saveModuleSettings();
          await this.module.recompileAndRefresh(false);
        });
      });

    new Setting(containerEl)
      .setName("Paused / Allowlisted Domains")
      .setDesc("One domain per line where Web Viewer AdBlock is paused (e.g. docs.obsidian.md).")
      .addTextArea((ta) => {
        ta.inputEl.addClass("wv-adblock-textarea");
        ta.setPlaceholder("example.com");
        ta.setValue((settings.allowlistedDomains || []).join("\n"));
        ta.inputEl.addEventListener("blur", async () => {
          settings.allowlistedDomains = ta
            .getValue()
            .split(/\r?\n/)
            .map((s) => s.trim().toLowerCase().replace(/^www\./, ""))
            .filter(Boolean);
          this.module.saveModuleSettings();
          await this.module.refreshAllWebViews();
        });
      });

    new Setting(containerEl)
      .setName("Reset Blocked Statistics")
      .setDesc("Clears lifetime and per-domain blocked counters.")
      .addButton((btn) =>
        btn
          .setButtonText("Reset Stats")
          .setWarning()
          .onClick(() => {
            settings.totalBlocked = 0;
            settings.domainStats = {};
            this.module.saveModuleSettings();
            this.module.updateAllBadges();
            showNotice(`${this.module.getModuleName()}: Statistics reset.`);
            this.display();
          })
      );
  }
}

class WebViewerAdBlockModule {
  constructor(ctx) {
    this.ctx = ctx;
    this.cleanups = [];
    this.settingTab = null;
    this.engine = new AdBlockFilterEngine();
    this.compactBundle = null;
    this.isUpdatingLists = false;
    this.viewBindings = new WeakMap();
    this.webviewCssKeys = new WeakMap();
    this.tabStats = new WeakMap();
    this.injectedDocs = new WeakSet();
    this.trackedViews = new Set();
    this.registeredCommands = [];

    const defaultEnabledLists = {};
    for (const l of BUILTIN_FILTER_LISTS) {
      defaultEnabledLists[l.id] = l.defaultEnabled;
    }

    this.moduleSettings = {
      globalPaused: false,
      showBadge: true,
      cosmeticFiltering: true,
      networkBlock: true,
      youtubeAdShield: true,
      popupBlock: true,
      antiAdblock: true,
      hideAnnoyances: false,
      updateIntervalHours: 24,
      lastUpdatedAt: 0,
      enabledLists: defaultEnabledLists,
      listMeta: {},
      customListUrls: [],
      customRules: "",
      allowlistedDomains: [],
      totalBlocked: 0,
      domainStats: {}
    };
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

  saveModuleSettings() {
    try {
      if (this.ctx.saveSettings) this.ctx.saveSettings();
    } catch (_) {}
  }

  getRuleSummaryText() {
    const s = this.engine.stats;
    const net = s.networkBlockRules + s.networkAllowRules;
    const cos = s.cosmeticRules + s.cosmeticExceptionRules;
    return `${net.toLocaleString()} network rules, ${cos.toLocaleString()} cosmetic rules`;
  }

  isDomainAllowlisted(hostname) {
    const clean = (hostname || "").toLowerCase().replace(/^www\./, "");
    if (!clean) return false;
    const allowlist = this.moduleSettings.allowlistedDomains || [];
    const hierarchy = getDomainHierarchy(clean);
    return hierarchy.some((h) => allowlist.includes(h));
  }

  async toggleDomainAllowlist(hostname, leafView) {
    const clean = (hostname || "").toLowerCase().replace(/^www\./, "");
    if (!clean) return;
    const list = this.moduleSettings.allowlistedDomains || [];
    const idx = list.indexOf(clean);
    if (idx >= 0) {
      list.splice(idx, 1);
      showNotice(`${this.getModuleName()}: Resumed blocking on ${clean}.`);
    } else {
      list.push(clean);
      showNotice(`${this.getModuleName()}: Paused blocking on ${clean}.`);
    }
    this.moduleSettings.allowlistedDomains = list;
    this.saveModuleSettings();
    if (leafView) {
      await this.applyProtectionToLeaf(leafView);
      try {
        leafView.webview?.reload?.();
      } catch (_) {}
    } else {
      await this.refreshAllWebViews();
    }
  }

  async toggleGlobalPause() {
    this.moduleSettings.globalPaused = !this.moduleSettings.globalPaused;
    this.saveModuleSettings();
    showNotice(
      `${this.getModuleName()}: ${
        this.moduleSettings.globalPaused ? "Paused on all sites." : "Protection resumed."
      }`
    );
    await this.refreshAllWebViews();
  }

  openModuleSettings() {
    const app = this.ctx.app;
    if (app?.setting) {
      app.setting.open();
      app.setting.openTabById(this.getModuleId());
    }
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

  start = async () => {
    const { app, registerCss, addCommand } = this.ctx;

    // 1. Register stylesheet
    if (registerCss) {
      this.cleanups.push(registerCss(MODULE_CSS));
    }

    // 2. Compile baseline rules immediately so Web Viewer is protected from millisecond zero
    this.engine.addLinesSync(BASELINE_BUILTIN_RULES);
    if (this.moduleSettings.customRules) {
      this.engine.addLinesSync(this.moduleSettings.customRules.split(/\r?\n/));
    }
    this.compactBundle = this.engine.exportCompactGuestBundle();

    // 3. Register Settings Tab
    try {
      if (app?.setting && PluginSettingTab) {
        const myId = this.getModuleId();
        const existingTab = app.setting.pluginTabs?.find((t) => t.id === myId);
        if (existingTab) {
          try {
            app.setting.removeSettingTab(existingTab);
          } catch (_) {}
        }
        this.settingTab = new WebViewerAdBlockSettingTab(app, null, this);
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
      console.error("[webviewer-adblock] Settings tab error:", err);
    }

    // 4. Register Commands
    const regCmd = (cmd) => {
      if (typeof addCommand !== "function") return;
      const fullId = `${this.getModuleId()}-${cmd.id}`;
      addCommand({ ...cmd, id: fullId });
      this.registeredCommands.push(fullId);
    };

    regCmd({
      id: "open-controls",
      name: "Web Viewer AdBlock: Open controls for active tab",
      icon: "shield-check",
      checkCallback: (checking) => {
        const view = this.getActiveWebViewerView();
        if (!view) return false;
        if (!checking) new AdBlockControlModal(app, this, view).open();
        return true;
      }
    });

    regCmd({
      id: "toggle-site",
      name: "Web Viewer AdBlock: Pause or resume on current site",
      icon: "shield-off",
      checkCallback: (checking) => {
        const view = this.getActiveWebViewerView();
        const host = extractHostname(this.getWebviewUrl(view));
        if (!view || !host) return false;
        if (!checking) void this.toggleDomainAllowlist(host, view);
        return true;
      }
    });

    regCmd({
      id: "pick-element",
      name: "Web Viewer AdBlock: Block an ad on current page (Element Picker)",
      icon: "crosshair",
      checkCallback: (checking) => {
        const view = this.getActiveWebViewerView();
        if (!view?.webview) return false;
        if (!checking) void this.startElementPicker(view);
        return true;
      }
    });

    regCmd({
      id: "toggle-global",
      name: "Web Viewer AdBlock: Pause or resume on all sites",
      icon: "shield-alert",
      callback: () => void this.toggleGlobalPause()
    });

    regCmd({
      id: "update-lists",
      name: "Web Viewer AdBlock: Update filter lists now",
      icon: "refresh-cw",
      callback: () => void this.updateFilterLists(true)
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

    // 5. Attach to Web Viewer leaves across main & popout windows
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

      const scanLeaves = () => this.scanAllLeaves();
      const onWindowOpen = (_wsWin, win) => {
        if (win?.document) this.ensureCssInDocument(win.document);
        this.scanAllLeaves();
        scheduleRescan(150);
        scheduleRescan(500);
      };
      const layoutRef = app.workspace.on("layout-change", scanLeaves);
      const activeRef = app.workspace.on("active-leaf-change", scanLeaves);
      const winOpenRef = app.workspace.on("window-open", onWindowOpen);
      this.cleanups.push(() => app.workspace.offref(layoutRef));
      this.cleanups.push(() => app.workspace.offref(activeRef));
      this.cleanups.push(() => app.workspace.offref(winOpenRef));
      scanLeaves();
    }

    // 6. Periodic lightweight stats sync & self-healing across all Web Viewer tabs (main + popouts)
    const timerScope = typeof window !== "undefined" ? window : globalThis;
    const statsTimer = timerScope.setInterval(() => {
      void this.pollAllWebViewers();
    }, 1000);
    this.cleanups.push(() => timerScope.clearInterval(statsTimer));

    // 7. Load cached filter lists asynchronously and refresh if stale
    void this.loadCachedAndMaybeUpdate();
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
        console.error("[webviewer-adblock] cleanup error:", e);
      }
    }
    this.cleanups.length = 0;
  };

  getActiveWebViewerView() {
    const activeLeaf = this.ctx.app?.workspace?.activeLeaf;
    const v = activeLeaf?.view;
    if (v && (v.getViewType?.() === "webviewer" || this.resolveWebview(v))) return v;
    return null;
  }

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
    if (viewDoc) this.ensureCssInDocument(viewDoc);

    const existing = this.viewBindings.get(view);
    if (existing && existing.webview === webview && existing.doc === viewDoc) {
      return;
    }
    if (existing) {
      this.detachFromView(view);
    }

    this.trackedViews.add(view);
    const viewCleanups = [];

    // Add Shield action button to Web Viewer header
    let shieldBtn = null;
    let badgeEl = null;
    if (typeof view.addAction === "function") {
      shieldBtn = view.addAction("shield-check", "Web Viewer AdBlock", () => {
        new AdBlockControlModal(this.ctx.app, this, view).open();
      });
      shieldBtn.addClass("wv-adblock-action");
      applyTooltip(shieldBtn, "Web Viewer AdBlock: Active");
      badgeEl = shieldBtn.createSpan({ cls: "wv-adblock-badge is-zero", text: "0" });
      viewCleanups.push(() => shieldBtn?.remove());
    }

    if (webview) {
      const onDomReady = () => {
        void this.applyProtectionToLeaf(view);
      };
      const onStartNav = (e) => {
        if (e.isMainFrame) {
          this.tabStats.set(webview, {
            blockedCount: 0,
            lastSyncedCount: 0,
            recentBlocked: []
          });
          this.updateViewBadge(view);
        }
      };
      const onFinishLoad = () => {
        void this.applyProtectionToLeaf(view);
        void this.syncStatsFromWebview(view);
      };
      const onNavInPage = () => {
        void this.applyProtectionToLeaf(view);
      };

      const onNav = () => {
        void this.applyProtectionToLeaf(view);
      };

      webview.addEventListener("did-attach", onDomReady);
      webview.addEventListener("dom-ready", onDomReady);
      webview.addEventListener("did-start-navigation", onStartNav);
      webview.addEventListener("did-navigate", onNav);
      webview.addEventListener("did-finish-load", onFinishLoad);
      webview.addEventListener("did-navigate-in-page", onNavInPage);

      viewCleanups.push(() => {
        webview.removeEventListener("did-attach", onDomReady);
        webview.removeEventListener("dom-ready", onDomReady);
        webview.removeEventListener("did-start-navigation", onStartNav);
        webview.removeEventListener("did-navigate", onNav);
        webview.removeEventListener("did-finish-load", onFinishLoad);
        webview.removeEventListener("did-navigate-in-page", onNavInPage);
      });
    }

    this.viewBindings.set(view, {
      webview,
      doc: viewDoc,
      shieldBtn,
      badgeEl,
      cleanups: viewCleanups
    });

    if (webview) {
      void this.applyProtectionToLeaf(view);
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
    if (binding.webview && this.webviewCssKeys.has(binding.webview)) {
      const oldKey = this.webviewCssKeys.get(binding.webview);
      this.webviewCssKeys.delete(binding.webview);
      try {
        binding.webview.removeInsertedCSS?.(oldKey);
      } catch (_) {}
    }
    this.viewBindings.delete(view);
  }

  async applyProtectionToLeaf(view) {
    const webview = this.resolveWebview(view);
    if (!webview) return;

    const url = this.getWebviewUrl(view);
    const hostname = extractHostname(url);
    const paused = !!this.moduleSettings.globalPaused || (hostname ? this.isDomainAllowlisted(hostname) : false);

    // Clear previous inserted CSS if present
    const prevKey = this.webviewCssKeys.get(webview);
    if (prevKey && typeof webview.removeInsertedCSS === "function") {
      try {
        await webview.removeInsertedCSS(prevKey);
      } catch (_) {}
      this.webviewCssKeys.delete(webview);
    }

    if (paused) {
      if (typeof webview.executeJavaScript === "function") {
        try {
          await webview.executeJavaScript(
            "if (window.__obsAdblockState) window.__obsAdblockState.config.enabled = false;"
          );
        } catch (_) {}
      }
      this.updateViewBadge(view);
      return;
    }

    // Inject cosmetic stylesheet
    if (this.moduleSettings.cosmeticFiltering !== false && typeof webview.insertCSS === "function") {
      const extra = this.moduleSettings.hideAnnoyances ? ANNOYANCE_BUILTIN_SELECTORS : [];
      const css = this.engine.buildCosmeticCssForHost(hostname, extra);
      if (css) {
        try {
          const cssKey = await webview.insertCSS(css);
          if (typeof cssKey === "string") {
            this.webviewCssKeys.set(webview, cssKey);
          }
        } catch (_) {}
      }
    }

    // Inject JS runtime network + YouTube + popup + DOM guard
    if (typeof webview.executeJavaScript === "function" && this.compactBundle) {
      const siteSelectors = this.engine.domainCosmetic.get(hostname)
        ? Array.from(this.engine.domainCosmetic.get(hostname))
        : [];
      const payload = buildGuestShieldPayload({
        enabled: true,
        networkBlock: this.moduleSettings.networkBlock !== false,
        youtubeAdShield: this.moduleSettings.youtubeAdShield !== false,
        popupBlock: this.moduleSettings.popupBlock !== false,
        antiAdblock: this.moduleSettings.antiAdblock !== false,
        hostsStr: this.compactBundle.hostsStr,
        allowHostsStr: this.compactBundle.allowHostsStr,
        blockPatterns: this.compactBundle.blockPatterns,
        allowPatterns: this.compactBundle.allowPatterns,
        siteSelectors: siteSelectors.concat(this.compactBundle.genericSelectors.slice(0, 60))
      });
      try {
        await webview.executeJavaScript(payload);
      } catch (_) {}
    }

    this.updateViewBadge(view);
  }

  async syncStatsFromWebview(view) {
    const webview = this.resolveWebview(view);
    if (!webview || typeof webview.executeJavaScript !== "function") return null;
    try {
      const stats = await webview.executeJavaScript(
        "window.__obsAdblockApi ? window.__obsAdblockApi.getStats() : null"
      );
      if (!stats || typeof stats.blockedCount !== "number") return null;

      const prev = this.tabStats.get(webview) || {
        blockedCount: 0,
        lastSyncedCount: 0,
        recentBlocked: []
      };
      const delta = Math.max(0, stats.blockedCount - prev.lastSyncedCount);
      prev.blockedCount = stats.blockedCount;
      prev.lastSyncedCount = stats.blockedCount;
      prev.recentBlocked = stats.recentBlocked || [];
      this.tabStats.set(webview, prev);

      if (delta > 0) {
        this.moduleSettings.totalBlocked = (this.moduleSettings.totalBlocked || 0) + delta;
        const host = extractHostname(this.getWebviewUrl(view));
        if (host) {
          this.moduleSettings.domainStats = this.moduleSettings.domainStats || {};
          this.moduleSettings.domainStats[host] = (this.moduleSettings.domainStats[host] || 0) + delta;
        }
        this.saveModuleSettings();
      }
      this.updateViewBadge(view);
      return stats;
    } catch (_) {
      return null;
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
      if (!webview) continue;
      const stats = await this.syncStatsFromWebview(view);
      // Self-heal if <webview> reloaded/reattached during move to popout window
      if (!stats && this.getWebviewUrl(view).startsWith("http")) {
        await this.applyProtectionToLeaf(view);
      }
    }
  }

  updateViewBadge(view) {
    const binding = this.viewBindings.get(view);
    if (!binding || !binding.shieldBtn || !binding.badgeEl) return;

    const host = extractHostname(this.getWebviewUrl(view));
    const paused = !!this.moduleSettings.globalPaused || (host ? this.isDomainAllowlisted(host) : false);
    const count = binding.webview ? (this.tabStats.get(binding.webview)?.blockedCount || 0) : 0;

    binding.shieldBtn.toggleClass("is-paused", paused);
    binding.shieldBtn.toggleClass("is-active", !paused && count > 0);
    binding.badgeEl.toggleClass("wv-adblock-hidden", this.moduleSettings.showBadge === false);

    if (this.moduleSettings.showBadge === false) {
      binding.badgeEl.setText("");
    } else {
      binding.badgeEl.setText(count > 99 ? "99+" : String(count));
    }

    binding.badgeEl.toggleClass("is-paused", paused);
    binding.badgeEl.toggleClass("is-zero", !paused && count === 0);

    if (paused) {
      applyTooltip(binding.shieldBtn, `Web Viewer AdBlock: Paused${host ? ` on ${host}` : ""}`);
    } else {
      applyTooltip(binding.shieldBtn, `Web Viewer AdBlock: ${count} blocked on this page`);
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
      tasks.push(this.applyProtectionToLeaf(view));
    }
    await Promise.all(tasks);
  }

  async startElementPicker(view) {
    const webview = view?.webview;
    if (!webview) return;
    const host = extractHostname(this.getWebviewUrl(view));
    if (!host) {
      showNotice(`${this.getModuleName()}: Navigate to a webpage first to pick an element.`);
      return;
    }

    try {
      await webview.insertCSS(GUEST_PICKER_CSS);
      await webview.executeJavaScript("window.__obsAdblockApi?.startPicker()");
      showNotice(`${this.getModuleName()}: Click any ad element in the Web Viewer (Esc to cancel).`, 4000);
    } catch (err) {
      showNotice(`${this.getModuleName()}: Could not start picker: ${err.message}`);
      return;
    }

    // Poll briefly until user picks or cancels
    const poll = async () => {
      for (let i = 0; i < 240; i++) {
        await new Promise((r) => setTimeout(r, 250));
        if (!webview.isConnected) return;
        try {
          const res = await webview.executeJavaScript("window.__obsAdblockApi?.pollPicker()");
          if (!res) return;
          if (res.status === "picked" && res.selector) {
            const rule = `${host}##${res.selector}`;
            const existing = (this.moduleSettings.customRules || "").trim();
            this.moduleSettings.customRules = existing ? `${existing}\n${rule}` : rule;
            this.saveModuleSettings();
            await this.recompileAndRefresh(false);
            showNotice(`${this.getModuleName()}: Added rule "${rule}"`);
            return;
          }
          if (res.status === "cancelled" || res.status === "idle") {
            return;
          }
        } catch (_) {
          return;
        }
      }
    };
    void poll();
  }

  async ensureDataDir() {
    const adapter = this.ctx.app?.vault?.adapter;
    if (!adapter) return false;
    try {
      const parentDir = ".obsidian/plugins/sync-engine/module-data";
      if (!(await adapter.exists(parentDir))) {
        await adapter.mkdir(parentDir);
      }
      if (!(await adapter.exists(DATA_DIR))) {
        await adapter.mkdir(DATA_DIR);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  getCachePath(listId) {
    return `${DATA_DIR}/${listId.replace(/[^a-zA-Z0-9_-]/g, "_")}.txt`;
  }

  async loadCachedAndMaybeUpdate() {
    await this.recompileFromCache();
    const intervalHours = this.moduleSettings.updateIntervalHours ?? 24;
    if (intervalHours > 0) {
      const ageMs = Date.now() - (this.moduleSettings.lastUpdatedAt || 0);
      if (ageMs >= intervalHours * 3600 * 1000) {
        await this.updateFilterLists(false);
      }
    }
  }

  async recompileFromCache() {
    const adapter = this.ctx.app?.vault?.adapter;
    const engine = new AdBlockFilterEngine();
    engine.addLinesSync(BASELINE_BUILTIN_RULES);

    if (adapter) {
      for (const list of BUILTIN_FILTER_LISTS) {
        const enabled = this.moduleSettings.enabledLists?.[list.id] ?? list.defaultEnabled;
        if (!enabled) continue;
        const path = this.getCachePath(list.id);
        try {
          if (await adapter.exists(path)) {
            const text = await adapter.read(path);
            await engine.addLinesAsync(text.split(/\r?\n/));
          }
        } catch (_) {}
      }

      const customUrls = this.moduleSettings.customListUrls || [];
      for (let i = 0; i < customUrls.length; i++) {
        const path = this.getCachePath(`custom-${i}`);
        try {
          if (await adapter.exists(path)) {
            const text = await adapter.read(path);
            await engine.addLinesAsync(text.split(/\r?\n/));
          }
        } catch (_) {}
      }
    }

    if (this.moduleSettings.customRules) {
      engine.addLinesSync(this.moduleSettings.customRules.split(/\r?\n/));
    }

    this.engine = engine;
    this.compactBundle = engine.exportCompactGuestBundle();
    await this.refreshAllWebViews();
  }

  async recompileAndRefresh(fetchMissing = false) {
    if (fetchMissing) {
      await this.updateFilterLists(false);
    } else {
      await this.recompileFromCache();
    }
  }

  async updateFilterLists(notifyUser = true) {
    if (this.isUpdatingLists || typeof requestUrl !== "function") return;
    this.isUpdatingLists = true;
    const adapter = this.ctx.app?.vault?.adapter;
    await this.ensureDataDir();

    if (notifyUser) {
      showNotice(`${this.getModuleName()}: Updating filter lists...`);
    }

    let fetchedCount = 0;
    this.moduleSettings.listMeta = this.moduleSettings.listMeta || {};

    try {
      for (const list of BUILTIN_FILTER_LISTS) {
        const enabled = this.moduleSettings.enabledLists?.[list.id] ?? list.defaultEnabled;
        if (!enabled) continue;
        try {
          const res = await requestUrl({ url: list.url, method: "GET", throw: false });
          if (res.status >= 200 && res.status < 300 && res.text) {
            if (adapter) {
              await adapter.write(this.getCachePath(list.id), res.text);
            }
            const lines = res.text.split(/\r?\n/).length;
            this.moduleSettings.listMeta[list.id] = { count: lines, updatedAt: Date.now() };
            fetchedCount++;
          }
        } catch (err) {
          console.warn(`[webviewer-adblock] Failed to fetch ${list.id}:`, err);
        }
      }

      const customUrls = this.moduleSettings.customListUrls || [];
      for (let i = 0; i < customUrls.length; i++) {
        try {
          const res = await requestUrl({ url: customUrls[i], method: "GET", throw: false });
          if (res.status >= 200 && res.status < 300 && res.text && adapter) {
            await adapter.write(this.getCachePath(`custom-${i}`), res.text);
            fetchedCount++;
          }
        } catch (err) {
          console.warn(`[webviewer-adblock] Failed to fetch custom list ${customUrls[i]}:`, err);
        }
      }

      this.moduleSettings.lastUpdatedAt = Date.now();
      this.saveModuleSettings();
      await this.recompileFromCache();

      if (notifyUser) {
        showNotice(
          `${this.getModuleName()}: Updated ${fetchedCount} filter list(s) (${this.getRuleSummaryText()}).`
        );
      }
    } finally {
      this.isUpdatingLists = false;
    }
  }

  syncNativeObsidianAdblockLists() {
    const ipc = getElectronIpc();
    if (!ipc) {
      showNotice(`${this.getModuleName()}: Electron IPC is unavailable in this environment.`);
      return;
    }
    const urls = [];
    for (const list of BUILTIN_FILTER_LISTS) {
      if (list.id === "acceptable-ads") continue;
      const enabled = this.moduleSettings.enabledLists?.[list.id] ?? list.defaultEnabled;
      if (enabled) urls.push(list.url);
    }
    for (const u of this.moduleSettings.customListUrls || []) {
      if (u && !urls.includes(u)) urls.push(u);
    }
    try {
      ipc.sendSync("adblock-lists", urls);
      showNotice(
        `${this.getModuleName()}: Synced ${urls.length} filter list URL(s) to Obsidian's native Web Viewer blocker.`
      );
    } catch (err) {
      showNotice(`${this.getModuleName()}: Native sync failed: ${err.message}`);
    }
  }
}

export { WebViewerAdBlockModule as default, AdBlockFilterEngine, BUILTIN_FILTER_LISTS, extractHostname };
