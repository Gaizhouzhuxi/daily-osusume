/**
 * TOKYO VINYL DAILY · 前端交互核心（动静双模式自适应）
 * - 本地/云端 Python 全栈模式：自动调用 /api/* 实时接口
 * - 静态托管模式（GitHub Pages / Cloudflare Pages / Vercel）：自动无缝读取 ./static-data/*.json
 */
(function () {
  const FAV_STORAGE_KEY = "tvd_favorites_v1";
  const LISTENED_STORAGE_KEY = "tvd_listened_v1";

  const state = {
    staticMode: false,
    meta: null,
    pool: [],
    today: "",
    currentDate: "",
    playlist: null,
    archives: [],
    view: "daily", // 'daily' | 'favorites'
    genre: "all",
    source: "all", // 'all' | 'resonance' | 'apple' | 'netease' | 'qq'
    mood: "all",
    query: "",
    favorites: loadJsonStorage(FAV_STORAGE_KEY, {}),
    listened: loadJsonStorage(LISTENED_STORAGE_KEY, {}),
    queue: [],
    playingKey: null,
    isPlaying: false,
    posterTheme: "dark",
    loading: false,
  };

  const $ = (id) => document.getElementById(id);
  const audio = $("audioEl");
  const els = {
    brandHome: $("brandHome"),
    btnArchive: $("btnArchive"),
    btnPoster: $("btnPoster"),
    btnExport: $("btnExport"),
    btnRefresh: $("btnRefresh"),
    refreshIcon: $("refreshIcon"),
    refreshLabel: $("refreshLabel"),
    archiveCount: $("archiveCount"),

    issueDateTag: $("issueDateTag"),
    aiBadge: $("aiBadge"),
    scheduleBadge: $("scheduleBadge"),
    playlistTitle: $("playlistTitle"),
    playlistSubtitle: $("playlistSubtitle"),
    playlistEditorial: $("playlistEditorial"),

    statApple: $("statApple"),
    statNetease: $("statNetease"),
    statQQ: $("statQQ"),
    statResonance: $("statResonance"),
    statPreview: $("statPreview"),

    btnPlayAll: $("btnPlayAll"),
    btnPrevDate: $("btnPrevDate"),
    btnNextDate: $("btnNextDate"),
    datePickerInline: $("datePickerInline"),

    heroTurntable: $("heroTurntable"),
    heroVinylCover: $("heroVinylCover"),
    heroSpinTitle: $("heroSpinTitle"),

    dailyCountBadge: $("dailyCountBadge"),
    favCountBadge: $("favCountBadge"),
    searchInput: $("searchInput"),
    genreChips: $("genreChips"),
    sourceChips: $("sourceChips"),
    moodChips: $("moodChips"),

    listSummaryText: $("listSummaryText"),
    listenedProgress: $("listenedProgress"),
    btnResetFilters: $("btnResetFilters"),
    trackList: $("trackList"),

    miniVinyl: $("miniVinyl"),
    playerCover: $("playerCover"),
    playerTitle: $("playerTitle"),
    playerArtist: $("playerArtist"),
    playerPreviewBadge: $("playerPreviewBadge"),
    btnPrevTrack: $("btnPrevTrack"),
    btnPlayPause: $("btnPlayPause"),
    btnNextTrack: $("btnNextTrack"),
    timeCurrent: $("timeCurrent"),
    timeTotal: $("timeTotal"),
    seekBar: $("seekBar"),
    volumeBar: $("volumeBar"),
    btnPlayerFav: $("btnPlayerFav"),
    playerExtLinks: $("playerExtLinks"),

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

  function saveJsonStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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

  function getGenreMeta(genreId) {
    const list = (state.meta && state.meta.genres) || [];
    return (
      list.find((g) => g.id === genreId) || {
        id: genreId,
        label: genreId,
        accent: "#e2a858",
      }
    );
  }

  async function apiFetch(url, options) {
    const res = await fetch(url, options);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("application/json")) {
      throw new Error("Non-JSON response");
    }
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
    els.refreshLabel.textContent = loading ? "加载中..." : state.staticMode ? "漫游换一批" : "换一批";
    if (loading) {
      els.trackList.innerHTML = `
        <div class="loading-card">
          <div class="spinner"></div>
          <div>${escapeHtml(message || "正在从 Apple Music、网易云、QQ 音乐三端聚合日系精选...")}</div>
        </div>
      `;
    }
  }

  async function init() {
    audio.volume = Number(els.volumeBar.value || 0.85);
    bindEvents();
    updateFavBadge();

    // 自动探测后端动态 API；若在静态托管环境则无缝切入静态模式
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
        els.trackList.innerHTML = `<div class="empty-state">数据初始化失败：${escapeHtml(err.message)}</div>`;
        return;
      }
    }

    state.today = state.meta.today;
    state.currentDate = state.meta.today;
    els.datePickerInline.value = state.meta.today;
    els.archiveDateInput.value = state.meta.today;
    els.scheduleBadge.textContent = `每日 ${state.meta.refresh_schedule || "08:00"} 自动更新`;
    els.refreshLabel.textContent = state.staticMode ? "漫游换一批" : "换一批";
    if (state.staticMode) {
      els.btnRefresh.title = "从历期日系曲库池随机抽取 15 首五大流派漫游歌单";
    }

    renderStaticChips();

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
  }

  function renderStaticChips() {
    const genres = (state.meta && state.meta.genres) || [];
    els.genreChips.innerHTML =
      `<button class="chip active" data-genre="all" type="button">全部流派</button>` +
      genres
        .map(
          (g) => `
        <button class="chip" data-genre="${g.id}" type="button">
          <span class="genre-dot" style="background:${g.accent}"></span>
          <span>${escapeHtml(g.label)}</span>
        </button>`
        )
        .join("");

    const moods = (state.meta && state.meta.moods) || [];
    els.moodChips.innerHTML =
      `<button class="chip active" data-mood="all" type="button">全部氛围</button>` +
      moods
        .map(
          (m) => `<button class="chip" data-mood="${escapeHtml(m)}" type="button">${escapeHtml(m)}</button>`
        )
        .join("");
  }

  async function loadPlaylist(dateStr, fallbackLatest) {
    setLoadingState(true, `正在加载 ${dateStr} 的三平台日系推荐歌单...`);
    try {
      let data;
      if (state.staticMode) {
        try {
          data = await staticJsonFetch(`./static-data/${encodeURIComponent(dateStr)}.json`);
        } catch {
          if (fallbackLatest) {
            data = await staticJsonFetch("./static-data/latest.json");
          } else {
            showToast(`${dateStr} 尚未归档，可从「往期日历」查看已发布期数`);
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
      els.trackList.innerHTML = `
        <div class="empty-state">
          加载歌单失败：${escapeHtml(err.message)}。请稍后重试。
        </div>
      `;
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
    const quotas = { citypop: 4, j_rnb: 3, j_jazz: 2, jpop: 3, anisong: 3 };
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
      if (picked.length >= 15) break;
      if (usedKeys.has(t.track_key)) continue;
      picked.push(t);
      usedKeys.add(t.track_key);
    }

    const finalTracks = shuffleArray(picked).map((t, idx) => ({ ...t, position: idx + 1 }));
    state.playlist = {
      ...state.playlist,
      title: "深夜唱片店 · 曲库随机漫游",
      subtitle: "Tokyo Vinyl Roaming Mix",
      editorial_note: `从历期三端日系精选曲库（共 ${basePool.length} 首）按五大流派重新混排的 15 首漫游歌单，点击左上角品牌可随时回到今日原版。`,
      tracks: finalTracks,
    };
    renderHero();
    renderTracks();
    showToast("已为你从曲库重新抽取 15 首五大流派漫游歌单");
  }

  async function refreshCurrentPlaylist() {
    if (state.loading) return;
    if (state.staticMode) {
      buildStaticRoamPlaylist();
      return;
    }
    setLoadingState(true, "正在实时重新采集 Apple Music / 网易云 / QQ 音乐 并生成新一轮精选...");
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
      showToast("已从三平台重新聚合 15 首日系精选");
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

  function renderHero() {
    const pl = state.playlist;
    if (!pl) return;

    els.issueDateTag.textContent = `VOL. ${pl.date.replace(/-/g, ".")}`;
    els.playlistTitle.textContent = pl.title;
    els.playlistSubtitle.textContent = pl.subtitle;
    els.playlistEditorial.textContent = pl.editorial_note;

    if (pl.ai_powered) {
      els.aiBadge.textContent = "✦ Gemini AI 乐评已启用";
      els.aiBadge.classList.add("is-ai");
    } else {
      els.aiBadge.textContent = "东京电台乐评引擎";
      els.aiBadge.classList.remove("is-ai");
    }

    const st = pl.source_stats || {};
    els.statApple.textContent = st.apple && st.apple.ok ? `${st.apple.count} 首` : "缓存";
    els.statNetease.textContent = st.netease && st.netease.ok ? `${st.netease.count} 首` : "缓存";
    els.statQQ.textContent = st.qq && st.qq.ok ? `${st.qq.count} 首` : "缓存";
    els.statResonance.textContent = String(st.resonance_tracks ?? 0);
    els.statPreview.textContent = String(st.playable_previews ?? 0);

    els.dailyCountBadge.textContent = String((pl.tracks || []).length);

    if (!state.playingKey) {
      const lead = (pl.tracks || []).find((t) => t.cover_url) || (pl.tracks || [])[0];
      if (lead) {
        if (lead.cover_url) {
          els.heroVinylCover.src = lead.cover_url;
          els.playerCover.src = lead.cover_url;
        }
        els.heroSpinTitle.textContent = `今日主打 · ${lead.title} — ${lead.artist}`;
      }
    }
  }

  function getActiveSourceTracks() {
    if (state.view === "favorites") {
      return Object.values(state.favorites).sort((a, b) => (b._savedAt || 0) - (a._savedAt || 0));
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

  function renderTracks() {
    const allTracks = getActiveSourceTracks();
    const filtered = getFilteredTracks();
    state.queue = filtered;

    const hasFilters =
      state.genre !== "all" || state.source !== "all" || state.mood !== "all" || state.query.trim() !== "";
    els.btnResetFilters.hidden = !hasFilters;

    if (state.view === "favorites") {
      els.listSummaryText.textContent = `红心收藏夹 · 共 ${allTracks.length} 首（当前显示 ${filtered.length} 首）`;
    } else {
      els.listSummaryText.textContent = `${state.currentDate} 三端综合精选 · 共 ${allTracks.length} 首（当前显示 ${filtered.length} 首）`;
    }

    const dailyTracks = (state.playlist && state.playlist.tracks) || [];
    const listenedCount = dailyTracks.filter((t) => state.listened[t.track_key]).length;
    els.listenedProgress.textContent = `今日已听 ${listenedCount} / ${dailyTracks.length}`;

    if (filtered.length === 0) {
      els.trackList.innerHTML = `
        <div class="empty-state">
          ${
            state.view === "favorites" && allTracks.length === 0
              ? "你的红心收藏夹还是空的，点击歌曲卡片右侧的 ♡ 即可收藏心头好。"
              : "当前筛选条件下没有匹配曲目，试试切换流派或清空搜索关键词。"
          }
        </div>
      `;
      return;
    }

    els.trackList.innerHTML = filtered.map((t, idx) => renderTrackCard(t, idx)).join("");
  }

  function renderTrackCard(track, idx) {
    const gMeta = getGenreMeta(track.genre);
    const isPlaying = state.playingKey === track.track_key && state.isPlaying;
    const isCurrent = state.playingKey === track.track_key;
    const isFav = Boolean(state.favorites[track.track_key]);
    const isListened = Boolean(state.listened[track.track_key]);
    const srcs = track.sources || [];
    const ranks = track.source_ranks || {};
    const links = track.links || {};

    const resonanceHtml =
      srcs.length >= 3
        ? `<span class="resonance-badge">✦ 三平台共振</span>`
        : srcs.length === 2
        ? `<span class="resonance-badge">✦ 双平台共振</span>`
        : "";

    const animeHtml = track.anime_title
      ? `<span class="anime-tag">${escapeHtml(track.anime_title)}</span>`
      : "";

    const srcBadgesHtml = srcs
      .map((s) => {
        const label = s === "apple" ? "Apple" : s === "netease" ? "网易云" : "QQ";
        const info = ranks[s];
        const tip = info ? `${info.chart} #${info.rank}` : label;
        return `<span class="src-badge" title="${escapeHtml(tip)}"><span class="dot dot-${s}"></span>${label}</span>`;
      })
      .join("");

    const moodsHtml = (track.moods || [])
      .map((m) => `<span class="mood-pill"># ${escapeHtml(m)}</span>`)
      .join("");

    const coverHtml = track.cover_url
      ? `<img src="${escapeHtml(track.cover_url)}" alt="${escapeHtml(track.title)}" loading="lazy" />`
      : `<div class="cover-fallback">♪</div>`;

    const indexCell = isPlaying
      ? `<div class="eq-bars" aria-label="播放中"><span></span><span></span><span></span></div>`
      : `<span>${String(track.position || idx + 1).padStart(2, "0")}</span>`;

    return `
      <article class="track-card ${isCurrent ? "is-playing" : ""} ${isListened ? "is-listened" : ""}" data-key="${escapeHtml(track.track_key)}">
        <div class="track-index">${indexCell}</div>

        <button class="cover-btn" data-action="play" data-key="${escapeHtml(track.track_key)}" type="button" title="${track.preview_url ? "播放 30 秒官方试听" : "暂无试听片段，可点击右侧直达完整版"}">
          ${coverHtml}
          <span class="cover-play-overlay">
            <span class="cover-play-circle">${isPlaying ? "❚❚" : "▶"}</span>
          </span>
        </button>

        <div class="track-main">
          <div class="track-header-line">
            <h3 class="track-title">${escapeHtml(track.title)}</h3>
            <span class="genre-tag" style="color:${gMeta.accent}">${escapeHtml(gMeta.label)}</span>
            ${animeHtml}
            ${resonanceHtml}
          </div>

          <div class="track-subline">
            <span class="track-artist">${escapeHtml(track.artist)}</span>
            ${track.album ? `<span class="sep-dot">·</span><span class="track-album">${escapeHtml(track.album)}</span>` : ""}
            ${track.release_year ? `<span class="sep-dot">·</span><span class="track-album">${escapeHtml(track.release_year)}</span>` : ""}
          </div>

          <p class="track-review">${escapeHtml(track.review_text || "")}</p>

          <div class="track-meta-footer">
            ${track.arrangement_note ? `<span class="arrangement-pill">${escapeHtml(track.arrangement_note)}</span>` : ""}
            ${moodsHtml}
            <div class="source-badges">${srcBadgesHtml}</div>
          </div>
        </div>

        <div class="track-actions">
          <div class="action-icons-row">
            <button class="icon-action-btn ${isListened ? "is-listened" : ""}" data-action="listened" data-key="${escapeHtml(track.track_key)}" type="button" title="${isListened ? "已标记为听过" : "标记为已听"}">
              ✓
            </button>
            <button class="icon-action-btn ${isFav ? "is-fav" : ""}" data-action="fav" data-key="${escapeHtml(track.track_key)}" type="button" title="${isFav ? "取消红心收藏" : "加入红心收藏"}">
              ${isFav ? "♥" : "♡"}
            </button>
          </div>
          <div class="platform-links-row">
            <a class="ext-link ${links.apple_direct ? "is-direct" : ""}" href="${escapeHtml(links.apple || "#")}" target="_blank" rel="noopener noreferrer" title="在 Apple Music 打开">
              <span class="dot dot-apple"></span>Apple
            </a>
            <a class="ext-link ${links.netease_direct ? "is-direct" : ""}" href="${escapeHtml(links.netease || "#")}" target="_blank" rel="noopener noreferrer" title="在网易云音乐打开">
              <span class="dot dot-netease"></span>网易云
            </a>
            <a class="ext-link ${links.qq_direct ? "is-direct" : ""}" href="${escapeHtml(links.qq || "#")}" target="_blank" rel="noopener noreferrer" title="在 QQ 音乐打开">
              <span class="dot dot-qq"></span>QQ
            </a>
          </div>
        </div>
      </article>
    `;
  }

  function findTrackByKey(key) {
    const inQueue = state.queue.find((t) => t.track_key === key);
    if (inQueue) return inQueue;
    const inDaily = ((state.playlist && state.playlist.tracks) || []).find((t) => t.track_key === key);
    if (inDaily) return inDaily;
    return state.favorites[key] || null;
  }

  function playTrack(trackKey) {
    const track = findTrackByKey(trackKey);
    if (!track) return;

    if (state.playingKey === trackKey && audio.src) {
      if (audio.paused) {
        audio.play().catch(() => showToast("浏览器阻止自动播放，请再次点击"));
      } else {
        audio.pause();
      }
      return;
    }

    if (!track.preview_url) {
      showToast(`《${track.title}》暂无 30s 试听片段，可点击右侧按钮去三平台听完整版`);
      return;
    }

    state.playingKey = trackKey;
    audio.src = track.preview_url;
    audio.currentTime = 0;
    updatePlayerUI(track);
    audio.play().catch(() => showToast("音频播放启动失败，请重试"));
    renderTracks();
  }

  function updatePlayerUI(track) {
    if (!track) return;
    els.playerTitle.textContent = track.title;
    els.playerArtist.textContent = `${track.artist} · ${getGenreMeta(track.genre).label}`;
    els.playerPreviewBadge.hidden = false;

    if (track.cover_url) {
      els.playerCover.src = track.cover_url;
      els.heroVinylCover.src = track.cover_url;
    }
    els.heroSpinTitle.textContent = `正在试听 · ${track.title} — ${track.artist}`;

    const isFav = Boolean(state.favorites[track.track_key]);
    els.btnPlayerFav.textContent = isFav ? "♥" : "♡";
    els.btnPlayerFav.style.color = isFav ? "#f06a6a" : "";

    const links = track.links || {};
    els.playerExtLinks.innerHTML = `
      <a class="ext-link" href="${escapeHtml(links.apple || "#")}" target="_blank" rel="noopener noreferrer"><span class="dot dot-apple"></span></a>
      <a class="ext-link" href="${escapeHtml(links.netease || "#")}" target="_blank" rel="noopener noreferrer"><span class="dot dot-netease"></span></a>
      <a class="ext-link" href="${escapeHtml(links.qq || "#")}" target="_blank" rel="noopener noreferrer"><span class="dot dot-qq"></span></a>
    `;
  }

  function syncPlayingVisuals(playing) {
    state.isPlaying = playing;
    els.btnPlayPause.textContent = playing ? "❚❚" : "▶";
    els.heroTurntable.classList.toggle("is-playing", playing);
    els.miniVinyl.classList.toggle("is-playing", playing);
    renderTracks();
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
      showToast(`已从红心收藏移除《${track.title}》`);
    } else {
      state.favorites[trackKey] = { ...track, _savedAt: Date.now() };
      showToast(`已加入红心收藏 ♥《${track.title}》`);
    }
    saveJsonStorage(FAV_STORAGE_KEY, state.favorites);
    updateFavBadge();
    if (state.playingKey === trackKey) {
      updatePlayerUI(track);
    }
    renderTracks();
  }

  function toggleListened(trackKey, forceTrue) {
    if (forceTrue) {
      if (state.listened[trackKey]) return;
      state.listened[trackKey] = true;
    } else {
      if (state.listened[trackKey]) delete state.listened[trackKey];
      else state.listened[trackKey] = true;
    }
    saveJsonStorage(LISTENED_STORAGE_KEY, state.listened);
    renderTracks();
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
            : `<div class="archive-thumb" style="display:flex;align-items:center;justify-content:center;color:#e2a858">♪</div>`
        }
        <div class="archive-info">
          <div class="archive-date">${escapeHtml(a.date)}</div>
          <div class="archive-title">${escapeHtml(a.title)}</div>
          <div class="archive-meta">${a.track_count} 首精选 · ${a.ai_powered ? "AI乐评" : "电台企划"}</div>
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
      await window.renderSharePoster(els.posterCanvas, state.playlist, state.posterTheme, {
        staticMode: state.staticMode,
      });
    }
  }

  function buildPlainExportText() {
    const tracks = getActiveSourceTracks();
    return tracks.map((t) => `${t.title} - ${t.artist}`).join("\n");
  }

  function buildMarkdownExportText() {
    const pl = state.playlist;
    const tracks = getActiveSourceTracks();
    const header =
      state.view === "favorites"
        ? `# TOKYO VINYL DAILY · 我的红心日系收藏 (${tracks.length} 首)\n\n`
        : `# ${pl ? pl.title : "TOKYO VINYL DAILY"} (${state.currentDate})\n> ${pl ? pl.editorial_note : ""}\n\n`;
    const body = tracks
      .map((t, i) => {
        const g = getGenreMeta(t.genre).label;
        const anime = t.anime_title ? ` | ${t.anime_title}` : "";
        const srcs = (t.sources || []).join("/");
        return `${String(i + 1).padStart(2, "0")}. **${t.title}** — ${t.artist} [${g}${anime}] (${srcs})\n    ${t.review_text || ""}`;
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
    showToast("CSV 歌单已下载");
  }

  function openExportModal(open) {
    els.exportBackdrop.hidden = !open;
    if (open) {
      els.exportPreview.value = buildPlainExportText();
    }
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
        showToast("已经是最新一期今日歌单了");
        return;
      }
      loadPlaylist(next);
      return;
    }
    // 静态模式按已有归档列表顺滑切换上一期 / 下一期
    const dates = state.archives.map((a) => a.date); // 降序：最新在 0
    const idx = dates.indexOf(state.currentDate);
    const targetIdx = idx === -1 ? 0 : idx - delta;
    if (targetIdx < 0) {
      showToast("已经是最新一期日推了");
      return;
    }
    if (targetIdx >= dates.length) {
      showToast("已经是最早一期归档了");
      return;
    }
    loadPlaylist(dates[targetIdx]);
  }

  function bindEvents() {
    els.brandHome.addEventListener("click", () => {
      state.view = "daily";
      document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === "daily"));
      if (state.today) {
        loadPlaylist(state.today, true);
      } else {
        renderTracks();
      }
    });

    els.btnRefresh.addEventListener("click", refreshCurrentPlaylist);

    els.btnPlayAll.addEventListener("click", () => {
      const firstPlayable = state.queue.find((t) => t.preview_url);
      if (firstPlayable) {
        playTrack(firstPlayable.track_key);
      } else {
        showToast("当前筛选结果暂无可试听音频");
      }
    });

    els.btnPrevDate.addEventListener("click", () => stepArchiveDate(-1));
    els.btnNextDate.addEventListener("click", () => stepArchiveDate(1));

    els.datePickerInline.addEventListener("change", (e) => {
      if (e.target.value) loadPlaylist(e.target.value);
    });

    document.querySelectorAll(".view-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.view = btn.dataset.view;
        document.querySelectorAll(".view-tab").forEach((b) => b.classList.toggle("active", b === btn));
        renderTracks();
      });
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

    els.searchInput.addEventListener("input", (e) => {
      state.query = e.target.value;
      renderTracks();
    });

    els.btnResetFilters.addEventListener("click", () => {
      state.genre = "all";
      state.source = "all";
      state.mood = "all";
      state.query = "";
      els.searchInput.value = "";
      els.genreChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.genre === "all"));
      els.sourceChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.source === "all"));
      els.moodChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.mood === "all"));
      renderTracks();
    });

    els.trackList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const key = btn.dataset.key;
      const action = btn.dataset.action;
      if (action === "play") playTrack(key);
      else if (action === "fav") toggleFavorite(key);
      else if (action === "listened") toggleListened(key, false);
    });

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
      if (state.playingKey) toggleListened(state.playingKey, true);
      playAdjacent(1);
    });
    audio.addEventListener("timeupdate", () => {
      const dur = audio.duration || 30;
      const cur = audio.currentTime || 0;
      els.timeCurrent.textContent = formatTime(cur);
      els.timeTotal.textContent = formatTime(dur);
      els.seekBar.value = String((cur / dur) * 100);
      if (cur >= 4 && state.playingKey) {
        toggleListened(state.playingKey, true);
      }
    });

    document.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName) || "";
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
        showToast("高清分享海报已下载");
      } catch (err) {
        showToast("海报导出失败：" + err.message);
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
      copyText(text, "已复制「歌名 - 艺人」纯文本，可直接导入歌单工具");
    });
    els.btnCopyMarkdown.addEventListener("click", () => {
      const text = buildMarkdownExportText();
      els.exportPreview.value = text;
      copyText(text, "已复制详细日系乐评歌单");
    });
    els.btnDownloadCsv.addEventListener("click", downloadCsv);
  }

  init();
})();
