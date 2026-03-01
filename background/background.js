(function () {
  "use strict";

  const TIERS = {
    1: { name: "Chaos", action: "dont_recommend" },
    2: { name: "Clutter", action: "dont_recommend" },
    3: { name: "Driftwood", action: "none" },
    4: { name: "Clarity", action: "bookmark" },
    5: { name: "Zen", action: "bookmark_highlight" },
  };

  const BADGE_COLORS = {
    1: "#ef4444",
    2: "#f97316",
    3: "#6b7280",
    4: "#22c55e",
    5: "#eab308",
  };

  // ── Message router ──────────────────────────────────────────────
  // Firefox WebExtensions: return a Promise to send an async response.

  browser.runtime.onMessage.addListener((msg) => {
    switch (msg.type) {
      case "GET_RATING":
        return getRating(msg.videoId);
      case "SET_RATING":
        return setRating(msg.videoId, msg.rating, msg.meta);
      case "GET_CHANNEL_RATINGS":
        return getChannelRatings(msg.channelId);
      case "GET_ALL_RATINGS":
        return getAllRatings(msg.filter);
      case "GET_STATS":
        return getStats();
      case "EXPORT_DATA":
        return exportData();
      case "IMPORT_DATA":
        return importData(msg.data);
      case "MARK_ACTION_TAKEN":
        return markActionTaken(msg.videoId);
      default:
        return Promise.resolve({ error: "unknown message type" });
    }
  });

  // ── Storage helpers ─────────────────────────────────────────────

  async function getRating(videoId) {
    const key = `video:${videoId}`;
    const result = await browser.storage.local.get(key);
    return result[key] || null;
  }

  async function setRating(videoId, rating, meta = {}) {
    const key = `video:${videoId}`;
    const entry = {
      rating,
      channelId: meta.channelId || "",
      channelName: meta.channelName || "",
      title: meta.title || "",
      thumbnail: meta.thumbnail || "",
      ratedAt: Date.now(),
      actionTaken: false,
    };

    await browser.storage.local.set({ [key]: entry });

    if (meta.channelId) {
      await updateChannelAggregate(meta.channelId, meta.channelName);
    }

    updateBadge(rating);
    return entry;
  }

  async function updateChannelAggregate(channelId, channelName) {
    const all = await browser.storage.local.get(null);
    let total = 0;
    let sum = 0;

    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith("video:") && v.channelId === channelId) {
        sum += v.rating;
        total++;
      }
    }

    const channelKey = `channel:${channelId}`;
    await browser.storage.local.set({
      [channelKey]: {
        avgRating: total > 0 ? +(sum / total).toFixed(2) : 0,
        totalRated: total,
        name: channelName,
      },
    });
  }

  async function getChannelRatings(channelId) {
    const all = await browser.storage.local.get(null);
    const videos = [];
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith("video:") && v.channelId === channelId) {
        videos.push({ videoId: k.replace("video:", ""), ...v });
      }
    }
    return videos;
  }

  async function getAllRatings(filter = {}) {
    const all = await browser.storage.local.get(null);
    const videos = [];

    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith("video:")) continue;
      if (filter.rating && v.rating !== filter.rating) continue;
      if (filter.channelId && v.channelId !== filter.channelId) continue;
      if (filter.search) {
        const q = filter.search.toLowerCase();
        const matches =
          (v.title || "").toLowerCase().includes(q) ||
          (v.channelName || "").toLowerCase().includes(q);
        if (!matches) continue;
      }
      videos.push({ videoId: k.replace("video:", ""), ...v });
    }

    videos.sort((a, b) => b.ratedAt - a.ratedAt);
    return videos;
  }

  async function getStats() {
    const all = await browser.storage.local.get(null);
    const stats = { total: 0, byTier: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
    const channels = new Set();

    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith("video:")) continue;
      stats.total++;
      stats.byTier[v.rating] = (stats.byTier[v.rating] || 0) + 1;
      if (v.channelId) channels.add(v.channelId);
    }

    stats.channels = channels.size;
    stats.tierNames = {};
    for (const [tier, info] of Object.entries(TIERS)) {
      stats.tierNames[tier] = info.name;
    }
    return stats;
  }

  async function exportData() {
    return browser.storage.local.get(null);
  }

  async function importData(data) {
    await browser.storage.local.set(data);
    return { success: true, count: Object.keys(data).length };
  }

  async function markActionTaken(videoId) {
    const key = `video:${videoId}`;
    const result = await browser.storage.local.get(key);
    if (result[key]) {
      result[key].actionTaken = true;
      await browser.storage.local.set({ [key]: result[key] });
    }
    return { success: true };
  }

  // ── Badge ───────────────────────────────────────────────────────

  function updateBadge(rating) {
    const tier = TIERS[rating];
    if (!tier) return;
    browser.browserAction.setBadgeText({ text: tier.name[0] });
    browser.browserAction.setBadgeBackgroundColor({
      color: BADGE_COLORS[rating],
    });
    setTimeout(() => {
      browser.browserAction.setBadgeText({ text: "" });
    }, 3000);
  }
})();
