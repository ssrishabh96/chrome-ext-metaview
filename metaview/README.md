# MetaView — SEO Meta Inspector

A powerful Chrome extension that lets you inspect meta tags, Open Graph, Twitter Cards, structured data, heading hierarchy, and image alt text on any webpage — all from a beautiful side panel.

## Features

### 🔍 One-Click Page Scan
- Comprehensive analysis of any webpage's meta data
- SEO health score (0–100) with actionable checks
- Auto-scan option for automatic inspection on page load

### 📱 Social Preview Cards
- **Facebook/LinkedIn** — Full Open Graph preview card showing how the page appears when shared
- **Twitter/X** — Twitter Card preview (summary and summary_large_image formats)
- Social readiness checklist with pass/fail indicators for all OG and Twitter tags

### 📊 SEO Score & Checks
- Title length optimization (30–60 chars optimal)
- Meta description length optimization (120–160 chars optimal)
- Open Graph completeness (4 essential tags)
- Twitter Card completeness
- Heading structure (single H1 rule)
- Image alt text coverage
- Canonical URL presence
- Language attribute
- Structured data detection
- Viewport meta tag

### 🏗️ Structured Data Viewer
- JSON-LD / Schema.org detection and display
- Syntax-highlighted, collapsible blocks
- Shows @type for quick identification
- Handles multiple schema blocks per page

### 🗂️ Heading Hierarchy
- Visual tree view of all H1–H6 headings
- Color-coded level indicators
- Issue detection: missing H1, multiple H1s, skipped levels, empty headings
- Count summary for each heading level

### 🖼️ Image Alt Text Audit
- Total image count with alt text coverage percentage
- Thumbnail preview for each image
- Flags images missing alt text
- Shows dimensions and loading strategy

### ⚡ Technical Details
- Page performance metrics (TTFB, DOM load, full load time)
- Resource counts (scripts, stylesheets, iframes, forms)
- Link analysis (internal vs external, nofollow count)
- DOCTYPE, language, charset, viewport, robots meta
- Word count

### 📤 Export Reports
- **JSON** — Full data dump for programmatic use
- **Markdown** — Human-readable report
- **CSV** — Spreadsheet-friendly format
- **HTML** — Beautiful standalone report page

### 📜 Scan History
- Keeps last 100 scans with score, URL, and timestamp
- Quick access to past scan results
- Clear history option

## Installation

1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" (top right toggle)
4. Click "Load unpacked"
5. Select the `metaview/` directory

## Usage

1. Navigate to any webpage
2. Click the MetaView icon in your toolbar (or press `Ctrl+Shift+M` / `Cmd+Shift+M`)
3. Click **Scan** (or press `Alt+Shift+S`) to analyze the page
4. Browse through tabs: Overview, Social, Headings, Images, Tech, Schema, History
5. Export reports in your preferred format

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+M` / `Cmd+Shift+M` | Open MetaView side panel |
| `Alt+Shift+S` / `Option+Shift+S` | Scan current page |

## Privacy

MetaView is 100% private:
- **Zero tracking** — No analytics, no telemetry, no external calls
- **Zero cloud** — All data stays in your browser's local storage
- **Zero cost** — Completely free, no API keys needed
- **Open source** — Every line of code is inspectable

See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

## Technical Details

- **Manifest Version:** V3
- **APIs Used:** `chrome.sidePanel`, `chrome.scripting`, `chrome.storage`, `chrome.tabs`, `chrome.contextMenus`, `chrome.alarms`
- **External Dependencies:** None
- **Minimum Chrome Version:** 114+

## License

MIT License — free to use, modify, and distribute.
