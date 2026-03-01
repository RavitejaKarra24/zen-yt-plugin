# YouTube Zen

A browser extension for **Zen Browser** (Firefox-based) that lets you rate YouTube videos on a 5-tier scale and automatically triggers "Don't recommend channel" for low-quality content.

## Rating Tiers

| Tier | Name | Icon | Action |
|------|------|------|--------|
| 1 | Chaos | ⛈ | Auto "Don't recommend channel" |
| 2 | Clutter | 🗑 | Auto "Don't recommend channel" |
| 3 | Driftwood | 🌊 | No action |
| 4 | Clarity | ✨ | Bookmarked |
| 5 | Zen | 🪷 | Bookmarked + highlighted |

## Installation (Zen Browser / Firefox)

1. Open Zen Browser
2. Navigate to `about:debugging#/runtime/this-firefox`
3. Click **Load Temporary Add-on**
4. Select the `manifest.json` file from this directory
5. The extension icon appears in your toolbar

## Features

- **5-tier rating widget** on every YouTube video page
- **Auto "Don't recommend"** for Chaos and Clutter rated videos
- **Feed badges** showing your ratings on thumbnails
- **Popup dashboard** with stats, search, and filter
- **Export/Import** your ratings as JSON
- Dark mode and light mode support

## Development

```
yt-plugin-zen/
├── manifest.json           # Extension manifest (v2)
├── background/
│   └── background.js       # Storage, messaging, badge
├── content/
│   ├── youtube.js          # Content script (rating widget, DOM automation)
│   └── youtube.css         # Widget styles
├── popup/
│   ├── popup.html          # Dashboard UI
│   ├── popup.js            # Dashboard logic
│   └── popup.css           # Dashboard styles
└── icons/
    ├── icon.svg            # Source icon
    ├── icon-16.png
    ├── icon-48.png
    └── icon-128.png
```

## Privacy

All data is stored locally in your browser. No external servers, no tracking, no data collection.
