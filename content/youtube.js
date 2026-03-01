(function () {
  "use strict";

  const LOG = (...args) => console.log("[YT-Zen]", ...args);

  const TIERS = [
    { rating: 1, name: "Chaos", icon: "⛈", color: "#ef4444", desc: "Worst — auto Don't Recommend" },
    { rating: 2, name: "Clutter", icon: "🗑", color: "#f97316", desc: "Bad — auto Don't Recommend" },
    { rating: 3, name: "Driftwood", icon: "🌊", color: "#6b7280", desc: "Neutral — no action" },
    { rating: 4, name: "Clarity", icon: "✨", color: "#22c55e", desc: "Good — bookmarked" },
    { rating: 5, name: "Zen", icon: "🪷", color: "#eab308", desc: "Best — highlighted" },
  ];

  const CARD_SELECTORS =
    "ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-item-renderer";

  let currentVideoId = null;
  let playerWidgetInjected = false;
  let processingCards = false;

  // ── Helpers ─────────────────────────────────────────────────────

  function getVideoId() {
    const params = new URLSearchParams(window.location.search);
    return params.get("v");
  }

  function extractVideoId(href) {
    if (!href) return null;
    let m = href.match(/[?&]v=([\w-]+)/);
    if (m) return m[1];
    m = href.match(/\/shorts\/([\w-]+)/);
    if (m) return m[1];
    return null;
  }

  function getChannelInfo() {
    const link =
      document.querySelector("ytd-watch-metadata ytd-channel-name a") ||
      document.querySelector("#owner #channel-name a") ||
      document.querySelector("ytd-video-owner-renderer a") ||
      document.querySelector("#upload-info a");
    const channelName = link ? link.textContent.trim() : "";
    let channelId = "";
    if (link) {
      const href = link.getAttribute("href") || "";
      const m = href.match(/\/@([\w.-]+)/) || href.match(/\/(channel|c)\/([\w-]+)/);
      channelId = m ? (m[2] || m[1]) : href.replace(/^\//, "");
    }
    return { channelName, channelId };
  }

  function getVideoTitle() {
    const el =
      document.querySelector("ytd-watch-metadata h1 yt-formatted-string") ||
      document.querySelector("h1.ytd-watch-metadata") ||
      document.querySelector("#title h1");
    return el ? el.textContent.trim() : "";
  }

  function getCardMeta(card) {
    const tEl =
      card.querySelector("#video-title") ||
      card.querySelector("a#video-title-link") ||
      card.querySelector("h3 a");
    const title = tEl ? tEl.textContent.trim() : "";

    const cEl =
      card.querySelector("ytd-channel-name a") ||
      card.querySelector("#channel-name a");
    const channelName = cEl ? cEl.textContent.trim() : "";
    let channelId = "";
    if (cEl) {
      const href = cEl.getAttribute("href") || "";
      const m = href.match(/\/@([\w.-]+)/) || href.match(/\/(channel|c)\/([\w-]+)/);
      channelId = m ? (m[2] || m[1]) : href.replace(/^\//, "");
    }
    return { title, channelName, channelId };
  }

  // ── Build a rating bar ──────────────────────────────────────────

  function buildRatingBar(onRate) {
    const bar = document.createElement("div");
    bar.className = "yt-zen-bar";
    TIERS.forEach((tier) => {
      const btn = document.createElement("button");
      btn.className = "yt-zen-tier-btn";
      btn.dataset.rating = tier.rating;
      btn.title = `${tier.name} — ${tier.desc}`;
      btn.innerHTML = `<span class="yt-zen-tier-icon">${tier.icon}</span>`;
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onRate(tier.rating, bar);
      });
      bar.appendChild(btn);
    });
    return bar;
  }

  function updateBarHighlight(bar, rating) {
    if (!bar) return;
    bar.querySelectorAll(".yt-zen-tier-btn").forEach((btn) => {
      const r = parseInt(btn.dataset.rating);
      btn.classList.toggle("active", r === rating);
      btn.classList.toggle("dimmed", rating > 0 && r !== rating);
    });
  }

  // ══════════════════════════════════════════════════════════════════
  //  WATCH PAGE: Widget placed BELOW the video player as its own row
  // ══════════════════════════════════════════════════════════════════

  function injectPlayerWidget() {
    if (playerWidgetInjected) return;
    if (document.getElementById("yt-zen-player-widget")) {
      playerWidgetInjected = true;
      return;
    }

    // Find the container that holds the player — we insert after it
    const playerContainer =
      document.querySelector("#player-container-outer") ||
      document.querySelector("#player-container") ||
      document.querySelector("ytd-player#ytd-player") ||
      document.querySelector("#movie_player");

    if (!playerContainer) {
      LOG("Player container not found yet");
      return;
    }

    LOG("Injecting player widget below:", playerContainer.tagName, playerContainer.id);

    const widget = document.createElement("div");
    widget.id = "yt-zen-player-widget";
    widget.className = "yt-zen-player-widget";

    const label = document.createElement("span");
    label.className = "yt-zen-pw-label";
    label.textContent = "ZEN";
    widget.appendChild(label);

    const bar = buildRatingBar(handlePlayerRate);
    bar.id = "yt-zen-player-bar";
    widget.appendChild(bar);

    const status = document.createElement("span");
    status.className = "yt-zen-pw-status";
    status.id = "yt-zen-pw-status";
    widget.appendChild(status);

    playerContainer.parentElement.insertBefore(widget, playerContainer.nextSibling);
    playerWidgetInjected = true;

    loadPlayerRating();
  }

  async function loadPlayerRating() {
    const videoId = getVideoId();
    if (!videoId) return;
    try {
      const existing = await browser.runtime.sendMessage({ type: "GET_RATING", videoId });
      if (existing && existing.rating) {
        const bar = document.getElementById("yt-zen-player-bar");
        updateBarHighlight(bar, existing.rating);
        const tier = TIERS.find((t) => t.rating === existing.rating);
        setPlayerStatus(`${tier.icon} ${tier.name}`, tier.color);
      }
    } catch (e) { LOG("loadPlayerRating error", e); }
  }

  async function handlePlayerRate(rating, bar) {
    const videoId = getVideoId();
    if (!videoId) return;
    const { channelName, channelId } = getChannelInfo();
    const title = getVideoTitle();
    const thumbnail = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

    try {
      await browser.runtime.sendMessage({
        type: "SET_RATING", videoId, rating,
        meta: { channelId, channelName, title, thumbnail },
      });
      updateBarHighlight(bar, rating);
      const tier = TIERS.find((t) => t.rating === rating);
      setPlayerStatus(`${tier.icon} ${tier.name}`, tier.color);

      if (rating <= 2) {
        setPlayerStatus(`${tier.icon} ${tier.name} — triggering Don't Recommend...`, tier.color);
        triggerWatchDontRecommend(videoId);
      }
    } catch (e) {
      LOG("handlePlayerRate error", e);
      setPlayerStatus("Error saving", "#ef4444");
    }
  }

  function setPlayerStatus(text, color) {
    const el = document.getElementById("yt-zen-pw-status");
    if (!el) return;
    el.textContent = text;
    el.style.color = color || "#aaa";
  }

  // ══════════════════════════════════════════════════════════════════
  //  CARDS: Hover overlay on every video thumbnail (JS-driven)
  // ══════════════════════════════════════════════════════════════════

  async function processVideoCards() {
    if (processingCards) return;
    processingCards = true;

    const cards = document.querySelectorAll(CARD_SELECTORS);
    LOG("processVideoCards found", cards.length, "cards");

    for (const card of cards) {
      if (card.dataset.zenDone) continue;
      card.dataset.zenDone = "1";

      const thumbLink =
        card.querySelector("a#thumbnail") ||
        card.querySelector("a.ytd-thumbnail") ||
        card.querySelector("a[href*='watch']") ||
        card.querySelector("a[href*='/shorts/']");
      if (!thumbLink) continue;

      const videoId = extractVideoId(thumbLink.getAttribute("href"));
      if (!videoId) continue;

      // We attach the overlay to the CARD itself, not the thumbnail
      // This avoids issues with YouTube's nested thumbnail containers
      setupCardOverlay(card, videoId);
    }

    processingCards = false;
  }

  function setupCardOverlay(card, videoId) {
    // Make the card position-relative so overlay positions correctly
    const computed = getComputedStyle(card);
    if (computed.position === "static") {
      card.style.position = "relative";
    }

    const overlay = document.createElement("div");
    overlay.className = "yt-zen-card-overlay";

    const bar = buildRatingBar((rating, barEl) => {
      handleCardRate(videoId, rating, barEl, card, overlay);
    });
    overlay.appendChild(bar);

    card.appendChild(overlay);

    // JS-driven hover: show/hide on mouseenter/mouseleave
    card.addEventListener("mouseenter", () => {
      overlay.classList.add("visible");
    });
    card.addEventListener("mouseleave", () => {
      overlay.classList.remove("visible");
    });

    // Load existing rating
    browser.runtime.sendMessage({ type: "GET_RATING", videoId }).then((existing) => {
      if (existing && existing.rating) {
        addRatingBadge(card, existing.rating);
        updateBarHighlight(bar, existing.rating);
      }
    }).catch(() => {});
  }

  async function handleCardRate(videoId, rating, bar, card, overlay) {
    const meta = getCardMeta(card);
    const thumbnail = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

    try {
      await browser.runtime.sendMessage({
        type: "SET_RATING", videoId, rating,
        meta: { ...meta, thumbnail },
      });
      updateBarHighlight(bar, rating);

      // Update badge
      const oldBadge = card.querySelector(".yt-zen-badge");
      if (oldBadge) oldBadge.remove();
      addRatingBadge(card, rating);

      // Flash confirmation
      overlay.classList.add("flash");
      setTimeout(() => overlay.classList.remove("flash"), 600);

      if (rating <= 2) {
        triggerFeedDontRecommend(card, videoId);
      }
    } catch (e) { LOG("handleCardRate error", e); }
  }

  function addRatingBadge(container, rating) {
    if (container.querySelector(".yt-zen-badge")) return;
    const tier = TIERS.find((t) => t.rating === rating);
    if (!tier) return;
    const badge = document.createElement("div");
    badge.className = "yt-zen-badge";
    badge.style.setProperty("--badge-color", tier.color);
    badge.title = tier.name;
    badge.textContent = tier.icon;
    container.appendChild(badge);
  }

  // ══════════════════════════════════════════════════════════════════
  //  "Don't Recommend" automation
  // ══════════════════════════════════════════════════════════════════

  async function triggerWatchDontRecommend(videoId) {
    const menuBtn =
      document.querySelector("ytd-watch-metadata ytd-menu-renderer button") ||
      document.querySelector("ytd-watch-metadata #button-shape button") ||
      document.querySelector("#actions ytd-menu-renderer button");
    if (!menuBtn) {
      setPlayerStatus("Menu button not found", "#ef4444");
      return;
    }
    menuBtn.click();
    await waitForElement("ytd-menu-service-item-renderer");
    if (clickDontRecommendItem()) {
      browser.runtime.sendMessage({ type: "MARK_ACTION_TAKEN", videoId });
      setPlayerStatus("Don't Recommend triggered!", "#ef4444");
    } else {
      dismissMenu();
      setPlayerStatus("Menu item not found", "#f97316");
    }
  }

  async function triggerFeedDontRecommend(card, videoId) {
    const menuBtn =
      card.querySelector("yt-icon-button#button") ||
      card.querySelector("button[aria-label='Action menu']") ||
      card.querySelector("#menu button") ||
      card.querySelector("ytd-menu-renderer button");
    if (!menuBtn) return;

    menuBtn.click();
    await waitForElement("ytd-menu-service-item-renderer");
    if (clickDontRecommendItem()) {
      browser.runtime.sendMessage({ type: "MARK_ACTION_TAKEN", videoId });
    } else {
      dismissMenu();
    }
  }

  function clickDontRecommendItem() {
    const items = document.querySelectorAll("ytd-menu-service-item-renderer");
    for (const item of items) {
      const text = (item.textContent || "").toLowerCase();
      if (text.includes("don't recommend") || text.includes("not interested")) {
        item.click();
        return true;
      }
    }
    return false;
  }

  function dismissMenu() {
    const bk = document.querySelector("tp-yt-iron-overlay-backdrop");
    if (bk) bk.click();
    document.body.click();
  }

  function waitForElement(selector, timeout = 3000) {
    return new Promise((resolve) => {
      if (document.querySelector(selector)) return resolve(true);
      const obs = new MutationObserver(() => {
        if (document.querySelector(selector)) { obs.disconnect(); resolve(true); }
      });
      obs.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => { obs.disconnect(); resolve(false); }, timeout);
    });
  }

  // ══════════════════════════════════════════════════════════════════
  //  Navigation & lifecycle (YouTube is a SPA)
  // ══════════════════════════════════════════════════════════════════

  function onNavigate() {
    const videoId = getVideoId();
    LOG("onNavigate, videoId =", videoId);

    if (videoId && videoId !== currentVideoId) {
      currentVideoId = videoId;
      playerWidgetInjected = false;
      const old = document.getElementById("yt-zen-player-widget");
      if (old) old.remove();
      waitForPlayer();
    } else if (!videoId && currentVideoId) {
      currentVideoId = null;
      playerWidgetInjected = false;
      const old = document.getElementById("yt-zen-player-widget");
      if (old) old.remove();
    }

    scheduleCardProcessing();
  }

  function scheduleCardProcessing() {
    setTimeout(processVideoCards, 500);
    setTimeout(processVideoCards, 1500);
    setTimeout(processVideoCards, 3000);
  }

  function waitForPlayer() {
    let attempts = 0;
    const check = setInterval(() => {
      attempts++;
      const container =
        document.querySelector("#player-container-outer") ||
        document.querySelector("#player-container") ||
        document.querySelector("ytd-player");
      if (container) {
        clearInterval(check);
        injectPlayerWidget();
      }
      if (attempts > 50) clearInterval(check);
    }, 300);
  }

  // ── Observe DOM for new cards ───────────────────────────────────

  let observer = null;
  let debounce = null;

  function startObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver(() => {
      clearTimeout(debounce);
      debounce = setTimeout(processVideoCards, 300);
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ── Bootstrap ───────────────────────────────────────────────────

  function init() {
    LOG("init, url =", location.href);
    onNavigate();
    startObserver();

    window.addEventListener("yt-navigate-finish", () => {
      LOG("yt-navigate-finish");
      onNavigate();
    });
    window.addEventListener("popstate", () => {
      LOG("popstate");
      onNavigate();
    });

    // Title change catches SPA navigations the events miss
    const titleEl = document.querySelector("title");
    if (titleEl) {
      new MutationObserver(() => {
        if (getVideoId() !== currentVideoId) {
          LOG("title changed, re-navigating");
          onNavigate();
        }
      }).observe(titleEl, { childList: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
