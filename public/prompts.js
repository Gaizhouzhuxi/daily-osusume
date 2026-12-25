/**
 * Tokyo Vinyl Daily · 全网自由曲风 & 任意词条推荐引擎
 * 不再局限于日系曲风：支持华语、港乐、欧美、K-Pop、说唱、摇滚、电子、爵士、古典、民谣、日系等全网曲库实时检索推荐 30 首。
 */
(function () {
  const MAX_RECOMMEND = 30;

  // 全网自由可选曲风库（用户可任意单选/多选组合）
  const GLOBAL_GENRE_CHIPS = [
    "华语流行",
    "港乐经典",
    "欧美流行",
    "K-Pop",
    "R&B / Soul",
    "Hip-Hop 说唱",
    "摇滚 Rock",
    "爵士 Jazz",
    "电子 EDM",
    "独立 / 民谣",
    "古典钢琴",
    "Lo-Fi 轻音乐",
    "City Pop",
    "日系动漫 OST",
  ];

  // 全网语义词条 -> 多区域检索词（country: 'us' | 'tw' | 'hk' | 'jp'）
  const GLOBAL_SYNONYMS = [
    // 全网大类曲风
    { match: ["华语流行", "华语", "国语", "中文歌", "mandopop", "c-pop", "cpop"], queries: [{ term: "周杰倫", country: "tw" }, { term: "陶喆", country: "tw" }, { term: "方大同", country: "tw" }, { term: "林俊傑", country: "tw" }] },
    { match: ["港乐经典", "港乐", "粤语", "广东歌", "cantopop", "香港"], queries: [{ term: "陳奕迅", country: "hk" }, { term: "張國榮", country: "hk" }, { term: "王菲", country: "hk" }, { term: "Beyond", country: "hk" }] },
    { match: ["欧美流行", "欧美", "英文歌", "pop", "billboard"], queries: [{ term: "The Weeknd", country: "us" }, { term: "Billie Eilish", country: "us" }, { term: "Dua Lipa", country: "us" }, { term: "Taylor Swift", country: "us" }] },
    { match: ["k-pop", "kpop", "韩流", "韩语", "韩国"], queries: [{ term: "NewJeans", country: "us" }, { term: "IU", country: "us" }, { term: "aespa", country: "us" }, { term: "LE SSERAFIM", country: "us" }] },
    { match: ["r&b / soul", "r&b", "rnb", "灵魂乐", "neo soul", "soul"], queries: [{ term: "Frank Ocean", country: "us" }, { term: "SZA", country: "us" }, { term: "Daniel Caesar", country: "us" }, { term: "SIRUP", country: "jp" }] },
    { match: ["hip-hop 说唱", "hip-hop", "hiphop", "说唱", "嘻哈", "rap"], queries: [{ term: "Kendrick Lamar", country: "us" }, { term: "Tyler, The Creator", country: "us" }, { term: "Nujabes", country: "jp" }, { term: "Travis Scott", country: "us" }] },
    { match: ["摇滚 rock", "摇滚", "rock", "乐队", "后摇", "英伦摇滚", "britpop", "金属", "朋克"], queries: [{ term: "Radiohead", country: "us" }, { term: "Arctic Monkeys", country: "us" }, { term: "Oasis", country: "us" }, { term: "Coldplay", country: "us" }] },
    { match: ["爵士 jazz", "爵士", "jazz", "bossa", "融合爵士", "萨克斯", "蓝调", "blues"], queries: [{ term: "Bill Evans", country: "us" }, { term: "Chet Baker", country: "us" }, { term: "Miles Davis", country: "us" }, { term: "Ryo Fukui", country: "jp" }] },
    { match: ["电子 edm", "电子", "edm", "电音", "house", "synthwave", "赛博朋克", "techno", "舞曲"], queries: [{ term: "Daft Punk", country: "us" }, { term: "Fred again..", country: "us" }, { term: "Disclosure", country: "us" }, { term: "Kavinsky", country: "us" }] },
    { match: ["独立 / 民谣", "民谣", "独立", "indie", "folk", "台湾独立", "草东", "落日飞车"], queries: [{ term: "Sunset Rollercoaster", country: "tw" }, { term: "Cigarettes After Sex", country: "us" }, { term: "Lana Del Rey", country: "us" }, { term: "安溥", country: "tw" }] },
    { match: ["古典钢琴", "古典", "classical", "钢琴", "交响", "大提琴", "小提琴"], queries: [{ term: "Ryuichi Sakamoto", country: "jp" }, { term: "Ludovico Einaudi", country: "us" }, { term: "Chopin Nocturne", country: "us" }, { term: "Max Richter", country: "us" }] },
    { match: ["lo-fi 轻音乐", "lo-fi", "lofi", "轻音乐", "纯音乐", "学习", "工作", "专注", "背景音", "助眠"], queries: [{ term: "Lofi Girl", country: "us" }, { term: "Nujabes", country: "jp" }, { term: "Joji", country: "us" }, { term: "Khruangbin", country: "us" }] },
    { match: ["city pop", "citypop", "城市流行", "80s 东京", "昭和"], queries: [{ term: "山下達郎", country: "jp" }, { term: "竹内まりや", country: "jp" }, { term: "松原みき", country: "jp" }, { term: "杏里", country: "jp" }] },
    { match: ["日系动漫 ost", "动漫", "anime", "anisong", "二次元", "番剧", "电影原声", "ost", "配乐"], queries: [{ term: "YOASOBI", country: "jp" }, { term: "Hans Zimmer", country: "us" }, { term: "久石譲", country: "jp" }, { term: "RADWIMPS", country: "jp" }] },
    // 全球风情 & 场景心情
    { match: ["法语", "法国", "香颂", "french", "chanson"], queries: [{ term: "French Chanson", country: "us" }, { term: "Indila", country: "us" }, { term: "L'Impératrice", country: "us" }] },
    { match: ["拉丁", "latin", "西班牙", "巴西", "samba", "reggaeton"], queries: [{ term: "Bad Bunny", country: "us" }, { term: "Antonio Carlos Jobim", country: "us" }, { term: "Rosalía", country: "us" }] },
    { match: ["深夜", "微醺", "夜晚", "emo", "失眠", "孤独"], queries: [{ term: "Frank Ocean", country: "us" }, { term: "Cigarettes After Sex", country: "us" }, { term: "The Weeknd", country: "us" }, { term: "方大同", country: "tw" }] },
    { match: ["雨夜", "下雨", "雨天", "温柔", "治愈", "安静"], queries: [{ term: "Chet Baker", country: "us" }, { term: "Ryuichi Sakamoto", country: "jp" }, { term: "Laufey", country: "us" }, { term: "王菲", country: "hk" }] },
    { match: ["兜风", "车载", "公路", "海边", "夏日", "夏天", "阳光"], queries: [{ term: "Tame Impala", country: "us" }, { term: "Daft Punk", country: "us" }, { term: "Parcels", country: "us" }, { term: "杏里", country: "jp" }] },
    { match: ["健身", "运动", "跑步", "燃", "提神", "通勤"], queries: [{ term: "Daft Punk", country: "us" }, { term: "Imagine Dragons", country: "us" }, { term: "Dua Lipa", country: "us" }, { term: "Creepy Nuts", country: "jp" }] },
    { match: ["咖啡", "午后", "chill", "放松", "复古", "浪漫"], queries: [{ term: "Laufey", country: "us" }, { term: "Norah Jones", country: "us" }, { term: "Tom Misch", country: "us" }, { term: "Lamp", country: "jp" }] },
    // 常见中文艺人名自动映射（确保简体输入在台/港/日/美区精准命中）
    { match: ["周杰伦"], queries: [{ term: "周杰倫", country: "tw" }, { term: "Jay Chou", country: "us" }] },
    { match: ["陈奕迅"], queries: [{ term: "陳奕迅", country: "hk" }, { term: "Eason Chan", country: "hk" }] },
    { match: ["张国荣"], queries: [{ term: "張國榮", country: "hk" }, { term: "Leslie Cheung", country: "hk" }] },
    { match: ["林俊杰"], queries: [{ term: "林俊傑", country: "tw" }, { term: "JJ Lin", country: "tw" }] },
    { match: ["陶喆"], queries: [{ term: "陶喆", country: "tw" }] },
    { match: ["方大同"], queries: [{ term: "方大同", country: "tw" }, { term: "Khalil Fong", country: "tw" }] },
    { match: ["王菲"], queries: [{ term: "王菲", country: "hk" }, { term: "Faye Wong", country: "hk" }] },
    { match: ["邓紫棋"], queries: [{ term: "鄧紫棋", country: "tw" }, { term: "G.E.M.", country: "tw" }] },
    { match: ["五月天"], queries: [{ term: "五月天", country: "tw" }] },
    { match: ["孙燕姿"], queries: [{ term: "孫燕姿", country: "tw" }] },
    { match: ["蔡健雅"], queries: [{ term: "蔡健雅", country: "tw" }] },
    { match: ["张学友"], queries: [{ term: "張學友", country: "hk" }] },
    { match: ["坂本龙一"], queries: [{ term: "Ryuichi Sakamoto", country: "jp" }, { term: "坂本龍一", country: "jp" }] },
    { match: ["藤井风"], queries: [{ term: "藤井風", country: "jp" }, { term: "Fujii Kaze", country: "jp" }] },
    { match: ["宇多田光"], queries: [{ term: "宇多田ヒカル", country: "jp" }] },
    { match: ["米津玄师"], queries: [{ term: "米津玄師", country: "jp" }] },
    { match: ["山下达郎"], queries: [{ term: "山下達郎", country: "jp" }] },
    { match: ["竹内玛丽亚", "竹内玛利亚"], queries: [{ term: "竹内まりや", country: "jp" }] },
    { match: ["星际牛仔"], queries: [{ term: "COWBOY BEBOP", country: "jp" }, { term: "Seatbelts", country: "jp" }] },
    { match: ["新海诚"], queries: [{ term: "RADWIMPS 君の名は", country: "jp" }, { term: "RADWIMPS すずめ", country: "jp" }] },
    { match: ["葬送的芙莉莲", "芙莉莲"], queries: [{ term: "葬送のフリーレン", country: "jp" }, { term: "milet Anytime Anywhere", country: "jp" }] },
    { match: ["孤独摇滚"], queries: [{ term: "結束バンド", country: "jp" }] },
  ];

  const NOISE_RE = /(karaoke|カラオケ|off vocal|less vocal|backing track|伴奏|minus one)/i;
  const KANA_RE = /[\u3040-\u30ff]/;
  const HANGUL_RE = /[\uac00-\ud7af]/;
  const CJK_RE = /[\u4e00-\u9fff]/;

  const DYNAMIC_PALETTE = [
    "#ff9f7f",
    "#da8cff",
    "#ffd166",
    "#6ee7b7",
    "#ff6b81",
    "#60a5fa",
    "#f472b6",
    "#a3e635",
  ];

  function colorForGenreLabel(label) {
    const s = String(label || "Pop");
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return DYNAMIC_PALETTE[h % DYNAMIC_PALETTE.length];
  }

  function upgradeCover(url) {
    if (!url) return "";
    return url
      .replace("100x100bb", "600x600bb")
      .replace("170x170bb", "600x600bb")
      .replace("60x60bb", "600x600bb");
  }

  function makeTrackKey(title, artist) {
    const clean = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/\(.*?\)|\[.*?\]|（.*?）|【.*?】/g, "")
        .replace(/[^\w\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, "");
    const a = String(artist || "").split(/[/,&、×]/)[0];
    return `${clean(a)}::${clean(title)}`;
  }

  function buildSearchPlan(promptText) {
    const raw = String(promptText || "").trim();
    const low = raw.toLowerCase();

    // 1. 收集所有命中的语义映射（支持复合脑洞词，如「深夜 粤语老歌」「伤感 民谣」）
    const collected = [];
    const seenQ = new Set();
    const pushQuery = (q) => {
      const k = `${q.country}::${q.term.toLowerCase()}`;
      if (!seenQ.has(k)) {
        seenQ.add(k);
        collected.push(q);
      }
    };

    for (const entry of GLOBAL_SYNONYMS) {
      if (entry.match.some((kw) => low === kw.toLowerCase() || (kw.length >= 2 && low.includes(kw.toLowerCase())))) {
        // 每个命中主题取前 2 个代表查询，避免复合词条爆炸
        entry.queries.slice(0, 2).forEach(pushQuery);
      }
    }

    if (collected.length > 0) {
      // 如果原词较短且没被直接包含，也把原词加入一起搜，兼顾精准度与宽泛度
      if (raw.length <= 12) {
        const defaultCountry = KANA_RE.test(raw) ? "jp" : CJK_RE.test(raw) ? "tw" : "us";
        pushQuery({ term: raw, country: defaultCountry });
      }
      return { raw, queries: collected.slice(0, 4) };
    }

    // 2. 未在词典中的自由脑海词条 -> 根据文字语种自动选择最优全网区域
    if (KANA_RE.test(raw)) {
      return { raw, queries: [{ term: raw, country: "jp" }, { term: raw, country: "us" }] };
    }
    if (HANGUL_RE.test(raw)) {
      return { raw, queries: [{ term: raw, country: "us" }, { term: raw, country: "jp" }] };
    }
    if (CJK_RE.test(raw)) {
      return {
        raw,
        queries: [
          { term: raw, country: "tw" },
          { term: raw, country: "hk" },
          { term: raw, country: "us" },
        ],
      };
    }
    return { raw, queries: [{ term: raw, country: "us" }, { term: raw, country: "tw" }] };
  }

  function buildFallbackQueries(raw) {
    const tokens = String(raw || "")
      .replace(/[，,、；;\/|+]+/g, " ")
      .split(/\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    const out = [];
    tokens.slice(0, 2).forEach((tk) => {
      out.push({ term: tk, country: CJK_RE.test(tk) ? "tw" : "us" });
    });
    // 如果中文长句没有空格，截取前 2 字和后 2 字尝试宽泛匹配
    if (out.length === 0 && CJK_RE.test(raw) && raw.length >= 4) {
      out.push({ term: raw.slice(0, 2), country: "tw" });
      out.push({ term: raw.slice(-2), country: "tw" });
    }
    return out;
  }

  function buildLinks(title, artist, appleUrl) {
    const q = encodeURIComponent(`${title} ${String(artist || "").split("/")[0].trim()}`);
    return {
      apple: appleUrl || `https://music.apple.com/search?term=${q}`,
      netease: `https://music.163.com/#/search/m/?s=${q}&type=1`,
      qq: `https://y.qq.com/n/ryqq/search?w=${q}`,
      apple_direct: Boolean(appleUrl),
      netease_direct: false,
      qq_direct: false,
    };
  }

  function fetchJsonp(url, timeoutMs) {
    return new Promise((resolve, reject) => {
      const cbName = "tvd_jp_" + Math.random().toString(36).slice(2, 10);
      const script = document.createElement("script");
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("JSONP timeout"));
      }, timeoutMs || 6000);

      function cleanup() {
        clearTimeout(timer);
        delete window[cbName];
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[cbName] = (data) => {
        if (done) return;
        done = true;
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("JSONP failed"));
      };

      script.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cbName;
      document.head.appendChild(script);
    });
  }

  async function searchItunes(term, country, limit) {
    const url =
      "https://itunes.apple.com/search?term=" +
      encodeURIComponent(term) +
      "&country=" +
      encodeURIComponent(country || "us") +
      "&media=music&entity=song&limit=" +
      (limit || 24);
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
    try {
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch {
      return await fetchJsonp(url, 3500);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function scoreCatalogTrack(track, plan) {
    const rawLow = plan.raw.toLowerCase();
    const titleArtist = `${track.title || ""} ${track.artist || ""}`.toLowerCase();
    const tagsStr = [
      track.genre_label || track.genre || "",
      track.album || "",
      track.anime_title || "",
      (track.tags || []).join(" "),
      (track.moods || []).join(" "),
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    if (titleArtist.includes(rawLow)) score += 100;
    if (tagsStr.includes(rawLow)) score += 75;

    // 拆解中文/英文词根匹配（兼容复合词条如「深夜 爵士」「粤语 老歌」）
    const tokens = rawLow
      .replace(/[，,、；;\/|+]+/g, " ")
      .split(/\s+/)
      .filter((s) => s.length >= 2);
    tokens.forEach((tk) => {
      if (titleArtist.includes(tk)) score += 55;
      if (tagsStr.includes(tk)) score += 40;
    });

    // 命中展开后的代表查询词
    plan.queries.forEach((q) => {
      const tl = q.term.toLowerCase();
      if (titleArtist.includes(tl)) score += 65;
      else if (tagsStr.includes(tl)) score += 35;
    });

    return score;
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  async function recommendByPrompts(activePrompts, localPool, options) {
    const saltShuffle = Boolean(options && options.shuffle);
    const cleaned = (activePrompts || []).map((p) => String(p || "").trim()).filter(Boolean);
    if (!cleaned.length) {
      return { tracks: [], matchedPrompts: [], sourceCount: 0, usedCatalogFallback: false };
    }

    const catalogPool = Array.isArray(localPool) ? localPool : [];
    const plans = cleaned.map(buildSearchPlan);
    const perPromptBuckets = [];
    let totalNetworkOk = 0;
    let totalNetworkAttempted = 0;

    const ingestResults = (bucketMap, results, country, rawLabel) => {
      (results || []).forEach((r) => {
        const title = String(r.trackName || "").trim();
        const artist = String(r.artistName || "").trim();
        if (!title || !artist) return;
        if (NOISE_RE.test(title)) return;
        const key = makeTrackKey(title, artist);
        if (!key || key.endsWith("::") || bucketMap.has(key)) return;

        const genreLabel = String(r.primaryGenreName || rawLabel || "Music").trim();
        bucketMap.set(key, {
          track_key: key,
          title,
          artist,
          album: String(r.collectionName || "").trim(),
          release_year: String(r.releaseDate || "").slice(0, 4),
          genre: genreLabel,
          genre_label: genreLabel,
          genre_color: colorForGenreLabel(genreLabel),
          sub_genres: [],
          moods: [rawLabel],
          sources: ["apple"],
          source_ranks: { apple: { rank: 1, chart: `全网定制「${rawLabel}」` } },
          resonance_score: 80,
          cover_url: upgradeCover(r.artworkUrl100 || ""),
          preview_url: r.previewUrl || "",
          duration_ms: Number(r.trackTimeMillis || 0),
          links: buildLinks(title, artist, r.trackViewUrl || ""),
          review_text: `全网根据你的定制词条「${rawLabel}」实时推荐（${genreLabel}）。`,
          arrangement_note: `${genreLabel} · ${country.toUpperCase()} 全网曲库`,
          anime_title: "",
          matched_prompt: rawLabel,
        });
      });
    };

    const tasks = plans.map(async (plan) => {
      const bucketMap = new Map();
      const targetPerPrompt = Math.max(15, Math.ceil((MAX_RECOMMEND * 1.5) / plans.length));
      const perQueryLimit = Math.max(10, Math.ceil(targetPerPrompt / plan.queries.length));

      totalNetworkAttempted += plan.queries.length;
      const responses = await Promise.allSettled(
        plan.queries.map((q) => searchItunes(q.term, q.country, perQueryLimit))
      );

      responses.forEach((res, qIdx) => {
        if (res.status === "fulfilled" && res.value && Array.isArray(res.value.results)) {
          totalNetworkOk++;
          const country = (plan.queries[qIdx] && plan.queries[qIdx].country) || "us";
          ingestResults(bucketMap, res.value.results, country, plan.raw);
        }
      });

      // 第二轮宽泛拆词兜底：如果实时网通但结果少于 5 首，自动拆词补搜
      if (bucketMap.size < 5 && totalNetworkOk > 0) {
        const fbQueries = buildFallbackQueries(plan.raw);
        if (fbQueries.length) {
          totalNetworkAttempted += fbQueries.length;
          const fbRes = await Promise.allSettled(
            fbQueries.map((q) => searchItunes(q.term, q.country, 18))
          );
          fbRes.forEach((res, qIdx) => {
            if (res.status === "fulfilled" && res.value && Array.isArray(res.value.results)) {
              totalNetworkOk++;
              const country = (fbQueries[qIdx] && fbQueries[qIdx].country) || "us";
              ingestResults(bucketMap, res.value.results, country, plan.raw);
            }
          });
        }
      }

      // 第三层同源全网大曲库兜底/补全（手机端直连海外 Apple 超时时 100% 秒出结果）
      if (catalogPool.length > 0) {
        const scored = catalogPool
          .map((t) => ({ track: t, score: scoreCatalogTrack(t, plan) }))
          .filter((x) => x.score >= 30)
          .sort((a, b) => b.score - a.score)
          .slice(0, 36);
        scored.forEach(({ track }) => {
          const key = track.track_key || makeTrackKey(track.title, track.artist);
          if (!key || bucketMap.has(key)) return;
          bucketMap.set(key, {
            ...track,
            matched_prompt: plan.raw,
          });
        });

        // 若因生僻自由词条+离线兜底仍为空，按语种从同源大曲库挑最贴近的精选，避免 0 首空白
        if (bucketMap.size === 0) {
          const preferTags = KANA_RE.test(plan.raw)
            ? ["City Pop", "日系动漫 OST", "日系"]
            : CJK_RE.test(plan.raw)
            ? ["华语流行", "港乐经典", "独立 / 民谣"]
            : ["欧美流行", "R&B / Soul", "摇滚 Rock", "爵士 Jazz"];
          const loose = shuffle(
            catalogPool.filter((t) =>
              preferTags.some((pt) =>
                `${t.genre_label || t.genre || ""} ${(t.tags || []).join(" ")}`.includes(pt)
              )
            )
          ).slice(0, 20);
          loose.forEach((track) => {
            const key = track.track_key || makeTrackKey(track.title, track.artist);
            if (!key || bucketMap.has(key)) return;
            bucketMap.set(key, { ...track, matched_prompt: plan.raw });
          });
        }
      }

      const list = Array.from(bucketMap.values());
      return saltShuffle ? shuffle(list) : list;
    });

    const settled = await Promise.allSettled(tasks);
    settled.forEach((s) => {
      if (s.status === "fulfilled" && s.value.length) {
        perPromptBuckets.push(s.value);
      }
    });

    // 多词条轮询均衡编排，生成最多 30 首
    const finalTracks = [];
    const seenKeys = new Set();
    const artistCounts = new Map();
    const maxPerArtist = cleaned.length === 1 ? 5 : 2;

    let round = 0;
    let progressed = true;
    while (finalTracks.length < MAX_RECOMMEND && progressed && round < 45) {
      progressed = false;
      for (const bucket of perPromptBuckets) {
        if (round >= bucket.length) continue;
        progressed = true;
        const t = bucket[round];
        const key = t.track_key || makeTrackKey(t.title, t.artist);
        if (seenKeys.has(key)) continue;
        const aKey = String(t.artist || "").toLowerCase();
        const cnt = artistCounts.get(aKey) || 0;
        if (cnt >= maxPerArtist) continue;
        seenKeys.add(key);
        artistCounts.set(aKey, cnt + 1);
        finalTracks.push({ ...t, position: finalTracks.length + 1 });
        if (finalTracks.length >= MAX_RECOMMEND) break;
      }
      round++;
    }

    // 放宽同一艺人上限补齐到 30 首
    if (finalTracks.length < MAX_RECOMMEND) {
      for (const bucket of perPromptBuckets) {
        for (const t of bucket) {
          if (finalTracks.length >= MAX_RECOMMEND) break;
          const key = t.track_key || makeTrackKey(t.title, t.artist);
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          finalTracks.push({ ...t, position: finalTracks.length + 1 });
        }
      }
    }

    return {
      tracks: finalTracks,
      matchedPrompts: cleaned,
      sourceCount: perPromptBuckets.reduce((acc, b) => acc + b.length, 0),
      networkFailed: totalNetworkAttempted > 0 && totalNetworkOk === 0,
      usedCatalogFallback: totalNetworkAttempted > 0 && totalNetworkOk === 0 && finalTracks.length > 0,
    };
  }

  window.TVD_PROMPTS = {
    MAX_RECOMMEND,
    GLOBAL_GENRE_CHIPS,
    SUGGESTED_PROMPTS: GLOBAL_GENRE_CHIPS,
    recommendByPrompts,
    colorForGenreLabel,
  };
})();
