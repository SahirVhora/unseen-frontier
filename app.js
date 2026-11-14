/**
 * Unseen Frontier: Application Logic
 * Handles filtering, interactive Signal vs. Hype SVG matrix, Deep Dive drawer,
 * Live OpenAlex + Europe PMC + HN Algolia sourcing, bookmarks, and shortcuts.
 */
(function () {
  "use strict";

  const DATA = window.FRONTIER_DATA;
  const STORAGE_BOOKMARKS = "unseen_frontier_bookmarks_v1";
  const STORAGE_THEME = "unseen_frontier_theme_v1";

  const state = {
    mode: "curated", // 'curated' | 'live'
    category: "all",
    hiddenGemsOnly: false,
    sortBy: "gem",
    viewMode: "grid", // 'grid' | 'list'
    searchQuery: "",
    activeItemId: null,
    depthMode: "plain", // 'plain' | 'technical'
    bookmarks: loadBookmarks(),
    liveLoadedOnce: false
  };

  // DOM References
  const el = {
    curatedView: document.getElementById("curatedView"),
    liveView: document.getElementById("liveView"),
    btnModeCurated: document.getElementById("btnModeCurated"),
    btnModeLive: document.getElementById("btnModeLive"),
    curatedCount: document.getElementById("curatedCount"),
    globalSearch: document.getElementById("globalSearch"),
    heroSpotlight: document.getElementById("heroSpotlight"),
    matrixChart: document.getElementById("matrixChart"),
    categoryPills: document.getElementById("categoryPills"),
    filterHiddenGems: document.getElementById("filterHiddenGems"),
    sortSelect: document.getElementById("sortSelect"),
    btnViewGrid: document.getElementById("btnViewGrid"),
    btnViewList: document.getElementById("btnViewList"),
    resultsCount: document.getElementById("resultsCount"),
    btnResetFilters: document.getElementById("btnResetFilters"),
    cardsContainer: document.getElementById("cardsContainer"),
    // Live
    liveSearchForm: document.getElementById("liveSearchForm"),
    liveQueryInput: document.getElementById("liveQueryInput"),
    livePresets: document.getElementById("livePresets"),
    liveStatusText: document.getElementById("liveStatusText"),
    statusOpenAlex: document.getElementById("statusOpenAlex"),
    statusEuropePMC: document.getElementById("statusEuropePMC"),
    statusHN: document.getElementById("statusHN"),
    livePapersContainer: document.getElementById("livePapersContainer"),
    liveHNContainer: document.getElementById("liveHNContainer"),
    // Drawers & Modals
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    readerDrawer: document.getElementById("readerDrawer"),
    drawerCategory: document.getElementById("drawerCategory"),
    drawerBody: document.getElementById("drawerBody"),
    drawerBookmarkBtn: document.getElementById("drawerBookmarkBtn"),
    drawerCloseBtn: document.getElementById("drawerCloseBtn"),
    bookmarksDrawer: document.getElementById("bookmarksDrawer"),
    btnBookmarks: document.getElementById("btnBookmarks"),
    bookmarkCount: document.getElementById("bookmarkCount"),
    bookmarksCloseBtn: document.getElementById("bookmarksCloseBtn"),
    bookmarksList: document.getElementById("bookmarksList"),
    btnExportBookmarks: document.getElementById("btnExportBookmarks"),
    btnClearBookmarks: document.getElementById("btnClearBookmarks"),
    btnTheme: document.getElementById("btnTheme"),
    btnHelp: document.getElementById("btnHelp"),
    shortcutsModal: document.getElementById("shortcutsModal"),
    shortcutsCloseBtn: document.getElementById("shortcutsCloseBtn"),
    toastContainer: document.getElementById("toastContainer")
  };

  // =========================================================================
  // Utilities
  // =========================================================================
  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function gemScore(item) {
    return item.impactScore - item.awarenessScore;
  }

  function showToast(msg) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    el.toastContainer.appendChild(t);
    setTimeout(() => {
      t.remove();
    }, 2800);
  }

  function loadBookmarks() {
    try {
      const raw = localStorage.getItem(STORAGE_BOOKMARKS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveBookmarks() {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(state.bookmarks));
    } catch {
      // Ignore storage quota errors
    }
    el.bookmarkCount.textContent = String(state.bookmarks.length);
  }

  function isBookmarked(id) {
    return state.bookmarks.some((b) => b.id === id);
  }

  function toggleBookmark(entry) {
    const idx = state.bookmarks.findIndex((b) => b.id === entry.id);
    if (idx >= 0) {
      state.bookmarks.splice(idx, 1);
      showToast("Removed from Reading List");
    } else {
      state.bookmarks.unshift({
        id: entry.id,
        title: entry.title,
        sourceName: entry.sourceName || "OpenAlex / Live",
        url: entry.sourceUrl || entry.url || "#",
        categoryLabel: entry.categoryLabel || "Live Paper",
        tldr: entry.tldr || entry.abstract || ""
      });
      showToast("Saved to Reading List");
    }
    saveBookmarks();
    renderCuratedCards();
    renderBookmarksDrawer();
    if (state.activeItemId === entry.id) {
      updateDrawerBookmarkState(entry.id);
    }
  }

  // =========================================================================
  // Theme Management
  // =========================================================================
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_THEME) || "dark";
    document.documentElement.setAttribute("data-theme", saved);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(STORAGE_THEME, next);
    showToast(`Switched to ${next} mode`);
  }

  // =========================================================================
  // Curated View Rendering
  // =========================================================================
  function renderHero() {
    const feat = DATA.items.find((i) => i.featured) || DATA.items[0];
    if (!feat) return;
    const gem = gemScore(feat);
    el.heroSpotlight.innerHTML = `
      <div>
        <span class="eyebrow">✦ Signal of the Week · ${escapeHtml(feat.categoryLabel)}</span>
        <h1 class="hero-title">${escapeHtml(feat.title)}</h1>
        <p class="hero-subtitle">${escapeHtml(feat.subtitle)}</p>
      </div>
      <div class="hero-why">
        <strong>Why most people missed it:</strong> ${escapeHtml(feat.whyMissed)}
      </div>
      <div class="hero-footer">
        <div class="hero-metrics">
          <div class="metric-chip">
            <span class="metric-label">Impact</span>
            <span class="metric-val">${feat.impactScore}/100</span>
          </div>
          <div class="metric-chip">
            <span class="metric-label">Public Buzz</span>
            <span class="metric-val">${feat.awarenessScore}%</span>
          </div>
          <div class="metric-chip">
            <span class="metric-label">Gem Score</span>
            <span class="metric-val" style="color: var(--accent-emerald)">+${gem}</span>
          </div>
        </div>
        <button class="primary-btn" id="heroOpenBtn">
          <span>Open Deep Dive</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M5 12h14M12 5l7 7-7 7"></path>
          </svg>
        </button>
      </div>
    `;
    document.getElementById("heroOpenBtn").addEventListener("click", () => openReader(feat.id));
  }

  function renderMatrixChart() {
    const width = 420;
    const height = 230;
    const pad = { top: 18, right: 18, bottom: 30, left: 36 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const colorMap = {
      ai: "#818cf8",
      bio: "#34d399",
      physics: "#22d3ee",
      materials: "#fbbf24",
      neuro: "#fb7185",
      metascience: "#a78bfa"
    };

    const dots = DATA.items
      .map((item) => {
        const x = pad.left + (item.awarenessScore / 100) * plotW;
        const y = pad.top + ((100 - item.impactScore) / 100) * plotH;
        const color = colorMap[item.category] || "#22d3ee";
        return `
          <circle
            class="matrix-dot"
            cx="${x.toFixed(1)}"
            cy="${y.toFixed(1)}"
            r="6"
            fill="${color}"
            fill-opacity="0.88"
            stroke="#07090e"
            stroke-width="1.5"
            data-id="${escapeHtml(item.id)}"
          >
            <title>${escapeHtml(item.title)} (Impact: ${item.impactScore}, Buzz: ${item.awarenessScore}%)</title>
          </circle>
        `;
      })
      .join("");

    el.matrixChart.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Scatter plot of Scientific Impact versus Mainstream Awareness">
        <!-- Hidden Gem Quadrant highlight (Awareness < 35, Impact > 80) -->
        <rect
          x="${pad.left}"
          y="${pad.top}"
          width="${(plotW * 0.35).toFixed(1)}"
          height="${(plotH * 0.35).toFixed(1)}"
          fill="rgba(52, 211, 153, 0.08)"
          stroke="rgba(52, 211, 153, 0.25)"
          stroke-dasharray="4 3"
          rx="4"
        />
        <text x="${pad.left + 6}" y="${pad.top + 13}" fill="#34d399" font-size="9" font-family="monospace">HIDDEN GEMS</text>

        <!-- Grid axes -->
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" stroke="rgba(148,163,184,0.28)" />
        <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" stroke="rgba(148,163,184,0.28)" />

        <text x="${pad.left + plotW / 2}" y="${height - 8}" text-anchor="middle" fill="#9aa6bc" font-size="10" font-family="monospace">
          Mainstream Awareness (%) →
        </text>
        <text
          x="12"
          y="${pad.top + plotH / 2}"
          text-anchor="middle"
          fill="#9aa6bc"
          font-size="10"
          font-family="monospace"
          transform="rotate(-90 12 ${pad.top + plotH / 2})"
        >
          Impact →
        </text>

        ${dots}
      </svg>
    `;

    el.matrixChart.querySelectorAll(".matrix-dot").forEach((dot) => {
      dot.addEventListener("click", () => openReader(dot.getAttribute("data-id")));
    });
  }

  function renderCategoryPills() {
    el.categoryPills.innerHTML = DATA.categories
      .map((cat) => {
        const active = state.category === cat.id ? "active" : "";
        return `
          <button class="cat-pill ${active}" data-cat="${escapeHtml(cat.id)}" role="tab" aria-selected="${state.category === cat.id}">
            <span>${cat.icon}</span>
            <span>${escapeHtml(cat.label)}</span>
          </button>
        `;
      })
      .join("");

    el.categoryPills.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.getAttribute("data-cat");
        renderCategoryPills();
        renderCuratedCards();
      });
    });
  }

  function getFilteredItems() {
    const q = state.searchQuery.trim().toLowerCase();
    let list = DATA.items.filter((item) => {
      if (state.category !== "all" && item.category !== state.category) return false;
      if (state.hiddenGemsOnly && item.awarenessScore >= 20) return false;
      if (q) {
        const hay = `${item.title} ${item.subtitle} ${item.tldr} ${item.tags.join(" ")} ${item.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (state.sortBy === "gem") return gemScore(b) - gemScore(a);
      if (state.sortBy === "impact") return b.impactScore - a.impactScore;
      if (state.sortBy === "obscure") return a.awarenessScore - b.awarenessScore;
      if (state.sortBy === "newest") return b.date.localeCompare(a.date);
      return 0;
    });

    return list;
  }

  function renderCuratedCards() {
    const items = getFilteredItems();
    const hasFilters = state.category !== "all" || state.hiddenGemsOnly || state.searchQuery.trim() !== "";
    el.btnResetFilters.classList.toggle("hidden", !hasFilters);
    el.resultsCount.textContent = `Showing ${items.length} of ${DATA.items.length} breakthroughs`;
    el.curatedCount.textContent = String(DATA.items.length);

    el.cardsContainer.classList.toggle("list-view", state.viewMode === "list");

    if (items.length === 0) {
      el.cardsContainer.innerHTML = `
        <div class="drawer-box" style="grid-column: 1 / -1; text-align: center; padding: 40px;">
          <p style="color: var(--text-muted); margin-bottom: 12px;">No curated breakthroughs match your current filter.</p>
          <button class="secondary-btn" id="emptyResetBtn">Reset Filters</button>
        </div>
      `;
      document.getElementById("emptyResetBtn").addEventListener("click", resetFilters);
      return;
    }

    el.cardsContainer.innerHTML = items
      .map((item) => {
        const saved = isBookmarked(item.id);
        return `
          <article class="signal-card" data-id="${escapeHtml(item.id)}" tabindex="0">
            <div>
              <div class="card-top">
                <span class="cat-badge">${escapeHtml(item.categoryLabel)}</span>
                <span class="gem-badge">${escapeHtml(item.badge)} · +${gemScore(item)}</span>
              </div>
              <h3 class="card-title" style="margin-top: 12px;">${escapeHtml(item.title)}</h3>
              <p class="card-subtitle" style="margin-top: 8px;">${escapeHtml(item.subtitle)}</p>
            </div>

            <div>
              <div class="card-bars" style="margin-bottom: 12px;">
                <div class="bar-item">
                  <div class="bar-label"><span>Impact</span><span>${item.impactScore}</span></div>
                  <div class="bar-track"><div class="bar-fill impact" style="width: ${item.impactScore}%"></div></div>
                </div>
                <div class="bar-item">
                  <div class="bar-label"><span>Public Buzz</span><span>${item.awarenessScore}%</span></div>
                  <div class="bar-track"><div class="bar-fill awareness" style="width: ${item.awarenessScore}%"></div></div>
                </div>
              </div>

              <div class="card-footer">
                <span>${escapeHtml(item.date)} · ${escapeHtml(item.readTime)} · TRL ${item.trl}/9</span>
                <div class="card-actions">
                  <button
                    class="bookmark-mini ${saved ? "saved" : ""}"
                    data-bookmark="${escapeHtml(item.id)}"
                    aria-label="Bookmark ${escapeHtml(item.title)}"
                    title="Save to Reading List"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2">
                      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    el.cardsContainer.querySelectorAll(".signal-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-bookmark]")) return;
        openReader(card.getAttribute("data-id"));
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter") openReader(card.getAttribute("data-id"));
      });
    });

    el.cardsContainer.querySelectorAll("[data-bookmark]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = DATA.items.find((i) => i.id === btn.getAttribute("data-bookmark"));
        if (item) toggleBookmark(item);
      });
    });
  }

  function resetFilters() {
    state.category = "all";
    state.hiddenGemsOnly = false;
    state.searchQuery = "";
    el.filterHiddenGems.checked = false;
    el.globalSearch.value = "";
    renderCategoryPills();
    renderCuratedCards();
  }

  // =========================================================================
  // Deep Dive Reader Drawer
  // =========================================================================
  function updateDrawerBookmarkState(id) {
    const saved = isBookmarked(id);
    el.drawerBookmarkBtn.style.color = saved ? "var(--accent-amber)" : "";
  }

  const DEFAULT_TITLE = "Unseen Frontier | Under-the-Radar AI & Science Intelligence";

  function openReader(id) {
    const item = DATA.items.find((i) => i.id === id);
    if (!item) return;
    state.activeItemId = id;
    document.title = `${item.title} | Unseen Frontier`;
    if (window.location.hash !== `#signal=${encodeURIComponent(id)}`) {
      history.replaceState(null, "", `#signal=${encodeURIComponent(id)}`);
    }

    el.drawerCategory.innerHTML = `<span class="cat-badge">${escapeHtml(item.categoryLabel)}</span> <span style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-dim);margin-left:8px;">TRL ${item.trl}/9 · ${escapeHtml(item.date)}</span>`;
    updateDrawerBookmarkState(id);

    el.drawerBookmarkBtn.onclick = () => toggleBookmark(item);

    renderDrawerBody(item);

    el.drawerBackdrop.classList.remove("hidden");
    el.readerDrawer.classList.remove("hidden");
    el.bookmarksDrawer.classList.add("hidden");
  }

  function renderDrawerBody(item) {
    const explanation = state.depthMode === "plain" ? item.plainEnglish : item.technical;
    el.drawerBody.innerHTML = `
      <div>
        <h2 class="drawer-title" id="drawerTitle">${escapeHtml(item.title)}</h2>
        <p style="color: var(--text-muted); margin-top: 8px;">${escapeHtml(item.subtitle)}</p>
      </div>

      <div class="drawer-box">
        <h3>15-Second TL;DR</h3>
        <p>${escapeHtml(item.tldr)}</p>
      </div>

      <div class="drawer-box" style="border-left: 3px solid var(--accent-amber);">
        <h3>Why Most People Missed It</h3>
        <p>${escapeHtml(item.whyMissed)}</p>
      </div>

      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <span class="eyebrow">How It Works</span>
          <div class="depth-switcher" role="group" aria-label="Explanation depth">
            <button class="depth-btn ${state.depthMode === "plain" ? "active" : ""}" data-depth="plain">Plain English</button>
            <button class="depth-btn ${state.depthMode === "technical" ? "active" : ""}" data-depth="technical">Technical Depth</button>
          </div>
        </div>
        <div class="drawer-box">
          <p>${escapeHtml(explanation)}</p>
        </div>
      </div>

      <div class="drawer-box">
        <h3>Field Intelligence</h3>
        <p><strong>Impact:</strong> ${escapeHtml(item.metrics.impact)}</p>
        <p style="margin-top:6px;"><strong>Timeline:</strong> ${escapeHtml(item.metrics.timeline)}</p>
        <p style="margin-top:6px;"><strong>Key Bottleneck:</strong> ${escapeHtml(item.metrics.bottleneck)}</p>
      </div>

      <div class="drawer-actions-row">
        <a class="primary-btn" href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">
          Open Primary Source (${escapeHtml(item.sourceName.split("/")[0].trim())}) ↗
        </a>
        <button class="secondary-btn" id="btnCopyBibtex">Copy Citation (DOI)</button>
      </div>
    `;

    el.drawerBody.querySelectorAll(".depth-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.depthMode = btn.getAttribute("data-depth");
        renderDrawerBody(item);
      });
    });

    document.getElementById("btnCopyBibtex").addEventListener("click", () => {
      const citation = `${item.title} (${item.date}). ${item.sourceName}. DOI: ${item.doi}`;
      navigator.clipboard?.writeText(citation).then(
        () => showToast("Citation copied to clipboard"),
        () => showToast(`DOI: ${item.doi}`)
      );
    });
  }

  function closeDrawers() {
    el.drawerBackdrop.classList.add("hidden");
    el.readerDrawer.classList.add("hidden");
    el.bookmarksDrawer.classList.add("hidden");
    el.shortcutsModal.classList.add("hidden");
    document.title = DEFAULT_TITLE;
    if (window.location.hash.startsWith("#signal=")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  // =========================================================================
  // Bookmarks Drawer
  // =========================================================================
  function renderBookmarksDrawer() {
    if (state.bookmarks.length === 0) {
      el.bookmarksList.innerHTML = `
        <div class="drawer-box" style="text-align:center; padding: 32px;">
          <p style="color:var(--text-muted);">No saved briefs yet. Click the bookmark icon on any card or live paper to build your reading list.</p>
        </div>
      `;
      return;
    }

    el.bookmarksList.innerHTML = state.bookmarks
      .map(
        (b) => `
      <div class="drawer-box">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <span class="cat-badge">${escapeHtml(b.categoryLabel)}</span>
          <button class="text-btn danger" data-remove-bm="${escapeHtml(b.id)}">Remove</button>
        </div>
        <h4 style="margin:0 0 6px; font-size:0.95rem;">${escapeHtml(b.title)}</h4>
        <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:10px;">${escapeHtml(b.tldr).slice(0, 140)}...</p>
        <a href="${escapeHtml(b.url)}" target="_blank" rel="noopener noreferrer" class="text-btn" style="padding-left:0;">Open Source ↗</a>
      </div>
    `
      )
      .join("");

    el.bookmarksList.querySelectorAll("[data-remove-bm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-remove-bm");
        state.bookmarks = state.bookmarks.filter((b) => b.id !== id);
        saveBookmarks();
        renderBookmarksDrawer();
        renderCuratedCards();
      });
    });
  }

  // =========================================================================
  // Live Preprint Radar (OpenAlex + Europe PMC + Hacker News Algolia)
  // =========================================================================
  function reconstructAbstract(invertedIndex) {
    if (!invertedIndex || typeof invertedIndex !== "object") return "";
    const words = [];
    for (const [word, positions] of Object.entries(invertedIndex)) {
      for (const pos of positions) {
        words[pos] = word;
      }
    }
    return words.filter(Boolean).join(" ").slice(0, 320) + "...";
  }

  function renderLivePresets() {
    el.livePresets.innerHTML = DATA.livePresets
      .map(
        (p) =>
          `<button type="button" class="preset-chip" data-query="${escapeHtml(p.query)}">${escapeHtml(p.label)}</button>`
      )
      .join("");

    el.livePresets.querySelectorAll(".preset-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-query");
        el.liveQueryInput.value = q;
        fetchLiveSignals(q);
      });
    });
  }

  async function fetchLiveSignals(query) {
    const q = (query || "").trim();
    if (!q) return;

    el.liveStatusText.textContent = `Scanning OpenAlex, Europe PMC & Hacker News for "${q}"...`;
    el.statusOpenAlex.className = "source-pill";
    el.statusOpenAlex.textContent = "OpenAlex: Fetching...";
    el.statusEuropePMC.className = "source-pill";
    el.statusEuropePMC.textContent = "Europe PMC: Fetching...";
    el.statusHN.className = "source-pill";
    el.statusHN.textContent = "HN Signal: Fetching...";

    el.livePapersContainer.innerHTML = `<div class="drawer-box"><p style="color:var(--text-muted);">Querying open science repositories...</p></div>`;
    el.liveHNContainer.innerHTML = `<div class="drawer-box"><p style="color:var(--text-muted);">Checking technical community discussions...</p></div>`;

    const encoded = encodeURIComponent(q);

    const openAlexUrl = `https://api.openalex.org/works?search=${encoded}&sort=publication_date:desc&per-page=8&mailto=unseen-frontier@example.org`;
    const europePmcUrl = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encoded}&format=json&pageSize=5&resultType=core`;
    const hnUrl = `https://hn.algolia.com/api/v1/search?query=${encoded}&tags=story&hitsPerPage=6`;

    const [oaRes, epmcRes, hnRes] = await Promise.allSettled([
      fetch(openAlexUrl).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
      fetch(europePmcUrl).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
      fetch(hnUrl).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    ]);

    const papers = [];

    if (oaRes.status === "fulfilled" && Array.isArray(oaRes.value.results)) {
      el.statusOpenAlex.className = "source-pill ok";
      el.statusOpenAlex.textContent = `OpenAlex: ${oaRes.value.results.length} works`;
      for (const w of oaRes.value.results) {
        const abstract = reconstructAbstract(w.abstract_inverted_index) || "OpenAlex indexed work. Click to read the full paper or preprint.";
        const oaUrl = w.open_access?.oa_url || w.doi || w.id;
        const venue = w.primary_location?.source?.display_name || "Preprint / Journal";
        papers.push({
          id: `oa_${w.id}`,
          title: w.title || "Untitled Work",
          abstract,
          date: w.publication_date || String(w.publication_year || ""),
          citations: w.cited_by_count || 0,
          sourceName: `OpenAlex · ${venue}`,
          url: oaUrl,
          categoryLabel: "Live OpenAlex"
        });
      }
    } else {
      el.statusOpenAlex.className = "source-pill err";
      el.statusOpenAlex.textContent = "OpenAlex: Offline / Blocked";
    }

    if (epmcRes.status === "fulfilled" && epmcRes.value.resultList?.result) {
      const results = epmcRes.value.resultList.result;
      el.statusEuropePMC.className = "source-pill ok";
      el.statusEuropePMC.textContent = `Europe PMC: ${results.length} works`;
      for (const p of results) {
        papers.push({
          id: `epmc_${p.id}`,
          title: p.title || "Untitled Biomedical Paper",
          abstract: p.abstractText ? p.abstractText.slice(0, 300) + "..." : "Indexed in Europe PMC.",
          date: p.firstPublicationDate || p.pubYear || "",
          citations: p.citedByCount || 0,
          sourceName: `Europe PMC · ${p.journalTitle || p.source || "Preprint"}`,
          url: p.doi ? `https://doi.org/${p.doi}` : `https://europepmc.org/article/${p.source}/${p.id}`,
          categoryLabel: "Live Europe PMC"
        });
      }
    } else {
      el.statusEuropePMC.className = "source-pill err";
      el.statusEuropePMC.textContent = "Europe PMC: Offline / Blocked";
    }

    if (papers.length > 0) {
      el.livePapersContainer.innerHTML = papers
        .map(
          (p) => `
        <article class="live-paper-card">
          <div class="card-top">
            <span class="cat-badge">${escapeHtml(p.sourceName)}</span>
            <span class="gem-badge">Citations: ${p.citations}</span>
          </div>
          <h3 class="live-paper-title">${escapeHtml(p.title)}</h3>
          <p class="live-paper-abstract">${escapeHtml(p.abstract)}</p>
          <div class="live-paper-meta">
            <span>Published: ${escapeHtml(p.date)}</span>
            <div style="display:flex; gap:10px; align-items:center;">
              <button class="text-btn" data-live-save="${escapeHtml(p.id)}">Save</button>
              <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="secondary-btn" style="padding:5px 10px;">Read Paper ↗</a>
            </div>
          </div>
        </article>
      `
        )
        .join("");

      el.livePapersContainer.querySelectorAll("[data-live-save]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = papers.find((x) => x.id === btn.getAttribute("data-live-save"));
          if (found) toggleBookmark(found);
        });
      });
    } else {
      el.livePapersContainer.innerHTML = `
        <div class="drawer-box">
          <p style="color:var(--text-muted);">No live papers loaded (you may be offline or in a restricted network). Switch to <strong>Curated Briefs</strong> for full offline intelligence.</p>
        </div>
      `;
    }

    if (hnRes.status === "fulfilled" && Array.isArray(hnRes.value.hits)) {
      const hits = hnRes.value.hits;
      el.statusHN.className = "source-pill ok";
      el.statusHN.textContent = `HN Signal: ${hits.length} threads`;
      el.liveHNContainer.innerHTML =
        hits.length > 0
          ? hits
              .map(
                (h) => `
          <div class="live-paper-card" style="padding:14px;">
            <h4 style="margin:0 0 6px; font-size:0.92rem; line-height:1.35;">${escapeHtml(h.title)}</h4>
            <div class="live-paper-meta" style="padding-top:6px;">
              <span>▲ ${h.points || 0} pts · 💬 ${h.num_comments || 0}</span>
              <a href="https://news.ycombinator.com/item?id=${escapeHtml(h.objectID)}" target="_blank" rel="noopener noreferrer" class="text-btn">Thread ↗</a>
            </div>
          </div>
        `
              )
              .join("")
          : `<div class="drawer-box"><p style="color:var(--text-muted);">No recent HN discussions yet, a sign this topic is still deeply under the radar!</p></div>`;
    } else {
      el.statusHN.className = "source-pill err";
      el.statusHN.textContent = "HN Signal: Offline";
      el.liveHNContainer.innerHTML = `<div class="drawer-box"><p style="color:var(--text-muted);">HN Algolia unavailable offline.</p></div>`;
    }

    el.liveStatusText.textContent = `Live scan complete for "${q}"`;
  }

  // =========================================================================
  // Mode Switching & Event Wiring
  // =========================================================================
  function setMode(mode) {
    state.mode = mode;
    el.btnModeCurated.classList.toggle("active", mode === "curated");
    el.btnModeLive.classList.toggle("active", mode === "live");
    el.curatedView.classList.toggle("hidden", mode !== "curated");
    el.liveView.classList.toggle("hidden", mode !== "live");

    if (mode === "live" && !state.liveLoadedOnce) {
      state.liveLoadedOnce = true;
      fetchLiveSignals(el.liveQueryInput.value);
    }
  }

  function bindEvents() {
    el.btnModeCurated.addEventListener("click", () => setMode("curated"));
    el.btnModeLive.addEventListener("click", () => setMode("live"));

    el.globalSearch.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      if (state.mode !== "curated") setMode("curated");
      renderCuratedCards();
    });

    el.filterHiddenGems.addEventListener("change", (e) => {
      state.hiddenGemsOnly = e.target.checked;
      renderCuratedCards();
    });

    el.sortSelect.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderCuratedCards();
    });

    el.btnViewGrid.addEventListener("click", () => {
      state.viewMode = "grid";
      el.btnViewGrid.classList.add("active");
      el.btnViewList.classList.remove("active");
      renderCuratedCards();
    });

    el.btnViewList.addEventListener("click", () => {
      state.viewMode = "list";
      el.btnViewList.classList.add("active");
      el.btnViewGrid.classList.remove("active");
      renderCuratedCards();
    });

    el.btnResetFilters.addEventListener("click", resetFilters);

    el.liveSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      fetchLiveSignals(el.liveQueryInput.value);
    });

    // Drawers & Modals
    el.drawerBackdrop.addEventListener("click", closeDrawers);
    el.drawerCloseBtn.addEventListener("click", closeDrawers);
    el.bookmarksCloseBtn.addEventListener("click", closeDrawers);
    el.shortcutsCloseBtn.addEventListener("click", closeDrawers);

    el.btnBookmarks.addEventListener("click", () => {
      renderBookmarksDrawer();
      el.drawerBackdrop.classList.remove("hidden");
      el.bookmarksDrawer.classList.remove("hidden");
      el.readerDrawer.classList.add("hidden");
    });

    el.btnExportBookmarks.addEventListener("click", () => {
      if (state.bookmarks.length === 0) {
        showToast("Nothing to export yet");
        return;
      }
      const md = state.bookmarks
        .map((b) => `- **${b.title}** (${b.categoryLabel}) - [Source](${b.url})\n  ${b.tldr}`)
        .join("\n\n");
      navigator.clipboard?.writeText(md).then(
        () => showToast("Reading list copied as Markdown!"),
        () => showToast("Clipboard blocked. Please check browser permissions.")
      );
    });

    el.btnClearBookmarks.addEventListener("click", () => {
      state.bookmarks = [];
      saveBookmarks();
      renderBookmarksDrawer();
      renderCuratedCards();
      showToast("Cleared Reading List");
    });

    el.btnTheme.addEventListener("click", toggleTheme);

    el.btnHelp.addEventListener("click", () => {
      el.shortcutsModal.classList.remove("hidden");
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        el.globalSearch.focus();
        return;
      }

      if (e.key === "Escape") {
        closeDrawers();
        return;
      }

      if (typing) return;

      if (e.key === "/") {
        e.preventDefault();
        el.globalSearch.focus();
      } else if (e.key.toLowerCase() === "l") {
        setMode(state.mode === "curated" ? "live" : "curated");
      } else if (e.key.toLowerCase() === "b") {
        el.btnBookmarks.click();
      } else if (e.key.toLowerCase() === "t") {
        toggleTheme();
      } else if (e.key === "?") {
        el.shortcutsModal.classList.toggle("hidden");
      }
    });
  }

  // =========================================================================
  // Boot
  // =========================================================================
  function updateDynamicMeta() {
    const footerEl = document.getElementById("footerDynamicStatus");
    if (footerEl) {
      const dailyCount = DATA.dailyCount || 0;
      footerEl.innerHTML = `<strong>Unseen Frontier</strong>: ${DATA.items.length} signals (${dailyCount} auto-synced today) | Last synced ${escapeHtml(DATA.lastUpdated || "today")} | Daily refresh at 08:00 UK time.`;
    }
    const schemaEl = document.getElementById("jsonLdSchema");
    if (schemaEl) {
      try {
        const schema = JSON.parse(schemaEl.textContent);
        schema.dateModified = DATA.lastUpdated;
        schema.mainEntity.numberOfItems = DATA.items.length;
        schemaEl.textContent = JSON.stringify(schema);
      } catch {
        // Ignore JSON-LD parse errors
      }
    }
  }

  async function refreshFromJsonIfOnline() {
    if (window.location.protocol === "file:") return;
    try {
      const res = await fetch(`data.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const fresh = await res.json();
      if (fresh && Array.isArray(fresh.items) && fresh.items.length > 0) {
        DATA.items = fresh.items;
        DATA.lastUpdated = fresh.lastUpdated;
        DATA.dailyCount = fresh.dailyCount;
        renderHero();
        renderMatrixChart();
        renderCuratedCards();
        updateDynamicMeta();
      }
    } catch {
      // Fall back silently to bundled data.js
    }
  }

  function init() {
    initTheme();
    saveBookmarks();
    renderHero();
    renderMatrixChart();
    renderCategoryPills();
    renderCuratedCards();
    renderLivePresets();
    updateDynamicMeta();
    bindEvents();
    refreshFromJsonIfOnline();

    if (window.location.hash.startsWith("#signal=")) {
      const targetId = decodeURIComponent(window.location.hash.slice("#signal=".length));
      openReader(targetId);
    }
  }

  init();
})();
