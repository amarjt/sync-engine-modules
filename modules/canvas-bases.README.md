# Canvas Bases (Sync Engine Module)

Canvas-style layouts, drag-and-drop Assignment Zones, and JSON Canvas materialization for Obsidian Bases.

- **Upstream Author:** Callum Alpass (`https://github.com/callumalpass`)
- **Upstream Base Version:** `0.1.5`
- **Sync Engine Module Version:** `0.1.9`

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
4. **Consistent Canvas Navigation Controls:**
   - Added **Select (`V`)** vs **Hand / Pan (`H` or hold `Space`)** tool toggles in `.canvas-bases-canvas-controls`, normal-wheel canvas panning, `Mod + wheel` cursor-centered zoom, and clickable zoom percentage reset (`100%`).
5. **Pomodoro Slot Allocator & Toolbar Action:**
   - Added a **Rebalance Slots** toolbar button (`lucide-clock`) that invokes `Flows/TaskNotes/Scripts/pomodoro-slot-planner.js`.
   - Automatically triggers single-pass rebalancing on `note.slot` zone drops/drag-outs and debounced TaskNotes `task.updated` / `task-updated` events (`slot`, `priority`, `timeEstimate`, `status`, and habit completions).
