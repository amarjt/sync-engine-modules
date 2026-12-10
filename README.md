# Sync Engine Modules Catalog & Distribution

A curated, modular collection of high-performance modules for the Obsidian [Sync Engine](https://github.com/hesprs/sync-engine) plugin (`hesprs/sync-engine`).

---

## 📦 Available Modules

| Module | Description | Icon |
| :--- | :--- | :--- |
| **[Drive Attachments](modules/drive-attachments.js)** | Offload pasted and dropped image, video, and audio attachments directly to Google Drive via official Google OAuth device code authorization, with markdown link insertion and inline previews. | `paperclip` |
| **[Workflow & Plugin Manager](modules/workflow-manager.js)** | Dynamic workflow-based plugin & module control inspired by [Better Add-on Manager (BPM)](https://github.com/eondrcode/obsidian-manager). Synchronizes plugin states with Obsidian workspaces, enables delayed startup acceleration, and converts installed plugins to Sync Engine modules. | `layout-grid` |
| **[Bases Visuals & Pagination](modules/bases-visuals.js)** | All-in-one enhancement for Obsidian Bases: community Bases Visuals (Notion pill colors & conditional formatting), universal View Tabs for standalone & transcluded bases, right-tools collapse toggle, and immediate record pagination. | `layout-grid` |
| **[Tasks Bases](modules/tasks-bases.js)** | Native Obsidian Bases view for inline checklist tasks (`tasks-bases`) with integrated per-note progress in Note groups, collapsible group toggles, Bases Properties, toolbar Group/Sort/Filter integration, Markdown rendering, inline editing, recurring tasks, and bulk actions with zero limits. | `list-checks` |
| **[Web Viewer AdBlock](modules/webviewer-adblock.js)** | Full-featured AdBlock engine for Obsidian Web Viewer with EasyList/EasyPrivacy/Peter Lowe/uBlock filter lists, cosmetic element hiding, YouTube & video ad shield, popup/anti-adblock defense, per-site allowlisting, and visual ad zapper. | `shield-check` |
| **[Web Viewer YouTube Enhancer](modules/webviewer-youtube-enhancer.js)** | Enhancer for YouTube inside Obsidian Web Viewer with speed & volume mouse-wheel controls, 600% Web Audio volume booster, A-B & full loop, cinema mode, auto-quality, AV1/VP9 codec blocking, mini-player/PiP, live video filters, frame screenshot capture, distraction hiding, timestamped Obsidian note linking, and JSON backup/restore sync. | `play-circle` |

---

## 🚀 How to Install

### Option A: 1-Click GUI Install (Recommended)
Sync Engine has native support for external module catalogs:

1. Open Obsidian **Settings (`Ctrl + ,`) → Sync Engine → Module Sources**.
2. Add the following raw catalog URL:
   ```
   https://raw.githubusercontent.com/amarjt/sync-engine-modules/main/modules.json
   ```
3. Navigate to **Sync Engine → Module Management**:
   - The modules will appear as visual cards in your catalog.
   - Click **Install** on any module to download and activate it with zero command-line setup.

---

### Option B: Install From Local File (Offline)
1. Download or copy any `.js` file from the [`modules/`](modules/) folder.
2. In Obsidian, go to **Settings → Sync Engine → Module Management**.
3. Click the top-right **Gear / Options** icon and select **Install module from file**.
4. Select the `.js` file (e.g. `drive-attachments.js` or `workflow-manager.js`), toggle **Enable** ON, and click **Save**.

---

### Option C: Git Submodule / Clone
For developers managing vaults via Git:
```bash
cd "<your-vault>/.obsidian/plugins/sync-engine/modules"
git clone https://github.com/amarjt/sync-engine-modules.git .
```

---

### Option D: Obsidian CLI (`cli-commands` Module)
If you have the Sync Engine [`cli-commands`](https://sync.consensia.cc/deep-dive/modules/cli-commands) module enabled and Obsidian is running:
```bash
# 1. Register the signed v3.5+ catalog source (public key from catalog-public-key.txt)
obsidian sync-engine:add-source \
  url="https://raw.githubusercontent.com/amarjt/sync-engine-modules/main/modules-v35.json" \
  public-key="BKBi6SL1dJpBIEiLTs0kFckxnLiIC4Fc7yMIPriRX10KJhOkEJ7bZ9frOTbpKFaRkGHQecqvb4RbstxynyZjkH4="

# 2. Discover online modules and install + enable any module
obsidian sync-engine:list-modules online
obsidian sync-engine:install-module id=workflow-manager enable
```

---

## 🛠️ Developer & Publishing Guide

### Adding or Updating a Module
1. Place or edit your module in `modules/<module-id>.js`. Ensure it begins with the standard metadata comment block:
   ```javascript
   /*!
   name: Your Module Name
   icon: icon-name
   description: Brief description of features.
   version: 1.0.0
   readme: https://github.com/...
   */
   ```
2. Run the catalog builder to recalculate SHA-256 integrity hashes and regenerate `modules.json` and the ECDSA-signed `modules-v35.json`:
   ```bash
   node scripts/build-catalog.js
   ```
3. Hot-reload locally in a running Obsidian instance (requires `cli-commands`):
   ```bash
   obsidian sync-engine:reload-module id=<module-id>
   ```
4. Commit and push your changes to GitHub:
   ```bash
   git add modules/<module-id>.js modules.json modules-v35.json
   git commit -m "feat: add new module"
   git push origin main
   ```
