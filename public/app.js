/**
 * Tokyo Vinyl Daily · Apple Music 大封面极简交互核心（动静双模式自适应）
 */
(function () {
  const FAV_STORAGE_KEY = "tvd_favorites_v1";
  const LISTENED_STORAGE_KEY = "tvd_listened_v1";
  const LAYOUT_STORAGE_KEY = "tvd_layout_v2";
  const PROMPTS_STORAGE_KEY = "tvd_prompts_v1";
  const DAILY_TARGET_COUNT = 30;

  const FALLBACK_COVER_SVG =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%23202026'/%3E%3Ctext x='50' y='59' text-anchor='middle' fill='%23fa243c' font-size='32' font-family='sans-serif'%3E♪%3C/text%3E%3C/svg%3E";

  const SHORT_GENRE_LABELS = {
    citypop: "City Pop",
    j_rnb: "R&B",
    j_jazz: "Jazz",
    jpop: "J-Pop",
    anisong: "动漫",
  };

  const state = {
    staticMode: false,
    meta: null,
    pool: [],
    globalCatalog: [],
    catalogPromise: null,
    today: "",
    currentDate: "",
    playlist: null,
    archives: [],
    view: "daily", // 'daily' | 'favorites'
    layout: loadPlainStorage(LAYOUT_STORAGE_KEY, "list"), // 'list' | 'grid'
    genre: "all",
    source: "all", // 'all' | 'resonance' | 'apple' | 'netease' | 'qq'
    mood: "all",
    query: "",
    favorites: loadJsonStorage(FAV_STORAGE_KEY, {}),
    listened: loadJsonStorage(LISTENED_STORAGE_KEY, {}),
    prompts: loadJsonStorage(PROMPTS_STORAGE_KEY, []), // [{ text, enabled }]
    customTracks: [],
    customLoading: false,
    customReqSeq: 0,
    queue: [],
    playingKey: null,
    isPlaying: false,
    posterTheme: "dark",
    loading: false,
    detailKey: null,
  };

  const $ = (id) => document.getElementById(id);
  const audio = $("audioEl");
  const els = {
    ambientArtwork: $("ambientArtwork"),
    brandHome: $("brandHome"),
    btnArchive: $("btnArchive"),
    btnPoster: $("btnPoster"),
    btnExport: $("btnExport"),
    btnRefresh: $("btnRefresh"),
    refreshLabel: $("refreshLabel"),
    archiveCount: $("archiveCount"),
    archiveSubtitle: $("archiveSubtitle"),

    heroCoverBtn: $("heroCoverBtn"),
    heroCoverImg: $("heroCoverImg"),
    heroPlayBadge: $("heroPlayBadge"),
    issueDateTag: $("issueDateTag"),
    heroSubMeta: $("heroSubMeta"),
    playlistTitle: $("playlistTitle"),
    heroFeaturedLine: $("heroFeaturedLine"),
    btnPlayAll: $("btnPlayAll"),
    btnPrevDate: $("btnPrevDate"),
    btnNextDate: $("btnNextDate"),
    datePickerInline: $("datePickerInline"),

    dailyCountBadge: $("dailyCountBadge"),
    favCountBadge: $("favCountBadge"),
    promptForm: $("promptForm"),
    promptInput: $("promptInput"),
    btnAddPrompt: $("btnAddPrompt"),
    btnGeneratePrompts: $("btnGeneratePrompts"),
    promptActiveRow: $("promptActiveRow"),
    activePromptTags: $("activePromptTags"),
    btnClearPrompts: $("btnClearPrompts"),
    suggestedPromptChips: $("suggestedPromptChips"),
    btnToggleGenrePicker: $("btnToggleGenrePicker"),
    genrePickerPanel: $("genrePickerPanel"),
    customActiveDot: $("customActiveDot"),
    genreChips: $("genreChips"),
    sourceChips: $("sourceChips"),
    moodChips: $("moodChips"),
    btnToggleFilters: $("btnToggleFilters"),
    advancedFilters: $("advancedFilters"),
    activeFilterDot: $("activeFilterDot"),
    listSummaryText: $("listSummaryText"),
    btnResetFilters: $("btnResetFilters"),
    trackList: $("trackList"),

    playerMetaBtn: $("playerMetaBtn"),
    playerCover: $("playerCover"),
    playerTitle: $("playerTitle"),
    playerArtist: $("playerArtist"),
    btnPrevTrack: $("btnPrevTrack"),
    btnPlayPause: $("btnPlayPause"),
    btnNextTrack: $("btnNextTrack"),
    timeCurrent: $("timeCurrent"),
    timeTotal: $("timeTotal"),
    seekBar: $("seekBar"),
    volumeBar: $("volumeBar"),
    btnPlayerFav: $("btnPlayerFav"),
    playerExtLinks: $("playerExtLinks"),

    detailBackdrop: $("detailBackdrop"),
    btnCloseDetail: $("btnCloseDetail"),
    detailBgBlur: $("detailBgBlur"),
    detailBody: $("detailBody"),

    archiveBackdrop: $("archiveBackdrop"),
    archiveDrawer: $("archiveDrawer"),
    btnCloseArchive: $("btnCloseArchive"),
    archiveDateInput: $("archiveDateInput"),
    btnJumpDate: $("btnJumpDate"),
    archiveList: $("archiveList"),

    posterBackdrop: $("posterBackdrop"),
    btnClosePoster: $("btnClosePoster"),
    posterCanvas: $("posterCanvas"),
    btnDownloadPoster: $("btnDownloadPoster"),

    exportBackdrop: $("exportBackdrop"),
    btnCloseExport: $("btnCloseExport"),
    exportPreview: $("exportPreview"),
    btnCopyPlain: $("btnCopyPlain"),
    btnCopyMarkdown: $("btnCopyMarkdown"),
    btnDownloadCsv: $("btnDownloadCsv"),

    toast: $("toast"),
  };

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function loadPlainStorage(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function saveJsonStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore
    }
  }

  function savePlainStorage(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // ignore
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2400);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const IS_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "");

  function extractNeteaseSongId(url) {
    const m = String(url || "").match(/[?&]id=(\d+)/);
    return m ? m[1] : "";
  }

  function extractQQSongMid(url) {
    const m = String(url || "").match(/songDetail\/([A-Za-z0-9]+)/);
    return m ? m[1] : "";
  }

  function launchMobileAppWithFallback(appScheme, fallbackUrl, appName) {
    let jumped = false;
    const onHide = () => {
      if (document.hidden) {
        jumped = true;
        cleanup();
      }
    };
    const onPageHide = () => {
      jumped = true;
      cleanup();
    };
    const timer = setTimeout(() => {
      cleanup();
      if (!jumped && !document.hidden && fallbackUrl) {
        showToast(`未检测到${appName} App，正在打开网页版…`);
        window.location.href = fallbackUrl;
      }
    }, 1700);

    function cleanup() {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
    }

    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    window.location.href = appScheme;
  }

  function openPlatformLink(platform, track) {
    if (!track) return;
    const links = track.links || {};
    const keyword = `${track.title || ""} ${String(track.artist || "").split("/")[0].trim()}`.trim();
    const encodedKw = encodeURIComponent(keyword);

    // 桌面端保持直接新标签页打开网页版
    if (!IS_MOBILE) {
      const desktopUrl = links[platform];
      if (desktopUrl) window.open(desktopUrl, "_blank", "noopener,noreferrer");
      return;
    }

    // 手机端：Apple Music 由系统 Universal Links 自动唤起
    if (platform === "apple") {
      if (links.apple) window.location.href = links.apple;
      return;
    }

    // 手机端：网易云音乐 App 唤起（支持单曲直达 & 搜索直达）
    if (platform === "netease") {
      const songId = extractNeteaseSongId(links.netease);
      const scheme = songId
        ? `orpheus://song/${songId}`
        : `orpheus://search?keyword=${encodedKw}`;
      const fallback = songId
        ? `https://y.music.163.com/m/song?id=${songId}`
        : `https://y.music.163.com/m/search?s=${encodedKw}&type=1`;
      launchMobileAppWithFallback(scheme, fallback, "网易云音乐");
      return;
    }

    // 手机端：QQ 音乐 App 唤起（支持单曲直达 & 搜索直达）
    if (platform === "qq") {
      const mid = extractQQSongMid(links.qq);
      if (mid) {
        const playPayload = encodeURIComponent(
          JSON.stringify({ song: [{ type: "0", songmid: mid }], action: "play" })
        );
        const scheme = `qqmusic://qq.com/media/playSonglist?p=${playPayload}`;
        const fallback = `https://i.y.qq.com/v8/playsong.html?songmid=${mid}`;
        launchMobileAppWithFallback(scheme, fallback, "QQ 音乐");
      } else {
        const searchPayload = encodeURIComponent(JSON.stringify({ key: keyword }));
        const scheme = `qqmusic://qq.com/other/search?p=${searchPayload}`;
        const fallback = `https://y.qq.com/n/ryqq/search?w=${encodedKw}`;
        launchMobileAppWithFallback(scheme, fallback, "QQ 音乐");
      }
    }
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function shiftDateStr(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  }

  function getGenreMeta(genreId, track) {
    const list = (state.meta && state.meta.genres) || [];
    const found = list.find((g) => g.id === genreId);
    if (found) return found;
    const label = (track && track.genre_label) || SHORT_GENRE_LABELS[genreId] || genreId || "Music";
    const accent =
      (track && track.genre_color) ||
      (window.TVD_PROMPTS && window.TVD_PROMPTS.colorForGenreLabel(label)) ||
      "#fa243c";
    return { id: genreId, label, accent };
  }

  function getShortGenreLabel(genreId) {
    return SHORT_GENRE_LABELS[genreId] || getGenreMeta(genreId).label;
  }

  function setAmbientCover(url) {
    if (!url) return;
    els.ambientArtwork.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
  }

  async function apiFetch(url, options) {
    const res = await fetch(url, options);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("application/json")) throw new Error("Non-JSON response");
    return res.json();
  }

  async function staticJsonFetch(relPath) {
    const res = await fetch(relPath, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function setLoadingState(loading, message) {
    state.loading = loading;
    els.btnRefresh.disabled = loading;
    els.refreshLabel.textContent = loading ? "加载中" : "换一批";
    if (loading) {
      els.trackList.innerHTML = `
        <div class="loading-card">
          <div class="spinner"></div>
          <div>${escapeHtml(message || "正在加载今日精选…")}</div>
        </div>
      `;
    }
  }

  function applyLayoutClass() {
    const isList = state.layout === "list";
    els.trackList.classList.toggle("is-list", isList);
    document.querySelectorAll(".layout-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.layout === state.layout);
    });
  }

  async function init() {
    audio.volume = Number(els.volumeBar.value || 0.85);
    applyLayoutClass();
    bindEvents();
    updateFavBadge();
    renderPromptUI();

    try {
      const meta = await apiFetch("./api/meta");
      state.staticMode = false;
      state.meta = meta;
    } catch {
      state.staticMode = true;
      try {
        const staticMeta = await staticJsonFetch("./static-data/meta.json");
        state.meta = staticMeta;
        state.archives = staticMeta.archives || [];
      } catch (err) {
        els.trackList.innerHTML = `<div class="empty-state">加载失败：${escapeHtml(err.message)}</div>`;
        return;
      }
    }

    state.today = state.meta.today;
    state.currentDate = state.meta.today;
    els.datePickerInline.value = state.meta.today;
    els.archiveDateInput.value = state.meta.today;
    els.archiveSubtitle.textContent = `每日 ${state.meta.refresh_schedule || "08:00"} 自动更新`;
    els.refreshLabel.textContent = "换一批";

    renderStaticChips();

    // 静默预加载同源全网 14 大曲风静态曲库（确保国内手机直连 0 超时）
    state.catalogPromise = staticJsonFetch("./static-data/global-catalog.json")
      .then((d) => {
        state.globalCatalog = d.tracks || [];
      })
      .catch(() => {
        state.globalCatalog = [];
      });

    if (state.staticMode) {
      els.archiveCount.textContent = String(state.archives.length);
      renderArchives();
      staticJsonFetch("./static-data/pool.json")
        .then((d) => {
          state.pool = d.tracks || [];
        })
        .catch(() => {});
      await loadPlaylist(state.currentDate, true);
    } else {
      await Promise.all([loadPlaylist(state.currentDate), loadArchives()]);
    }

    // 如果用户之前保存了偏好词条，自动进入全网定制推荐
    if (getActivePromptTexts().length > 0) {
      state.view = "custom";
      renderPromptUI();
      await runPromptRecommendation(false);
    }
  }

  function renderStaticChips() {
    const genres = (state.meta && state.meta.genres) || [];
    els.genreChips.innerHTML =
      `<button class="chip active" data-genre="all" type="button">全部</button>` +
      genres
        .map(
          (g) => `
        <button class="chip" data-genre="${g.id}" type="button">
          <span class="genre-dot" style="background:${g.accent}"></span>
          <span>${escapeHtml(getShortGenreLabel(g.id))}</span>
        </button>`
        )
        .join("");

    const moods = (state.meta && state.meta.moods) || [];
    els.moodChips.innerHTML =
      `<button class="chip active" data-mood="all" type="button">全部</button>` +
      moods
        .map(
          (m) => `<button class="chip" data-mood="${escapeHtml(m)}" type="button">${escapeHtml(m)}</button>`
        )
        .join("");
  }

  async function loadPlaylist(dateStr, fallbackLatest) {
    setLoadingState(true, `加载 ${dateStr} 精选…`);
    try {
      let data;
      if (state.staticMode) {
        try {
          data = await staticJsonFetch(`./static-data/${encodeURIComponent(dateStr)}.json`);
        } catch {
          if (fallbackLatest) {
            data = await staticJsonFetch("./static-data/latest.json");
          } else {
            showToast(`${dateStr} 尚未归档`);
            renderTracks();
            return;
          }
        }
      } else {
        data = await apiFetch(`./api/playlist?date=${encodeURIComponent(dateStr)}`);
      }
      state.playlist = data;
      state.currentDate = data.date;
      els.datePickerInline.value = data.date;
      els.archiveDateInput.value = data.date;
      renderHero();
      renderTracks();
      if (!state.staticMode) {
        loadArchives();
      } else {
        renderArchives();
      }
    } catch (err) {
      els.trackList.innerHTML = `<div class="empty-state">加载失败：${escapeHtml(err.message)}</div>`;
    } finally {
      setLoadingState(false);
    }
  }

  function shuffleArray(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function buildStaticRoamPlaylist() {
    const basePool = state.pool.length >= 15 ? state.pool : (state.playlist && state.playlist.tracks) || [];
    if (!basePool.length) return;
    const quotas = { citypop: 8, j_rnb: 6, j_jazz: 4, jpop: 6, anisong: 6 };
    const picked = [];
    const usedKeys = new Set();
    const usedArtists = new Set();

    Object.entries(quotas).forEach(([g, q]) => {
      const candidates = shuffleArray(basePool.filter((t) => t.genre === g));
      let count = 0;
      for (const t of candidates) {
        if (count >= q) break;
        const aKey = (t.artist || "").toLowerCase();
        if (usedKeys.has(t.track_key) || usedArtists.has(aKey)) continue;
        picked.push(t);
        usedKeys.add(t.track_key);
        usedArtists.add(aKey);
        count++;
      }
    });

    for (const t of shuffleArray(basePool)) {
      if (picked.length >= DAILY_TARGET_COUNT) break;
      if (usedKeys.has(t.track_key)) continue;
      picked.push(t);
      usedKeys.add(t.track_key);
    }

    const finalTracks = shuffleArray(picked).map((t, idx) => ({ ...t, position: idx + 1 }));
    state.playlist = {
      ...state.playlist,
      title: "曲库漫游精选",
      subtitle: "Roaming Mix",
      editorial_note: `从历期曲库（${basePool.length} 首）随机重排`,
      tracks: finalTracks,
    };
    renderHero();
    renderTracks();
    showToast(`已随机切换 ${finalTracks.length} 首精选`);
  }

  async function refreshCurrentPlaylist() {
    if (state.loading) return;
    if (state.view === "custom") {
      await runPromptRecommendation(true);
      return;
    }
    if (state.staticMode) {
      buildStaticRoamPlaylist();
      return;
    }
    setLoadingState(true, "正在重新采集三端推荐…");
    try {
      const data = await apiFetch("./api/playlist/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: state.currentDate || state.today, reshuffle: true }),
      });
      state.playlist = data;
      renderHero();
      renderTracks();
      loadArchives();
      showToast(`已更新今日 ${(data.tracks || []).length} 首精选`);
    } catch (err) {
      showToast("刷新失败：" + err.message);
      renderTracks();
    } finally {
      setLoadingState(false);
    }
  }

  async function loadArchives() {
    try {
      const res = await apiFetch("./api/archives");
      state.archives = res.archives || [];
      els.archiveCount.textContent = String(state.archives.length);
      renderArchives();
    } catch {
      // ignore
    }
  }

  function getActivePromptTexts() {
    return (state.prompts || []).filter((p) => p.enabled !== false).map((p) => p.text);
  }

  function savePrompts() {
    saveJsonStorage(PROMPTS_STORAGE_KEY, state.prompts);
  }

  function renderPromptUI() {
    const activeTexts = getActivePromptTexts();
    const hasCustom = state.prompts.length > 0;
    if (els.customActiveDot) {
      els.customActiveDot.hidden = activeTexts.length === 0;
    }
    if (els.promptActiveRow) {
      els.promptActiveRow.hidden = !hasCustom;
    }
    if (els.activePromptTags) {
      els.activePromptTags.innerHTML = state.prompts
        .map(
          (p, i) => `
          <span class="prompt-pill ${p.enabled === false ? "is-muted" : ""}">
            <button class="prompt-pill-toggle" data-prompt-toggle="${i}" type="button" title="${p.enabled === false ? "点击启用" : "点击停用"}">${escapeHtml(p.text)}</button>
            <button class="prompt-pill-remove" data-prompt-remove="${i}" type="button" title="移除">×</button>
          </span>`
        )
        .join("");
    }
    if (els.suggestedPromptChips && window.TVD_PROMPTS) {
      const addedSet = new Set(state.prompts.map((p) => p.text.toLowerCase()));
      els.suggestedPromptChips.innerHTML = window.TVD_PROMPTS.SUGGESTED_PROMPTS.map(
        (label) => `
        <button class="chip chip-suggest ${addedSet.has(label.toLowerCase()) ? "is-added" : ""}" data-suggest-prompt="${escapeHtml(label)}" type="button">
          ${addedSet.has(label.toLowerCase()) ? "✓ " : "+ "}${escapeHtml(label)}
        </button>`
      ).join("");
    }
  }

  function resetLocalFilters() {
    state.genre = "all";
    state.source = "all";
    state.mood = "all";
    state.query = "";
    if (els.genreChips) {
      els.genreChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.genre === "all"));
    }
    if (els.sourceChips) {
      els.sourceChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.source === "all"));
    }
    if (els.moodChips) {
      els.moodChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.mood === "all"));
    }
  }

  async function addPromptText(rawText) {
    const parts = String(rawText || "")
      .split(/[，,、；;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    parts.forEach((text) => {
      const idx = state.prompts.findIndex((p) => p.text.toLowerCase() === text.toLowerCase());
      if (idx !== -1) {
        state.prompts[idx].enabled = true;
      } else {
        state.prompts.push({ text, enabled: true });
      }
    });
    resetLocalFilters();
    state.view = "custom";
    document.querySelectorAll(".view-tab").forEach((b) => b.classList.remove("active"));
    savePrompts();
    renderPromptUI();
    await runPromptRecommendation(false);
  }

  async function toggleGenreChipPrompt(label) {
    const idx = state.prompts.findIndex((p) => p.text.toLowerCase() === label.toLowerCase());
    if (idx !== -1) {
      state.prompts.splice(idx, 1);
    } else {
      state.prompts.push({ text: label, enabled: true });
    }
    savePrompts();
    if (getActivePromptTexts().length === 0) {
      state.view = "daily";
      state.customTracks = [];
      document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === "daily"));
      renderPromptUI();
      renderHero();
      renderTracks();
      return;
    }
    resetLocalFilters();
    state.view = "custom";
    document.querySelectorAll(".view-tab").forEach((b) => b.classList.remove("active"));
    renderPromptUI();
    await runPromptRecommendation(false);
  }

  async function runPromptRecommendation(shuffleMode) {
    const active = getActivePromptTexts();
    if (!active.length) {
      state.customTracks = [];
      state.view = "daily";
      document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === "daily"));
      renderPromptUI();
      renderHero();
      renderTracks();
      return;
    }
    if (!window.TVD_PROMPTS) return;

    resetLocalFilters();
    const reqId = ++state.customReqSeq;
    state.customLoading = true;
    setLoadingState(true, `正在全网根据「${active.join(" / ")}」定制 30 首…`);
    try {
      if (state.catalogPromise) {
        await state.catalogPromise;
      }
      const combinedPool = []
        .concat(state.globalCatalog || [])
        .concat(state.pool || [])
        .concat((state.playlist && state.playlist.tracks) || []);
      const res = await window.TVD_PROMPTS.recommendByPrompts(active, combinedPool, {
        shuffle: Boolean(shuffleMode),
      });
      if (reqId !== state.customReqSeq) return;
      state.customTracks = res.tracks || [];
      renderHero();
      renderTracks();
      if (state.customTracks.length > 0) {
        if (res.usedCatalogFallback) {
          showToast(`直连海外曲库较慢，已从全网内置曲库为你精选 ${state.customTracks.length} 首`);
        } else {
          showToast(`已为你全网定制 ${state.customTracks.length} 首推荐`);
        }
      } else if (res.networkFailed) {
        showToast("连接海外曲库超时，请稍后重试");
      } else {
        showToast("全网未找到匹配曲目，试试更简短的词条");
      }
    } catch (err) {
      if (reqId !== state.customReqSeq) return;
      showToast("推荐失败：" + err.message);
      renderTracks();
    } finally {
      if (reqId === state.customReqSeq) {
        state.customLoading = false;
        setLoadingState(false);
      }
    }
  }

  function renderHero() {
    const pl = state.playlist;
    if (!pl) return;

    const isCustom = state.view === "custom";
    const activePrompts = getActivePromptTexts();

    if (isCustom) {
      const tracks = state.customTracks || [];
      els.issueDateTag.textContent = "全网定制";
      els.heroSubMeta.textContent = `${tracks.length} 首 · ${activePrompts.length} 个词条`;
      els.playlistTitle.textContent = activePrompts.length
        ? activePrompts.slice(0, 3).join(" × ") + (activePrompts.length > 3 ? " 等" : "")
        : "自由定制你的曲风";
      els.dailyCountBadge.textContent = String((pl.tracks || []).length);

      const lead =
        (state.playingKey && findTrackByKey(state.playingKey)) ||
        tracks.find((t) => t.cover_url) ||
        (pl.tracks || []).find((t) => t.cover_url);
      if (lead) {
        if (lead.cover_url) {
          els.heroCoverImg.src = lead.cover_url;
          setAmbientCover(lead.cover_url);
        }
        els.heroFeaturedLine.textContent = tracks.length
          ? `${lead.title} — ${lead.artist}`
          : "输入任意曲风、艺人或脑海里的词，立即全网推荐";
      }
      els.heroCoverBtn.classList.toggle("is-playing", Boolean(state.playingKey && state.isPlaying));
      els.heroPlayBadge.textContent = state.playingKey && state.isPlaying ? "❚❚" : "▶";
      return;
    }

    const tracks = pl.tracks || [];
    const st = pl.source_stats || {};
    const resonance = st.resonance_tracks ?? tracks.filter((t) => (t.sources || []).length >= 2).length;

    els.issueDateTag.textContent = pl.date.replace(/-/g, ".");
    els.heroSubMeta.textContent = `${tracks.length} 首 · 共振 ${resonance}`;
    els.playlistTitle.textContent = pl.title;
    els.dailyCountBadge.textContent = String(tracks.length);

    const activeTrack =
      (state.playingKey && findTrackByKey(state.playingKey)) ||
      tracks.find((t) => t.cover_url) ||
      tracks[0];

    if (activeTrack) {
      if (activeTrack.cover_url) {
        els.heroCoverImg.src = activeTrack.cover_url;
        setAmbientCover(activeTrack.cover_url);
        if (!state.playingKey) {
          els.playerCover.src = activeTrack.cover_url;
        }
      }
      els.heroFeaturedLine.textContent = `${activeTrack.title} — ${activeTrack.artist}`;
    }

    els.heroCoverBtn.classList.toggle("is-playing", Boolean(state.playingKey && state.isPlaying));
    els.heroPlayBadge.textContent = state.playingKey && state.isPlaying ? "❚❚" : "▶";
  }

  function getActiveSourceTracks() {
    if (state.view === "favorites") {
      return Object.values(state.favorites).sort((a, b) => (b._savedAt || 0) - (a._savedAt || 0));
    }
    if (state.view === "custom") {
      return state.customTracks || [];
    }
    return (state.playlist && state.playlist.tracks) || [];
  }

  function getFilteredTracks() {
    const base = getActiveSourceTracks();
    const q = state.query.trim().toLowerCase();

    return base.filter((t) => {
      if (state.genre !== "all" && t.genre !== state.genre) return false;
      const srcs = t.sources || [];
      if (state.source === "resonance" && srcs.length < 2) return false;
      if (["apple", "netease", "qq"].includes(state.source) && !srcs.includes(state.source)) {
        return false;
      }
      if (state.mood !== "all" && !(t.moods || []).includes(state.mood)) return false;
      if (q) {
        const hay = `${t.title} ${t.artist} ${t.album} ${t.anime_title || ""} ${t.review_text || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function updateFilterIndicator() {
    const hasAdv = state.source !== "all" || state.mood !== "all";
    const hasAny = hasAdv || state.genre !== "all" || state.query.trim() !== "";
    els.activeFilterDot.hidden = !hasAdv;
    els.btnResetFilters.hidden = !hasAny;
  }

  function renderTracks() {
    const allTracks = getActiveSourceTracks();
    const filtered = getFilteredTracks();
    state.queue = filtered;
    updateFilterIndicator();

    els.listSummaryText.textContent =
      filtered.length === allTracks.length ? `${allTracks.length} 首` : `${filtered.length} / ${allTracks.length} 首`;

    if (filtered.length === 0) {
      els.trackList.innerHTML = `
        <div class="empty-state">
          ${
            state.view === "favorites" && allTracks.length === 0
              ? "还没有收藏歌曲，点击封面上的 ♡ 即可收藏"
              : state.view === "custom" && getActivePromptTexts().length === 0
              ? "在上方输入喜欢的艺人、曲风、动漫或心情提示词，马上生成 30 首专属推荐"
              : "没有匹配的曲目"
          }
        </div>
      `;
      return;
    }

    applyLayoutClass();
    if (state.layout === "list") {
      els.trackList.innerHTML = filtered.map((t, idx) => renderTrackRow(t, idx)).join("");
    } else {
      els.trackList.innerHTML = filtered.map((t, idx) => renderAlbumCard(t, idx)).join("");
    }
  }

  function renderAlbumCard(track) {
    const gMeta = getGenreMeta(track.genre, track);
    const isCurrent = state.playingKey === track.track_key;
    const isPlaying = isCurrent && state.isPlaying;
    const isFav = Boolean(state.favorites[track.track_key]);
    const isTripleResonance = (track.sources || []).length >= 3;

    const coverHtml = track.cover_url
      ? `<img src="${escapeHtml(track.cover_url)}" alt="${escapeHtml(track.title)}" loading="lazy" />`
      : `<div class="cover-fallback">♪</div>`;

    const cornerBadge = isTripleResonance
      ? `<span class="art-corner-badge is-resonance" title="三平台共振">✦</span>`
      : "";

    const eqBadge = isPlaying
      ? `<span class="art-eq-badge" aria-label="播放中"><span></span><span></span><span></span></span>`
      : "";

    return `
      <article class="album-card ${isCurrent ? "is-playing" : ""}" data-action="detail" data-key="${escapeHtml(track.track_key)}">
        <div class="album-art-wrap">
          ${coverHtml}
          ${cornerBadge}
          ${eqBadge}
          <div class="art-hover-bar">
            <button class="art-play-btn" data-action="play" data-key="${escapeHtml(track.track_key)}" type="button" title="${isPlaying ? "暂停" : "试听"}">
              ${isPlaying ? "❚❚" : "▶"}
            </button>
            <div class="art-mini-actions">
              <button class="art-circle-btn ${isFav ? "is-fav" : ""}" data-action="fav" data-key="${escapeHtml(track.track_key)}" type="button" title="${isFav ? "取消收藏" : "收藏"}">
                ${isFav ? "♥" : "♡"}
              </button>
              <button class="art-circle-btn" data-action="detail" data-key="${escapeHtml(track.track_key)}" type="button" title="详情与三端链接">
                ···
              </button>
            </div>
          </div>
        </div>
        <div class="album-meta">
          <h3 class="album-title" title="${escapeHtml(track.title)}">${escapeHtml(track.title)}</h3>
          <div class="album-artist-row">
            <span class="album-genre-dot" style="background:${gMeta.accent}" title="${escapeHtml(gMeta.label)}"></span>
            <span class="album-artist" title="${escapeHtml(track.artist)}">${escapeHtml(track.artist)}</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderTrackRow(track, idx) {
    const gMeta = getGenreMeta(track.genre, track);
    const isCurrent = state.playingKey === track.track_key;
    const isPlaying = isCurrent && state.isPlaying;
    const isFav = Boolean(state.favorites[track.track_key]);

    const coverHtml = track.cover_url
      ? `<img src="${escapeHtml(track.cover_url)}" alt="${escapeHtml(track.title)}" loading="lazy" />`
      : `<div class="cover-fallback" style="font-size:20px">♪</div>`;

    return `
      <article class="track-row ${isCurrent ? "is-playing" : ""}" data-action="detail" data-key="${escapeHtml(track.track_key)}">
        <div class="row-idx">${isPlaying ? "♪" : String(track.position || idx + 1).padStart(2, "0")}</div>
        <button class="row-cover" data-action="play" data-key="${escapeHtml(track.track_key)}" type="button" title="试听">
          ${coverHtml}
        </button>
        <div class="row-main">
          <div class="row-title">
            ${escapeHtml(track.title)}${track.matched_prompt && state.view === "custom" ? `<span class="row-prompt-tag">${escapeHtml(track.matched_prompt)}</span>` : ""}
          </div>
          <div class="row-artist">
            <span class="genre-dot" style="background:${gMeta.accent};display:inline-block;margin-right:5px;vertical-align:middle"></span>${escapeHtml(track.artist)}
          </div>
        </div>
        <div class="row-album">${escapeHtml(track.album || "")}</div>
        <div class="row-actions">
          <button class="row-icon-btn ${isFav ? "is-fav" : ""}" data-action="fav" data-key="${escapeHtml(track.track_key)}" type="button" title="收藏">
            ${isFav ? "♥" : "♡"}
          </button>
          <button class="row-icon-btn" data-action="detail" data-key="${escapeHtml(track.track_key)}" type="button" title="详情">
            ···
          </button>
        </div>
      </article>
    `;
  }

  function findTrackByKey(key) {
    const inQueue = state.queue.find((t) => t.track_key === key);
    if (inQueue) return inQueue;
    const inCustom = (state.customTracks || []).find((t) => t.track_key === key);
    if (inCustom) return inCustom;
    const inDaily = ((state.playlist && state.playlist.tracks) || []).find((t) => t.track_key === key);
    if (inDaily) return inDaily;
    return state.favorites[key] || null;
  }

  function openDetailModal(trackKey) {
    const track = findTrackByKey(trackKey);
    if (!track) return;
    state.detailKey = trackKey;
    const gMeta = getGenreMeta(track.genre, track);
    const isPlaying = state.playingKey === trackKey && state.isPlaying;
    const isFav = Boolean(state.favorites[trackKey]);
    const srcs = track.sources || [];
    const ranks = track.source_ranks || {};
    const links = track.links || {};

    els.detailBgBlur.style.backgroundImage = track.cover_url
      ? `url("${track.cover_url.replace(/"/g, "%22")}")`
      : "none";

    const resonanceTag =
      srcs.length >= 3
        ? `<span class="detail-tag is-resonance">✦ 三平台共振</span>`
        : srcs.length === 2
        ? `<span class="detail-tag is-resonance">✦ 双平台共振</span>`
        : "";

    const animeTag = track.anime_title
      ? `<span class="detail-tag is-anime">${escapeHtml(track.anime_title)}</span>`
      : "";

    const moodTags = (track.moods || [])
      .map((m) => `<span class="detail-tag"># ${escapeHtml(m)}</span>`)
      .join("");

    const rankTips = srcs
      .map((s) => {
        const name = s === "apple" ? "Apple" : s === "netease" ? "网易云" : "QQ";
        const info = ranks[s];
        return info ? `${name} #${info.rank}` : name;
      })
      .join(" · ");

    els.detailBody.innerHTML = `
      <div class="detail-cover">
        <img src="${escapeHtml(track.cover_url || FALLBACK_COVER_SVG)}" alt="${escapeHtml(track.title)}" />
      </div>
      <div class="detail-info">
        <div class="detail-tags">
          <span class="detail-tag" style="color:${gMeta.accent}">${escapeHtml(gMeta.label)}</span>
          ${animeTag}
          ${resonanceTag}
          ${moodTags}
        </div>
        <h2 class="detail-title" id="detailTitle">${escapeHtml(track.title)}</h2>
        <div class="detail-artist-line">
          ${escapeHtml(track.artist)}${track.album ? ` · ${escapeHtml(track.album)}` : ""}${track.release_year ? ` (${escapeHtml(track.release_year)})` : ""}
        </div>
        ${track.review_text ? `<p class="detail-review">${escapeHtml(track.review_text)}</p>` : ""}
        <div class="detail-arrangement">
          ${track.arrangement_note ? escapeHtml(track.arrangement_note) : ""}${rankTips ? `${track.arrangement_note ? " · " : ""}${escapeHtml(rankTips)}` : ""}
        </div>
        <div class="detail-actions">
          <button class="btn-play-all" data-detail-action="play" data-key="${escapeHtml(trackKey)}" type="button">
            <span>${isPlaying ? "❚❚ 暂停试听" : "▶ 试听 30s"}</span>
          </button>
          <button class="btn-ghost" data-detail-action="fav" data-key="${escapeHtml(trackKey)}" type="button">
            <span>${isFav ? "♥ 已收藏" : "♡ 收藏"}</span>
          </button>
        </div>
        <div class="detail-links">
          <a class="ext-link-pill" data-ext-platform="apple" data-key="${escapeHtml(trackKey)}" href="${escapeHtml(links.apple || "#")}" target="_blank" rel="noopener noreferrer">
            <span class="dot dot-apple"></span>Apple Music
          </a>
          <a class="ext-link-pill" data-ext-platform="netease" data-key="${escapeHtml(trackKey)}" href="${escapeHtml(links.netease || "#")}" target="_blank" rel="noopener noreferrer">
            <span class="dot dot-netease"></span>网易云音乐
          </a>
          <a class="ext-link-pill" data-ext-platform="qq" data-key="${escapeHtml(trackKey)}" href="${escapeHtml(links.qq || "#")}" target="_blank" rel="noopener noreferrer">
            <span class="dot dot-qq"></span>QQ 音乐
          </a>
        </div>
      </div>
    `;

    els.detailBackdrop.hidden = false;
  }

  function closeDetailModal() {
    els.detailBackdrop.hidden = true;
    state.detailKey = null;
  }

  function playTrack(trackKey) {
    const track = findTrackByKey(trackKey);
    if (!track) return;

    if (state.playingKey === trackKey && audio.src) {
      if (audio.paused) {
        audio.play().catch(() => showToast("请再次点击播放"));
      } else {
        audio.pause();
      }
      return;
    }

    if (!track.preview_url) {
      showToast("暂无试听片段，已为你打开完整版链接");
      openDetailModal(trackKey);
      return;
    }

    state.playingKey = trackKey;
    audio.src = track.preview_url;
    audio.currentTime = 0;
    updatePlayerUI(track);
    audio.play().catch(() => showToast("播放启动失败，请重试"));
    renderTracks();
  }

  function updatePlayerUI(track) {
    if (!track) return;
    els.playerTitle.textContent = track.title;
    els.playerArtist.textContent = track.artist;

    if (track.cover_url) {
      els.playerCover.src = track.cover_url;
      els.heroCoverImg.src = track.cover_url;
      setAmbientCover(track.cover_url);
    }
    els.heroFeaturedLine.textContent = `${track.title} — ${track.artist}`;

    const isFav = Boolean(state.favorites[track.track_key]);
    els.btnPlayerFav.textContent = isFav ? "♥" : "♡";
    els.btnPlayerFav.style.color = isFav ? "#fa243c" : "";

    const links = track.links || {};
    const tKey = escapeHtml(track.track_key);
    els.playerExtLinks.innerHTML = `
      <a class="ext-dot-link" data-ext-platform="apple" data-key="${tKey}" href="${escapeHtml(links.apple || "#")}" target="_blank" rel="noopener noreferrer" title="Apple Music"><span class="dot dot-apple"></span></a>
      <a class="ext-dot-link" data-ext-platform="netease" data-key="${tKey}" href="${escapeHtml(links.netease || "#")}" target="_blank" rel="noopener noreferrer" title="网易云音乐"><span class="dot dot-netease"></span></a>
      <a class="ext-dot-link" data-ext-platform="qq" data-key="${tKey}" href="${escapeHtml(links.qq || "#")}" target="_blank" rel="noopener noreferrer" title="QQ 音乐"><span class="dot dot-qq"></span></a>
    `;
  }

  function syncPlayingVisuals(playing) {
    state.isPlaying = playing;
    els.btnPlayPause.textContent = playing ? "❚❚" : "▶";
    els.heroCoverBtn.classList.toggle("is-playing", playing);
    els.heroPlayBadge.textContent = playing ? "❚❚" : "▶";
    renderTracks();
    if (state.detailKey && !els.detailBackdrop.hidden) {
      openDetailModal(state.detailKey);
    }
  }

  function playAdjacent(delta) {
    const playable = state.queue.filter((t) => t.preview_url);
    if (!playable.length) {
      showToast("当前列表暂无可试听音频");
      return;
    }
    const idx = playable.findIndex((t) => t.track_key === state.playingKey);
    const nextIdx = idx === -1 ? 0 : (idx + delta + playable.length) % playable.length;
    playTrack(playable[nextIdx].track_key);
  }

  function toggleFavorite(trackKey) {
    const track = findTrackByKey(trackKey);
    if (!track) return;
    if (state.favorites[trackKey]) {
      delete state.favorites[trackKey];
      showToast("已取消收藏");
    } else {
      state.favorites[trackKey] = { ...track, _savedAt: Date.now() };
      showToast("已加入收藏 ♥");
    }
    saveJsonStorage(FAV_STORAGE_KEY, state.favorites);
    updateFavBadge();
    if (state.playingKey === trackKey) updatePlayerUI(track);
    if (state.detailKey === trackKey && !els.detailBackdrop.hidden) openDetailModal(trackKey);
    renderTracks();
  }

  function markListened(trackKey) {
    if (state.listened[trackKey]) return;
    state.listened[trackKey] = true;
    saveJsonStorage(LISTENED_STORAGE_KEY, state.listened);
  }

  function updateFavBadge() {
    els.favCountBadge.textContent = String(Object.keys(state.favorites).length);
  }

  function renderArchives() {
    if (!state.archives.length) {
      els.archiveList.innerHTML = `<div class="empty-state">暂无往期记录</div>`;
      return;
    }
    els.archiveList.innerHTML = state.archives
      .map(
        (a) => `
      <button class="archive-item ${a.date === state.currentDate ? "active" : ""}" data-archive-date="${escapeHtml(a.date)}" type="button">
        ${
          a.lead_cover
            ? `<img class="archive-thumb" src="${escapeHtml(a.lead_cover)}" alt="" loading="lazy" />`
            : `<div class="archive-thumb" style="display:flex;align-items:center;justify-content:center;color:#fa243c">♪</div>`
        }
        <div class="archive-info">
          <div class="archive-date">${escapeHtml(a.date)}</div>
          <div class="archive-title">${escapeHtml(a.title)}</div>
          <div class="archive-meta">${a.track_count} 首</div>
        </div>
      </button>
    `
      )
      .join("");
  }

  function openArchiveDrawer(open) {
    els.archiveBackdrop.hidden = !open;
    els.archiveDrawer.hidden = !open;
  }

  async function openPosterModal(open) {
    els.posterBackdrop.hidden = !open;
    if (open && state.playlist) {
      const posterPlaylist =
        state.view === "custom" && state.customTracks.length
          ? {
              ...state.playlist,
              title: getActivePromptTexts().slice(0, 3).join(" × ") || "定制日系歌单",
              subtitle: "CUSTOM PROMPT MIX",
              editorial_note: `偏好提示词：${getActivePromptTexts().join(" / ")}`,
              tracks: state.customTracks,
            }
          : state.playlist;
      await window.renderSharePoster(els.posterCanvas, posterPlaylist, state.posterTheme, {
        staticMode: state.staticMode,
      });
    }
  }

  function buildPlainExportText() {
    return getActiveSourceTracks()
      .map((t) => `${t.title} - ${t.artist}`)
      .join("\n");
  }

  function buildMarkdownExportText() {
    const pl = state.playlist;
    const tracks = getActiveSourceTracks();
    const header =
      state.view === "favorites"
        ? `# Tokyo Vinyl Daily · 收藏 (${tracks.length} 首)\n\n`
        : `# ${pl ? pl.title : "Tokyo Vinyl Daily"} (${state.currentDate})\n\n`;
    const body = tracks
      .map((t, i) => {
        const g = getGenreMeta(t.genre).label;
        const anime = t.anime_title ? ` | ${t.anime_title}` : "";
        return `${String(i + 1).padStart(2, "0")}. **${t.title}** — ${t.artist} [${g}${anime}]\n    ${t.review_text || ""}`;
      })
      .join("\n\n");
    return header + body;
  }

  function downloadCsv() {
    const tracks = getActiveSourceTracks();
    const cols = ["序号", "歌名", "艺人", "专辑", "年份", "流派", "番剧标注", "来源平台", "推荐语", "Apple Music", "网易云音乐", "QQ音乐"];
    const esc = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
    const rows = [cols.map(esc).join(",")];
    tracks.forEach((t, i) => {
      const links = t.links || {};
      rows.push(
        [
          i + 1,
          t.title,
          t.artist,
          t.album,
          t.release_year,
          getGenreMeta(t.genre).label,
          t.anime_title || "",
          (t.sources || []).join(" / "),
          t.review_text || "",
          links.apple || "",
          links.netease || "",
          links.qq || "",
        ]
          .map(esc)
          .join(",")
      );
    });
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokyo-vinyl-daily-${state.currentDate || "playlist"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV 已下载");
  }

  function openExportModal(open) {
    els.exportBackdrop.hidden = !open;
    if (open) els.exportPreview.value = buildPlainExportText();
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(okMsg),
        () => fallbackCopy(text, okMsg)
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(okMsg);
  }

  function stepArchiveDate(delta) {
    if (!state.staticMode) {
      const next = shiftDateStr(state.currentDate, delta);
      if (delta > 0 && state.today && next > state.today) {
        showToast("已是最新一期");
        return;
      }
      loadPlaylist(next);
      return;
    }
    const dates = state.archives.map((a) => a.date);
    const idx = dates.indexOf(state.currentDate);
    const targetIdx = idx === -1 ? 0 : idx - delta;
    if (targetIdx < 0) {
      showToast("已是最新一期");
      return;
    }
    if (targetIdx >= dates.length) {
      showToast("已是最早一期");
      return;
    }
    loadPlaylist(dates[targetIdx]);
  }

  function bindEvents() {
    els.brandHome.addEventListener("click", () => {
      state.view = "daily";
      document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === "daily"));
      renderPromptUI();
      if (state.today) loadPlaylist(state.today, true);
      else renderTracks();
    });

    els.btnRefresh.addEventListener("click", refreshCurrentPlaylist);

    const startPlayAll = () => {
      if (state.playingKey && audio.src) {
        playTrack(state.playingKey);
        return;
      }
      const firstPlayable = state.queue.find((t) => t.preview_url);
      if (firstPlayable) playTrack(firstPlayable.track_key);
      else showToast("当前列表暂无可试听音频");
    };

    els.btnPlayAll.addEventListener("click", startPlayAll);
    els.heroCoverBtn.addEventListener("click", startPlayAll);

    els.btnPrevDate.addEventListener("click", () => stepArchiveDate(-1));
    els.btnNextDate.addEventListener("click", () => stepArchiveDate(1));
    els.datePickerInline.addEventListener("change", (e) => {
      if (e.target.value) loadPlaylist(e.target.value);
    });

    document.querySelectorAll(".view-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.view = btn.dataset.view;
        document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b === btn));
        renderPromptUI();
        renderHero();
        renderTracks();
        if (state.view === "custom" && getActivePromptTexts().length > 0 && state.customTracks.length === 0) {
          runPromptRecommendation(false);
        }
      });
    });

    // 自定义提示词交互
    els.promptForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = els.promptInput.value.trim();
      if (!val) {
        if (getActivePromptTexts().length > 0) {
          runPromptRecommendation(true);
        } else {
          showToast("请输入想听的曲风、艺人或关键词");
          els.promptInput.focus();
        }
        return;
      }
      els.promptInput.value = "";
      addPromptText(val);
    });

    els.btnGeneratePrompts.addEventListener("click", () => {
      if (!getActivePromptTexts().length) {
        showToast("先添加至少一个提示词吧");
        return;
      }
      runPromptRecommendation(true);
    });

    els.btnClearPrompts.addEventListener("click", () => {
      state.prompts = [];
      state.customTracks = [];
      state.view = "daily";
      document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === "daily"));
      savePrompts();
      renderPromptUI();
      renderHero();
      renderTracks();
      showToast("已回到今日每日推荐");
    });

    els.btnToggleGenrePicker.addEventListener("click", () => {
      const willOpen = els.genrePickerPanel.hidden;
      els.genrePickerPanel.hidden = !willOpen;
      els.btnToggleGenrePicker.setAttribute("aria-expanded", String(willOpen));
    });

    els.activePromptTags.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-prompt-toggle]");
      if (toggleBtn) {
        const idx = Number(toggleBtn.dataset.promptToggle);
        if (state.prompts[idx]) {
          state.prompts[idx].enabled = state.prompts[idx].enabled === false;
          savePrompts();
          renderPromptUI();
          runPromptRecommendation(false);
        }
        return;
      }
      const removeBtn = e.target.closest("[data-prompt-remove]");
      if (removeBtn) {
        const idx = Number(removeBtn.dataset.promptRemove);
        state.prompts.splice(idx, 1);
        savePrompts();
        renderPromptUI();
        runPromptRecommendation(false);
      }
    });

    els.suggestedPromptChips.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-suggest-prompt]");
      if (!chip) return;
      toggleGenreChipPrompt(chip.dataset.suggestPrompt);
    });

    document.querySelectorAll(".layout-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.layout = btn.dataset.layout;
        savePlainStorage(LAYOUT_STORAGE_KEY, state.layout);
        renderTracks();
      });
    });

    els.btnToggleFilters.addEventListener("click", () => {
      const willOpen = els.advancedFilters.hidden;
      els.advancedFilters.hidden = !willOpen;
      els.btnToggleFilters.setAttribute("aria-expanded", String(willOpen));
    });

    els.genreChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-genre]");
      if (!btn) return;
      state.genre = btn.dataset.genre;
      els.genreChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      renderTracks();
    });

    els.sourceChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-source]");
      if (!btn) return;
      state.source = btn.dataset.source;
      els.sourceChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      renderTracks();
    });

    els.moodChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mood]");
      if (!btn) return;
      state.mood = btn.dataset.mood;
      els.moodChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      renderTracks();
    });

    els.btnResetFilters.addEventListener("click", () => {
      state.genre = "all";
      state.source = "all";
      state.mood = "all";
      state.query = "";
      els.genreChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.genre === "all"));
      els.sourceChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.source === "all"));
      els.moodChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.mood === "all"));
      renderTracks();
    });

    // 卡片与列表点击代理（播放 / 收藏 / 详情弹窗）
    els.trackList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const key = btn.dataset.key;
      if (action === "play") {
        e.stopPropagation();
        playTrack(key);
      } else if (action === "fav") {
        e.stopPropagation();
        toggleFavorite(key);
      } else if (action === "detail") {
        openDetailModal(key);
      }
    });

    // 手机端三平台链接点击拦截：优先唤起网易云音乐 / QQ 音乐原生 App
    document.addEventListener("click", (e) => {
      const extLink = e.target.closest("[data-ext-platform]");
      if (!extLink || !IS_MOBILE) return;
      e.preventDefault();
      const platform = extLink.dataset.extPlatform;
      const track = findTrackByKey(extLink.dataset.key);
      if (track) openPlatformLink(platform, track);
    });

    // 曲目详情弹窗事件
    els.btnCloseDetail.addEventListener("click", closeDetailModal);
    els.detailBackdrop.addEventListener("click", (e) => {
      if (e.target === els.detailBackdrop) closeDetailModal();
    });
    els.detailBody.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-detail-action]");
      if (!btn) return;
      const action = btn.dataset.detailAction;
      const key = btn.dataset.key;
      if (action === "play") playTrack(key);
      else if (action === "fav") toggleFavorite(key);
    });

    els.playerMetaBtn.addEventListener("click", () => {
      if (state.playingKey) openDetailModal(state.playingKey);
      else if (state.queue[0]) openDetailModal(state.queue[0].track_key);
    });

    // 底部播放器
    els.btnPlayPause.addEventListener("click", () => {
      if (!state.playingKey) {
        playAdjacent(0);
        return;
      }
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    });

    els.btnPrevTrack.addEventListener("click", () => playAdjacent(-1));
    els.btnNextTrack.addEventListener("click", () => playAdjacent(1));
    els.btnPlayerFav.addEventListener("click", () => {
      if (state.playingKey) toggleFavorite(state.playingKey);
    });

    els.volumeBar.addEventListener("input", (e) => {
      audio.volume = Number(e.target.value);
    });

    els.seekBar.addEventListener("input", (e) => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = (Number(e.target.value) / 100) * audio.duration;
      }
    });

    audio.addEventListener("play", () => syncPlayingVisuals(true));
    audio.addEventListener("pause", () => syncPlayingVisuals(false));
    audio.addEventListener("ended", () => {
      if (state.playingKey) markListened(state.playingKey);
      playAdjacent(1);
    });
    audio.addEventListener("timeupdate", () => {
      const dur = audio.duration || 30;
      const cur = audio.currentTime || 0;
      els.timeCurrent.textContent = formatTime(cur);
      els.timeTotal.textContent = formatTime(dur);
      els.seekBar.value = String((cur / dur) * 100);
      if (cur >= 4 && state.playingKey) markListened(state.playingKey);
    });

    document.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (e.code === "Escape") {
        closeDetailModal();
        openArchiveDrawer(false);
        openPosterModal(false);
        openExportModal(false);
        return;
      }
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
      if (e.code === "Space") {
        e.preventDefault();
        els.btnPlayPause.click();
      } else if (e.code === "ArrowRight") {
        playAdjacent(1);
      } else if (e.code === "ArrowLeft") {
        playAdjacent(-1);
      }
    });

    // 抽屉与弹窗
    els.btnArchive.addEventListener("click", () => openArchiveDrawer(true));
    els.btnCloseArchive.addEventListener("click", () => openArchiveDrawer(false));
    els.archiveBackdrop.addEventListener("click", () => openArchiveDrawer(false));
    els.btnJumpDate.addEventListener("click", () => {
      if (els.archiveDateInput.value) {
        openArchiveDrawer(false);
        loadPlaylist(els.archiveDateInput.value);
      }
    });
    els.archiveList.addEventListener("click", (e) => {
      const item = e.target.closest("[data-archive-date]");
      if (!item) return;
      openArchiveDrawer(false);
      loadPlaylist(item.dataset.archiveDate);
    });

    els.btnPoster.addEventListener("click", () => openPosterModal(true));
    els.btnClosePoster.addEventListener("click", () => openPosterModal(false));
    els.posterBackdrop.addEventListener("click", (e) => {
      if (e.target === els.posterBackdrop) openPosterModal(false);
    });
    document.querySelectorAll("[data-poster-theme]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.posterTheme = btn.dataset.posterTheme;
        document.querySelectorAll("[data-poster-theme]").forEach((b) => b.classList.toggle("active", b === btn));
        if (state.playlist) {
          await window.renderSharePoster(els.posterCanvas, state.playlist, state.posterTheme, {
            staticMode: state.staticMode,
          });
        }
      });
    });
    els.btnDownloadPoster.addEventListener("click", () => {
      try {
        const dataUrl = els.posterCanvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `tokyo-vinyl-daily-${state.currentDate || "poster"}.png`;
        a.click();
        showToast("PNG 海报已下载");
      } catch (err) {
        showToast("导出失败：" + err.message);
      }
    });

    els.btnExport.addEventListener("click", () => openExportModal(true));
    els.btnCloseExport.addEventListener("click", () => openExportModal(false));
    els.exportBackdrop.addEventListener("click", (e) => {
      if (e.target === els.exportBackdrop) openExportModal(false);
    });
    els.btnCopyPlain.addEventListener("click", () => {
      const text = buildPlainExportText();
      els.exportPreview.value = text;
      copyText(text, "已复制歌单");
    });
    els.btnCopyMarkdown.addEventListener("click", () => {
      const text = buildMarkdownExportText();
      els.exportPreview.value = text;
      copyText(text, "已复制乐评版");
    });
    els.btnDownloadCsv.addEventListener("click", downloadCsv);
  }

  init();
})();
