# Canvas Bases (Sync Engine Module)

Canvas-style layouts, drag-and-drop Assignment Zones, and JSON Canvas materialization for Obsidian Bases.

- **Upstream Author:** Callum Alpass (`https://github.com/callumalpass`)
- **Upstream Base Version:** `0.1.5`
- **Sync Engine Module Version:** `0.1.7`

---

## Custom Patches & Modifications

1. **Zone Drag-Out Action (`dragOutAction: "none" | "return"`):**
   - Added `dragOutAction` configuration per zone (persisted in `canvasBasesZones` and exposed in the Zone Settings modal).
   - When `"return"` is enabled, entering a zone snapshots the property's prior value (`canvasBasesPreZoneState`) and dragging the card out onto empty canvas restores that exact pre-zone value (or clears the property if it was previously unset).
2. **Kanban-Style TaskNotes Cards:**
   - TaskNotes items (`#task`) render as compact, draggable Kanban cards (`.is-tasknotes-kanban-card`) with a clickable status checkbox, priority dot, clean 2-line title, quick Pomodoro Start button, link handle, and metadata pills (`scheduled`, `due`, `timeEstimate`, `slot`, `projects`, and Value/Effort quadrant badge), hiding the `.md` path and body editor clutter.
3. **Consistent Canvas Navigation Controls:**
   - Added **Select (`V`)** vs **Hand / Pan (`H` or hold `Space`)** tool toggles in `.canvas-bases-canvas-controls`, normal-wheel canvas panning, `Mod + wheel` cursor-centered zoom, and clickable zoom percentage reset (`100%`).
4. **Pomodoro Slot Allocator & Toolbar Action:**
   - Added a **Rebalance Slots** toolbar button (`lucide-clock`) that invokes `Flows/TaskNotes/Scripts/pomodoro-slot-planner.js`.
   - Automatically triggers single-pass rebalancing on `note.slot` zone drops/drag-outs and debounced TaskNotes `task-updated` events (`slot`, `priority`, `timeEstimate`, `status`, and habit completions).
