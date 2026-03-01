(function () {
  "use strict";

  const TIERS = [
    { rating: 1, name: "Chaos", icon: "⛈", color: "#ef4444" },
    { rating: 2, name: "Clutter", icon: "🗑", color: "#f97316" },
    { rating: 3, name: "Driftwood", icon: "🌊", color: "#6b7280" },
    { rating: 4, name: "Clarity", icon: "✨", color: "#22c55e" },
    { rating: 5, name: "Zen", icon: "🪷", color: "#eab308" },
  ];

  let currentFilter = "all";
  let currentSearch = "";

  // ── Init ────────────────────────────────────────────────────────

  document.addEventListener("DOMContentLoaded", () => {
    loadStats();
    loadVideos();
    bindEvents();
  });

  // ── Stats ───────────────────────────────────────────────────────

  async function loadStats() {
    const stats = await browser.runtime.sendMessage({ type: "GET_STATS" });
    if (!stats) return;

    document.getElementById("stat-total").textContent = stats.total;
    document.getElementById("stat-channels").textContent = stats.channels || 0;

    renderTierBars(stats);
  }

  function renderTierBars(stats) {
    const container = document.getElementById("tier-bars");
    container.innerHTML = "";

    const maxCount = Math.max(...Object.values(stats.byTier), 1);

    TIERS.forEach((tier) => {
      const count = stats.byTier[tier.rating] || 0;
      const pct = (count / maxCount) * 100;

      const row = document.createElement("div");
      row.className = "tier-bar-row";
      row.innerHTML = `
        <span class="tier-bar-label">${tier.icon} ${tier.name}</span>
        <div class="tier-bar-track">
          <div class="tier-bar-fill" style="width:${pct}%;background:${tier.color}"></div>
        </div>
        <span class="tier-bar-count">${count}</span>
      `;
      container.appendChild(row);
    });
  }

  // ── Video List ──────────────────────────────────────────────────

  async function loadVideos() {
    const filter = {};
    if (currentFilter !== "all") {
      filter.rating = parseInt(currentFilter);
    }
    if (currentSearch) {
      filter.search = currentSearch;
    }

    const videos = await browser.runtime.sendMessage({
      type: "GET_ALL_RATINGS",
      filter,
    });

    renderVideos(videos || []);
  }

  function renderVideos(videos) {
    const container = document.getElementById("video-list");
    const emptyState = document.getElementById("empty-state");

    const existingItems = container.querySelectorAll(".video-item");
    existingItems.forEach((el) => el.remove());

    if (videos.length === 0) {
      emptyState.style.display = "block";
      return;
    }

    emptyState.style.display = "none";

    videos.slice(0, 50).forEach((video) => {
      const tier = TIERS.find((t) => t.rating === video.rating);
      if (!tier) return;

      const item = document.createElement("div");
      item.className = "video-item";
      item.addEventListener("click", () => {
        browser.tabs.create({
          url: `https://www.youtube.com/watch?v=${video.videoId}`,
        });
      });

      const ago = timeAgo(video.ratedAt);

      item.innerHTML = `
        <img class="video-thumb"
             src="${video.thumbnail || `https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`}"
             alt=""
             loading="lazy">
        <div class="video-info">
          <span class="video-title" title="${escapeHtml(video.title)}">${escapeHtml(video.title || video.videoId)}</span>
          <span class="video-channel">${escapeHtml(video.channelName || "Unknown channel")}</span>
          <div class="video-meta">
            <span class="video-tier-badge" style="background:${tier.color}22;color:${tier.color}">
              ${tier.icon} ${tier.name}
            </span>
            <span class="video-date">${ago}</span>
            ${video.actionTaken ? '<span class="video-date" style="color:#ef4444">blocked</span>' : ""}
          </div>
        </div>
      `;

      container.appendChild(item);
    });
  }

  // ── Events ──────────────────────────────────────────────────────

  function bindEvents() {
    // Filter pills
    document.querySelectorAll(".pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        currentFilter = pill.dataset.filter;
        loadVideos();
      });
    });

    // Search
    let searchTimeout;
    document.getElementById("search").addEventListener("input", (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        currentSearch = e.target.value.trim();
        loadVideos();
      }, 250);
    });

    // Export
    document.getElementById("btn-export").addEventListener("click", async () => {
      const data = await browser.runtime.sendMessage({ type: "EXPORT_DATA" });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `youtube-zen-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // Import
    document.getElementById("btn-import").addEventListener("click", () => {
      document.getElementById("import-file").click();
    });

    document.getElementById("import-file").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const result = await browser.runtime.sendMessage({
          type: "IMPORT_DATA",
          data,
        });

        if (result.success) {
          loadStats();
          loadVideos();
        }
      } catch (err) {
        console.error("Import failed:", err);
      }
    });
  }

  // ── Utilities ───────────────────────────────────────────────────

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    return `${months}mo ago`;
  }
})();
