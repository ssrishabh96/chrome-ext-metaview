# Privacy Policy — MetaView: SEO Meta Inspector

**Last Updated:** August 8, 2026

## Overview

MetaView is designed with privacy as a core principle. The extension operates entirely within your browser with zero external data transmission.

## Data Collection

**MetaView does NOT collect, transmit, or share any data.**

Specifically, MetaView does NOT:
- Send data to any external server
- Use analytics or tracking services
- Store data outside your browser
- Access data from pages you haven't explicitly scanned
- Share data with third parties
- Use cookies for tracking

## Data Storage

MetaView stores the following data **locally in your browser** using Chrome's `chrome.storage.local` API:

1. **Scan History** — URLs, SEO scores, and timestamps of pages you've scanned (last 100, configurable)
2. **Settings** — Your preferences (auto-scan, dark mode, export format)
3. **Engagement Data** — Local-only usage statistics for your reference (features used, streaks)

All stored data:
- Never leaves your browser
- Can be cleared at any time via the History tab or Chrome's extension storage controls
- Is automatically cleaned up (history capped at 100 entries)

## Permissions

- **activeTab** — Read meta tags from the page you're currently viewing, only when you initiate a scan
- **tabs** — Detect page navigation for auto-scan and active tab identification
- **scripting** — Inject the meta data extraction script into the page DOM
- **storage** — Save your scan history and settings locally
- **sidePanel** — Display the MetaView interface in Chrome's side panel
- **contextMenus** — Add right-click menu options for quick scanning
- **alarms** — Periodic cleanup of old scan history

## Host Permissions

- **\<all_urls\>** — Required to scan meta tags on any webpage. The extension only accesses page data when you explicitly click "Scan" or enable auto-scan.

## Changes

If we ever change this privacy policy, we will update this document and the "Last Updated" date above.

## Contact

For questions about this privacy policy, please open an issue on the extension's repository.
