# Canvas Bases (Sync Engine Module)

Canvas-style layouts, drag-and-drop Assignment Zones, and JSON Canvas materialization for Obsidian Bases.

- **Upstream Author:** Callum Alpass (`https://github.com/callumalpass`)
- **Upstream Base Version:** `0.1.5`
- **Sync Engine Module Version:** `0.1.13`

---

## Custom Patches & Modifications

1. **Zone Drag-Out Action (`dragOutAction: "none" | "return"`):**
   - Added `dragOutAction` configuration per zone (persisted in `canvasBasesZones` and exposed in the Zone Settings modal).
   - When `"return"` is enabled on `note.slot` work-slot zones, dragging a card out onto empty canvas clears `slot` and removes any time (`THH:mm`) from `scheduled`, then rebalances Daily Note Pomodoro timeblocks.
   - For non-slot zones with `"return"`, entering a zone snapshots the property's prior value (`canvasBasesPreZoneState`) and dragging out restores that prior value.
2. **TaskNotes Native Card Parity & Interactive Metadata Pills:**
   - TaskNotes items (`#task`) render as compact, draggable Kanban cards (`.is-tasknotes-kanban-card`) matching TaskNotes' exact `customStatuses` & `customPriorities` icons and colors (`inbox`, `planning`, `scheduled`, `in-progress`, `in-review`, `on-hold`, `done`, `cancelled`, and `01-do-now` .. `04-delete`).
   - Status icon opens a Status Picker menu (`Mod+Click` toggles Done); Priority icon opens a Priority Picker menu.
   - Smart Pomodoro action button: starts Pomodoro (`lucide-timer`) when inactive for that task, switches to a purple `lucide-external-link` badge when active for that task, and clicking reveals/focuses the TaskNotes Pomodoro widget (`tasknotes-pomodoro-view`).
   - All bottom metadata pills are interactive: `scheduled` & `due` open TaskNotes' native date/time pickers, `timeEstimate` opens a quick duration menu, `slot` opens a Slot Switcher / Clear menu, `projects` opens the linked project note, and the Value/Effort quadrant pill opens a quick triage menu.
3. **Available-Space-Aware Responsive Toolbar:**
   - Updated `.canvas-bases-view__toolbar`, `.canvas-bases-view__summary`, and `.canvas-bases-view__actions` with clean flex wrapping and `@container` responsive rules so note/group counters never wrap mid-word and action buttons (including **Rebalance Slots**) never clip on narrow panes.
4. **Obsidian-Style Infinite Canvas & Navigation Controls:**
   - Replaced bounded `scrollLeft`/`scrollTop` panning with an Obsidian-style virtual infinite camera (`panX, panY, zoom` via `translate3d` + synced dotted grid background) and `overflow: hidden` viewport (zero horizontal/vertical scrollbars), supporting unbounded coordinates (`-∞..+∞`) and true cursor-anchored zoom anywhere.
   - Added **Select (`V`)** vs **Hand / Pan (`H` or hold `Space`)** tool toggles in `.canvas-bases-canvas-controls` (working everywhere over empty canvas, cards, zones, and text cards), unconstrained wheel/trackpad panning, `Mod + wheel` cursor-centered zoom, content-bounds **Fit view** / **Reset view**, and clickable zoom percentage reset (`100%`).
   - Added capture-phase click/focus handoff on `.canvas-bases-view` so clicking anywhere inside the canvas cleanly closes open Obsidian Bases toolbar panels (Sort, Group, Filter, Properties) and menus.
5. **Automatic Pomodoro Slot Rebalance & Base-Sorted Auto-Realignment:**
   - Automatically triggers single-pass rebalancing on `note.slot` zone drops/drag-outs, pill edits, and debounced TaskNotes `task.updated` / `task-updated` events (`slot`, `priority`, `timeEstimate`, `status`, and habit completions) without a redundant toolbar Rebalance button.
   - When rebalancing moves/spills a task between slots (or clears a slot), cards automatically move into their target slot zone rectangle while preserving existing zone bounds (`canvas-bases-manual-group-*`).
   - Realigns cards both inside every slot zone (2-column grid) and in the unassigned column (left backlog rail) strictly in the active Base sort order (`formula.urgencyScore DESC, timeEstimate ASC`), and preserves zone rectangles on **Reset layout**.
