/*!
name: Tasks Bases
icon: list-checks
description: Native Obsidian Bases view for inline checklist tasks with per-note progress, Bases Properties, Grouping, Sorting, Filter integration, Markdown rendering, inline editing, recurring tasks, and bulk actions with zero limits.
version: 1.0.50
readme: https://github.com/amarjt/sync-engine-modules
*/

function resolveObsidianApi(app) {
  if (typeof window !== "undefined") {
    if (typeof window.__obsidian_require__ === "function") {
      try {
        const obs = window.__obsidian_require__("obsidian");
        if (obs?.Plugin) return obs;
      } catch (_) {}
    }
    if (typeof window.require === "function") {
      try {
        const obs = window.require("obsidian");
        if (obs?.Plugin) {
          window.__obsidian_require__ = window.require;
          return obs;
        }
      } catch (_) {}
    }
    if (typeof window.syncEngineRequire === "function") {
      try {
        const obs = window.syncEngineRequire("obsidian");
        if (obs?.Plugin) return obs;
      } catch (_) {}
    }
    if (window.syncEngineApiBridge?.Plugin) return window.syncEngineApiBridge;
    if (window.syncEngineApiBridge?.default?.Plugin) return window.syncEngineApiBridge.default;
    if (window.obsidian?.Plugin) return window.obsidian;
  }
  if (typeof require === "function") {
    try {
      const obs = require("obsidian");
      if (obs?.Plugin) {
        if (typeof window !== "undefined") window.__obsidian_require__ = require;
        return obs;
      }
    } catch (_) {}
  }
  return {};
}

const MODULE_ID = "tasks-bases";
const VIEW_TYPE_ROWS = "tasks-bases";
const CSS_STYLE_ID = "sync-engine-tasks-bases-css";

const DEFAULT_COLUMN_ORDER = ["task", "due", "scheduled", "priority", "tags", "recurrence", "note", "heading"];
const TASK_COLUMN_DEFS = {
  task: { label: "Task", headerLabel: "Task", icon: "check-square", sortKey: "text", headerCls: "btr-native-col-task", toggleKey: null, defaultVisible: true },
  due: { label: "Due date", headerLabel: "Due", icon: "calendar", sortKey: "due", headerCls: "btr-native-col-date", toggleKey: "showDue", defaultVisible: true },
  scheduled: { label: "Scheduled date", headerLabel: "Scheduled", icon: "calendar-clock", sortKey: "scheduled", headerCls: "btr-native-col-date", toggleKey: "showScheduled", defaultVisible: true },
  priority: { label: "Priority", headerLabel: "Priority", icon: "flag", sortKey: "priority", headerCls: "", toggleKey: "showPriority", defaultVisible: true },
  tags: { label: "Tags", headerLabel: "Tags", icon: "tag", sortKey: null, headerCls: "", toggleKey: "showTags", defaultVisible: true },
  recurrence: { label: "Recurrence", headerLabel: "Repeats", icon: "repeat", sortKey: null, headerCls: "", toggleKey: "showRecurrence", defaultVisible: false },
  note: { label: "Source note", headerLabel: "Note", icon: "file-text", sortKey: "note", headerCls: "btr-native-col-note", toggleKey: "showNote", defaultVisible: true },
  heading: { label: "Heading", headerLabel: "Heading", icon: "heading", sortKey: "heading", headerCls: "btr-native-col-heading", toggleKey: "showHeading", defaultVisible: false }
};

function parseColumnOrder(raw) {
  const parts = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(",")
      : [];
  const out = [];
  const seen = new Set();
  for (const item of parts) {
    const k = String(item || "").trim();
    if (k && k in TASK_COLUMN_DEFS && !seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  }
  for (const k of DEFAULT_COLUMN_ORDER) {
    if (!seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

const DEFAULT_SETTINGS = {
  dateStyle: "emoji",
  doneDate: "auto",
  autoRecur: true,
  defaultShowQuickBar: true,
  renderMarkdown: true
};

function normalizeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    dateStyle: src.dateStyle === "dataview" ? "dataview" : "emoji",
    doneDate: src.doneDate === "always" || src.doneDate === "never" ? src.doneDate : "auto",
    autoRecur: typeof src.autoRecur === "boolean" ? src.autoRecur : DEFAULT_SETTINGS.autoRecur,
    defaultShowQuickBar: typeof src.defaultShowQuickBar === "boolean" ? src.defaultShowQuickBar : DEFAULT_SETTINGS.defaultShowQuickBar,
    renderMarkdown: typeof src.renderMarkdown === "boolean" ? src.renderMarkdown : DEFAULT_SETTINGS.renderMarkdown
  };
}

const MODULE_CSS = `
/* Tasks Bases (Sync Engine Module) — Native Obsidian Bases Styling */
.btr-native-view {
  --btr-select-col-w: 30px;
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: auto;
  font-size: var(--font-ui-small);
}

.btr-native-table thead tr.btr-native-quickbar-tr th {
  position: static;
  font-size: var(--font-ui-small);
  font-weight: var(--font-normal);
  color: var(--text-normal);
  background: var(--background-primary);
  border-bottom: var(--border-width) solid var(--background-modifier-border);
}

.btr-native-table thead tr.btr-native-quickbar-tr th.btr-native-quickbar-togcell {
  padding: 3px 0;
  text-align: center;
  vertical-align: middle;
  background: color-mix(in srgb, var(--background-secondary) 45%, transparent);
}

.btr-native-table thead tr.btr-native-quickbar-tr th.btr-native-quickbar-cell {
  padding: 3px var(--size-4-3) 3px var(--size-4-2);
  vertical-align: middle;
}

.btr-native-quickbar {
  --input-height: 26px;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0 var(--size-4-2);
  min-height: 26px;
  width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}

.btr-native-quickbar::-webkit-scrollbar {
  display: none;
}

.btr-native-pills {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  column-gap: var(--size-2-2);
  padding: 0;
  flex-shrink: 0;
}

.btr-native-quickbar .btr-native-pill {
  margin: 0;
  padding-block: 2px;
  min-height: 22px;
  line-height: 1.2;
}

.btr-native-quickbar .btr-native-pill.is-active,
.btr-native-quickbar .btr-native-pill.is-active:hover {
  color: var(--interactive-accent);
  background-color: var(--background-modifier-active-hover, color-mix(in srgb, var(--interactive-accent) 14%, transparent));
  box-shadow: inset 0 0 0 var(--border-width) color-mix(in srgb, var(--interactive-accent) 32%, transparent);
  font-weight: var(--font-medium);
}

.btr-native-quickbar .btr-native-pill.is-active .text-button-icon,
.btr-native-quickbar .btr-native-pill.is-active:hover .text-button-icon {
  color: var(--interactive-accent);
}

.btr-native-quickbar .btr-native-pill.is-active .btr-native-pill-count {
  opacity: 0.85;
}

.btr-native-pill-count {
  padding: 0;
  padding-inline-end: var(--size-2-1);
  font-size: var(--font-ui-smaller);
  font-variant-numeric: tabular-nums;
  color: inherit;
  opacity: 0.61;
}

.btr-native-quickbar-right {
  display: inline-flex;
  align-items: center;
  gap: var(--size-4-2);
  margin: 0;
  margin-inline-start: auto;
  flex-shrink: 0;
}

.btr-native-collapse-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}

.btr-native-collapse-slot:empty {
  display: none;
}

.btr-native-collapse-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  min-height: 22px;
  margin: 0 auto;
  padding: 0;
  line-height: 0;
}

.btr-native-view .search-input-container.btr-native-search-wrap {
  --input-height: 26px;
  flex: 1 1 140px;
  min-width: 110px;
  width: 100%;
  height: 26px;
  min-height: 26px;
  margin: 0;
}

.btr-native-view .search-input-container.btr-native-search-wrap input.btr-native-search,
.btr-native-view .search-input-container.btr-native-search-wrap input.btr-native-search:hover,
.btr-native-view .search-input-container.btr-native-search-wrap input.btr-native-search:active,
.btr-native-view .search-input-container.btr-native-search-wrap input.btr-native-search:focus,
.btr-native-view .search-input-container.btr-native-search-wrap input.btr-native-search:focus-visible {
  width: 100%;
  height: 26px;
  min-height: 26px;
  padding-block: 0;
  font-size: var(--font-ui-smaller);
  background-color: var(--background-modifier-form-field);
  border-color: var(--background-modifier-border);
  box-shadow: none;
  outline: none;
  transition: none;
}

.btr-native-meta-count {
  color: var(--text-faint);
  font-size: var(--font-ui-smaller);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.btr-native-scroll.btr-native-has-selection {
  padding-bottom: 64px;
}

.btr-native-bulkbar-host {
  position: relative;
  height: 0;
  width: 100%;
  overflow: visible;
  z-index: 30;
  pointer-events: none;
}

.btr-native-bulkbar-host.is-custom-pos {
  position: sticky;
  top: 0;
  left: 0;
}

.btr-native-bulkbar {
  position: absolute;
  top: 0;
  inset-inline-start: 0;
  pointer-events: auto;
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0 4px;
  max-width: calc(100% - 16px);
  min-height: 36px;
  padding: 5px 10px;
  border-radius: var(--radius-l, 10px);
  border: 1px solid color-mix(in srgb, var(--interactive-accent) 45%, var(--background-modifier-border-hover, var(--background-modifier-border)));
  background: var(--background-secondary);
  box-shadow:
    0 10px 26px rgba(0, 0, 0, 0.42),
    0 3px 8px rgba(0, 0, 0, 0.24),
    0 0 0 2px var(--background-primary);
  font-size: var(--font-ui-small);
  line-height: normal;
  overflow-x: auto;
  scrollbar-width: none;
}

.btr-native-bulkbar::-webkit-scrollbar {
  display: none;
}

.btr-native-bulkbar-grip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
  --icon-size: 13px;
  padding: 4px 2px;
  flex-shrink: 0;
  cursor: grab;
  user-select: none;
}

.btr-native-bulkbar-grip:hover {
  color: var(--text-muted);
}

.btr-native-bulkbar.is-dragging,
.btr-native-bulkbar.is-dragging .btr-native-bulkbar-grip {
  cursor: grabbing;
}

.btr-native-bulkbar.is-dragging {
  box-shadow:
    0 14px 32px rgba(0, 0, 0, 0.5),
    0 0 0 2px var(--interactive-accent);
}

.btr-native-bulkbar-label {
  font-size: var(--font-ui-smaller);
  font-weight: var(--font-semibold);
  font-variant-numeric: tabular-nums;
  color: var(--interactive-accent);
  white-space: nowrap;
  padding-inline: var(--size-2-1);
}

.btr-native-bulkbar-sep {
  width: var(--border-width);
  height: 14px;
  margin-inline: 2px;
  background: var(--background-modifier-border);
  flex-shrink: 0;
}

.btr-native-bulkbar .btr-native-bulk-btn {
  margin: 0;
  padding: 2px 6px;
  min-height: 22px;
  gap: 4px;
  font-size: var(--font-ui-smaller);
  line-height: 1.2;
}

.btr-native-bulkbar .btr-native-bulk-btn .text-button-label {
  padding-inline-end: 0;
}

.btr-native-bulkbar .btr-native-bulk-clear {
  width: 22px;
  height: 22px;
  padding: 0;
  flex-shrink: 0;
  --icon-size: 14px;
}

.btr-native-scroll {
  width: 100%;
  overflow-x: auto;
}

.btr-native-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: auto;
}

.btr-native-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  text-align: start;
  vertical-align: middle;
  line-height: 1.4;
  font-size: var(--font-ui-smaller);
  font-weight: var(--font-medium);
  color: var(--text-muted);
  background: var(--bases-table-header-background, var(--background-primary));
  border-bottom: var(--border-width) solid var(--background-modifier-border);
  padding: 6px 10px;
  white-space: nowrap;
  user-select: none;
}

.btr-native-table th.is-sortable {
  cursor: pointer;
}

.btr-native-table th.is-sortable:hover,
.btr-native-table th[data-col-key]:hover {
  color: var(--text-normal);
  background: var(--background-modifier-hover);
}

.btr-native-table thead tr.btr-native-is-reordering,
.btr-native-table thead tr.btr-native-is-reordering th {
  cursor: grabbing;
}

.btr-native-table th.btr-native-th-dragging {
  opacity: 0.55;
  background: var(--background-modifier-active-hover, var(--background-modifier-hover));
}

.btr-native-table th.btr-native-th-drop-left {
  box-shadow: inset 3px 0 0 var(--interactive-accent);
  background: color-mix(in srgb, var(--interactive-accent) 12%, transparent);
}

.btr-native-table th.btr-native-th-drop-right {
  box-shadow: inset -3px 0 0 var(--interactive-accent);
  background: color-mix(in srgb, var(--interactive-accent) 12%, transparent);
}

.menu.btr-native-props-menu {
  width: 268px;
  min-width: 240px;
  max-width: 300px;
  max-height: min(480px, 78vh);
}

.btr-native-props-menu .menu-scroll {
  padding: 0;
  overflow-y: auto;
  max-height: min(480px, 78vh);
}

.btr-native-props-menu .bases-toolbar-menu-container {
  max-width: none;
  width: 100%;
}

.btr-native-props-menu .search-input-container {
  margin: var(--size-4-1) var(--size-4-1) 0;
  width: auto;
}

.btr-native-props-menu .btr-native-prop-row {
  cursor: pointer;
}

.btr-native-props-menu .btr-native-prop-checkbox {
  margin: 0;
  flex-shrink: 0;
  cursor: pointer;
}

.btr-native-props-menu .btr-native-prop-checkbox:disabled {
  cursor: default;
}

.btr-native-props-menu .btr-native-prop-grip {
  --icon-size: var(--icon-xs, 14px);
  flex-shrink: 0;
}

.btr-native-props-menu .suggestion-item.btr-native-prop-dragging {
  background: var(--background-modifier-active-hover, var(--background-modifier-hover));
  box-shadow: 0 0 0 1px var(--interactive-accent);
  opacity: 0.94;
}

.btr-native-props-menu .suggestion-group.is-dragging-list,
.btr-native-props-menu .suggestion-group.is-dragging-list .btr-native-prop-row,
.btr-native-props-menu .suggestion-group.is-dragging-list .grip-handle {
  cursor: grabbing;
}

.btr-native-props-menu .suggestion-item.is-disabled {
  opacity: 0.5;
  cursor: default;
}

.btr-native-th-inner {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  gap: 4px;
}

.btr-native-sort-icon {
  display: inline-flex;
  color: var(--interactive-accent);
  --icon-size: 13px;
}

.btr-native-table tbody tr.btr-native-row {
  border-bottom: var(--border-width) solid var(--background-modifier-border);
  transition: background-color 60ms ease;
}

.btr-native-table tbody tr.btr-native-row:hover {
  background: var(--background-modifier-hover);
}

.btr-native-table tbody tr.btr-native-row.is-selected {
  background: color-mix(in srgb, var(--interactive-accent) 10%, transparent);
}

.btr-native-table td {
  padding: 6px 10px;
  vertical-align: middle;
  color: var(--text-normal);
}

.btr-native-table th.btr-native-col-select,
.btr-native-table td.btr-native-col-select {
  box-sizing: border-box;
  width: var(--btr-select-col-w);
  min-width: var(--btr-select-col-w);
  max-width: var(--btr-select-col-w);
  padding-inline: 0;
  text-align: center;
  vertical-align: middle;
  white-space: nowrap;
  border-inline-end: var(--border-width) solid var(--background-modifier-border);
  background: color-mix(in srgb, var(--background-secondary) 45%, transparent);
}

.btr-native-table th.btr-native-col-done,
.btr-native-table td.btr-native-col-done,
.btr-native-col-done {
  width: 34px;
  min-width: 34px;
  padding-inline: 6px;
  text-align: center;
  vertical-align: middle;
  white-space: nowrap;
}

.btr-native-done-hdr {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  margin: 0 auto;
  vertical-align: middle;
  line-height: 0;
  color: var(--text-faint);
  --icon-size: 14px;
}

.btr-native-col-actions {
  width: 28px;
  padding-inline: 6px;
  text-align: center;
  white-space: nowrap;
}

.btr-native-view input.btr-native-select,
.btr-native-view input.btr-native-select-all {
  -webkit-appearance: none;
  appearance: none;
  position: relative;
  display: inline-block;
  vertical-align: middle;
  width: 12px;
  height: 12px;
  min-width: 12px;
  min-height: 12px;
  margin: 0;
  padding: 0;
  border-radius: 3px;
  border: 1.5px dashed var(--text-faint);
  background: transparent;
  cursor: pointer;
  transition: opacity 80ms ease, background-color 80ms ease, border-color 80ms ease;
}

.btr-native-col-select input.btr-native-select {
  opacity: 0;
}

.btr-native-row:hover .btr-native-col-select input.btr-native-select,
.btr-native-row.is-selected .btr-native-col-select input.btr-native-select,
.btr-native-has-selection .btr-native-col-select input.btr-native-select,
.btr-native-view input.btr-native-select-all:checked,
.btr-native-table thead:hover input.btr-native-select-all {
  opacity: 1;
}

.btr-native-view input.btr-native-select-all {
  opacity: 0.55;
}

.btr-native-view input.btr-native-select:hover,
.btr-native-view input.btr-native-select-all:hover {
  border-style: solid;
  border-color: var(--interactive-accent);
}

.btr-native-view input.btr-native-select:checked,
.btr-native-view input.btr-native-select-all:checked {
  border-style: solid;
  border-color: var(--interactive-accent);
  background: var(--interactive-accent);
}

.btr-native-view input.btr-native-select:checked::after,
.btr-native-view input.btr-native-select-all:checked::after {
  content: "";
  position: absolute;
  left: 3px;
  top: 0.5px;
  width: 3.5px;
  height: 6.5px;
  border: solid var(--text-on-accent, #fff);
  border-width: 0 1.6px 1.6px 0;
  transform: rotate(45deg);
}

.btr-native-col-done input.task-list-item-checkbox {
  width: 17px;
  height: 17px;
  margin: 0;
  border-radius: 50%;
  vertical-align: middle;
  cursor: pointer;
}

.btr-native-col-task {
  min-width: 220px;
  max-width: 680px;
}

.btr-native-task-wrap {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.btr-native-task-md {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.4;
  cursor: pointer;
}

.btr-native-task-md:hover {
  color: var(--link-color, var(--text-accent));
  text-decoration: underline;
}

.btr-native-task-md p {
  margin: 0;
  display: inline;
}

.btr-native-task-md code {
  font-size: 0.9em;
  padding: 1px 4px;
  border-radius: var(--radius-s);
  background: var(--code-background);
}

.btr-native-row.is-done .btr-native-task-md,
.btr-native-row.is-cancelled .btr-native-task-md {
  color: var(--text-faint);
  text-decoration: line-through;
}

.btr-native-row.is-done .btr-native-task-md:hover,
.btr-native-row.is-cancelled .btr-native-task-md:hover {
  color: var(--text-muted);
  text-decoration: line-through underline;
}

.btr-native-task-edit-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 180px;
  height: 26px;
  min-height: 26px;
  padding: 0 8px;
  margin: 0;
  font-family: var(--font-interface);
  font-size: var(--font-ui-small);
  color: var(--text-normal);
  background: var(--background-modifier-form-field);
  border: var(--border-width) solid var(--background-modifier-border);
  border-radius: var(--input-radius, var(--radius-s));
}

.btr-native-task-edit-input:focus {
  border-color: var(--background-modifier-border-focus);
  box-shadow: 0 0 0 2px var(--background-modifier-border-focus);
  outline: none;
}

.btr-native-task-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.btr-native-row-action-btn {
  opacity: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  min-height: 20px;
  padding: 0;
  border: 0;
  border-radius: var(--clickable-icon-radius, var(--radius-s));
  background: transparent;
  color: var(--text-faint);
  cursor: pointer;
  flex-shrink: 0;
  --icon-size: 13px;
  box-shadow: none;
}

.btr-native-row:hover .btr-native-row-action-btn,
.btr-native-row-action-btn:focus-visible {
  opacity: 1;
}

.btr-native-row-action-btn:hover {
  background: var(--background-modifier-hover);
  color: var(--text-normal);
}

.btr-native-edit-modal .setting-item-control {
  flex-wrap: wrap;
  gap: 6px;
}

.btr-native-edit-desc {
  width: 100%;
  min-width: 260px;
}

.btr-native-col-date {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  width: 122px;
  min-width: 122px;
  max-width: 122px;
}

.btr-native-editable {
  cursor: pointer;
}

.btr-native-date-pill,
.btr-native-date-empty {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: var(--radius-s);
  font-size: var(--font-ui-smaller);
  transition: background-color 60ms ease, color 60ms ease, box-shadow 60ms ease, opacity 80ms ease;
}

.btr-native-date-pill.is-overdue {
  color: var(--text-error);
  background: color-mix(in srgb, var(--text-error) 12%, transparent);
  font-weight: var(--font-medium);
}

.btr-native-date-pill.is-today {
  color: var(--text-accent);
  background: color-mix(in srgb, var(--interactive-accent) 14%, transparent);
  font-weight: var(--font-semibold);
}

.btr-native-date-pill.is-week {
  color: var(--text-normal);
}

.btr-native-date-empty {
  color: var(--text-faint);
  opacity: 0;
}

.btr-native-row:hover .btr-native-date-empty {
  opacity: 0.7;
}

.btr-native-editable:hover .btr-native-date-empty {
  opacity: 1;
  color: var(--text-normal);
  background: var(--background-modifier-hover);
}

.btr-native-editable:hover .btr-native-date-pill:not(.is-overdue):not(.is-today) {
  color: var(--text-normal);
  background: var(--background-modifier-hover);
}

.btr-native-editable:hover .btr-native-date-pill.is-overdue,
.btr-native-editable:hover .btr-native-date-pill.is-today,
.btr-native-editable:hover .btr-native-prio-pill {
  box-shadow: inset 0 0 0 var(--border-width) color-mix(in srgb, currentColor 28%, transparent);
}

.btr-native-date-editor {
  display: block;
  width: 100%;
}

.btr-native-view input.btr-native-date-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  height: 24px;
  min-height: 24px;
  max-height: 24px;
  padding: 0 4px;
  margin: 0;
  font-family: var(--font-interface);
  font-size: var(--font-ui-smaller);
  font-variant-numeric: tabular-nums;
  line-height: 22px;
  color: var(--text-normal);
  background: var(--background-modifier-form-field);
  border: var(--border-width) solid var(--background-modifier-border);
  border-radius: var(--input-radius, var(--radius-s));
  box-shadow: none;
}

.btr-native-view input.btr-native-date-input:focus {
  border-color: var(--background-modifier-border-focus);
  box-shadow: 0 0 0 2px var(--background-modifier-border-focus);
  outline: none;
}

.btr-native-prio-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  line-height: 1.25;
  border-radius: var(--radius-s);
  font-size: var(--font-ui-smaller);
  font-weight: var(--font-medium);
  white-space: nowrap;
  transition: box-shadow 60ms ease;
}

.btr-native-prio-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 0;
  --icon-size: 13px;
}

.btr-native-prio-label {
  display: inline-flex;
  align-items: center;
  line-height: 1.2;
}

.btr-native-prio-5 {
  color: var(--color-red, var(--text-error));
  background: color-mix(in srgb, var(--color-red, #e93147) 14%, transparent);
}
.btr-native-prio-4 {
  color: var(--color-orange, #ec7500);
  background: color-mix(in srgb, var(--color-orange, #ec7500) 14%, transparent);
}
.btr-native-prio-3 {
  color: var(--color-yellow, #e0ac00);
  background: color-mix(in srgb, var(--color-yellow, #e0ac00) 14%, transparent);
}
.btr-native-prio-1 {
  color: var(--color-blue, #086ddd);
  background: color-mix(in srgb, var(--color-blue, #086ddd) 12%, transparent);
}
.btr-native-prio-0 {
  color: var(--text-muted);
  background: var(--background-modifier-hover);
}

.btr-native-col-tags {
  max-width: 240px;
}

.btr-native-tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.btr-native-tags-list .tag {
  margin: 0;
  cursor: pointer;
}

.btr-native-col-note,
.btr-native-col-heading,
.btr-native-col-recurrence,
.btr-native-col-prop {
  white-space: nowrap;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.btr-native-view a.btr-native-note-link,
.btr-native-view a.btr-native-group-link {
  color: var(--text-normal);
  text-decoration: none;
  cursor: pointer;
}

.btr-native-view a.btr-native-note-link:hover,
.btr-native-view a.btr-native-group-link:hover {
  color: var(--link-color, var(--text-accent));
  text-decoration: underline;
}

.btr-native-col-prop .bases-rendered-value,
.btr-native-col-prop .multi-select-container {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.btr-native-group-row {
  cursor: pointer;
}

.btr-native-group-row td {
  padding: 8px 10px 5px;
  font-weight: var(--font-semibold);
  font-size: var(--font-ui-small);
  color: var(--text-normal);
  background: var(--background-secondary);
  border-bottom: var(--border-width) solid var(--background-modifier-border);
}

.btr-native-group-row td.btr-native-col-select.btr-native-group-chev-cell {
  padding: 8px 0 5px;
  text-align: center;
  background: var(--background-secondary);
}

.btr-native-group-chevron {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  margin: 0;
  color: var(--text-muted);
  --icon-size: 13px;
}

.btr-native-group-badge {
  margin-inline-start: 6px;
  font-size: var(--font-ui-smaller);
  font-weight: var(--font-normal);
  color: var(--text-muted);
}

.btr-native-group-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 8px 14px;
  width: 100%;
}

.btr-native-group-main {
  display: inline-flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
}

.btr-native-group-stats {
  display: inline-grid;
  grid-template-columns: 118px 80px 68px;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  margin-inline-start: auto;
  font-size: var(--font-ui-smaller);
  font-weight: var(--font-normal);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.btr-native-group-stats.has-overdue {
  grid-template-columns: 118px 80px 68px 78px;
}

.btr-native-group-stats.has-next {
  grid-template-columns: 118px 80px 68px 124px;
}

.btr-native-group-stats.has-overdue.has-next {
  grid-template-columns: 118px 80px 68px 78px 124px;
}

.btr-native-group-progress {
  display: inline-grid;
  grid-template-columns: 72px 38px;
  align-items: center;
  gap: 6px;
}

.btr-native-group-bar {
  width: 72px;
  height: 6px;
  border-radius: 999px;
  accent-color: var(--interactive-accent);
}

.btr-native-group-pct {
  font-weight: var(--font-medium);
  color: var(--text-normal);
  text-align: end;
}

.btr-native-group-stat {
  white-space: nowrap;
  text-align: end;
}

.btr-native-group-stat.is-overdue {
  color: var(--text-error);
  font-weight: var(--font-medium);
}

.btr-native-group-stat.is-complete {
  color: var(--color-green, var(--text-success));
  font-weight: var(--font-medium);
}

.btr-native-group-next {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
  white-space: nowrap;
}

.btr-native-group-next-lbl {
  color: var(--text-faint);
}

.btr-native-base-group-row {
  cursor: pointer;
}

.btr-native-base-group-row td {
  padding: 9px 10px 5px;
  font-weight: var(--font-semibold);
  color: var(--text-accent);
  background: color-mix(in srgb, var(--background-secondary) 80%, var(--interactive-accent) 6%);
  border-bottom: var(--border-width) solid var(--background-modifier-border);
}

.btr-native-base-group-row td.btr-native-col-select.btr-native-group-chev-cell {
  padding: 9px 0 5px;
  text-align: center;
  background: color-mix(in srgb, var(--background-secondary) 80%, var(--interactive-accent) 6%);
}

.btr-native-task-md mark {
  background: var(--text-highlight-bg);
  color: inherit;
  padding: 0 2px;
  border-radius: 2px;
}

.btr-native-empty {
  padding: var(--size-4-6) var(--size-4-4);
  text-align: center;
  color: var(--text-muted);
}
`;

const DATE_FIELDS = ["due", "scheduled", "start", "done", "created", "cancelled"];
const PRIORITY_EMOJI_MAP = {
  "\u{1F53A}": 5,
  "\u23EB": 4,
  "\u{1F53C}": 3,
  "\u{1F53D}": 1,
  "\u23EC": 0
};
const PRIORITY_TO_EMOJI = {
  5: "\u{1F53A}",
  4: "\u23EB",
  3: "\u{1F53C}",
  1: "\u{1F53D}",
  0: "\u23EC"
};
const PRIORITY_DV_MAP = {
  highest: 5,
  high: 4,
  medium: 3,
  normal: 2,
  none: 2,
  low: 1,
  lowest: 0
};
const PRIORITY_LABELS = {
  5: "Highest",
  4: "High",
  3: "Medium",
  2: "",
  1: "Low",
  0: "Lowest"
};
const PRIORITY_ICONS = {
  5: "chevrons-up",
  4: "chevron-up",
  3: "equal",
  1: "chevron-down",
  0: "chevrons-down"
};

const TASK_LINE_RE = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([^\]\r\n])\]([^\n]*)$/;
const BLOCK_ID_RE = /([ \t]+\^[A-Za-z0-9-]+)[ \t]*$/;
const DATE_TOKEN = String.raw`(\[\[\d{4}-\d{2}-\d{2}\]\]|\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?(?![\p{L}\p{N}_-])`;
const EMOJI_DATE_PREFIXES = {
  due: "(?:\u{1F4C5}|\u{1F4C6}|\u{1F5D3})",
  scheduled: "(?:\u23F3|\u231B)",
  start: "\u{1F6EB}",
  done: "\u2705",
  created: "\u2795",
  cancelled: "\u274C"
};
const EMOJI_DATE_CANONICAL = {
  due: "\u{1F4C5}",
  scheduled: "\u23F3",
  start: "\u{1F6EB}",
  done: "\u2705",
  created: "\u2795",
  cancelled: "\u274C"
};
const DV_DATE_NAMES = {
  due: ["due"],
  scheduled: ["scheduled"],
  start: ["start"],
  done: ["completion", "done"],
  created: ["created"],
  cancelled: ["cancelled"]
};
const EMOJI_DATE_RES = Object.fromEntries(
  DATE_FIELDS.map((f) => [f, new RegExp(`(^|[ \\t])${EMOJI_DATE_PREFIXES[f]}\\uFE0F?[ \\t]*${DATE_TOKEN}`, "u")])
);
const DV_DATE_RES = Object.fromEntries(
  DATE_FIELDS.map((f) => [
    f,
    new RegExp(`(^|[ \\t])([[(])[ \\t]*(?:${DV_DATE_NAMES[f].join("|")})[ \\t]*::[ \\t]*${DATE_TOKEN}[ \\t]*[\\])]`, "iu")
  ])
);
const ANY_EMOJI_DATE_RE = /(?:\u{1F4C5}|\u{1F4C6}|\u{1F5D3}|\u23F3|\u231B|\u{1F6EB}|\u2705|\u2795|\u274C)\uFE0F?[ \t]*\d{4}-\d{2}-\d{2}/u;
const ANY_DV_RE = /[[(][ \t]*[\p{L}\p{N}_-]+[ \t]*::/u;
const DV_FIELD_RE = /(^|[ \t])[[(][ \t]*([\p{L}\p{N}_ -]+?)[ \t]*::[ \t]*([^\])\r\n]*)[\])]/gu;
const PRIORITY_EMOJI_RE = /(^|[ \t])(\u{1F53A}|\u23EB|\u{1F53C}|\u{1F53D}|\u23EC)\uFE0F?(?=[ \t]|$)/u;
const ALL_TASK_EMOJIS = "\u{1F4C5}\u{1F4C6}\u{1F5D3}\u23F3\u231B\u{1F6EB}\u2705\u2795\u274C\u{1F53A}\u23EB\u{1F53C}\u{1F53D}\u23EC\u{1F194}\u26D4\u{1F3C1}\u{1F501}";
const RECURRENCE_RE = new RegExp(`(^|[ \\t])\u{1F501}\\uFE0F?[ \\t]*([^${ALL_TASK_EMOJIS}[(^]*?)(?=[ \\t]+[${ALL_TASK_EMOJIS}[(^#]|[ \\t]*$)`, "u");
const TASKS_EXTRA_EMOJI_RE = new RegExp(`(^|[ \\t])(?:\u{1F194}|\u26D4|\u{1F3C1})\\uFE0F?[ \\t]*[^ \\t${ALL_TASK_EMOJIS}]+`, "gu");
const TAG_CHAR_RE = String.raw`[^\u2000-\u206F\u2E00-\u2E7F'!"#$%&()*+,.:;<=>?@^\u0060{|}~\[\]\\\s]+`;
const TAG_RE = new RegExp(`(^|[\\s*~=_])#(${TAG_CHAR_RE})`, "gu");
const LINK_OR_EMBED_RE = /!?\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)/gu;

function findCodeSpans(text) {
  const spans = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf("`", i);
    if (start < 0) break;
    let end = start;
    while (text[end] === "`") end++;
    const tickLen = end - start;
    let close = end;
    let matched = false;
    while ((close = text.indexOf("`", close)) >= 0) {
      let cEnd = close;
      while (text[cEnd] === "`") cEnd++;
      if (cEnd - close === tickLen) {
        spans.push([start, cEnd]);
        i = cEnd;
        matched = true;
        break;
      }
      close = cEnd;
    }
    if (!matched) i = end;
  }
  return spans;
}

function maskCodeSpans(text) {
  let out = "";
  let pos = 0;
  for (const [start, end] of findCodeSpans(text)) {
    out += text.slice(pos, start) + " ".repeat(end - start);
    pos = end;
  }
  return out + text.slice(pos);
}

function maskLinksAndCode(text) {
  return maskCodeSpans(text).replace(LINK_OR_EMBED_RE, (m) => " ".repeat(m.length));
}

function extractTagMatches(text) {
  return [...maskLinksAndCode(text).matchAll(TAG_RE)];
}

function isValidIsoDate(val) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function todayIso(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDaysIso(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function addMonthsIso(iso, months) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
}

function diffDaysIso(fromIso, toIso) {
  const toUtc = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(toIso) - toUtc(fromIso)) / 86400000);
}

function parseTaskLineParts(line) {
  const m = TASK_LINE_RE.exec(line);
  return m ? { head: m[1], status: m[2], tail: m[3] } : null;
}

function joinTaskLineParts(parts) {
  return `${parts.head}${parts.status}]${parts.tail}`;
}

function isDoneStatus(status) {
  return status === "x" || status === "X" || status === "-";
}

function findDateField(tail, field) {
  const masked = maskCodeSpans(tail);
  for (const [style, re, valIdx] of [
    ["emoji", EMOJI_DATE_RES[field], 2],
    ["dataview", DV_DATE_RES[field], 3]
  ]) {
    const gRe = new RegExp(re.source, `${re.flags}g`);
    for (const hit of masked.matchAll(gRe)) {
      const value = hit[valIdx].replace(/^\[\[|\]\]$/g, "");
      if (style === "dataview" && (hit[2] === "[") !== hit[0].endsWith("]")) continue;
      if (isValidIsoDate(value)) {
        return { hit, value, style };
      }
    }
  }
  return null;
}

function detectDateStyle(tail, defaultStyle) {
  const masked = maskCodeSpans(tail);
  if (DATE_FIELDS.some((f) => findDateField(masked, f)?.style === "emoji") || ANY_EMOJI_DATE_RE.test(masked)) {
    return "emoji";
  }
  if (ANY_DV_RE.test(masked)) return "dataview";
  return defaultStyle || "emoji";
}

function appendTokenBeforeBlockId(tail, token) {
  const hasCr = tail.endsWith("\r");
  const body = hasCr ? tail.slice(0, -1) : tail;
  const blockMatch = BLOCK_ID_RE.exec(body);
  const mainPart = blockMatch ? body.slice(0, blockMatch.index) : body;
  const blockPart = blockMatch ? body.slice(blockMatch.index) : "";
  const trimmedMain = mainPart.replace(/[ \t]+$/, "");
  return `${trimmedMain} ${token}${mainPart.slice(trimmedMain.length)}${blockPart}${hasCr ? "\r" : ""}`;
}

function setDateField(tail, field, newValue, defaultStyle = "emoji") {
  if (newValue !== null && !isValidIsoDate(newValue)) {
    throw new Error(`Invalid YYYY-MM-DD date: ${newValue}`);
  }
  const existing = findDateField(tail, field);
  if (existing) {
    const { hit } = existing;
    const contentStart = hit.index + hit[1].length;
    const matchEnd = hit.index + hit[0].length;
    if (newValue === null) {
      return tail.slice(0, hit.index) + tail.slice(matchEnd);
    }
    const snippet = tail.slice(contentStart, matchEnd);
    const valPos = snippet.indexOf(existing.value);
    return (
      tail.slice(0, contentStart) +
      snippet.slice(0, valPos) +
      newValue +
      snippet.slice(valPos + existing.value.length) +
      tail.slice(matchEnd)
    );
  }
  if (newValue === null) return tail;

  const style = detectDateStyle(tail, defaultStyle);
  const token = style === "emoji" ? `${EMOJI_DATE_CANONICAL[field]} ${newValue}` : `[${DV_DATE_NAMES[field][0]}:: ${newValue}]`;
  return appendTokenBeforeBlockId(tail, token);
}

function parsePriority(maskedTail) {
  const em = PRIORITY_EMOJI_RE.exec(maskedTail);
  if (em) return PRIORITY_EMOJI_MAP[em[2]] ?? 2;
  for (const m of maskedTail.matchAll(DV_FIELD_RE)) {
    if (m[2].trim().toLowerCase() === "priority") {
      return PRIORITY_DV_MAP[m[3].trim().toLowerCase()] ?? 2;
    }
  }
  return 2;
}

function setPriorityField(tail, newPriority, defaultStyle = "emoji") {
  const masked = maskCodeSpans(tail);
  let next = tail;
  const em = PRIORITY_EMOJI_RE.exec(masked);
  if (em) {
    next = next.slice(0, em.index) + next.slice(em.index + em[0].length);
  } else {
    for (const m of [...masked.matchAll(DV_FIELD_RE)].reverse()) {
      if (m[2].trim().toLowerCase() === "priority") {
        next = next.slice(0, m.index) + next.slice(m.index + m[0].length);
      }
    }
  }
  if (newPriority === 2 || !(newPriority in PRIORITY_TO_EMOJI)) {
    return next.replace(/[ \t]{2,}/g, " ");
  }
  const style = detectDateStyle(next, defaultStyle);
  const dvName = Object.keys(PRIORITY_DV_MAP).find((k) => PRIORITY_DV_MAP[k] === newPriority) || "medium";
  const token = style === "emoji" ? PRIORITY_TO_EMOJI[newPriority] : `[priority:: ${dvName}]`;
  return appendTokenBeforeBlockId(next, token);
}

function setRecurrenceField(tail, newRule, defaultStyle = "emoji") {
  const cleanRule = (newRule || "").replace(/\r?\n/g, " ").trim();
  const masked = maskCodeSpans(tail);
  let next = tail;
  const em = RECURRENCE_RE.exec(masked);
  if (em) {
    next = next.slice(0, em.index) + next.slice(em.index + em[0].length);
  } else {
    for (const m of [...masked.matchAll(DV_FIELD_RE)].reverse()) {
      const k = m[2].trim().toLowerCase();
      if (k === "repeat" || k === "recurrence") {
        next = next.slice(0, m.index) + next.slice(m.index + m[0].length);
      }
    }
  }
  if (!cleanRule) {
    return next.replace(/[ \t]{2,}/g, " ");
  }
  const style = detectDateStyle(next, defaultStyle);
  const token = style === "emoji" ? `\u{1F501} ${cleanRule}` : `[repeat:: ${cleanRule}]`;
  return appendTokenBeforeBlockId(next, token);
}

function extractTags(maskedTail) {
  const tags = [];
  for (const m of extractTagMatches(maskedTail)) {
    const clean = m[2].replace(/\/+$/, "");
    if (clean && !/^\d+$/.test(clean) && !tags.includes(clean)) {
      tags.push(clean);
    }
  }
  return tags;
}

function cleanDisplayText(tail) {
  const codeSpans = findCodeSpans(tail);
  if (codeSpans.length) {
    let pos = 0;
    let acc = "";
    for (const [start, end] of codeSpans) {
      acc += `${cleanDisplayText(tail.slice(pos, start))} ${tail.slice(start, end)} `;
      pos = end;
    }
    return (acc + cleanDisplayText(tail.slice(pos))).replace(/[ \t]+/g, " ").trim();
  }
  let text = tail.replace(/\r$/, "").replace(BLOCK_ID_RE, "");
  for (const f of DATE_FIELDS) {
    let found = findDateField(text, f);
    while (found) {
      text = text.slice(0, found.hit.index) + found.hit[1] + text.slice(found.hit.index + found.hit[0].length);
      found = findDateField(text, f);
    }
  }
  text = text
    .replace(DV_FIELD_RE, "$1")
    .replace(new RegExp(PRIORITY_EMOJI_RE.source, "gu"), "$1")
    .replace(TASKS_EXTRA_EMOJI_RE, "$1")
    .replace(RECURRENCE_RE, "$1");

  let removedTag = false;
  for (const m of extractTagMatches(text).reverse()) {
    if (/^\d+$/.test(m[2])) continue;
    const tagStart = m.index + m[1].length;
    text = text.slice(0, tagStart) + text.slice(m.index + m[0].length);
    removedTag = true;
  }
  if (removedTag) {
    text = text
      .replace(/(\*\*|~~|==|__)\1/g, "")
      .replace(/[ \t]+(\*\*|~~|==|__)(?=[ \t]|$)/g, "$1");
  }
  return text.replace(/[ \t]+/g, " ").trim();
}

function replaceTaskTextPreservingMetadata(rawLine, newDescription) {
  const parts = parseTaskLineParts(rawLine);
  if (!parts) return null;
  const cleanNew = newDescription.replace(/\r?\n/g, " ").trim();
  if (!cleanNew) return null;
  const oldClean = cleanDisplayText(parts.tail);
  if (!oldClean) {
    return joinTaskLineParts({ ...parts, tail: ` ${cleanNew}${parts.tail}` });
  }
  // Try direct replacement if the clean text appears verbatim in tail
  const idx = parts.tail.indexOf(oldClean);
  if (idx >= 0) {
    const newTail = parts.tail.slice(0, idx) + cleanNew + parts.tail.slice(idx + oldClean.length);
    return joinTaskLineParts({ ...parts, tail: newTail });
  }
  // Fallback: keep trailing metadata tokens extracted from tail
  const info = parseTaskInfo(rawLine);
  const preservedTokens = [];
  if (info) {
    for (const tag of info.tags) preservedTokens.push(`#${tag}`);
    if (info.priority !== 2 && PRIORITY_TO_EMOJI[info.priority]) preservedTokens.push(PRIORITY_TO_EMOJI[info.priority]);
    if (info.recurrence) preservedTokens.push(`\u{1F501} ${info.recurrence}`);
    for (const f of ["start", "scheduled", "due", "created", "done", "cancelled"]) {
      if (info.dates[f]) preservedTokens.push(`${EMOJI_DATE_CANONICAL[f]} ${info.dates[f]}`);
    }
  }
  const hasCr = parts.tail.endsWith("\r");
  const suffix = preservedTokens.length ? ` ${preservedTokens.join(" ")}` : "";
  return joinTaskLineParts({ ...parts, tail: ` ${cleanNew}${suffix}${hasCr ? "\r" : ""}` });
}

function parseTaskInfo(rawLine) {
  const parts = parseTaskLineParts(rawLine);
  if (!parts) return null;
  const masked = maskCodeSpans(parts.tail);
  const dates = {};
  for (const f of DATE_FIELDS) {
    const found = findDateField(masked, f);
    if (found) dates[f] = found.value;
  }
  const recMatch = RECURRENCE_RE.exec(masked);
  return {
    status: parts.status,
    done: isDoneStatus(parts.status),
    cancelled: parts.status === "-",
    text: cleanDisplayText(parts.tail),
    dates,
    priority: parsePriority(masked),
    tags: extractTags(masked),
    recurrence: recMatch ? recMatch[2].trim() : null
  };
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function computeNextRecurrenceDate(rule, baseIso) {
  if (!isValidIsoDate(baseIso || "")) return null;
  const lower = rule.toLowerCase().replace(/^every[ \t]+/, "");
  let count = 1;
  let unit = null;

  const numUnitMatch = /^(?:every[ \t]+)?(\d{1,3})[ \t]+(days?|weeks?|months?|years?)\b/.exec(rule.toLowerCase());
  if (numUnitMatch) {
    count = Number(numUnitMatch[1]);
    unit = numUnitMatch[2].replace(/s$/, "");
  } else if (/^(?:every[ \t]+)?\d{1,3}$/.test(rule.trim())) {
    count = Number(rule.trim().replace(/^\S+[ \t]+/, ""));
    unit = "day";
  } else {
    const simpleMatch = /^(?:every[ \t]+)?(day|week|month|year)\b/.exec(lower);
    if (simpleMatch) {
      unit = simpleMatch[1];
    } else {
      const wdIdx = WEEKDAYS.findIndex((wd) => lower.startsWith(wd) || lower.startsWith(wd.slice(0, 3)));
      if (wdIdx < 0) return null;
      const [y, m, d] = baseIso.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const delta = (wdIdx - dt.getUTCDay() + 7) % 7 || 7;
      return addDaysIso(baseIso, delta);
    }
  }
  if (unit === "day") return addDaysIso(baseIso, count);
  if (unit === "week") return addDaysIso(baseIso, count * 7);
  if (unit === "month") return addMonthsIso(baseIso, count);
  return addMonthsIso(baseIso, count * 12);
}

function buildNextRecurringLine(rawLine, today, defaultStyle = "emoji") {
  const parts = parseTaskLineParts(rawLine);
  const info = parseTaskInfo(rawLine);
  if (!parts || !info || !info.recurrence) return null;
  const anchorField = info.dates.due ? "due" : info.dates.scheduled ? "scheduled" : null;
  const anchorVal = anchorField ? info.dates[anchorField] : null;
  if (!anchorVal) return null;
  const whenDone = /\bwhen[ \t]+done\b/i.test(info.recurrence) && isValidIsoDate(today);
  const nextVal = computeNextRecurrenceDate(info.recurrence, whenDone ? today : anchorVal);
  if (!nextVal || nextVal <= anchorVal) return null;

  const deltaDays = diffDaysIso(anchorVal, nextVal);
  let tail = parts.tail;
  for (const f of ["start", "scheduled", "due"]) {
    if (info.dates[f]) {
      tail = setDateField(tail, f, f === anchorField ? nextVal : addDaysIso(info.dates[f], deltaDays), defaultStyle);
    }
  }
  tail = setDateField(tail, "done", null, defaultStyle);
  const hasCr = tail.endsWith("\r");
  const body = (hasCr ? tail.slice(0, -1) : tail).replace(TASKS_EXTRA_EMOJI_RE, "$1").replace(BLOCK_ID_RE, "");
  return joinTaskLineParts({ head: parts.head, status: " ", tail: body + (hasCr ? "\r" : "") });
}

function applyTaskMutation(rawLine, action) {
  const parts = parseTaskLineParts(rawLine);
  if (!parts) return null;
  const style = action.style || "emoji";
  switch (action.type) {
    case "done": {
      const doneMode = action.doneDate || "auto";
      const hasAnyDate = DATE_FIELDS.some((f) => findDateField(parts.tail, f));
      const needsDoneDate = (doneMode === "always" || (doneMode === "auto" && hasAnyDate)) && !findDateField(parts.tail, "done");
      const tail = needsDoneDate ? setDateField(parts.tail, "done", action.today, style) : parts.tail;
      return joinTaskLineParts({ head: parts.head, status: "x", tail });
    }
    case "open": {
      const tail = (action.doneDate || "auto") === "never" ? parts.tail : setDateField(parts.tail, "done", null, style);
      return joinTaskLineParts({ head: parts.head, status: " ", tail });
    }
    case "date":
      return joinTaskLineParts({ ...parts, tail: setDateField(parts.tail, action.field, action.value, style) });
    case "today": {
      const info = parseTaskInfo(rawLine);
      const targetField = info?.dates?.due ? "due" : info?.dates?.scheduled ? "scheduled" : "due";
      return joinTaskLineParts({ ...parts, tail: setDateField(parts.tail, targetField, action.today, style) });
    }
    case "priority":
      return joinTaskLineParts({ ...parts, tail: setPriorityField(parts.tail, action.priority, style) });
    case "text":
      return replaceTaskTextPreservingMetadata(rawLine, action.text);
    default:
      return rawLine;
  }
}

function extractChecklistRows(file, content, listItems, headings, entry) {
  const lines = content.split("\n");
  const sortedHeadings = [...(headings || [])]
    .map((h) => ({ line: h.position.start.line, heading: h.heading }))
    .sort((a, b) => a.line - b.line);
  const taskItems = (listItems || [])
    .filter((li) => typeof li.task === "string")
    .sort((a, b) => a.position.start.line - b.position.start.line);

  const parentTaskLines = new Set();
  for (const li of taskItems) {
    if (typeof li.parent === "number" && li.parent >= 0) {
      parentTaskLines.add(li.parent);
    }
  }

  const rows = [];
  let hIdx = -1;
  for (const li of taskItems) {
    const lineNum = li.position.start.line;
    const raw = lines[lineNum];
    if (raw === undefined || !parseTaskLineParts(raw)) continue;
    while (hIdx + 1 < sortedHeadings.length && sortedHeadings[hIdx + 1].line < lineNum) hIdx++;
    const info = parseTaskInfo(raw);
    if (!info) continue;
    const isSubtask = (typeof li.parent === "number" && li.parent >= 0) || /^[ \t]+/.test(raw);
    const hasSubtasks = parentTaskLines.has(lineNum);
    rows.push({
      id: `${file.path}#${lineNum}`,
      path: file.path,
      note: file.basename,
      file,
      entry,
      line: lineNum,
      raw,
      heading: hIdx >= 0 ? sortedHeadings[hIdx].heading : "",
      isSubtask,
      hasSubtasks,
      info
    });
  }
  return rows;
}

function getDueBucket(info, today) {
  if (info.done) return "done";
  const d = info.dates.due || info.dates.scheduled;
  if (!d) return "none";
  if (d < today) return "overdue";
  if (d === today) return "today";
  if (d <= addDaysIso(today, 7)) return "week";
  return "later";
}

const DUE_BUCKET_LABELS = {
  overdue: "Overdue",
  today: "Today",
  week: "Next 7 days",
  later: "Later",
  none: "No date",
  done: "Done"
};
const DUE_BUCKET_ORDER = ["overdue", "today", "week", "later", "none", "done"];

const compareNatural = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
const compareFilePos = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line);
function compareOptStr(a, b, dir) {
  if (a === b) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  return (a < b ? -1 : 1) * dir;
}

function sortTaskRows(rows, sortKey, desc) {
  const dir = desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case "due":
        cmp = compareOptStr(a.info.dates.due, b.info.dates.due, dir);
        break;
      case "scheduled":
        cmp = compareOptStr(a.info.dates.scheduled, b.info.dates.scheduled, dir);
        break;
      case "priority":
        cmp = (b.info.priority - a.info.priority) * dir;
        break;
      case "text":
        cmp = compareNatural(a.info.text, b.info.text) * dir;
        break;
      case "note":
        cmp = compareNatural(a.note, b.note) * dir;
        break;
      case "heading":
        cmp = compareNatural(a.heading || "", b.heading || "") * dir;
        break;
      case "file":
      default:
        cmp = compareFilePos(a, b) * dir;
        break;
    }
    return cmp || compareFilePos(a, b);
  });
}

function matchesStatusFilter(row, statusFilter, today) {
  switch (statusFilter) {
    case "open":
      return !row.info.done;
    case "done":
      return row.info.done;
    case "today":
      return !row.info.done && (row.info.dates.due === today || row.info.dates.scheduled === today);
    case "week": {
      if (row.info.done) return false;
      const weekEnd = addDaysIso(today, 7);
      const d = row.info.dates.due;
      const s = row.info.dates.scheduled;
      return (!!d && d >= today && d <= weekEnd) || (!!s && s >= today && s <= weekEnd);
    }
    case "overdue":
      return !row.info.done && !!row.info.dates.due && row.info.dates.due < today;
    case "all":
    default:
      return true;
  }
}

function matchesQuery(row, tokens) {
  if (!tokens.length) return true;
  const hay = `${row.info.text} ${row.info.tags.map((t) => `#${t}`).join(" ")} ${row.note} ${row.heading}`.toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

function groupTaskKeys(row, groupBy, today) {
  switch (groupBy) {
    case "note":
      return [[row.path, row.note]];
    case "heading":
      return [[`${row.path}#${row.heading}`, row.heading ? `${row.note} \u203A ${row.heading}` : `${row.note} (No heading)`]];
    case "tag":
      return row.info.tags.length ? row.info.tags.map((t) => [`#${t}`, `#${t}`]) : [["", "No tag"]];
    case "dueBucket": {
      const b = getDueBucket(row.info, today);
      return [[b, DUE_BUCKET_LABELS[b]]];
    }
    case "priority": {
      const p = row.info.priority;
      return [[String(p), PRIORITY_LABELS[p] || "Normal"]];
    }
    case "status":
      return [[row.info.done ? "done" : "open", row.info.done ? "Done" : "Open"]];
    case "none":
    default:
      return [["", ""]];
  }
}

function groupTaskRows(rows, groupBy, today) {
  const map = new Map();
  for (const row of rows) {
    for (const [key, label] of groupTaskKeys(row, groupBy, today)) {
      let grp = map.get(key);
      if (!grp) {
        grp = { key, label, rows: [] };
        map.set(key, grp);
      }
      grp.rows.push(row);
    }
  }
  const groups = [...map.values()];
  if (groupBy === "dueBucket") {
    groups.sort((a, b) => DUE_BUCKET_ORDER.indexOf(a.key) - DUE_BUCKET_ORDER.indexOf(b.key));
  } else if (groupBy === "priority") {
    groups.sort((a, b) => Number(b.key) - Number(a.key));
  } else if (groupBy === "tag") {
    groups.sort((a, b) => (a.key === "" ? 1 : b.key === "" ? -1 : compareNatural(a.label, b.label)));
  } else if (groupBy !== "none") {
    groups.sort((a, b) => compareNatural(a.label, b.label));
  }
  return groups;
}

function parseTagList(str) {
  if (typeof str !== "string") return [];
  const out = [];
  for (const part of str.split(/[\s,]+/u)) {
    const clean = part.replace(/^#+/u, "").replace(/\/+$/u, "").toLowerCase();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}

function hasMatchingTag(taskTags, filterTags) {
  for (const t of taskTags || []) {
    const lower = t.toLowerCase();
    for (const ft of filterTags) {
      if (lower === ft || lower.startsWith(`${ft}/`)) return true;
    }
  }
  return false;
}

function computeNoteProgress(tasks, today, filterTags = []) {
  let open = 0;
  let done = 0;
  let cancelled = 0;
  let overdue = 0;
  let nextDue = null;
  let nextTask = null;

  for (const info of tasks) {
    if (filterTags.length && !hasMatchingTag(info.tags, filterTags)) continue;
    if (info.cancelled) {
      cancelled++;
    } else if (info.done) {
      done++;
    } else {
      open++;
      if (nextTask === null) {
        nextTask = info.text.trim() || info.tags.map((t) => `#${t}`).join(" ");
      }
      const d = info.dates.due;
      if (d) {
        if (nextDue === null || d < nextDue) nextDue = d;
        if (d < today) overdue++;
      }
    }
  }

  const total = open + done;
  let percent = null;
  if (total > 0) {
    percent = Math.round((done / total) * 100);
    if (done > 0 && percent === 0) percent = 1;
    if (done < total && percent === 100) percent = 99;
  }
  return { open, done, cancelled, total, percent, nextDue, overdue, nextTask };
}

function formatBaseGroupKey(keyVal) {
  if (keyVal === null || keyVal === undefined) return "Empty";
  if (keyVal?.constructor?.name === "NullValue") return "Empty";
  if (typeof keyVal?.isTruthy === "function" && !keyVal.isTruthy()) {
    const raw = keyVal.toString?.()?.trim();
    if (!raw || raw === "null" || raw === "undefined") return "Empty";
  }
  const str = keyVal?.toString?.()?.trim();
  if (!str || str === "null" || str === "undefined" || str === "[object Object]") return "Empty";
  return str;
}

const INLINE_MD_TOKEN_RE = /(`[^`]+`|\[\[[^\]\n]+\]\]|\[[^\]\n]+\]\([^)\n]+\)|\*\*[^*\n]+\*\*|~~[^~\n]+~~|==[^=\n]+==|\*[^*\n]+\*)/g;

function renderInlineMarkdownSync(containerEl, text) {
  if (!text) return;
  let lastIndex = 0;
  INLINE_MD_TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = INLINE_MD_TOKEN_RE.exec(text)) !== null) {
    if (m.index > lastIndex) {
      containerEl.appendText(text.slice(lastIndex, m.index));
    }
    const tok = m[0];
    if (tok.startsWith("`") && tok.endsWith("`")) {
      containerEl.createEl("code", { text: tok.slice(1, -1) });
    } else if (tok.startsWith("[[") && tok.endsWith("]]")) {
      const inner = tok.slice(2, -2);
      const pipeIdx = inner.indexOf("|");
      const target = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
      const label = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : inner).trim();
      const a = containerEl.createEl("a", {
        cls: "internal-link",
        text: label || target,
        href: target
      });
      a.setAttribute("data-href", target);
    } else if (tok.startsWith("[")) {
      const mid = tok.indexOf("](");
      const label = tok.slice(1, mid);
      const href = tok.slice(mid + 2, -1);
      containerEl.createEl("a", {
        cls: "external-link",
        text: label || href,
        href,
        attr: { target: "_blank", rel: "noopener" }
      });
    } else if (tok.startsWith("**") && tok.endsWith("**")) {
      containerEl.createEl("strong", { text: tok.slice(2, -2) });
    } else if (tok.startsWith("~~") && tok.endsWith("~~")) {
      containerEl.createEl("del", { text: tok.slice(2, -2) });
    } else if (tok.startsWith("==") && tok.endsWith("==")) {
      containerEl.createEl("mark", { text: tok.slice(2, -2) });
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      containerEl.createEl("em", { text: tok.slice(1, -1) });
    } else {
      containerEl.appendText(tok);
    }
    lastIndex = m.index + tok.length;
  }
  if (lastIndex < text.length) {
    containerEl.appendText(text.slice(lastIndex));
  }
}

function getPluginClass(app) {
  const obs = resolveObsidianApi(app);
  const {
    Plugin,
    PluginSettingTab,
    Setting,
    BasesView,
    TFile,
    TFolder,
    Notice,
    Menu,
    Modal,
    Keymap,
    MarkdownRenderer,
    Component,
    setIcon,
    setTooltip,
    normalizePath
  } = obs;

  const applyObsidianTooltip = (el, text, placement = "top") => {
    if (!el || !text) return;
    if (typeof setTooltip === "function") {
      setTooltip(el, text, { placement });
    } else {
      el.setAttribute("aria-label", text);
    }
  };

  if (!Plugin || !BasesView) {
    throw new Error("Obsidian BasesView API is not available (requires Obsidian 1.10+).");
  }

  class DatePickerModal extends Modal {
    constructor(app, title, initialValue, onPick) {
      super(app);
      this.titleText = title;
      this.value = initialValue || todayIso();
      this.onPick = onPick;
    }
    onOpen() {
      const { contentEl } = this;
      contentEl.empty();
      contentEl.createEl("h3", { text: this.titleText });
      let inputEl = null;
      new Setting(contentEl)
        .setName("Date")
        .addText((text) => {
          text.inputEl.type = "date";
          text.setValue(this.value);
          text.onChange((v) => { this.value = v; });
          inputEl = text.inputEl;
        });
      const actions = contentEl.createDiv({ cls: "modal-button-container" });
      const clearBtn = actions.createEl("button", { text: "Clear date" });
      clearBtn.addEventListener("click", () => { this.close(); this.onPick(null); });
      const cancelBtn = actions.createEl("button", { text: "Cancel" });
      cancelBtn.addEventListener("click", () => this.close());
      const saveBtn = actions.createEl("button", { cls: "mod-cta", text: "Apply" });
      saveBtn.addEventListener("click", () => {
        const val = (inputEl?.value || this.value || "").trim();
        this.close();
        if (val === "" || isValidIsoDate(val)) this.onPick(val || null);
      });
    }
    onClose() {
      this.contentEl.empty();
    }
  }

  class TaskEditModal extends Modal {
    constructor(app, row, settings, onSave) {
      super(app);
      this.row = row;
      this.settings = settings;
      this.onSave = onSave;
      this.state = {
        text: row.info.text || "",
        priority: row.info.priority ?? 2,
        due: row.info.dates.due || "",
        scheduled: row.info.dates.scheduled || "",
        recurrence: row.info.recurrence || "",
        done: !!row.info.done
      };
    }

    onOpen() {
      const { contentEl } = this;
      contentEl.empty();
      contentEl.addClass("btr-native-edit-modal");
      contentEl.createEl("h3", { text: "Create or edit Task" });

      let descInput = null;
      const submit = () => {
        const cleanDesc = (descInput ? descInput.value : this.state.text).replace(/\r?\n/g, " ").trim();
        if (!cleanDesc) {
          new Notice("Task description cannot be empty.");
          return;
        }
        const dueVal = (this.state.due || "").trim() || null;
        const schedVal = (this.state.scheduled || "").trim() || null;
        if ((dueVal && !isValidIsoDate(dueVal)) || (schedVal && !isValidIsoDate(schedVal))) {
          new Notice("Dates must use YYYY-MM-DD format.");
          return;
        }

        const style = this.settings.dateStyle || "emoji";
        let nextLine = replaceTaskTextPreservingMetadata(this.row.raw, cleanDesc) || this.row.raw;
        const parts = parseTaskLineParts(nextLine);
        if (parts) {
          let tail = parts.tail;
          tail = setPriorityField(tail, Number(this.state.priority), style);
          tail = setRecurrenceField(tail, this.state.recurrence, style);
          tail = setDateField(tail, "due", dueVal, style);
          tail = setDateField(tail, "scheduled", schedVal, style);
          nextLine = joinTaskLineParts({ ...parts, tail });
        }

        const today = todayIso();
        let nextLines = [nextLine];
        if (this.state.done && !this.row.info.done) {
          const completedLine = applyTaskMutation(nextLine, {
            type: "done",
            today,
            doneDate: this.settings.doneDate,
            style
          });
          if (completedLine) {
            nextLines = [completedLine];
            if (this.settings.autoRecur) {
              const nextOcc = buildNextRecurringLine(nextLine, today, style);
              if (nextOcc) nextLines.push(nextOcc);
            }
          }
        } else if (!this.state.done && this.row.info.done) {
          const reopenedLine = applyTaskMutation(nextLine, {
            type: "open",
            doneDate: this.settings.doneDate,
            style
          });
          if (reopenedLine) nextLines = [reopenedLine];
        }

        this.close();
        this.onSave(nextLines.map((l) => l.replace(/\r$/, "")));
      };

      new Setting(contentEl)
        .setName("Description")
        .addText((text) => {
          text.inputEl.addClass("btr-native-edit-desc");
          text.setValue(this.state.text);
          text.onChange((v) => { this.state.text = v; });
          text.inputEl.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" && !ev.shiftKey) {
              ev.preventDefault();
              submit();
            }
          });
          descInput = text.inputEl;
        });

      new Setting(contentEl)
        .setName("Priority")
        .addDropdown((dd) =>
          dd
            .addOption("5", "Highest")
            .addOption("4", "High")
            .addOption("3", "Medium")
            .addOption("2", "Normal")
            .addOption("1", "Low")
            .addOption("0", "Lowest")
            .setValue(String(this.state.priority))
            .onChange((v) => { this.state.priority = Number(v); })
        );

      let dueInput = null;
      const dueSetting = new Setting(contentEl)
        .setName("Due")
        .addText((text) => {
          text.inputEl.type = "date";
          text.setValue(this.state.due);
          text.onChange((v) => { this.state.due = v; });
          dueInput = text.inputEl;
        });
      dueSetting.addExtraButton((btn) =>
        btn.setIcon("calendar-check").setTooltip("Today").onClick(() => {
          const t = todayIso();
          this.state.due = t;
          if (dueInput) dueInput.value = t;
        })
      );
      dueSetting.addExtraButton((btn) =>
        btn.setIcon("x").setTooltip("Clear due date").onClick(() => {
          this.state.due = "";
          if (dueInput) dueInput.value = "";
        })
      );

      let schedInput = null;
      const schedSetting = new Setting(contentEl)
        .setName("Scheduled")
        .addText((text) => {
          text.inputEl.type = "date";
          text.setValue(this.state.scheduled);
          text.onChange((v) => { this.state.scheduled = v; });
          schedInput = text.inputEl;
        });
      schedSetting.addExtraButton((btn) =>
        btn.setIcon("calendar-check").setTooltip("Today").onClick(() => {
          const t = todayIso();
          this.state.scheduled = t;
          if (schedInput) schedInput.value = t;
        })
      );
      schedSetting.addExtraButton((btn) =>
        btn.setIcon("x").setTooltip("Clear scheduled date").onClick(() => {
          this.state.scheduled = "";
          if (schedInput) schedInput.value = "";
        })
      );

      new Setting(contentEl)
        .setName("Repeats")
        .setDesc("Example: every day, every week on Monday, every month when done")
        .addText((text) =>
          text
            .setPlaceholder("every day, every week...")
            .setValue(this.state.recurrence)
            .onChange((v) => { this.state.recurrence = v; })
        );

      new Setting(contentEl)
        .setName("Completed")
        .addToggle((tog) =>
          tog.setValue(this.state.done).onChange((v) => { this.state.done = v; })
        );

      const actions = contentEl.createDiv({ cls: "modal-button-container" });
      const cancelBtn = actions.createEl("button", { text: "Cancel" });
      cancelBtn.addEventListener("click", () => this.close());
      const saveBtn = actions.createEl("button", { cls: "mod-cta", text: "Apply" });
      saveBtn.addEventListener("click", submit);

      window.setTimeout(() => {
        descInput?.focus();
        descInput?.select();
      }, 0);
    }

    onClose() {
      this.contentEl.empty();
    }
  }

  function buildTaskRowsOptions(plugin) {
    return [
      {
        type: "toggle",
        key: "showQuickBar",
        displayName: "Show status pills & quick filter bar",
        default: plugin.settings.defaultShowQuickBar
      },
      {
        type: "dropdown",
        key: "status",
        displayName: "Default status filter",
        default: "open",
        options: {
          open: "Open tasks",
          done: "Done tasks",
          today: "Today",
          week: "Next 7 days",
          overdue: "Overdue",
          all: "All tasks"
        }
      },
      {
        type: "dropdown",
        key: "taskScope",
        displayName: "Task source scope",
        default: "all",
        options: {
          all: "All notes & checklists",
          thisNote: "This note's checklists only",
          subnotes: "Subtask / linked notes only"
        }
      },
      {
        type: "dropdown",
        key: "subtaskMode",
        displayName: "Subtasks filter",
        default: "all",
        options: {
          all: "Include subtasks (All)",
          topLevel: "Top-level checklists only",
          subtasksOnly: "Nested subtasks only",
          hasSubtasks: "Parent tasks with subtasks"
        }
      },
      {
        type: "dropdown",
        key: "taskGroupBy",
        displayName: "Group tasks by",
        default: "note",
        options: {
          none: "No task groups",
          note: "Note",
          heading: "Heading",
          tag: "Tag",
          dueBucket: "Due bucket (Overdue, Today, Week...)",
          priority: "Priority",
          status: "Status (Open / Done)"
        }
      },
      {
        type: "dropdown",
        key: "taskSort",
        displayName: "Sort tasks by",
        default: "due",
        options: {
          due: "Due date",
          scheduled: "Scheduled date",
          priority: "Priority",
          text: "Task text",
          note: "Note name",
          heading: "Heading",
          file: "Order in note"
        }
      },
      {
        type: "toggle",
        key: "taskSortDesc",
        displayName: "Sort descending",
        default: false
      },
      {
        type: "toggle",
        key: "renderMarkdown",
        displayName: "Render Markdown in task text",
        default: plugin.settings.renderMarkdown
      },
      {
        type: "group",
        displayName: "Task columns",
        items: [
          { type: "toggle", key: "showDue", displayName: "Due date", default: true },
          { type: "toggle", key: "showScheduled", displayName: "Scheduled date", default: true },
          { type: "toggle", key: "showPriority", displayName: "Priority", default: true },
          { type: "toggle", key: "showTags", displayName: "Tags", default: true },
          { type: "toggle", key: "showNote", displayName: "Source note", default: true },
          { type: "toggle", key: "showHeading", displayName: "Heading", default: false },
          { type: "toggle", key: "showRecurrence", displayName: "Recurrence", default: false },
          {
            type: "text",
            key: "taskColumnOrder",
            displayName: "Column order",
            default: DEFAULT_COLUMN_ORDER.join(", "),
            placeholder: DEFAULT_COLUMN_ORDER.join(", ")
          }
        ]
      }
    ];
  }

  class NativeTaskRowsBasesView extends BasesView {
    constructor(controller, containerEl, plugin) {
      super(controller);
      this.type = VIEW_TYPE_ROWS;
      this.plugin = plugin;
      if (!NativeTaskRowsBasesView._seq) NativeTaskRowsBasesView._seq = 0;
      this.viewInstanceId = `v${++NativeTaskRowsBasesView._seq}`;
      this.rootEl = containerEl.createDiv({ cls: "btr-native-view" });
      this.rootEl.dataset.btrViewId = this.viewInstanceId;
      this.allRows = [];
      this.baseBuckets = [];
      this.byId = new Map();
      this.shownIds = [];
      this.selected = new Set();
      this.lastSelectedId = null;
      this.customFloatPos = null;
      this.floatPosStyleEl = null;
      this._floatDragCleanup = null;
      this.collapsedGroups = new Set();
      this.trackedPaths = new Set();
      this.fileCache = new Map();
      this.searchQuery = "";
      this.searchOpen = false;
      this.nativeSearchBtn = null;
      this.nativeSearchClickHandler = null;
      this.nativeGroupBtn = null;
      this.nativeGroupClickHandler = null;
      this._allowNativeGroupClick = false;
      this.nativeSortBtn = null;
      this.nativeSortClickHandler = null;
      this._allowNativeSortClick = false;
      this.nativeFilterBtn = null;
      this.nativeFilterClickHandler = null;
      this._allowNativeFilterClick = false;
      this.nativePropsBtn = null;
      this.nativePropsClickHandler = null;
      this._allowNativePropsClick = false;
      this.statusOverride = null;
      this.scopeOverride = null;
      this.subtaskOverride = null;
      this.groupOverride = null;
      this.sortOverride = null;
      this.sortDescOverride = null;
      this.colOrderOverride = null;
      this.colToggleOverrides = {};
      this.hasLoadedOnce = false;
      this.reloadTimer = null;
      this.generation = 0;

      this.rootEl.addEventListener("change", (ev) => this.handleChange(ev));
      this.rootEl.addEventListener("click", (ev) => this.handleClick(ev));
      this.rootEl.addEventListener("contextmenu", (ev) => this.handleContextMenu(ev));
    }

    onload() {
      this.plugin.rowViews.add(this);
      this.registerEvent(
        this.app.metadataCache.on("changed", (file) => {
          if (this.trackedPaths.has(file.path)) this.scheduleReload(40);
        })
      );
      if (this.controller && typeof this.controller.onConfigChanged === "function") {
        const origOnConfigChanged = this.controller.onConfigChanged;
        const wrapped = (...args) => {
          const res = origOnConfigChanged.apply(this.controller, args);
          Promise.resolve(res).finally(() => {
            if (this.rootEl?.isConnected) this.scheduleReload(0);
          });
          return res;
        };
        this.controller.onConfigChanged = wrapped;
        this.register(() => {
          if (this.controller && this.controller.onConfigChanged === wrapped) {
            this.controller.onConfigChanged = origOnConfigChanged;
          }
        });
      }
      this.setupNativeSearchBridge();
      this.setupNativeGroupBridge();
      this.setupNativeSortBridge();
      this.setupNativeFilterBridge();
      this.setupNativePropertiesBridge();
      if (this.data) {
        this.scheduleReload(0);
      }
    }

    onunload() {
      this.plugin.rowViews.delete(this);
      for (const [btnKey, handlerKey] of [
        ["nativeSearchBtn", "nativeSearchClickHandler"],
        ["nativeGroupBtn", "nativeGroupClickHandler"],
        ["nativeSortBtn", "nativeSortClickHandler"],
        ["nativeFilterBtn", "nativeFilterClickHandler"],
        ["nativePropsBtn", "nativePropsClickHandler"]
      ]) {
        if (this[btnKey] && this[handlerKey]) {
          this[btnKey].removeEventListener("click", this[handlerKey], true);
          this[btnKey].classList.remove("is-active");
        }
        this[btnKey] = null;
        this[handlerKey] = null;
      }
      if (this._floatDragCleanup) {
        this._floatDragCleanup();
        this._floatDragCleanup = null;
      }
      if (this.floatPosStyleEl) {
        this.floatPosStyleEl.remove();
        this.floatPosStyleEl = null;
      }
      if (this.reloadTimer !== null) {
        window.clearTimeout(this.reloadTimer);
        this.reloadTimer = null;
      }
      this.rootEl.empty();
    }

    currentTaskGroupBy() {
      const validGroups = { none: 1, note: 1, heading: 1, tag: 1, dueBucket: 1, priority: 1, status: 1 };
      const legacyGroup = this.getOpt("group", { none: 1, note: 1, heading: 1, tag: 1, date: 1 }, "note");
      const mappedLegacy = legacyGroup === "date" ? "dueBucket" : legacyGroup;
      const configuredGroup = this.getOpt("taskGroupBy", validGroups, mappedLegacy);
      return this.groupOverride ?? configuredGroup;
    }

    currentTaskSort() {
      const validSorts = { due: 1, scheduled: 1, priority: 1, text: 1, note: 1, heading: 1, file: 1 };
      const legacySort = this.getOpt("rowSort", validSorts, "due");
      return this.sortOverride ?? this.getOpt("taskSort", validSorts, legacySort);
    }

    currentTaskSortDesc() {
      if (this.sortDescOverride !== null) return this.sortDescOverride;
      return this.getFlag("taskSortDesc", this.getFlag("descending", false));
    }

    setupNativeMenuBridge({ selector, btnKey, handlerKey, allowKey, isActive, buildMenu }) {
      const basesRoot = this.rootEl.closest(".bases-view")?.parentElement;
      const btn = basesRoot?.querySelector(selector);
      if (!btn || this[btnKey] === btn) {
        if (this[btnKey]) {
          this[btnKey].classList.toggle("is-active", isActive);
        }
        return;
      }

      if (this[btnKey] && this[handlerKey]) {
        this[btnKey].removeEventListener("click", this[handlerKey], true);
      }

      const handler = (ev) => {
        if (this[allowKey]) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();

        const menu = new Menu();
        buildMenu(menu, btn);

        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 });
        } else {
          menu.showAtMouseEvent(ev);
        }
      };

      btn.addEventListener("click", handler, true);
      this[btnKey] = btn;
      this[handlerKey] = handler;
      btn.classList.toggle("is-active", isActive);
    }

    triggerNativeToolbarButton(btn, allowKey) {
      this[allowKey] = true;
      try {
        btn.click();
      } finally {
        this[allowKey] = false;
      }
    }

    setupNativeGroupBridge() {
      const hasNativeGroup = this.baseBuckets.length > 1 || (this.baseBuckets.length === 1 && this.baseBuckets[0].hasKey);
      this.setupNativeMenuBridge({
        selector: ".bases-toolbar-group-menu :is([role=button], .text-icon-button, button)",
        btnKey: "nativeGroupBtn",
        handlerKey: "nativeGroupClickHandler",
        allowKey: "_allowNativeGroupClick",
        isActive: this.currentTaskGroupBy() !== "none" || hasNativeGroup,
        buildMenu: (menu, btn) => {
          const currentGroup = this.currentTaskGroupBy();
          const groupOpts = [
            ["none", "No task groups", "list"],
            ["note", "Group tasks by: Note", "file-text"],
            ["heading", "Group tasks by: Heading", "heading"],
            ["tag", "Group tasks by: Tag", "tag"],
            ["dueBucket", "Group tasks by: Due bucket", "calendar"],
            ["priority", "Group tasks by: Priority", "flag"],
            ["status", "Group tasks by: Status", "check-circle"]
          ];
          for (const [val, label, icon] of groupOpts) {
            menu.addItem((item) =>
              item
                .setTitle(label)
                .setIcon(icon)
                .setChecked(currentGroup === val)
                .onClick(() => {
                  this.groupOverride = val;
                  this.config?.set("taskGroupBy", val);
                  this.setupNativeGroupBridge();
                  this.render();
                })
            );
          }
          menu.addSeparator();
          menu.addItem((item) =>
            item
              .setTitle("Group notes by property (Bases)...")
              .setIcon("sliders-horizontal")
              .onClick(() => this.triggerNativeToolbarButton(btn, "_allowNativeGroupClick"))
          );
        }
      });
    }

    setupNativeSortBridge() {
      const currentSort = this.currentTaskSort();
      const sortDesc = this.currentTaskSortDesc();
      const hasNativeSort = Array.isArray(this.config?.getSort?.()) && this.config.getSort().length > 0;
      this.setupNativeMenuBridge({
        selector: ".bases-toolbar-sort-menu :is([role=button], .text-icon-button, button)",
        btnKey: "nativeSortBtn",
        handlerKey: "nativeSortClickHandler",
        allowKey: "_allowNativeSortClick",
        isActive: currentSort !== "due" || sortDesc || hasNativeSort,
        buildMenu: (menu, btn) => {
          const activeSort = this.currentTaskSort();
          const activeDesc = this.currentTaskSortDesc();
          const sortOpts = [
            ["due", "Sort tasks by: Due date", "calendar"],
            ["scheduled", "Sort tasks by: Scheduled date", "calendar-clock"],
            ["priority", "Sort tasks by: Priority", "flag"],
            ["text", "Sort tasks by: Task text", "type"],
            ["note", "Sort tasks by: Note name", "file-text"],
            ["heading", "Sort tasks by: Heading", "heading"],
            ["file", "Sort tasks by: Order in note", "list-ordered"]
          ];
          for (const [val, label, icon] of sortOpts) {
            menu.addItem((item) =>
              item
                .setTitle(label)
                .setIcon(icon)
                .setChecked(activeSort === val)
                .onClick(() => {
                  const nextDesc = activeSort === val ? !activeDesc : val === "priority";
                  this.sortOverride = val;
                  this.sortDescOverride = nextDesc;
                  this.config?.set("taskSort", val);
                  this.config?.set("taskSortDesc", nextDesc);
                  this.setupNativeSortBridge();
                  this.render();
                })
            );
          }
          menu.addSeparator();
          menu.addItem((item) =>
            item
              .setTitle("Sort descending")
              .setIcon("arrow-up-down")
              .setChecked(activeDesc)
              .onClick(() => {
                const nextDesc = !activeDesc;
                this.sortDescOverride = nextDesc;
                this.config?.set("taskSortDesc", nextDesc);
                this.setupNativeSortBridge();
                this.render();
              })
          );
          menu.addSeparator();
          menu.addItem((item) =>
            item
              .setTitle("Sort notes by property (Bases)...")
              .setIcon("sliders-horizontal")
              .onClick(() => this.triggerNativeToolbarButton(btn, "_allowNativeSortClick"))
          );
        }
      });
    }

    getHostFilePath() {
      const direct = this.controller?.file?.path || this.controller?.sourceFile?.path || this.controller?.ctx?.file?.path;
      if (direct && direct.endsWith(".md")) return direct;
      if (typeof this.app?.workspace?.getLeavesOfType === "function") {
        for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
          if (leaf.view?.containerEl?.contains(this.rootEl) && leaf.view?.file?.path) {
            return leaf.view.file.path;
          }
        }
      }
      const activeFile = this.app?.workspace?.getActiveFile?.();
      if (activeFile?.extension === "md") return activeFile.path;
      return null;
    }

    currentTaskScope() {
      return this.scopeOverride ?? this.getOpt("taskScope", { all: 1, thisNote: 1, subnotes: 1 }, "all");
    }

    currentSubtaskMode() {
      return this.subtaskOverride ?? this.getOpt("subtaskMode", { all: 1, topLevel: 1, subtasksOnly: 1, hasSubtasks: 1 }, "all");
    }

    matchesScopeAndSubtasks(row, scope, subtaskMode, hostPath) {
      if (scope === "thisNote") {
        if (hostPath && row.path !== hostPath) return false;
      } else if (scope === "subnotes") {
        if (!hostPath || row.path === hostPath) return false;
      }
      if (subtaskMode === "topLevel") return !row.isSubtask;
      if (subtaskMode === "subtasksOnly") return !!row.isSubtask;
      if (subtaskMode === "hasSubtasks") return !!row.hasSubtasks;
      return true;
    }

    setupNativeFilterBridge() {
      const currentScope = this.currentTaskScope();
      const currentSubtask = this.currentSubtaskMode();
      const basesRoot = this.rootEl.closest(".bases-view")?.parentElement;
      const existingFilterBtn = basesRoot?.querySelector(".bases-toolbar-filter-menu :is([role=button], .text-icon-button, button)");
      const hasNativeFilter = !!(existingFilterBtn?.classList?.contains("has-active-menu") || this.config?.get?.("filters"));
      this.setupNativeMenuBridge({
        selector: ".bases-toolbar-filter-menu :is([role=button], .text-icon-button, button)",
        btnKey: "nativeFilterBtn",
        handlerKey: "nativeFilterClickHandler",
        allowKey: "_allowNativeFilterClick",
        isActive: currentScope !== "all" || currentSubtask !== "all" || hasNativeFilter,
        buildMenu: (menu, btn) => {
          const activeScope = this.currentTaskScope();
          const activeSubtask = this.currentSubtaskMode();
          const hostPath = this.getHostFilePath();

          const scopeOpts = [
            ["all", "Source: This note & subtasks (All)", "layers", false],
            ["thisNote", "Source: This note's checklists only", "file-text", !hostPath],
            ["subnotes", "Source: Subtask / linked notes only", "git-branch", !hostPath]
          ];
          for (const [val, label, icon, disabled] of scopeOpts) {
            menu.addItem((item) => {
              item
                .setTitle(label)
                .setIcon(icon)
                .setChecked(activeScope === val)
                .onClick(() => {
                  this.scopeOverride = val;
                  this.config?.set("taskScope", val);
                  this.setupNativeFilterBridge();
                  this.render();
                });
              if (disabled) item.setDisabled(true);
            });
          }

          menu.addSeparator();

          const subtaskOpts = [
            ["all", "Subtasks: Include subtasks (All)", "list-tree"],
            ["topLevel", "Subtasks: Top-level checklists only", "list"],
            ["subtasksOnly", "Subtasks: Nested subtasks only", "corner-down-right"],
            ["hasSubtasks", "Subtasks: Parent tasks with subtasks", "folder-tree"]
          ];
          for (const [val, label, icon] of subtaskOpts) {
            menu.addItem((item) =>
              item
                .setTitle(label)
                .setIcon(icon)
                .setChecked(activeSubtask === val)
                .onClick(() => {
                  this.subtaskOverride = val;
                  this.config?.set("subtaskMode", val);
                  this.setupNativeFilterBridge();
                  this.render();
                })
            );
          }

          menu.addSeparator();
          menu.addItem((item) =>
            item
              .setTitle("Filter notes by property (Bases)...")
              .setIcon("sliders-horizontal")
              .onClick(() => this.triggerNativeToolbarButton(btn, "_allowNativeFilterClick"))
          );
        }
      });
    }

    currentCols() {
      const out = { task: true };
      for (const k of DEFAULT_COLUMN_ORDER) {
        const def = TASK_COLUMN_DEFS[k];
        if (!def?.toggleKey) continue;
        out[k] = k in this.colToggleOverrides
          ? this.colToggleOverrides[k]
          : this.getFlag(def.toggleKey, def.defaultVisible);
      }
      return out;
    }

    currentColumnOrder() {
      return this.colOrderOverride ?? parseColumnOrder(this.config?.get("taskColumnOrder"));
    }

    setColumnOrder(nextOrder) {
      const normalized = parseColumnOrder(nextOrder);
      this.colOrderOverride = normalized;
      this._localRenderOnlyUntil = Date.now() + 300;
      this.config?.set("taskColumnOrder", normalized.join(", "));
      this.setupNativePropertiesBridge();
      this.render();
    }

    moveColumnKey(colKey, delta) {
      const order = [...this.currentColumnOrder()];
      const idx = order.indexOf(colKey);
      if (idx < 0) return;
      const cols = this.currentCols();
      const visible = order.filter((k) => k === "task" || cols[k]);
      const vIdx = visible.indexOf(colKey);
      const targetKey = visible[vIdx + delta];
      if (!targetKey) return;
      const targetIdx = order.indexOf(targetKey);
      order.splice(idx, 1);
      order.splice(targetIdx, 0, colKey);
      this.setColumnOrder(order);
    }

    openPropertiesPopout(anchorBtn, ev) {
      const menu = new Menu();
      if (typeof menu.setUseNativeMenu === "function") menu.setUseNativeMenu(false);
      if (anchorBtn && typeof menu.setParentElement === "function") menu.setParentElement(anchorBtn);
      menu.dom?.addClass("bases-toolbar-menu", "bases-toolbar-properties-menu", "btr-native-props-menu");

      for (const k of DEFAULT_COLUMN_ORDER) {
        menu.addItem((item) => item.setTitle(TASK_COLUMN_DEFS[k]?.label || k));
      }
      menu.addItem((item) => item.setTitle("Reset column order"));
      menu.addItem((item) => item.setTitle("Base properties"));

      const rect = anchorBtn?.getBoundingClientRect?.();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 });
      } else if (ev) {
        menu.showAtMouseEvent(ev);
      } else {
        menu.showAtPosition({ x: 80, y: 80 });
      }

      if (!menu.scrollEl) return;
      menu.scrollEl.empty();

      const container = menu.scrollEl.createDiv({ cls: "bases-toolbar-menu-container" });
      let filterText = "";
      const searchWrap = container.createDiv({ cls: "search-input-container mod-raised" });
      const searchInput = searchWrap.createEl("input", {
        type: "search",
        attr: { placeholder: "Search properties...", "aria-label": "Search properties", spellcheck: "false" }
      });

      const itemsHost = container.createDiv({ cls: "bases-toolbar-items" });
      const propGroup = itemsHost.createDiv({ cls: "suggestion-group", attr: { "data-group": "properties" } });
      const actionGroup = itemsHost.createDiv({ cls: "suggestion-group", attr: { "data-group": "actions" } });

      let suppressNextClick = false;
      let activeDragCleanup = null;

      propGroup.addEventListener("click", (clickEv) => {
        if (suppressNextClick) {
          suppressNextClick = false;
          clickEv.preventDefault();
          clickEv.stopPropagation();
        }
      }, true);

      propGroup.addEventListener("mousedown", (downEv) => {
        if (downEv.button !== 0 || downEv.target?.closest?.("input")) return;
        const rowEl = downEv.target?.closest?.(".btr-native-prop-row[data-prop-col]");
        if (!rowEl || propGroup.children.length < 2) return;

        const win = downEv.view || window;
        const immediateHandle = !!downEv.target?.closest?.(".btr-native-prop-grip, .bases-toolbar-menu-item-info-icon");
        const threshold = immediateHandle ? 2 : 5;
        const startY = downEv.clientY;
        let dragging = false;

        if (immediateHandle) downEv.preventDefault();

        const cleanup = () => {
          win.removeEventListener("mousemove", onMove);
          win.removeEventListener("mouseup", onUp);
          win.removeEventListener("blur", cleanup);
          rowEl.classList.remove("btr-native-prop-dragging");
          propGroup.classList.remove("is-dragging-list");
          activeDragCleanup = null;
        };
        if (activeDragCleanup) activeDragCleanup();
        activeDragCleanup = cleanup;

        const onMove = (moveEv) => {
          if (!propGroup.isConnected) {
            cleanup();
            return;
          }
          if (!dragging) {
            if (Math.abs(moveEv.clientY - startY) < threshold) return;
            dragging = true;
            suppressNextClick = true;
            rowEl.classList.add("btr-native-prop-dragging");
            propGroup.classList.add("is-dragging-list");
          }
          moveEv.preventDefault();
          let prev = rowEl.previousElementSibling;
          while (prev) {
            const rect = prev.getBoundingClientRect();
            if (moveEv.clientY < rect.top + rect.height * 0.5) {
              propGroup.insertBefore(rowEl, prev);
              prev = rowEl.previousElementSibling;
            } else {
              break;
            }
          }
          let next = rowEl.nextElementSibling;
          while (next) {
            const rect = next.getBoundingClientRect();
            if (moveEv.clientY > rect.top + rect.height * 0.5) {
              propGroup.insertBefore(next, rowEl);
              next = rowEl.nextElementSibling;
            } else {
              break;
            }
          }
        };

        const onUp = () => {
          const didDrag = dragging;
          cleanup();
          if (!didDrag) return;
          win.setTimeout(() => {
            suppressNextClick = false;
          }, 0);
          const visibleDomOrder = Array.from(propGroup.children)
            .map((el) => el.dataset?.propCol)
            .filter(Boolean);
          const fullOrder = [...this.currentColumnOrder()];
          const visSet = new Set(visibleDomOrder);
          let vi = 0;
          const nextOrder = fullOrder.map((k) => (visSet.has(k) ? visibleDomOrder[vi++] : k));
          if (nextOrder.join(",") !== fullOrder.join(",")) {
            this.setColumnOrder(nextOrder);
            renderList();
          }
        };

        win.addEventListener("mousemove", onMove);
        win.addEventListener("mouseup", onUp);
        win.addEventListener("blur", cleanup);
      });

      const renderList = () => {
        if (activeDragCleanup) activeDragCleanup();
        propGroup.empty();
        actionGroup.empty();
        const cols = this.currentCols();
        const order = this.currentColumnOrder();
        const needle = filterText.trim().toLowerCase();
        const orderChanged = order.join(",") !== DEFAULT_COLUMN_ORDER.join(",");

        for (const key of order) {
          const def = TASK_COLUMN_DEFS[key];
          if (!def) continue;
          if (needle && !def.label.toLowerCase().includes(needle) && !key.toLowerCase().includes(needle)) continue;

          const isVisible = key === "task" || !!cols[key];
          const rowEl = propGroup.createDiv({
            cls: `suggestion-item bases-toolbar-menu-item btr-native-prop-row${isVisible ? "" : " mod-hidden"}`,
            attr: { "data-prop-col": key }
          });

          const checkboxEl = rowEl.createEl("input", {
            type: "checkbox",
            cls: "btr-native-prop-checkbox",
            attr: { "aria-label": def.toggleKey ? (isVisible ? `Hide ${def.label}` : `Show ${def.label}`) : `${def.label} always visible` }
          });
          checkboxEl.checked = isVisible;
          if (!def.toggleKey) {
            checkboxEl.disabled = true;
            applyObsidianTooltip(checkboxEl, "Task column is always visible");
          }

          const infoEl = rowEl.createDiv({ cls: "bases-toolbar-menu-item-info" });
          const typeIconEl = infoEl.createDiv({ cls: "bases-toolbar-menu-item-info-icon" });
          setIcon(typeIconEl, def.icon || "list");
          infoEl.createDiv({ cls: "bases-toolbar-menu-item-name", text: def.label });

          const gripEl = rowEl.createDiv({
            cls: "clickable-icon grip-handle btr-native-prop-grip",
            attr: { "aria-label": "Drag to reorder" }
          });
          setIcon(gripEl, "grip-vertical");
          applyObsidianTooltip(gripEl, "Drag to reorder");

          if (def.toggleKey) {
            const toggleCol = (clickEv) => {
              clickEv.stopPropagation();
              const nextVal = !isVisible;
              this.colToggleOverrides[key] = nextVal;
              this._localRenderOnlyUntil = Date.now() + 300;
              this.config?.set(def.toggleKey, nextVal);
              this.render();
              renderList();
            };
            checkboxEl.addEventListener("click", (clickEv) => {
              toggleCol(clickEv);
            });
            rowEl.addEventListener("click", (clickEv) => {
              if (clickEv.target === checkboxEl || gripEl.contains(clickEv.target)) return;
              toggleCol(clickEv);
            });
          }
        }

        const resetRow = actionGroup.createDiv({
          cls: `suggestion-item bases-toolbar-menu-item btr-native-prop-row${orderChanged ? "" : " is-disabled"}`
        });
        const resetInfo = resetRow.createDiv({ cls: "bases-toolbar-menu-item-info" });
        const resetIcon = resetInfo.createDiv({ cls: "bases-toolbar-menu-item-info-icon" });
        setIcon(resetIcon, "rotate-ccw");
        resetInfo.createDiv({ cls: "bases-toolbar-menu-item-name", text: "Reset column order" });
        if (orderChanged) {
          resetRow.addEventListener("click", () => {
            this.setColumnOrder(DEFAULT_COLUMN_ORDER);
            renderList();
          });
        }

        if (anchorBtn) {
          const nativeRow = actionGroup.createDiv({ cls: "suggestion-item bases-toolbar-menu-item btr-native-prop-row" });
          const nativeInfo = nativeRow.createDiv({ cls: "bases-toolbar-menu-item-info" });
          const nativeIcon = nativeInfo.createDiv({ cls: "bases-toolbar-menu-item-info-icon" });
          setIcon(nativeIcon, "sliders-horizontal");
          nativeInfo.createDiv({ cls: "bases-toolbar-menu-item-name", text: "Base properties (Bases)..." });
          nativeRow.addEventListener("click", () => {
            menu.hide();
            this.triggerNativeToolbarButton(anchorBtn, "_allowNativePropsClick");
          });
        }
      };

      searchInput.addEventListener("input", () => {
        filterText = searchInput.value;
        renderList();
      });
      searchInput.addEventListener("focus", () => container.addClass("has-input-focus"));
      searchInput.addEventListener("blur", () => container.removeClass("has-input-focus"));

      renderList();
      window.setTimeout(() => searchInput.focus(), 0);
    }

    setupNativePropertiesBridge() {
      const orderChanged = this.currentColumnOrder().join(",") !== DEFAULT_COLUMN_ORDER.join(",");
      const basesRoot = this.rootEl.closest(".bases-view")?.parentElement;
      const btn = basesRoot?.querySelector(".bases-toolbar-properties-menu :is([role=button], .text-icon-button, button)");
      if (!btn || this.nativePropsBtn === btn) {
        if (this.nativePropsBtn) {
          this.nativePropsBtn.classList.toggle("is-active", orderChanged);
        }
        return;
      }
      if (this.nativePropsBtn && this.nativePropsClickHandler) {
        this.nativePropsBtn.removeEventListener("click", this.nativePropsClickHandler, true);
      }
      const handler = (ev) => {
        if (this._allowNativePropsClick) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        this.openPropertiesPopout(btn, ev);
      };
      btn.addEventListener("click", handler, true);
      this.nativePropsBtn = btn;
      this.nativePropsClickHandler = handler;
      btn.classList.toggle("is-active", orderChanged);
    }

    setupNativeSearchBridge() {
      const basesRoot = this.rootEl.closest(".bases-view")?.parentElement;
      const btn = basesRoot?.querySelector(".bases-toolbar-search :is([role=button], .text-icon-button)");
      if (!btn || this.nativeSearchBtn === btn) {
        if (this.nativeSearchBtn) {
          this.nativeSearchBtn.classList.toggle("is-active", !!(this.searchOpen || this.searchQuery));
        }
        return;
      }
      if (this.nativeSearchBtn && this.nativeSearchClickHandler) {
        this.nativeSearchBtn.removeEventListener("click", this.nativeSearchClickHandler, true);
      }
      const handler = (ev) => {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        if (this.searchOpen) {
          this.searchOpen = false;
          this.searchQuery = "";
          this.render();
          return;
        }
        this.searchOpen = true;
        this.render();
        const input = this.rootEl.querySelector(".btr-native-search");
        if (input) {
          input.focus();
          input.select();
        }
      };
      btn.addEventListener("click", handler, true);
      this.nativeSearchBtn = btn;
      this.nativeSearchClickHandler = handler;
      btn.classList.toggle("is-active", !!(this.searchOpen || this.searchQuery));
    }

    onDataUpdated() {
      if (this.hasLoadedOnce && this._localRenderOnlyUntil && Date.now() < this._localRenderOnlyUntil) {
        this._localRenderOnlyUntil = 0;
        return;
      }
      this._localRenderOnlyUntil = 0;
      this.statusOverride = null;
      this.scopeOverride = null;
      this.subtaskOverride = null;
      this.groupOverride = null;
      this.sortOverride = null;
      this.sortDescOverride = null;
      this.colOrderOverride = null;
      this.colToggleOverrides = {};
      this.scheduleReload(this.hasLoadedOnce ? 40 : 0);
    }

    scheduleReload(delay = 40) {
      if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
      if (delay <= 0) {
        this.reloadTimer = null;
        this.reload();
        return;
      }
      this.reloadTimer = window.setTimeout(() => {
        this.reloadTimer = null;
        this.reload();
      }, delay);
    }

    getOpt(key, validMap, fallback) {
      const val = this.config?.get(key);
      return typeof val === "string" && (!validMap || val in validMap) ? val : fallback;
    }

    getFlag(key, fallback) {
      const val = this.config?.get(key);
      return typeof val === "boolean" ? val : fallback;
    }

    async reload() {
      const gen = ++this.generation;
      const rawGrouped = Array.isArray(this.data?.groupedData) && this.data.groupedData.length
        ? this.data.groupedData
        : [{ hasKey: () => false, key: null, entries: this.data?.data ?? [] }];

      const seenPaths = new Set();
      const bucketTasks = rawGrouped.map(async (grp) => {
        const hasKey = typeof grp.hasKey === "function" ? grp.hasKey() : false;
        const groupLabel = hasKey ? formatBaseGroupKey(grp.key) : "";
        const entries = (grp.entries || []).filter((e) => e?.file instanceof TFile && e.file.extension === "md");
        const perFile = await Promise.all(
          entries.map((entry) => {
            seenPaths.add(entry.file.path);
            return this.readTasksForFile(entry.file, entry);
          })
        );
        const bucketRows = perFile.flat();
        return { hasKey, keyVal: grp.key ?? null, label: groupLabel, rows: bucketRows };
      });

      const buckets = await Promise.all(bucketTasks);
      if (gen !== this.generation) return;

      const allRows = buckets.flatMap((b) => b.rows);
      for (const cachedPath of [...this.fileCache.keys()]) {
        if (!seenPaths.has(cachedPath)) this.fileCache.delete(cachedPath);
      }

      this.hasLoadedOnce = true;
      this.trackedPaths = seenPaths;
      this.baseBuckets = buckets;
      this.allRows = allRows;

      const prevById = this.byId;
      this.byId = new Map(allRows.map((r) => [r.id, r]));
      for (const id of [...this.selected]) {
        const cur = this.byId.get(id);
        const prev = prevById.get(id);
        if (!cur || cur.raw !== prev?.raw) {
          this.selected.delete(id);
          if (this.lastSelectedId === id) this.lastSelectedId = null;
        }
      }

      this.render();
    }

    async readTasksForFile(file, entry) {
      const cache = this.app.metadataCache.getFileCache(file);
      const listItems = (cache?.listItems ?? []).filter((li) => li.task !== undefined);
      if (!listItems.length) return [];
      const cached = this.fileCache.get(file.path);
      if (cached && cached.mtime === file.stat.mtime && cached.size === file.stat.size && cached.meta === cache) {
        return cached.rows.map((r) => (r.entry === entry ? r : { ...r, entry }));
      }
      const content = await this.app.vault.cachedRead(file);
      const rows = extractChecklistRows(file, content, listItems, cache?.headings ?? [], entry);
      this.fileCache.set(file.path, { mtime: file.stat.mtime, size: file.stat.size, meta: cache, rows });
      return rows;
    }

    getActiveBaseProperties(showNote) {
      const order = typeof this.config?.getOrder === "function" ? this.config.getOrder() : [];
      if (!Array.isArray(order)) return [];
      return order.filter((propId) => {
        if (!propId || typeof propId !== "string") return false;
        if (showNote && (propId === "file.name" || propId === "file.basename")) return false;
        return true;
      });
    }

    render() {
      const today = todayIso();
      const showQuickBar = this.getFlag("showQuickBar", this.plugin.settings.defaultShowQuickBar);
      const configuredStatus = this.getOpt("status", { open: 1, done: 1, today: 1, week: 1, overdue: 1, all: 1 }, "open");
      const activeStatus = this.statusOverride ?? configuredStatus;
      const taskScope = this.currentTaskScope();
      const subtaskMode = this.currentSubtaskMode();
      const hostPath = this.getHostFilePath();
      const taskGroupBy = this.currentTaskGroupBy();
      const sortKey = this.currentTaskSort();
      const sortDesc = this.currentTaskSortDesc();
      const useMarkdown = this.getFlag("renderMarkdown", this.plugin.settings.renderMarkdown);

      const cols = this.currentCols();
      const orderedKeys = this.currentColumnOrder();
      const activeCols = orderedKeys.filter((k) => k === "task" || cols[k]);

      const baseProps = this.getActiveBaseProperties(cols.note);
      const tokens = this.searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
      const scopedAllRows = this.allRows.filter((r) => this.matchesScopeAndSubtasks(r, taskScope, subtaskMode, hostPath));
      const scopedNotePaths = new Set(scopedAllRows.map((r) => r.path));
      const queryMatchedAll = scopedAllRows.filter((r) => matchesQuery(r, tokens));

      const statusCounts = {
        all: queryMatchedAll.length,
        open: queryMatchedAll.filter((r) => matchesStatusFilter(r, "open", today)).length,
        done: queryMatchedAll.filter((r) => matchesStatusFilter(r, "done", today)).length,
        today: queryMatchedAll.filter((r) => matchesStatusFilter(r, "today", today)).length,
        week: queryMatchedAll.filter((r) => matchesStatusFilter(r, "week", today)).length,
        overdue: queryMatchedAll.filter((r) => matchesStatusFilter(r, "overdue", today)).length
      };

      const searchInputActive = this.rootEl.querySelector(".btr-native-search") === activeDocument.activeElement;
      const searchCursor = searchInputActive ? this.rootEl.querySelector(".btr-native-search")?.selectionStart : null;

      const frag = createFragment();

      const scrollEl = frag.createDiv({ cls: "btr-native-scroll" });
      if (this.selected.size > 0) scrollEl.addClass("btr-native-has-selection");

      const table = scrollEl.createEl("table", { cls: "btr-native-table" });
      const thead = table.createEl("thead");
      const showQuickRow = showQuickBar || this.searchOpen || this.searchQuery;
      const quickTr = showQuickRow ? thead.createEl("tr", { cls: "btr-native-quickbar-tr" }) : null;
      const theadRow = thead.createEl("tr", { cls: "btr-native-head-tr" });

      const selectTh = theadRow.createEl("th", { cls: "btr-native-col-select" });
      applyObsidianTooltip(selectTh, "Select rows for bulk actions");
      selectTh.createEl("input", {
        type: "checkbox",
        cls: "btr-native-select-all",
        attr: { "aria-label": "Select all visible tasks" }
      });
      const doneTh = theadRow.createEl("th", { cls: "btr-native-col-done" });
      applyObsidianTooltip(doneTh, "Complete / reopen task");
      const doneHdrIcon = doneTh.createSpan({ cls: "btr-native-done-hdr" });
      setIcon(doneHdrIcon, "check-circle");

      for (const colKey of activeCols) {
        const def = TASK_COLUMN_DEFS[colKey];
        if (!def) continue;
        let th;
        if (def.sortKey) {
          th = this.renderSortableHeader(theadRow, def.headerLabel, def.sortKey, sortKey, sortDesc, def.headerCls);
        } else {
          th = theadRow.createEl("th", { text: def.headerLabel, cls: def.headerCls || "" });
        }
        th.dataset.colKey = colKey;
      }
      this.setupHeaderDragReorder(theadRow);

      for (const propId of baseProps) {
        const displayName = this.config?.getDisplayName?.(propId) || propId.replace(/^(note|file|formula)\./, "");
        theadRow.createEl("th", { text: displayName, cls: "btr-native-col-prop" });
      }

      const totalCols = 2 + activeCols.length + baseProps.length;
      if (quickTr) {
        this.renderQuickBar(quickTr, activeStatus, statusCounts, showQuickBar, totalCols);
      }

      const tbody = table.createEl("tbody");
      const newShownIds = [];
      const visibleGroupIds = [];
      let anchorTr = null;
      let fallbackAnchorTr = null;
      let totalMatched = 0;

      // Aggregate per-note task progress across all tasks in each note (independent of Open/Today filter)
      const noteInfosByPath = new Map();
      const scopedUniqueRows = [];
      for (const r of this.byId.values()) {
        if (!this.matchesScopeAndSubtasks(r, taskScope, subtaskMode, hostPath)) continue;
        scopedUniqueRows.push(r);
        if (taskGroupBy === "note") {
          let list = noteInfosByPath.get(r.path);
          if (!list) {
            list = [];
            noteInfosByPath.set(r.path, list);
          }
          list.push(r.info);
        }
      }
      const noteProgressCache = new Map();
      const getNoteProgress = (path) => {
        if (!noteProgressCache.has(path)) {
          noteProgressCache.set(path, computeNoteProgress(noteInfosByPath.get(path) ?? [], today));
        }
        return noteProgressCache.get(path);
      };

      let tableHasOverdue = false;
      let tableHasNextDue = false;
      if (taskGroupBy === "note") {
        for (const r of scopedUniqueRows) {
          if (!matchesStatusFilter(r, activeStatus, today) || !matchesQuery(r, tokens)) continue;
          const p = getNoteProgress(r.path);
          if (p.overdue > 0) tableHasOverdue = true;
          if (p.nextDue) tableHasNextDue = true;
        }
      }

      const hasNativeGrouping = this.baseBuckets.length > 1 || (this.baseBuckets.length === 1 && this.baseBuckets[0].hasKey);

      for (let bIdx = 0; bIdx < this.baseBuckets.length; bIdx++) {
        const bucket = this.baseBuckets[bIdx];
        const filteredBucket = bucket.rows.filter(
          (r) =>
            this.matchesScopeAndSubtasks(r, taskScope, subtaskMode, hostPath) &&
            matchesStatusFilter(r, activeStatus, today) &&
            matchesQuery(r, tokens)
        );
        if (!filteredBucket.length && hasNativeGrouping) continue;

        const sortedBucket = sortTaskRows(filteredBucket, sortKey, sortDesc);
        totalMatched += sortedBucket.length;

        const baseGroupId = `base:${bIdx}:${bucket.label}`;
        const baseCollapsed = hasNativeGrouping && this.collapsedGroups.has(baseGroupId);

        if (hasNativeGrouping) {
          visibleGroupIds.push(baseGroupId);
          const baseGrpTr = tbody.createEl("tr", { cls: "btr-native-base-group-row" });
          baseGrpTr.dataset.groupToggle = baseGroupId;
          const baseChevTd = baseGrpTr.createEl("td", { cls: "btr-native-col-select btr-native-group-chev-cell" });
          const chev = baseChevTd.createSpan({ cls: "btr-native-group-chevron" });
          setIcon(chev, baseCollapsed ? "chevron-right" : "chevron-down");
          const baseGrpTd = baseGrpTr.createEl("td", { attr: { colspan: String(Math.max(1, totalCols - 1)) } });
          const labelSpan = baseGrpTd.createSpan();
          if (bucket.hasKey && bucket.keyVal && typeof bucket.keyVal.renderTo === "function") {
            try {
              bucket.keyVal.renderTo(labelSpan, this.app.renderContext ?? { hoverPopover: null });
            } catch (_) {
              labelSpan.setText(bucket.label || "Empty");
            }
          }
          if (!labelSpan.hasChildNodes() && !labelSpan.textContent) {
            labelSpan.setText(bucket.label || "Empty");
          }
          baseGrpTd.createSpan({ cls: "btr-native-group-badge", text: String(sortedBucket.length) });
        }

        if (baseCollapsed) continue;

        const taskGroups = groupTaskRows(sortedBucket, taskGroupBy, today);
        for (const tGroup of taskGroups) {
          const taskGroupId = `${baseGroupId}|task:${taskGroupBy}:${tGroup.key}`;
          const taskCollapsed = taskGroupBy !== "none" && this.collapsedGroups.has(taskGroupId);
          if (taskGroupBy !== "none") {
            visibleGroupIds.push(taskGroupId);
            const grpTr = tbody.createEl("tr", { cls: "btr-native-group-row" });
            grpTr.dataset.groupToggle = taskGroupId;
            const grpChevTd = grpTr.createEl("td", { cls: "btr-native-col-select btr-native-group-chev-cell" });
            const chev = grpChevTd.createSpan({ cls: "btr-native-group-chevron" });
            setIcon(chev, taskCollapsed ? "chevron-right" : "chevron-down");
            const grpTd = grpTr.createEl("td", { attr: { colspan: String(Math.max(1, totalCols - 1)) } });
            const inner = grpTd.createDiv({ cls: "btr-native-group-inner" });
            const main = inner.createDiv({ cls: "btr-native-group-main" });
            const firstRow = tGroup.rows[0];
            if (taskGroupBy === "note" && firstRow?.path) {
              const link = main.createEl("a", {
                cls: "internal-link btr-native-group-link",
                text: tGroup.label,
                href: firstRow.path
              });
              link.setAttribute("data-href", firstRow.path);
              main.createSpan({ cls: "btr-native-group-badge", text: String(tGroup.rows.length) });
              const prog = getNoteProgress(firstRow.path);
              if (prog.total > 0) {
                this.renderGroupProgress(inner, prog, today, {
                  showOverdueCol: tableHasOverdue,
                  showNextCol: tableHasNextDue
                });
              }
            } else if (taskGroupBy === "heading" && firstRow?.path) {
              const link = main.createEl("a", {
                cls: "internal-link btr-native-group-link",
                text: firstRow.note,
                href: firstRow.path
              });
              link.setAttribute("data-href", firstRow.path);
              main.createSpan({ text: firstRow.heading ? ` \u203A ${firstRow.heading}` : " (No heading)" });
              main.createSpan({ cls: "btr-native-group-badge", text: String(tGroup.rows.length) });
            } else {
              main.createSpan({ text: tGroup.label });
              main.createSpan({ cls: "btr-native-group-badge", text: String(tGroup.rows.length) });
            }
          }
          if (taskCollapsed) continue;
          for (const row of tGroup.rows) {
            newShownIds.push(row.id);
            const tr = this.renderTaskRow(tbody, row, { today, activeCols, baseProps, useMarkdown });
            if (this.selected.has(row.id)) {
              fallbackAnchorTr = tr;
              if (row.id === this.lastSelectedId) anchorTr = tr;
            }
          }
        }
      }

      this.shownIds = newShownIds;

      if (totalMatched === 0) {
        scrollEl.createDiv({
          cls: "btr-native-empty",
          text: this.allRows.length
            ? "No checklist tasks match the current filter."
            : "No checklist tasks found in the notes selected by this base."
        });
      }

      const collapseSlot = frag.querySelector(".btr-native-collapse-slot");
      if (collapseSlot && visibleGroupIds.length > 0) {
        const allCollapsed = visibleGroupIds.every((id) => this.collapsedGroups.has(id));
        const toggleBtn = collapseSlot.createEl("button", {
          type: "button",
          cls: "clickable-icon btr-native-collapse-btn",
          attr: { "aria-label": allCollapsed ? "Expand all groups" : "Collapse all groups" }
        });
        setIcon(toggleBtn, allCollapsed ? "chevrons-up-down" : "chevrons-down-up");
        applyObsidianTooltip(toggleBtn, allCollapsed ? "Expand all groups" : "Collapse all groups");
        toggleBtn.addEventListener("click", () => {
          if (allCollapsed) {
            this.collapsedGroups.clear();
          } else {
            for (const gid of visibleGroupIds) this.collapsedGroups.add(gid);
          }
          this.render();
        });
      }

      // Update count in quickbar if present
      const countEl = frag.querySelector(".btr-native-meta-count");
      if (countEl) {
        countEl.setText(`${totalMatched} ${totalMatched === 1 ? "task" : "tasks"} \xB7 ${scopedNotePaths.size} ${scopedNotePaths.size === 1 ? "note" : "notes"}`);
      }

      const effectiveAnchorTr = anchorTr || fallbackAnchorTr;
      let bulkBarRefs = null;
      if (this.selected.size > 0) {
        bulkBarRefs = this.renderBulkBar(frag);
        const scrollFirstChild = scrollEl;
        if (scrollFirstChild?.parentNode === frag) {
          frag.insertBefore(bulkBarRefs.host, scrollFirstChild);
        }
      }

      const prevScrollTop = this.rootEl.scrollTop || 0;
      const prevScrollLeft = this.rootEl.scrollLeft || 0;
      this.rootEl.replaceChildren(frag);
      if (prevScrollTop > 0) this.rootEl.scrollTop = prevScrollTop;
      if (prevScrollLeft > 0) this.rootEl.scrollLeft = prevScrollLeft;
      if (bulkBarRefs) {
        this.positionBulkBar(bulkBarRefs, effectiveAnchorTr);
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(() => {
            if (bulkBarRefs.bar.isConnected) {
              this.positionBulkBar(bulkBarRefs, effectiveAnchorTr);
            }
          });
        }
      }
      this.syncSelectAllCheckbox();
      this.setupNativeSearchBridge();
      this.setupNativeGroupBridge();
      this.setupNativeSortBridge();
      this.setupNativeFilterBridge();
      this.setupNativePropertiesBridge();

      if (searchInputActive) {
        const input = this.rootEl.querySelector(".btr-native-search");
        if (input) {
          input.focus();
          const pos = typeof searchCursor === "number" ? searchCursor : input.value.length;
          input.setSelectionRange(pos, pos);
        }
      }
    }

    renderQuickBar(quickTr, activeStatus, counts, showFullBar = true, totalCols = 2) {
      const togTh = quickTr.createEl("th", { cls: "btr-native-col-select btr-native-quickbar-togcell" });
      if (showFullBar) {
        togTh.createSpan({ cls: "btr-native-collapse-slot" });
      }
      const mainTh = quickTr.createEl("th", {
        cls: "btr-native-quickbar-cell",
        attr: { colspan: String(Math.max(1, totalCols - 1)) }
      });
      const bar = mainTh.createDiv({ cls: "btr-native-quickbar" });
      if (showFullBar) {
        const pills = bar.createDiv({ cls: "btr-native-pills" });

        const statusDefs = [
          { id: "open", label: "Open", icon: "circle-dashed-check", fallbackIcon: "circle-dashed" },
          { id: "today", label: "Today", icon: "calendar-1" },
          { id: "week", label: "Next 7 days", icon: "calendar-days" },
          { id: "overdue", label: "Overdue", icon: "circle-exclamation-point", fallbackIcon: "circle-alert" },
          { id: "done", label: "Done", icon: "circle-check" },
          { id: "all", label: "All", icon: "list-todo" }
        ];

        for (const st of statusDefs) {
          const isActive = activeStatus === st.id;
          const btn = pills.createDiv({
            cls: isActive ? "text-icon-button btr-native-pill is-active" : "text-icon-button btr-native-pill",
            attr: { role: "button", tabindex: "0", "aria-pressed": String(isActive) }
          });
          btn.dataset.status = st.id;
          const iconEl = btn.createSpan({ cls: "text-button-icon" });
          setIcon(iconEl, st.icon);
          if (st.fallbackIcon && iconEl.childElementCount === 0) {
            setIcon(iconEl, st.fallbackIcon);
          }
          btn.createSpan({ cls: "text-button-label", text: st.label });
          btn.createSpan({ cls: "btr-native-pill-count", text: String(counts[st.id] ?? 0) });
          const activateStatus = () => {
            this.statusOverride = st.id;
            this.config?.set("status", st.id);
            this.render();
          };
          btn.addEventListener("click", activateStatus);
          btn.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              activateStatus();
            }
          });
        }
      }

      if (this.searchOpen || this.searchQuery) {
        const searchWrap = bar.createDiv({ cls: "search-input-container btr-native-search-wrap" });
        const input = searchWrap.createEl("input", {
          type: "search",
          cls: "btr-native-search",
          attr: { placeholder: "Search tasks, #tags, notes...", "aria-label": "Search tasks", spellcheck: "false" }
        });
        input.value = this.searchQuery;
        input.addEventListener("input", () => {
          this.searchQuery = input.value;
          this.render();
        });
        input.addEventListener("keydown", (e) => {
          if (e.key === "Escape") {
            this.searchQuery = "";
            this.searchOpen = false;
            this.render();
          }
        });

        if (this.searchQuery) {
          const clr = searchWrap.createDiv({
            cls: "search-input-clear-button",
            attr: { "aria-label": "Clear search", role: "button", tabindex: "0" }
          });
          applyObsidianTooltip(clr, "Clear search");
          const onClear = () => {
            this.searchQuery = "";
            this.render();
            this.rootEl.querySelector(".btr-native-search")?.focus();
          };
          clr.addEventListener("click", onClear);
          clr.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onClear();
            }
          });
        }
      }

      if (showFullBar) {
        const right = bar.createDiv({ cls: "btr-native-quickbar-right" });
        right.createSpan({ cls: "btr-native-meta-count" });
      }
    }

    renderGroupProgress(container, prog, today, { showOverdueCol = false, showNextCol = false } = {}) {
      const cls = [
        "btr-native-group-stats",
        showOverdueCol ? "has-overdue" : "",
        showNextCol ? "has-next" : ""
      ].filter(Boolean).join(" ");
      const stats = container.createDiv({ cls });
      const wrap = stats.createSpan({ cls: "btr-native-group-progress" });
      if (prog.percent !== null) {
        wrap.createEl("progress", {
          cls: "btr-native-group-bar",
          attr: { max: "100", value: String(prog.percent) }
        });
        wrap.createSpan({ cls: "btr-native-group-pct", text: `${prog.percent}%` });
      }
      stats.createSpan({
        cls: `btr-native-group-stat${prog.percent === 100 ? " is-complete" : ""}`,
        text: `${prog.done}/${prog.total} done`
      });
      stats.createSpan({ cls: "btr-native-group-stat", text: `${prog.open} open` });
      if (showOverdueCol) {
        if (prog.overdue > 0) {
          stats.createSpan({ cls: "btr-native-group-stat is-overdue", text: `${prog.overdue} overdue` });
        } else {
          stats.createSpan({ cls: "btr-native-group-stat" });
        }
      }
      if (showNextCol) {
        const nextWrap = stats.createSpan({ cls: "btr-native-group-next" });
        if (prog.nextDue) {
          const dueCls =
            prog.nextDue < today
              ? "is-overdue"
              : prog.nextDue === today
                ? "is-today"
                : prog.nextDue <= addDaysIso(today, 7)
                  ? "is-week"
                  : "";
          nextWrap.createSpan({ cls: "btr-native-group-next-lbl", text: "Next" });
          nextWrap.createSpan({ cls: `btr-native-date-pill ${dueCls}`.trim(), text: prog.nextDue });
        }
      }
    }

    updateFloatPosStyle(pos) {
      const doc = this.rootEl?.ownerDocument || activeDocument;
      if (!doc?.head) return;
      if (!pos) {
        if (this.floatPosStyleEl) this.floatPosStyleEl.textContent = "";
        return;
      }
      if (!this.floatPosStyleEl || !this.floatPosStyleEl.isConnected) {
        this.floatPosStyleEl = doc.head.querySelector(`style[data-btr-float="${this.viewInstanceId}"]`) ||
          doc.head.createEl("style", { attr: { "data-btr-float": this.viewInstanceId } });
      }
      this.floatPosStyleEl.textContent =
        `.btr-native-view[data-btr-view-id="${this.viewInstanceId}"] .btr-native-bulkbar-host .btr-native-bulkbar {` +
        ` inset-inline-start: ${Math.round(pos.left)}px; top: ${Math.round(pos.top)}px; }`;
    }

    positionBulkBar(bulkBarRefs, effectiveAnchorTr) {
      const { host, bar } = bulkBarRefs;
      const viewRect = this.rootEl?.getBoundingClientRect?.();
      const barRect = bar?.getBoundingClientRect?.();
      if (!viewRect || viewRect.width <= 0 || !barRect) return false;

      const viewW = this.rootEl.clientWidth || viewRect.width;
      const viewH = this.rootEl.clientHeight || viewRect.height;
      const barW = barRect.width || 440;
      const barH = barRect.height || 38;

      if (this.customFloatPos) {
        host.classList.add("is-custom-pos");
        const maxX = Math.max(8, viewW - barW - 8);
        const maxY = Math.max(8, viewH - barH - 8);
        const left = Math.min(maxX, Math.max(8, this.customFloatPos.relX));
        const top = Math.min(maxY, Math.max(8, this.customFloatPos.relY));
        this.updateFloatPosStyle({ left, top });
        return true;
      }

      host.classList.remove("is-custom-pos");
      if (effectiveAnchorTr?.isConnected) {
        const hostRect = host.getBoundingClientRect();
        const rowRect = effectiveAnchorTr.getBoundingClientRect();
        const selectRect = effectiveAnchorTr.querySelector(".btr-native-col-select")?.getBoundingClientRect?.();
        const anchorLeftView = selectRect ? (selectRect.right - viewRect.left) : 30;
        const maxLeftHost = Math.max(8, (viewRect.left - hostRect.left) + viewW - barW - 8);
        const minLeftHost = (viewRect.left - hostRect.left) + 8;
        const targetLeftHost = (viewRect.left - hostRect.left) + anchorLeftView + 8;
        const left = Math.min(maxLeftHost, Math.max(minLeftHost, targetLeftHost));

        const winH = this.rootEl.ownerDocument?.defaultView?.innerHeight || viewRect.bottom;
        const visibleBottom = Math.min(viewRect.bottom, winH);
        const visibleTop = Math.max(viewRect.top, 0);
        const belowTop = (rowRect.bottom - hostRect.top) + 6;
        const aboveTop = (rowRect.top - hostRect.top) - barH - 6;
        const overflowsBottom = rowRect.bottom + 6 + barH > visibleBottom - 6;
        const fitsAbove = rowRect.top - visibleTop > barH + 40;
        const top = overflowsBottom && fitsAbove ? aboveTop : belowTop;

        this.updateFloatPosStyle({ left, top: Math.max(4, top) });
        return true;
      }

      const left = Math.max(8, this.rootEl.scrollLeft + Math.round((viewW - barW) / 2));
      const top = Math.max(8, this.rootEl.scrollTop + Math.min(80, Math.max(12, Math.round(viewH * 0.15))));
      this.updateFloatPosStyle({ left, top });
      return true;
    }

    renderBulkBar(parent) {
      if (this._floatDragCleanup) {
        this._floatDragCleanup();
        this._floatDragCleanup = null;
      }
      const isCustom = !!this.customFloatPos;
      const host = parent.createDiv({
        cls: `btr-native-bulkbar-host${isCustom ? " is-custom-pos" : ""}`
      });
      const bar = host.createDiv({ cls: "btr-native-bulkbar" });
      const grip = bar.createSpan({
        cls: "btr-native-bulkbar-grip",
        attr: { role: "button", tabindex: "0", "aria-label": "Drag to reposition (double-click to reset)" }
      });
      setIcon(grip, "grip-vertical");
      applyObsidianTooltip(grip, "Drag to reposition (double-click to reset)");
      grip.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        this.customFloatPos = null;
        this.updateFloatPosStyle(null);
        this.render();
      });
      grip.addEventListener("mousedown", (downEv) => {
        if (downEv.button !== 0) return;
        downEv.preventDefault();
        const win = downEv.view || window;
        const viewRect = this.rootEl.getBoundingClientRect();
        const barRect = bar.getBoundingClientRect();
        const offsetX = downEv.clientX - barRect.left;
        const offsetY = downEv.clientY - barRect.top;
        const viewW = this.rootEl.clientWidth || viewRect.width;
        const viewH = this.rootEl.clientHeight || viewRect.height;
        let dragging = false;

        const cleanup = () => {
          win.removeEventListener("mousemove", onMove);
          win.removeEventListener("mouseup", onUp);
          win.removeEventListener("blur", cleanup);
          bar.classList.remove("is-dragging");
          this._floatDragCleanup = null;
        };
        if (this._floatDragCleanup) this._floatDragCleanup();
        this._floatDragCleanup = cleanup;

        const onMove = (moveEv) => {
          if (!bar.isConnected) {
            cleanup();
            return;
          }
          if (!dragging) {
            if (Math.hypot(moveEv.clientX - downEv.clientX, moveEv.clientY - downEv.clientY) < 2) return;
            dragging = true;
            host.classList.add("is-custom-pos");
            bar.classList.add("is-dragging");
          }
          moveEv.preventDefault();
          const maxX = Math.max(8, viewW - barRect.width - 8);
          const maxY = Math.max(8, viewH - barRect.height - 8);
          const relX = Math.min(maxX, Math.max(8, (moveEv.clientX - viewRect.left) - offsetX));
          const relY = Math.min(maxY, Math.max(8, (moveEv.clientY - viewRect.top) - offsetY));
          this.customFloatPos = { relX, relY };
          this.updateFloatPosStyle({ left: relX, top: relY });
        };

        const onUp = () => {
          cleanup();
        };

        win.addEventListener("mousemove", onMove);
        win.addEventListener("mouseup", onUp);
        win.addEventListener("blur", cleanup);
      });
      bar.createSpan({ cls: "btr-native-bulkbar-label", text: `${this.selected.size} selected` });
      bar.createSpan({ cls: "btr-native-bulkbar-sep" });

      const addBtn = (label, icon, onClick) => {
        const btn = bar.createDiv({
          cls: "text-icon-button btr-native-bulk-btn",
          attr: { role: "button", tabindex: "0" }
        });
        const ic = btn.createSpan({ cls: "text-button-icon" });
        setIcon(ic, icon);
        btn.createSpan({ cls: "text-button-label", text: label });
        btn.addEventListener("click", onClick);
        btn.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick(e);
          }
        });
      };

      addBtn("Complete", "check", () => this.runBulkAction("done"));
      addBtn("Reopen", "rotate-ccw", () => this.runBulkAction("open"));
      bar.createSpan({ cls: "btr-native-bulkbar-sep" });
      addBtn("Due today", "calendar-check", () => this.runBulkAction("today"));
      addBtn("Set due...", "calendar", () => {
        new DatePickerModal(this.app, `Set due date (${this.selected.size} tasks)`, todayIso(), async (val) => {
          await this.applyToSelected({ type: "date", field: "due", value: val });
        }).open();
      });
      addBtn("Priority...", "flag", (ev) => this.openPriorityMenu(ev, this.getSelectedRows()));
      bar.createSpan({ cls: "btr-native-bulkbar-sep" });
      const clearBtn = bar.createDiv({
        cls: "clickable-icon btr-native-bulk-clear",
        attr: { role: "button", tabindex: "0", "aria-label": "Clear selection" }
      });
      setIcon(clearBtn, "x");
      applyObsidianTooltip(clearBtn, "Clear selection");
      const clearSelection = () => {
        this.clearSelectionState();
        this.render();
      };
      clearBtn.addEventListener("click", clearSelection);
      clearBtn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          clearSelection();
        }
      });
      return { host, bar };
    }

    renderSortableHeader(tr, label, key, activeSort, sortDesc, extraCls = "") {
      const isSorted = activeSort === key;
      const th = tr.createEl("th", { cls: `is-sortable${extraCls ? ` ${extraCls}` : ""}${isSorted ? " is-sorted" : ""}` });
      const inner = th.createSpan({ cls: "btr-native-th-inner" });
      inner.createSpan({ text: label });
      if (isSorted) {
        const iconSpan = inner.createSpan({ cls: "btr-native-sort-icon" });
        setIcon(iconSpan, sortDesc ? "arrow-down" : "arrow-up");
      }
      th.addEventListener("click", () => {
        const nextDesc = activeSort === key ? !sortDesc : key === "priority";
        this.sortOverride = key;
        this.sortDescOverride = nextDesc;
        this.config?.set("taskSort", key);
        this.config?.set("taskSortDesc", nextDesc);
        this.setupNativeSortBridge();
        this.render();
      });
      return th;
    }

    setupHeaderDragReorder(theadRow) {
      let suppressNextClick = false;
      theadRow.addEventListener("click", (ev) => {
        if (suppressNextClick) {
          suppressNextClick = false;
          ev.preventDefault();
          ev.stopPropagation();
        }
      }, true);

      theadRow.addEventListener("mousedown", (downEv) => {
        if (downEv.button !== 0) return;
        const srcTh = downEv.target?.closest?.("th[data-col-key]");
        if (!srcTh) return;
        const dragKey = srcTh.dataset.colKey;
        if (!dragKey) return;

        const win = downEv.view || window;
        const startX = downEv.clientX;
        let dragging = false;
        let slots = [];
        let srcIdx = -1;
        let lastTargetIdx = -1;

        const clearHighlight = () => {
          if (lastTargetIdx >= 0 && slots[lastTargetIdx]) {
            slots[lastTargetIdx].el.classList.remove("btr-native-th-drop-left", "btr-native-th-drop-right");
          }
        };

        const cleanup = () => {
          win.removeEventListener("mousemove", onMove);
          win.removeEventListener("mouseup", onUp);
          win.removeEventListener("blur", cleanup);
          clearHighlight();
          srcTh.classList.remove("btr-native-th-dragging");
          theadRow.classList.remove("btr-native-is-reordering");
        };

        const onMove = (moveEv) => {
          if (!theadRow.isConnected) {
            cleanup();
            return;
          }
          if (!dragging) {
            if (Math.abs(moveEv.clientX - startX) < 6) return;
            dragging = true;
            suppressNextClick = true;
            moveEv.preventDefault();
            slots = Array.from(theadRow.querySelectorAll("th[data-col-key]")).map((el) => {
              const r = el.getBoundingClientRect();
              return { key: el.dataset.colKey, el, right: r.right };
            });
            srcIdx = slots.findIndex((s) => s.key === dragKey);
            srcTh.classList.add("btr-native-th-dragging");
            theadRow.classList.add("btr-native-is-reordering");
          }
          moveEv.preventDefault();
          let targetIdx = slots.length - 1;
          for (let i = 0; i < slots.length; i++) {
            if (moveEv.clientX <= slots[i].right) {
              targetIdx = i;
              break;
            }
          }
          if (targetIdx !== lastTargetIdx) {
            clearHighlight();
            lastTargetIdx = targetIdx;
            if (targetIdx >= 0 && targetIdx !== srcIdx && slots[targetIdx]) {
              slots[targetIdx].el.classList.add(
                targetIdx < srcIdx ? "btr-native-th-drop-left" : "btr-native-th-drop-right"
              );
            }
          }
        };

        const onUp = () => {
          const didDrag = dragging;
          const targetIdx = lastTargetIdx;
          cleanup();
          if (!didDrag) return;
          win.setTimeout(() => {
            suppressNextClick = false;
          }, 0);
          if (targetIdx < 0 || targetIdx === srcIdx || !slots[targetIdx]) return;
          const toKey = slots[targetIdx].key;
          const order = [...this.currentColumnOrder()];
          const fromIdx = order.indexOf(dragKey);
          const toIdx = order.indexOf(toKey);
          if (fromIdx < 0 || toIdx < 0) return;
          const [moved] = order.splice(fromIdx, 1);
          order.splice(toIdx, 0, moved);
          this.setColumnOrder(order);
        };

        win.addEventListener("mousemove", onMove);
        win.addEventListener("mouseup", onUp);
        win.addEventListener("blur", cleanup);
      });
    }

    renderTaskRow(tbody, row, { today, activeCols, baseProps, useMarkdown }) {
      const info = row.info;
      const isSelected = this.selected.has(row.id);
      const tr = tbody.createEl("tr", {
        cls: [
          "btr-native-row",
          info.done ? "is-done" : "",
          info.cancelled ? "is-cancelled" : "",
          isSelected ? "is-selected" : ""
        ].filter(Boolean).join(" ")
      });
      tr.dataset.id = row.id;

      // Select checkbox
      const selectTd = tr.createEl("td", { cls: "btr-native-cell btr-native-col-select" });
      const selectCb = selectTd.createEl("input", {
        type: "checkbox",
        cls: "btr-native-select",
        attr: { "aria-label": "Select task" }
      });
      selectCb.checked = isSelected;

      // Done checkbox
      const doneTd = tr.createEl("td", { cls: "btr-native-cell btr-native-col-done" });
      const doneCb = doneTd.createEl("input", {
        type: "checkbox",
        cls: "task-list-item-checkbox",
        attr: { "aria-label": info.done ? "Mark task open" : "Mark task done" }
      });
      doneCb.checked = info.done;

      for (const colKey of activeCols) {
        this.renderDefaultCell(tr, row, colKey, { today, useMarkdown });
      }

      // Native Bases Properties from `order`
      for (const propId of baseProps) {
        const propTd = tr.createEl("td", { cls: "btr-native-cell btr-native-col-prop" });
        try {
          const val = row.entry?.getValue?.(propId);
          if (val !== undefined && val !== null) {
            if (typeof val.renderTo === "function") {
              val.renderTo(propTd, this.app.renderContext ?? { hoverPopover: null });
            } else {
              const str = val.toString?.() ?? String(val);
              if (str && str !== "null" && str !== "undefined") propTd.setText(str);
            }
          }
        } catch (_) {}
      }
      return tr;
    }

    renderDefaultCell(tr, row, colKey, { today, useMarkdown }) {
      const info = row.info;
      switch (colKey) {
        case "task": {
          const taskTd = tr.createEl("td", { cls: "btr-native-cell btr-native-col-task" });
          const taskWrap = taskTd.createDiv({ cls: "btr-native-task-wrap" });
          const mdEl = taskWrap.createDiv({ cls: "btr-native-task-md" });
          const displayText = info.text || "(empty task)";
          if (useMarkdown) {
            renderInlineMarkdownSync(mdEl, displayText);
          } else {
            mdEl.setText(displayText);
          }

          const actionsWrap = taskWrap.createDiv({ cls: "btr-native-task-actions" });

          const editBtn = actionsWrap.createEl("button", {
            type: "button",
            cls: "clickable-icon btr-native-row-action-btn btr-native-edit-btn",
            attr: { "aria-label": "Edit task" }
          });
          setIcon(editBtn, "pencil");
          applyObsidianTooltip(editBtn, "Edit task");

          const convertBtn = actionsWrap.createEl("button", {
            type: "button",
            cls: "clickable-icon btr-native-row-action-btn btr-native-convert-btn",
            attr: { "aria-label": "Convert to TaskNote" }
          });
          setIcon(convertBtn, "file-plus");
          applyObsidianTooltip(convertBtn, "Convert to TaskNote");
          break;
        }
        case "due":
          this.renderDateCell(tr, row, "due", info.dates.due, today);
          break;
        case "scheduled":
          this.renderDateCell(tr, row, "scheduled", info.dates.scheduled, today);
          break;
        case "priority": {
          const prioTd = tr.createEl("td", {
            cls: "btr-native-cell btr-native-col-priority btr-native-editable",
            attr: { "aria-label": "Edit priority" }
          });
          if (info.priority !== 2) {
            const pill = prioTd.createSpan({ cls: `btr-native-prio-pill btr-native-prio-${info.priority}` });
            if (PRIORITY_ICONS[info.priority]) {
              const ic = pill.createSpan({ cls: "btr-native-prio-icon" });
              setIcon(ic, PRIORITY_ICONS[info.priority]);
            }
            pill.createSpan({ cls: "btr-native-prio-label", text: PRIORITY_LABELS[info.priority] });
          } else {
            prioTd.createSpan({ cls: "btr-native-date-empty", text: "Set..." });
          }
          break;
        }
        case "tags": {
          const tagsTd = tr.createEl("td", { cls: "btr-native-cell btr-native-col-tags" });
          if (info.tags.length) {
            const wrap = tagsTd.createDiv({ cls: "btr-native-tags-list" });
            for (const tag of info.tags) {
              const tagEl = wrap.createSpan({ cls: "tag", text: `#${tag}` });
              tagEl.dataset.tagFilter = `#${tag}`;
            }
          }
          break;
        }
        case "recurrence":
          tr.createEl("td", { cls: "btr-native-cell btr-native-col-recurrence", text: info.recurrence || "" });
          break;
        case "note": {
          const noteTd = tr.createEl("td", { cls: "btr-native-cell btr-native-col-note" });
          noteTd.createEl("a", {
            cls: "internal-link btr-native-note-link",
            text: row.note,
            href: row.path
          });
          break;
        }
        case "heading":
          tr.createEl("td", { cls: "btr-native-cell btr-native-col-heading", text: row.heading });
          break;
      }
    }

    renderDateCell(tr, row, field, value, today) {
      const td = tr.createEl("td", {
        cls: "btr-native-cell btr-native-col-date btr-native-editable",
        attr: { "aria-label": `Edit ${field} date` }
      });
      td.dataset.dateField = field;
      if (value) {
        let bucketCls = "";
        if (field === "due" && !row.info.done) {
          if (value < today) bucketCls = "is-overdue";
          else if (value === today) bucketCls = "is-today";
          else if (value <= addDaysIso(today, 7)) bucketCls = "is-week";
        } else if (field === "scheduled" && !row.info.done && value === today) {
          bucketCls = "is-today";
        }
        td.createSpan({ cls: `btr-native-date-pill ${bucketCls}`.trim(), text: value });
      } else {
        td.createSpan({ cls: "btr-native-date-empty", text: "Set..." });
      }
    }

    setRowSelected(id, checked) {
      if (checked) {
        this.selected.delete(id);
        this.selected.add(id);
        this.lastSelectedId = id;
        this.customFloatPos = null;
      } else {
        this.selected.delete(id);
        if (this.lastSelectedId === id) {
          let prev = null;
          for (const k of this.selected) prev = k;
          this.lastSelectedId = prev;
          this.customFloatPos = null;
        }
      }
    }

    clearSelectionState() {
      this.selected.clear();
      this.lastSelectedId = null;
      this.customFloatPos = null;
      this.updateFloatPosStyle(null);
    }

    rowFromTarget(target) {
      const id = target?.closest?.("tr.btr-native-row")?.dataset?.id;
      return id ? this.byId.get(id) : null;
    }

    getSelectedRows() {
      return this.allRows.filter((r) => this.selected.has(r.id));
    }

    syncSelectAllCheckbox() {
      const el = this.rootEl.querySelector("input.btr-native-select-all");
      if (el) {
        el.checked = this.shownIds.length > 0 && this.shownIds.every((id) => this.selected.has(id));
      }
    }

    handleChange(ev) {
      const target = ev.target;
      if (!target) return;

      if (target.classList?.contains("btr-native-select-all")) {
        const checked = target.checked;
        if (checked) {
          for (const id of this.shownIds) this.selected.add(id);
          this.lastSelectedId = this.shownIds[0] || null;
          this.customFloatPos = null;
        } else {
          for (const id of this.shownIds) {
            this.selected.delete(id);
          }
          if (this.lastSelectedId && !this.selected.has(this.lastSelectedId)) {
            let prev = null;
            for (const k of this.selected) prev = k;
            this.lastSelectedId = prev;
            this.customFloatPos = null;
          }
        }
        this.render();
        return;
      }

      const row = this.rowFromTarget(target);
      if (!row) return;

      if (target.classList?.contains("btr-native-select")) {
        this.setRowSelected(row.id, target.checked);
        this.render();
        return;
      }

      if (target.classList?.contains("task-list-item-checkbox")) {
        target.disabled = true;
        const mut = target.checked ? { type: "done", today: todayIso() } : { type: "open" };
        this.plugin.editRows([row], mut).then(() => this.scheduleReload(0));
      }
    }

    handleClick(ev) {
      const target = ev.target;
      if (!target) return;

      // Clickable internal link inside a group header (opens note instead of toggling collapse)
      const grpLink = target.closest?.("tr[data-group-toggle] a.internal-link");
      if (grpLink) {
        ev.preventDefault();
        const href = grpLink.getAttribute("data-href") || grpLink.getAttribute("href");
        if (href) {
          const file = this.app.vault.getFileByPath(href);
          if (file) {
            this.app.workspace.getLeaf(Keymap?.isModEvent?.(ev) ?? false).openFile(file);
          } else {
            this.app.workspace.openLinkText(href, "", Keymap?.isModEvent?.(ev) ?? false);
          }
        }
        return;
      }

      // Collapsible group header toggle
      const grpRow = target.closest?.("tr[data-group-toggle]");
      if (grpRow?.dataset?.groupToggle) {
        ev.preventDefault();
        const gid = grpRow.dataset.groupToggle;
        if (this.collapsedGroups.has(gid)) this.collapsedGroups.delete(gid);
        else this.collapsedGroups.add(gid);
        this.render();
        return;
      }

      // Tag pill click -> add/toggle tag filter in quickbar
      const tagPill = target.closest?.(".btr-native-tags-list .tag");
      if (tagPill?.dataset?.tagFilter) {
        ev.preventDefault();
        const t = tagPill.dataset.tagFilter;
        this.searchQuery = this.searchQuery.includes(t)
          ? this.searchQuery.replace(t, "").replace(/\s+/g, " ").trim()
          : `${this.searchQuery} ${t}`.trim();
        this.render();
        return;
      }

      const row = this.rowFromTarget(target);
      if (!row) return;

      // Edit button -> Tasks plugin modal (or inline fallback)
      const editBtn = target.closest?.(".btr-native-edit-btn");
      if (editBtn) {
        ev.preventDefault();
        const taskTd = editBtn.closest("td.btr-native-col-task");
        this.editRowWithTasksModal(row, taskTd);
        return;
      }

      // Convert to TaskNote button
      if (target.closest?.(".btr-native-convert-btn")) {
        ev.preventDefault();
        this.convertRowToTaskNote(row);
        return;
      }

      // Source note column link
      if (target.closest?.("a.btr-native-note-link")) {
        ev.preventDefault();
        this.openRow(row, Keymap?.isModEvent?.(ev) ?? false);
        return;
      }

      // Internal wikilink inside rendered Markdown task text
      const mdLink = target.closest?.(".btr-native-task-md a.internal-link");
      if (mdLink) {
        ev.preventDefault();
        const linkHref = mdLink.getAttribute("data-href") || mdLink.getAttribute("href") || mdLink.textContent;
        if (linkHref) {
          this.app.workspace.openLinkText(linkHref, row.path, Keymap?.isModEvent?.(ev) ?? false);
        }
        return;
      }

      // External link inside rendered Markdown task text -> let browser handle
      if (target.closest?.(".btr-native-task-md a.external-link")) {
        return;
      }

      // Clicking task text opens the source note right at the checklist line
      if (target.closest?.(".btr-native-task-md")) {
        ev.preventDefault();
        this.openRow(row, Keymap?.isModEvent?.(ev) ?? false);
        return;
      }

      // Priority cell click
      const prioTd = target.closest?.("td.btr-native-col-priority");
      if (prioTd) {
        ev.preventDefault();
        this.openPriorityMenu(ev, [row]);
        return;
      }

      // Date cell click
      const dateTd = target.closest?.("td.btr-native-col-date");
      if (dateTd?.dataset?.dateField) {
        ev.preventDefault();
        this.startInlineDateEdit(dateTd, row, dateTd.dataset.dateField);
      }
    }

    appendTaskActionMenuItems(menu, targetRows, row = null) {
      if (!targetRows.length) return;
      const countLabel = targetRows.length > 1 ? ` (${targetRows.length} tasks)` : "";
      const today = todayIso();

      if (targetRows.some((r) => !r.info.done)) {
        menu.addItem((item) =>
          item.setTitle(`Complete${countLabel}`).setIcon("check").onClick(() => {
            this.plugin.editRows(targetRows, { type: "done", today }).then(() => this.scheduleReload(0));
          })
        );
      }
      if (targetRows.some((r) => r.info.done)) {
        menu.addItem((item) =>
          item.setTitle(`Reopen${countLabel}`).setIcon("rotate-ccw").onClick(() => {
            this.plugin.editRows(targetRows, { type: "open" }).then(() => this.scheduleReload(0));
          })
        );
      }

      menu.addSeparator();

      menu.addItem((item) =>
        item.setTitle(`Due: Today${countLabel}`).setIcon("calendar-check").onClick(() => {
          this.plugin.editRows(targetRows, { type: "date", field: "due", value: today }).then(() => this.scheduleReload(0));
        })
      );
      menu.addItem((item) =>
        item.setTitle(`Due: Tomorrow${countLabel}`).setIcon("calendar-plus").onClick(() => {
          this.plugin.editRows(targetRows, { type: "date", field: "due", value: addDaysIso(today, 1) }).then(() => this.scheduleReload(0));
        })
      );
      menu.addItem((item) =>
        item.setTitle(`Due: Next week${countLabel}`).setIcon("calendar-arrow-up").onClick(() => {
          this.plugin.editRows(targetRows, { type: "date", field: "due", value: addDaysIso(today, 7) }).then(() => this.scheduleReload(0));
        })
      );
      menu.addItem((item) =>
        item.setTitle(`Set due date...${countLabel}`).setIcon("calendar").onClick(() => {
          new DatePickerModal(this.app, `Set due date${countLabel}`, targetRows[0].info.dates.due || today, (val) => {
            this.plugin.editRows(targetRows, { type: "date", field: "due", value: val }).then(() => this.scheduleReload(0));
          }).open();
        })
      );
      menu.addItem((item) =>
        item.setTitle(`Clear due date${countLabel}`).setIcon("calendar-off").onClick(() => {
          this.plugin.editRows(targetRows, { type: "date", field: "due", value: null }).then(() => this.scheduleReload(0));
        })
      );

      menu.addSeparator();

      for (const p of [5, 4, 3, 2, 1, 0]) {
        const label = p === 2 ? "Normal (clear)" : PRIORITY_LABELS[p];
        menu.addItem((item) =>
          item.setTitle(`Priority: ${label}`).setIcon(PRIORITY_ICONS[p] || "minus").onClick(() => {
            this.plugin.editRows(targetRows, { type: "priority", priority: p }).then(() => this.scheduleReload(0));
          })
        );
      }

      if (row || this.shownIds.length > 0 || this.selected.size > 0) {
        menu.addSeparator();
        if (row) {
          const isSel = this.selected.has(row.id);
          menu.addItem((item) =>
            item
              .setTitle(isSel ? "Deselect task" : "Select task")
              .setIcon(isSel ? "square" : "check-square")
              .onClick(() => {
                this.setRowSelected(row.id, !isSel);
                this.render();
              })
          );
        }
        if (this.shownIds.length > 0) {
          const allSelected = this.shownIds.every((id) => this.selected.has(id));
          if (!allSelected) {
            menu.addItem((item) =>
              item.setTitle(`Select all visible (${this.shownIds.length})`).setIcon("list-checks").onClick(() => {
                for (const id of this.shownIds) this.selected.add(id);
                this.lastSelectedId = this.shownIds[0] || null;
                this.customFloatPos = null;
                this.render();
              })
            );
          }
        }
        if (this.selected.size > 0) {
          menu.addItem((item) =>
            item.setTitle(`Clear selection (${this.selected.size})`).setIcon("x").onClick(() => {
              this.clearSelectionState();
              this.render();
            })
          );
        }
      }
    }

    handleContextMenu(ev) {
      const colTh = ev.target?.closest?.("th[data-col-key]");
      if (colTh?.dataset?.colKey) {
        ev.preventDefault();
        const colKey = colTh.dataset.colKey;
        const def = TASK_COLUMN_DEFS[colKey];
        const cols = this.currentCols();
        const visible = this.currentColumnOrder().filter((k) => k === "task" || cols[k]);
        const vIdx = visible.indexOf(colKey);
        const menu = new Menu();
        menu.addItem((item) =>
          item.setTitle("Move column left").setIcon("arrow-left").setDisabled(vIdx <= 0).onClick(() => {
            this.moveColumnKey(colKey, -1);
          })
        );
        menu.addItem((item) =>
          item.setTitle("Move column right").setIcon("arrow-right").setDisabled(vIdx < 0 || vIdx >= visible.length - 1).onClick(() => {
            this.moveColumnKey(colKey, 1);
          })
        );
        if (def?.toggleKey) {
          menu.addItem((item) =>
            item.setTitle(`Hide "${def.headerLabel}" column`).setIcon("eye-off").onClick(() => {
              this.colToggleOverrides[colKey] = false;
              this.config?.set(def.toggleKey, false);
              this.render();
            })
          );
        }
        menu.addSeparator();
        menu.addItem((item) =>
          item.setTitle("Properties popout...").setIcon("sliders-horizontal").onClick(() => this.openPropertiesPopout(this.nativePropsBtn, ev))
        );
        menu.addItem((item) =>
          item.setTitle("Reset column order").setIcon("rotate-ccw").onClick(() => this.setColumnOrder(DEFAULT_COLUMN_ORDER))
        );
        menu.showAtMouseEvent(ev);
        return;
      }

      const row = this.rowFromTarget(ev.target);
      if (!row) {
        if (this.selected.size === 0) return;
        const selectedRows = this.getSelectedRows();
        if (!selectedRows.length) return;
        ev.preventDefault();
        const menu = new Menu();
        this.appendTaskActionMenuItems(menu, selectedRows, null);
        menu.showAtMouseEvent(ev);
        return;
      }
      ev.preventDefault();

      const targetRows = this.selected.has(row.id) && this.selected.size >= 1 ? this.getSelectedRows() : [row];
      const menu = new Menu();
      this.appendTaskActionMenuItems(menu, targetRows, row);

      if (targetRows.length === 1) {
        menu.addSeparator();
        menu.addItem((item) =>
          item.setTitle("Edit task").setIcon("pencil").onClick(() => {
            const tr = this.rootEl.querySelector(`tr.btr-native-row[data-id="${CSS.escape(row.id)}"]`);
            const td = tr?.querySelector("td.btr-native-col-task");
            this.editRowWithTasksModal(row, td);
          })
        );
        menu.addItem((item) =>
          item.setTitle("Convert to TaskNote").setIcon("file-plus").onClick(() => {
            this.convertRowToTaskNote(row);
          })
        );
        menu.addItem((item) =>
          item.setTitle("Open note at task line").setIcon("arrow-up-right").onClick(() => this.openRow(row, false))
        );
        menu.addItem((item) =>
          item.setTitle("Open in new tab").setIcon("file-plus").onClick(() => this.openRow(row, true))
        );
      }

      menu.showAtMouseEvent(ev);
    }

    openPriorityMenu(ev, targetRows) {
      if (!targetRows.length) return;
      const menu = new Menu();
      for (const p of [5, 4, 3, 2, 1, 0]) {
        const label = p === 2 ? "Normal (none)" : PRIORITY_LABELS[p];
        menu.addItem((item) =>
          item
            .setTitle(label)
            .setIcon(PRIORITY_ICONS[p] || "minus")
            .onClick(() => {
              this.plugin.editRows(targetRows, { type: "priority", priority: p }).then(() => this.scheduleReload(0));
            })
        );
      }
      if (ev instanceof MouseEvent) menu.showAtMouseEvent(ev);
      else menu.showAtPosition({ x: 200, y: 200 });
    }

    startInlineDateEdit(td, row, field) {
      if (td.querySelector(".btr-native-date-editor")) return;
      const currentVal = row.info.dates[field] || "";
      td.empty();
      const wrap = td.createDiv({ cls: "btr-native-date-editor" });
      wrap.addEventListener("click", (e) => e.stopPropagation());

      const input = wrap.createEl("input", { type: "date", cls: "btr-native-date-input" });
      input.value = currentVal;

      let committed = false;
      let lastKeyTime = 0;
      const doc = wrap.ownerDocument || activeDocument;

      const onOutsidePointer = (e) => {
        if (!wrap.isConnected) {
          doc.removeEventListener("pointerdown", onOutsidePointer, true);
          return;
        }
        if (!wrap.contains(e.target)) {
          finish(true);
        }
      };

      const finish = (save) => {
        if (committed) return;
        committed = true;
        doc.removeEventListener("pointerdown", onOutsidePointer, true);
        const nextVal = input.value.trim();
        if (!save || nextVal === currentVal) {
          this.render();
          return;
        }
        this.plugin.editRows([row], { type: "date", field, value: nextVal || null }).then(() => this.scheduleReload(0));
      };

      input.addEventListener("keydown", (e) => {
        lastKeyTime = Date.now();
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        else if (e.key === "Escape") { e.preventDefault(); finish(false); }
      });

      input.addEventListener("change", () => {
        if (Date.now() - lastKeyTime > 300) {
          finish(true);
        }
      });

      window.setTimeout(() => {
        if (!committed && wrap.isConnected) {
          doc.addEventListener("pointerdown", onOutsidePointer, true);
        }
      }, 0);

      input.focus();
      try {
        if (typeof input.showPicker === "function") input.showPicker();
      } catch (_) {}
    }

    async writeReplacedTaskLines(row, replacementLines) {
      const cleanReplacements = replacementLines.map((l) => l.replace(/\r$/, "")).filter((l) => l.length > 0);
      if (!cleanReplacements.length) return;
      const file = this.app.vault.getAbstractFileByPath(row.path);
      if (!(file instanceof TFile)) return;

      let conflict = false;
      await this.app.vault.process(file, (content) => {
        const lines = content.split("\n");
        if (lines[row.line] !== row.raw) {
          conflict = true;
          return content;
        }
        const hadCr = row.raw.endsWith("\r");
        const normalized = cleanReplacements.map((l) => (hadCr ? `${l}\r` : l));
        lines.splice(row.line, 1, ...normalized);
        return lines.join("\n");
      });
      if (conflict) {
        new Notice("Task line changed on disk since last read; skipped.");
        return;
      }
      this.scheduleReload(0);
    }

    async editRowWithTasksModal(row, taskTd) {
      const tasksPlugin =
        this.app?.plugins?.getPlugin?.("obsidian-tasks-plugin") ??
        this.app?.plugins?.plugins?.["obsidian-tasks-plugin"];
      const editModal = tasksPlugin?.apiV1?.editTaskLineModal;
      const cleanRaw = row.raw.replace(/\r$/, "");

      if (typeof editModal === "function") {
        try {
          const result = await editModal(cleanRaw);
          if (!result || result === cleanRaw) return;
          const replacementLines = result.split(/\r?\n/).filter((l) => l.length > 0);
          await this.writeReplacedTaskLines(row, replacementLines);
          return;
        } catch (err) {
          console.error(`[${MODULE_ID}] Tasks modal edit failed:`, err);
        }
      }

      new TaskEditModal(this.app, row, this.plugin.settings, (nextLines) => {
        if (nextLines.length === 1 && nextLines[0] === cleanRaw) return;
        this.writeReplacedTaskLines(row, nextLines);
      }).open();
    }

    async convertRowToTaskNote(row) {
      const tnPlugin = this.app?.plugins?.plugins?.["tasknotes"];
      const converter = tnPlugin?.instantTaskConvertService;
      if (!converter || typeof converter.instantConvertTask !== "function") {
        new Notice("TaskNotes plugin is not enabled.");
        return;
      }

      const file = this.app.vault.getAbstractFileByPath(row.path);
      if (!(file instanceof TFile)) {
        new Notice("Source note not found.");
        return;
      }

      // Use live editor only if an open markdown leaf has this file active in edit/source mode
      let liveEditor = null;
      for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
        if (leaf.view?.file?.path === row.path && leaf.view?.getMode?.() === "source" && leaf.view?.editor) {
          liveEditor = leaf.view.editor;
          break;
        }
      }

      let pendingReplace = null;
      let linesSnapshot = [];
      let editorAdapter = liveEditor;

      if (!editorAdapter) {
        const content = await this.app.vault.read(file);
        linesSnapshot = content.split("\n");
        if (linesSnapshot[row.line] !== row.raw) {
          new Notice("Task line changed on disk since last read; reloading.");
          this.scheduleReload(0);
          return;
        }
        editorAdapter = {
          getSelection: () => "",
          somethingSelected: () => false,
          listSelections: () => [],
          lineCount: () => linesSnapshot.length,
          getLine: (n) => linesSnapshot[n]?.replace(/\r$/, "") ?? "",
          replaceRange: (text, from, to) => {
            pendingReplace = { text, from, to };
          }
        };
      }

      const origGetActiveFile = this.app.workspace.getActiveFile.bind(this.app.workspace);
      const needsActiveFilePatch = origGetActiveFile()?.path !== file.path;
      if (needsActiveFilePatch) {
        this.app.workspace.getActiveFile = () => file;
      }

      try {
        await converter.instantConvertTask(editorAdapter, row.line);
        if (pendingReplace) {
          await this.app.vault.process(file, (content) => {
            const lines = content.split("\n");
            const startLine = pendingReplace.from.line;
            const endLine = pendingReplace.to.line;
            if (lines[startLine] !== row.raw) return content;
            const hadCr = row.raw.endsWith("\r");
            const firstLine = (lines[startLine] ?? "").replace(/\r$/, "");
            const lastLine = (lines[endLine] ?? "").replace(/\r$/, "");
            const prefix = firstLine.slice(0, pendingReplace.from.ch);
            const suffix = lastLine.slice(pendingReplace.to.ch);
            const nextBlock = `${prefix}${pendingReplace.text}${suffix}`;
            const nextLines = nextBlock.split("\n").map((l) => (hadCr ? `${l}\r` : l));
            lines.splice(startLine, endLine - startLine + 1, ...nextLines);
            return lines.join("\n");
          });
        }
        this.scheduleReload(0);
      } catch (err) {
        console.error(`[${MODULE_ID}] Convert to TaskNote failed:`, err);
        new Notice(`Failed to convert task: ${err?.message || err}`);
      } finally {
        if (needsActiveFilePatch) {
          this.app.workspace.getActiveFile = origGetActiveFile;
        }
      }
    }

    startInlineTextEdit(td, row) {
      if (td.querySelector("input.btr-native-task-edit-input")) return;
      const currentText = row.info.text;
      td.empty();
      const input = td.createEl("input", { type: "text", cls: "btr-native-task-edit-input" });
      input.value = currentText;

      let committed = false;
      const finish = (save) => {
        if (committed) return;
        committed = true;
        const nextText = input.value.trim();
        if (!save || !nextText || nextText === currentText) {
          this.render();
          return;
        }
        this.plugin.editRows([row], { type: "text", text: nextText }).then(() => this.scheduleReload(0));
      };

      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        else if (e.key === "Escape") { e.preventDefault(); finish(false); }
      });
      input.addEventListener("blur", () => finish(true));
      input.focus();
      input.select();
    }

    async applyToSelected(mutation) {
      const rows = this.getSelectedRows();
      if (!rows.length) return;
      await this.plugin.editRows(rows, mutation);
      this.clearSelectionState();
      this.scheduleReload(0);
    }

    async runBulkAction(actionType) {
      const selectedRows = this.getSelectedRows();
      const targetRows = selectedRows.length
        ? selectedRows
        : this.shownIds.map((id) => this.byId.get(id)).filter((r) => r && !r.info.done);

      if (!targetRows.length) {
        new Notice("No matching tasks to update.");
        return 0;
      }

      const today = todayIso();
      const mut =
        actionType === "done"
          ? { type: "done", today }
          : actionType === "open"
          ? { type: "open" }
          : { type: "today", today };

      const res = await this.plugin.editRows(targetRows, mut);
      this.clearSelectionState();
      this.scheduleReload(0);
      if (res.written > 0) {
        const label = actionType === "done" ? "Completed" : actionType === "open" ? "Reopened" : "Moved to today";
        new Notice(`${label} ${res.written} ${res.written === 1 ? "task" : "tasks"}.`);
      }
      return res.written;
    }

    async openRow(row, newTab) {
      const file = this.app.vault.getFileByPath(row.path);
      if (file) {
        await this.app.workspace.getLeaf(newTab).openFile(file, { eState: { line: row.line } });
      }
    }
  }

  class TasksBasesSettingTab extends PluginSettingTab {
    constructor(app, plugin) {
      super(app, plugin);
      this.plugin = plugin;
    }

    display() {
      const { containerEl } = this;
      containerEl.empty();

      new Setting(containerEl).setName("Tasks Bases").setHeading();

      new Setting(containerEl)
        .setName("Done date when completing a task")
        .setDesc("Auto adds a done date only to tasks that already carry a date. Always adds one to every completed task.")
        .addDropdown((dd) =>
          dd
            .addOption("auto", "Auto")
            .addOption("always", "Always")
            .addOption("never", "Never")
            .setValue(this.plugin.settings.doneDate)
            .onChange(async (val) => {
              this.plugin.settings.doneDate = val;
              await this.plugin.saveSettings();
            })
        );

      new Setting(containerEl)
        .setName("Format for newly added dates")
        .setDesc("Used when a task line has no date yet. Lines with existing dates keep their own format.")
        .addDropdown((dd) =>
          dd
            .addOption("emoji", "Tasks emoji (\u{1F4C5} YYYY-MM-DD)")
            .addOption("dataview", "Dataview field ([due:: YYYY-MM-DD])")
            .setValue(this.plugin.settings.dateStyle)
            .onChange(async (val) => {
              this.plugin.settings.dateStyle = val;
              await this.plugin.saveSettings();
            })
        );

      new Setting(containerEl)
        .setName("Create next occurrence for recurring (\u{1F501}) tasks")
        .setDesc("Automatically inserts the next open task occurrence when completing a recurring task.")
        .addToggle((tog) =>
          tog.setValue(this.plugin.settings.autoRecur).onChange(async (val) => {
            this.plugin.settings.autoRecur = val;
            await this.plugin.saveSettings();
          })
        );

      new Setting(containerEl)
        .setName("Show quick status pills by default")
        .setDesc("Default visibility of the compact Open / Today / Overdue / Done bar in new Tasks Bases views.")
        .addToggle((tog) =>
          tog.setValue(this.plugin.settings.defaultShowQuickBar).onChange(async (val) => {
            this.plugin.settings.defaultShowQuickBar = val;
            await this.plugin.saveSettings();
            this.plugin.refreshViews();
          })
        );

      new Setting(containerEl)
        .setName("Render Markdown in task text by default")
        .setDesc("Renders wikilinks, inline code, and formatting inside task descriptions.")
        .addToggle((tog) =>
          tog.setValue(this.plugin.settings.renderMarkdown).onChange(async (val) => {
            this.plugin.settings.renderMarkdown = val;
            await this.plugin.saveSettings();
            this.plugin.refreshViews();
          })
        );
    }
  }

  return class TasksBasesPlugin extends Plugin {
    constructor(app, manifest) {
      super(app, manifest);
      this.settings = { ...DEFAULT_SETTINGS };
      this.rowViews = new Set();
    }

    async onload() {
      await this.loadSettings();

      this.settingTab = new TasksBasesSettingTab(this.app, this);
      this.addSettingTab(this.settingTab);

      const basesPlugin = this.app?.internalPlugins?.getEnabledPluginById?.("bases");

      // Clear any stale registration left from a prior hot-reload before registering
      if (basesPlugin?.registrations?.[VIEW_TYPE_ROWS]) {
        delete basesPlugin.registrations[VIEW_TYPE_ROWS];
      }
      if (basesPlugin?.registrations?.["task-progress"]) {
        delete basesPlugin.registrations["task-progress"];
      }

      this.registerBasesView(VIEW_TYPE_ROWS, {
        name: "Tasks Bases",
        icon: "list-checks",
        factory: (controller, containerEl) => new NativeTaskRowsBasesView(controller, containerEl, this),
        options: () => buildTaskRowsOptions(this)
      });

      this.addCommand({
        id: "create-task-base",
        name: "Create checklist tasks base for current folder",
        callback: () => this.createTaskBase()
      });

      this.addCommand({
        id: "bulk-complete-tasks",
        name: "Complete selected or visible tasks",
        checkCallback: (checking) => {
          const view = this.activeRowView();
          if (!view) return false;
          if (!checking) view.runBulkAction("done");
          return true;
        }
      });

      this.addCommand({
        id: "bulk-move-today",
        name: "Move selected or visible tasks to today",
        checkCallback: (checking) => {
          const view = this.activeRowView();
          if (!view) return false;
          if (!checking) view.runBulkAction("today");
          return true;
        }
      });

      this.app.workspace.onLayoutReady(() => {
        this.reopenStaleBases();
      });
    }

    onunload() {
      this.unregisterBasesViews();
      this.rowViews.clear();
    }

    unregisterBasesViews() {
      const basesPlugin = this.app?.internalPlugins?.getEnabledPluginById?.("bases");
      if (basesPlugin?.registrations) {
        if (basesPlugin.registrations[VIEW_TYPE_ROWS]) delete basesPlugin.registrations[VIEW_TYPE_ROWS];
        if (basesPlugin.registrations["task-progress"]) delete basesPlugin.registrations["task-progress"];
      }
    }

    async reopenStaleBases() {
      const isOwnedContainer = (container) =>
        [...this.rowViews].some((v) => container.contains(v.rootEl));

      for (const leaf of this.app.workspace.getLeavesOfType("bases")) {
        const container = leaf.view?.containerEl;
        if (!container) continue;
        const hasOldOrEmpty =
          container.querySelector(".btr-view") !== null ||
          (container.querySelector(".btr-native-view") !== null && !isOwnedContainer(container));
        if (!hasOldOrEmpty) continue;
        const state = leaf.getViewState();
        await leaf.setViewState({ type: "empty" });
        await leaf.setViewState(state);
      }

      for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
        const container = leaf.view?.containerEl;
        if (!container) continue;
        const hasStaleEmbed =
          container.querySelector(".btr-view") !== null ||
          (container.querySelector(".btr-native-view") !== null && !isOwnedContainer(container));
        if (!hasStaleEmbed) continue;
        if (typeof leaf.rebuildView === "function") {
          await leaf.rebuildView();
        } else {
          const state = leaf.getViewState();
          await leaf.setViewState({ type: "empty" });
          await leaf.setViewState(state);
        }
      }
    }

    async loadSettings() {
      this.settings = normalizeSettings(await this.loadData());
    }

    async saveSettings() {
      await this.saveData(this.settings);
    }

    refreshViews() {
      for (const v of this.rowViews) v.render();
    }

    activeRowView() {
      const connected = [...this.rowViews].filter((v) => v.rootEl?.isConnected);
      const recentEl = this.app.workspace.getMostRecentLeaf()?.view?.containerEl ?? null;
      return (recentEl ? connected.find((v) => recentEl.contains(v.rootEl)) : null) ?? connected[connected.length - 1] ?? null;
    }

    async editRows(rows, action) {
      const byFile = new Map();
      const recurInserts = new Map();
      const style = this.settings.dateStyle;
      const fullAction =
        action.type === "done" || action.type === "open"
          ? { ...action, doneDate: this.settings.doneDate, style }
          : { ...action, style };

      for (const row of rows) {
        if (action.type === "done" && row.info.done) continue;
        if (action.type === "open" && !row.info.done) continue;
        const nextLine = applyTaskMutation(row.raw, fullAction);
        if (nextLine === null || nextLine === row.raw) continue;

        const list = byFile.get(row.path) ?? [];
        list.push({ line: row.line, expected: row.raw, next: nextLine });
        byFile.set(row.path, list);

        if (action.type === "done" && this.settings.autoRecur) {
          const nextOcc = buildNextRecurringLine(row.raw, fullAction.today, style);
          if (nextOcc) {
            const rList = recurInserts.get(row.path) ?? [];
            rList.push({ after: row.line, text: nextOcc });
            recurInserts.set(row.path, rList);
          }
        }
      }

      let written = 0;
      let conflicts = 0;

      for (const [filePath, edits] of byFile) {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (!(file instanceof TFile)) {
          conflicts += edits.length;
          continue;
        }
        const inserts = recurInserts.get(filePath) ?? [];
        await this.app.vault.process(file, (content) => {
          const lines = content.split("\n");
          const applied = [];
          for (const ed of edits) {
            if (!Number.isInteger(ed.line) || ed.line < 0 || lines[ed.line] !== ed.expected || ed.next.includes("\n")) {
              conflicts++;
              continue;
            }
            const hadCr = ed.expected.endsWith("\r");
            let val = ed.next;
            if (hadCr && !val.endsWith("\r")) val += "\r";
            else if (!hadCr && val.endsWith("\r")) val = val.slice(0, -1);
            lines[ed.line] = val;
            applied.push(ed.line);
            written++;
          }
          if (applied.length && inserts.length) {
            for (const ins of [...inserts].sort((a, b) => b.after - a.after)) {
              if (applied.includes(ins.after)) {
                lines.splice(ins.after + 1, 0, ins.text);
                written++;
              }
            }
          }
          return applied.length ? lines.join("\n") : content;
        });
      }

      if (conflicts > 0) {
        new Notice(`${conflicts} ${conflicts === 1 ? "task" : "tasks"} changed on disk since last read; skipped.`);
      }
      return { written, conflicts };
    }

    async createTaskBase() {
      const parent = this.app.workspace.getActiveFile()?.parent ?? this.app.vault.getRoot();
      const folderPath = parent instanceof TFolder ? parent.path : "/";
      const prefix = folderPath === "/" ? "" : `${folderPath}/`;
      let basePath = normalizePath(`${prefix}Tasks.base`);
      for (let i = 2; this.app.vault.getAbstractFileByPath(basePath) && i < 100; i++) {
        basePath = normalizePath(`${prefix}Tasks ${i}.base`);
      }
      if (this.app.vault.getAbstractFileByPath(basePath)) {
        new Notice("Could not find a free filename for the task base.");
        return;
      }
      const filterBlock =
        folderPath === "/" || folderPath === ""
          ? ""
          : `filters:\n  and:\n    - file.inFolder(${JSON.stringify(folderPath)})\n`;
      const yaml = `${filterBlock}views:\n  - type: ${VIEW_TYPE_ROWS}\n    name: Tasks Bases\n    status: open\n    taskGroupBy: note\n    taskSort: due\n`;
      const created = await this.app.vault.create(basePath, yaml);
      await this.app.workspace.getLeaf(false).openFile(created);
    }
  };
}

export default class TasksBasesSyncModule {
  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx?.app;
    this.cleanups = [];
    this.instance = null;
    this.settingTab = null;
  }

  start = async () => {
    const obsApi = resolveObsidianApi(this.app);
    const NoticeCtor = obsApi?.Notice || (typeof Notice !== "undefined" ? Notice : null);

    try {
      const PluginClass = getPluginClass(this.app);

      let cssRegistered = false;
      if (this.ctx?.registerCss) {
        try {
          const cssCleanup = this.ctx.registerCss(MODULE_CSS);
          if (typeof cssCleanup === "function") this.cleanups.push(cssCleanup);
          cssRegistered = true;
        } catch (e) {
          console.warn(`[${MODULE_ID}] registerCss failed, using style tag fallback:`, e);
        }
      }

      if (!cssRegistered && typeof document !== "undefined" && !document.getElementById(CSS_STYLE_ID)) {
        const styleEl = document.createElement("style");
        styleEl.id = CSS_STYLE_ID;
        styleEl.textContent = MODULE_CSS;
        document.head.appendChild(styleEl);
        this.cleanups.push(() => {
          const el = document.getElementById(CSS_STYLE_ID);
          if (el) el.remove();
        });
      }

      // Propagate MODULE_CSS to all popout BrowserWindow documents
      const styledPopoutDocs = new WeakSet();
      const ensurePopoutCss = (doc) => {
        if (!doc || doc === (typeof document !== "undefined" ? document : null) || styledPopoutDocs.has(doc)) return;
        const win = doc.defaultView;
        if (!win || typeof win.CSSStyleSheet !== "function" || !Array.isArray(doc.adoptedStyleSheets)) return;
        try {
          const sheet = new win.CSSStyleSheet();
          sheet.replaceSync(MODULE_CSS);
          doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
          styledPopoutDocs.add(doc);
          this.cleanups.push(() => {
            try {
              doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
            } catch (_) {}
          });
        } catch (_) {}
      };
      if (this.app?.workspace) {
        const syncPopouts = () => {
          this.app.workspace.iterateAllLeaves((leaf) => {
            const d = leaf?.view?.containerEl?.ownerDocument;
            if (d) ensurePopoutCss(d);
          });
        };
        const winRef = this.app.workspace.on("window-open", (_wsWin, win) => {
          if (win?.document) ensurePopoutCss(win.document);
          syncPopouts();
        });
        const layoutRef = this.app.workspace.on("layout-change", syncPopouts);
        this.cleanups.push(() => {
          this.app.workspace.offref?.(winRef);
          this.app.workspace.offref?.(layoutRef);
        });
        syncPopouts();
      }

      const adapter = this.app?.vault?.adapter;
      const configDir = this.app?.vault?.configDir || ".obsidian";
      const moduleDataDir = `${configDir}/plugins/sync-engine/module-data/${MODULE_ID}`;
      const legacyModuleDataPath = `${configDir}/plugins/sync-engine/module-data/bases-task-rows/data.json`;
      const oldDataPath = `${configDir}/plugins/bases-task-rows/data.json`;
      const dataJsonPath = `${moduleDataDir}/data.json`;

      if (adapter) {
        try {
          if (!(await adapter.exists(moduleDataDir))) {
            await adapter.mkdir(moduleDataDir);
          }
          if (!(await adapter.exists(dataJsonPath))) {
            if (await adapter.exists(legacyModuleDataPath)) {
              await adapter.write(dataJsonPath, await adapter.read(legacyModuleDataPath));
            } else if (await adapter.exists(oldDataPath)) {
              await adapter.write(dataJsonPath, await adapter.read(oldDataPath));
            }
          }
        } catch (_) {}
      }

      const manifest = {
        id: MODULE_ID,
        name: "Tasks Bases",
        version: "1.0.50",
        minAppVersion: "1.10.0",
        dir: moduleDataDir
      };

      this.instance = new PluginClass(this.app, manifest);

      const origLoadData = typeof this.instance.loadData === "function" ? this.instance.loadData.bind(this.instance) : null;
      this.instance.loadData = async () => {
        try {
          if (adapter && (await adapter.exists(dataJsonPath))) {
            return JSON.parse(await adapter.read(dataJsonPath));
          }
        } catch (e) {
          console.warn(`[${MODULE_ID}] loadData error:`, e);
        }
        if (origLoadData) {
          try { return (await origLoadData()) || {}; } catch (_) {}
        }
        return {};
      };

      const origSaveData = typeof this.instance.saveData === "function" ? this.instance.saveData.bind(this.instance) : null;
      this.instance.saveData = async (data) => {
        try {
          if (adapter) {
            if (!(await adapter.exists(moduleDataDir))) await adapter.mkdir(moduleDataDir);
            await adapter.write(dataJsonPath, JSON.stringify(data, null, 2));
          }
        } catch (e) {
          console.warn(`[${MODULE_ID}] saveData error:`, e);
        }
        if (origSaveData) {
          try { await origSaveData(data); } catch (_) {}
        }
      };

      this.instance.addSettingTab = (tab) => {
        if (!tab.id) tab.id = MODULE_ID;
        tab.name = manifest.name;
        this.instance.settingTab = tab;
        this.settingTab = tab;
        if (typeof window !== "undefined") {
          if (!window.__syncEngineModuleSettingTabs__) window.__syncEngineModuleSettingTabs__ = {};
          window.__syncEngineModuleSettingTabs__[MODULE_ID] = tab;
        }
        this.cleanups.push(() => {
          if (this.instance) this.instance.settingTab = null;
          this.settingTab = null;
          if (typeof window !== "undefined" && window.__syncEngineModuleSettingTabs__) {
            delete window.__syncEngineModuleSettingTabs__[MODULE_ID];
          }
        });
      };

      if (typeof this.instance.load === "function") {
        await this.instance.load();
      } else if (typeof this.instance.onload === "function") {
        await this.instance.onload();
      }
    } catch (err) {
      console.error(`[${MODULE_ID}] Failed to start Sync Engine module:`, err);
      if (NoticeCtor) new NoticeCtor(`Tasks Bases module error: ${err?.message || err}`);
      throw err;
    }
  };

  dispose = async () => {
    if (this.instance) {
      try {
        if (typeof this.instance.unload === "function") {
          await this.instance.unload();
        } else if (typeof this.instance.onunload === "function") {
          await this.instance.onunload();
        }
      } catch (err) {
        console.error(`[${MODULE_ID}] Error unloading module:`, err);
      }
      this.instance = null;
    }

    for (const cleanup of this.cleanups) {
      try { cleanup(); } catch (_) {}
    }
    this.cleanups.length = 0;
  };
}
