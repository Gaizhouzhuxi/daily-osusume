/**
 * Tokyo Vinyl Daily · 自定义提示词偏好推荐引擎（纯前端零后端可用）
 * 1. 中/英/日文常见音乐人、流派、场景与动漫作品智能映射
 * 2. 融合本地历期三端聚合曲库（pool.json）+ Apple iTunes JP 实时检索
 * 3. 多提示词轮询均衡编排，生成最多 30 首贴合偏好的可试听歌单
 */
(function () {
  const MAX_RECOMMEND = 30;

  const SUGGESTED_PROMPTS = [
    "City Pop",
    "深夜爵士",
    "日系 R&B",
    "雨夜漫步",
    "藤井风",
    "坂本龙一",
    "新海诚",
    "葬送的芙莉莲",
    "孤独摇滚",
    "星际牛仔",
    "宇多田光",
    "80s 东京",
  ];

  // 中文/英文提示词 -> 日区精确检索词 + 流派偏向 + 氛围偏向
  const PROMPT_SYNONYMS = [
    { match: ["city pop", "citypop", "城市流行", "都市流行", "80s", "80年代", "昭和", "海边", "兜风", "海风", "霓虹"], terms: ["City Pop", "山下達郎", "竹内まりや", "杏里"], genre: "citypop", mood: "都市兜风" },
    { match: ["r&b", "rnb", "节奏布鲁斯", "灵魂乐", "neo soul", "neosoul", "groove", "chill", "松弛", "慵懒"], terms: ["Japanese R&B", "SIRUP", "藤井風", "iri"], genre: "j_rnb", mood: "深夜微醺" },
    { match: ["jazz", "爵士", "和jazz", "fusion", "融合爵士", "钢琴", "萨克斯", "bossa", "咖啡", "午后", "喫茶"], terms: ["Japanese Jazz", "Ryo Fukui", "Casiopea", "Nujabes"], genre: "j_jazz", mood: "午后咖啡" },
    { match: ["jpop", "j-pop", "流行", "摇滚", "乐队", "独立", "通勤", "日系流行"], terms: ["J-Pop", "Vaundy", "King Gnu", "東京事変"], genre: "jpop", mood: "清晨通勤" },
    { match: ["动漫", "anime", "anisong", "二次元", "番剧", "op", "ed", "ost", "燃", "热血", "剧场版"], terms: ["Anime", "YOASOBI", "Aimer", "澤野弘之"], genre: "anisong", mood: "燃系番剧" },
    { match: ["深夜", "微醺", "夜晚", "失眠", "微凉", "孤独", "emo"], terms: ["Lamp", "SIRUP", "Ryo Fukui", "なとり"], genre: "j_rnb", mood: "深夜微醺" },
    { match: ["雨夜", "下雨", "雨天", "漫步", "治愈", "温柔", "安静"], terms: ["Nujabes", "Lamp", "ヨルシカ", "羊文学"], genre: "j_jazz", mood: "雨夜漫步" },
    { match: ["复古", "浪漫", "黑胶", "磁带", "黄昏", "夕阳", "夏末", "夏天", "夏日"], terms: ["松原みき", "大貫妙子", "角松敏生", "菊池桃子"], genre: "citypop", mood: "复古浪漫" },
    { match: ["学习", "工作", "专注", "背景音", "bgm", "纯音乐"], terms: ["Nujabes", "fox capture plan", "bohemianvoodoo", "久石譲"], genre: "j_jazz", mood: "午后咖啡" },
    // 艺人中文 -> 日文/英文精准词
    { match: ["坂本龙一", "ryuichi"], terms: ["Ryuichi Sakamoto", "坂本龍一"], genre: "j_jazz", mood: "雨夜漫步" },
    { match: ["山下达郎", "山下達郎"], terms: ["山下達郎", "Tatsuro Yamashita"], genre: "citypop", mood: "都市兜风" },
    { match: ["竹内玛丽亚", "竹内玛利亚", "竹内まりや"], terms: ["竹内まりや", "Mariya Takeuchi"], genre: "citypop", mood: "复古浪漫" },
    { match: ["大贯妙子", "大貫妙子"], terms: ["大貫妙子", "Taeko Onuki"], genre: "citypop", mood: "午后咖啡" },
    { match: ["松原美纪", "松原みき"], terms: ["松原みき", "Miki Matsubara"], genre: "citypop", mood: "都市兜风" },
    { match: ["宇多田光", "宇多田ヒカル"], terms: ["宇多田ヒカル", "Hikaru Utada"], genre: "j_rnb", mood: "深夜微醺" },
    { match: ["藤井风", "藤井風"], terms: ["藤井風", "Fujii Kaze"], genre: "j_rnb", mood: "深夜微醺" },
    { match: ["米津玄师", "米津玄師"], terms: ["米津玄師", "Kenshi Yonezu"], genre: "jpop", mood: "雨夜漫步" },
    { match: ["椎名林檎", "东京事变", "東京事変"], terms: ["椎名林檎", "東京事変"], genre: "jpop", mood: "深夜微醺" },
    { match: ["上原广美", "上原ひろみ", "hiromi"], terms: ["上原ひろみ", "Hiromi"], genre: "j_jazz", mood: "深夜微醺" },
    { match: ["福居良"], terms: ["Ryo Fukui", "福居良"], genre: "j_jazz", mood: "深夜微醺" },
    { match: ["高中正义", "高中正義"], terms: ["高中正義", "Masayoshi Takanaka"], genre: "j_jazz", mood: "都市兜风" },
    { match: ["久石让", "久石譲", "宫崎骏", "吉卜力", "ghibli"], terms: ["久石譲", "Joe Hisaishi"], genre: "anisong", mood: "午后咖啡" },
    { match: ["泽野弘之", "澤野弘之"], terms: ["澤野弘之", "SawanoHiroyuki"], genre: "anisong", mood: "燃系番剧" },
    { match: ["菅野洋子", "菅野よう子", "星际牛仔", "cowboy bebop"], terms: ["Seatbelts", "COWBOY BEBOP", "菅野よう子"], genre: "anisong", mood: "深夜微醺", anime: "《星际牛仔》" },
    { match: ["新海诚", "你的名字", "铃芽之旅", "天气之子"], terms: ["RADWIMPS 君の名は", "RADWIMPS すずめ"], genre: "anisong", mood: "雨夜漫步", anime: "新海诚剧场版" },
    { match: ["葬送的芙莉莲", "芙莉莲"], terms: ["葬送のフリーレン", "milet Anytime Anywhere", "ヨルシカ 晴る"], genre: "anisong", mood: "燃系番剧", anime: "《葬送的芙莉莲》" },
    { match: ["孤独摇滚", "团结乐队", "结束乐队"], terms: ["結束バンド"], genre: "anisong", mood: "燃系番剧", anime: "《孤独摇滚！》" },
    { match: ["咒术回战", "咒術迴戰"], terms: ["呪術廻戦", "青のすみか", "SPECIALZ"], genre: "anisong", mood: "燃系番剧", anime: "《咒术回战》" },
    { match: ["链锯人", "电锯人"], terms: ["チェンソーマン", "KICK BACK"], genre: "anisong", mood: "燃系番剧", anime: "《链锯人》" },
    { match: ["鬼灭之刃"], terms: ["鬼滅の刃", "紅蓮華", "残響散歌"], genre: "anisong", mood: "燃系番剧", anime: "《鬼灭之刃》" },
    { match: ["灌篮高手"], terms: ["SLAMDUNK", "第ゼロ感", "WANDS"], genre: "anisong", mood: "燃系番剧", anime: "《灌篮高手》" },
    { match: ["我推的孩子"], terms: ["推しの子", "YOASOBI アイドル"], genre: "anisong", mood: "燃系番剧", anime: "《我推的孩子》" },
    { match: ["间谍过家家"], terms: ["SPY FAMILY", "ミックスナッツ", "SOUVENIR"], genre: "anisong", mood: "清晨通勤", anime: "《间谍过家家》" },
    { match: ["鱼韵", "サカナクション"], terms: ["サカナクション"], genre: "jpop", mood: "深夜微醺" },
    { match: ["永远是深夜有多好", "zutomayo"], terms: ["ずっと真夜中でいいのに。"], genre: "jpop", mood: "深夜微醺" },
    { match: ["爱缪", "あいみょん"], terms: ["あいみょん"], genre: "jpop", mood: "午后咖啡" },
    { match: ["羊文学"], terms: ["羊文学"], genre: "jpop", mood: "雨夜漫步" },
    { match: ["混沌武士"], terms: ["Nujabes Samurai Champloo"], genre: "j_jazz", mood: "雨夜漫步", anime: "《混沌武士》" },
    { match: ["中森明菜"], terms: ["中森明菜"], genre: "citypop", mood: "复古浪漫" },
    { match: ["松田圣子"], terms: ["松田聖子"], genre: "citypop", mood: "复古浪漫" },
    { match: ["角松敏生"], terms: ["角松敏生", "Toshiki Kadomatsu"], genre: "citypop", mood: "都市兜风" },
    { match: ["杏里"], terms: ["杏里", "Anri"], genre: "citypop", mood: "都市兜风" },
    { match: ["一十三十一"], terms: ["一十三十一"], genre: "citypop", mood: "深夜微醺" },
    { match: ["坂本真绫", "坂本真綾"], terms: ["坂本真綾"], genre: "anisong", mood: "午后咖啡" },
    { match: ["久保田利伸"], terms: ["久保田利伸"], genre: "j_rnb", mood: "复古浪漫" },
    { match: ["清水翔太"], terms: ["清水翔太"], genre: "j_rnb", mood: "雨夜漫步" },
  ];

  const NOISE_RE = /(instrumental|karaoke|カラオケ|off vocal|less vocal|tv size|backing track|伴奏|minus one)/i;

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
        .replace(/[^\w\u3040-\u30ff\u4e00-\u9fff]+/g, "");
    const a = String(artist || "").split(/[/,&、×]/)[0];
    return `${clean(a)}::${clean(title)}`;
  }

  function expandPrompt(promptText) {
    const raw = String(promptText || "").trim();
    const low = raw.toLowerCase();
    let terms = [];
    let genreHint = "";
    let moodHint = "";
    let animeHint = "";

    PROMPT_SYNONYMS.forEach((entry) => {
      if (entry.match.some((kw) => low.includes(kw.toLowerCase()))) {
        terms.push(...entry.terms);
        if (!genreHint && entry.genre) genreHint = entry.genre;
        if (!moodHint && entry.mood) moodHint = entry.mood;
        if (!animeHint && entry.anime) animeHint = entry.anime;
      }
    });

    // 保留用户原词作为最高优先检索词（去重）
    const uniqueTerms = [];
    const seen = new Set();
    const addTerm = (t) => {
      const k = t.toLowerCase();
      if (t && !seen.has(k)) {
        seen.add(k);
        uniqueTerms.push(t);
      }
    };

    // 若已命中精确中文->日文映射且原词是纯中文泛词，优先用日文/英文术语
    if (terms.length > 0 && /^[\u4e00-\u9fff\s]+$/.test(raw)) {
      terms.slice(0, 3).forEach(addTerm);
    } else {
      addTerm(raw);
      terms.slice(0, 2).forEach(addTerm);
    }

    return {
      raw,
      terms: uniqueTerms.slice(0, 3),
      genreHint: genreHint || "jpop",
      moodHint: moodHint || "",
      animeHint,
    };
  }

  function inferGenre(primaryGenreName, fallbackGenre) {
    const g = String(primaryGenreName || "").toLowerCase();
    if (g.includes("jazz")) return "j_jazz";
    if (g.includes("r&b") || g.includes("soul")) return "j_rnb";
    if (g.includes("anime") || g.includes("アニメ") || g.includes("soundtrack")) return "anisong";
    if (g.includes("kayokyoku") || g.includes("city pop")) return "citypop";
    return fallbackGenre || "jpop";
  }

  function buildLinks(title, artist, appleUrl) {
    const q = encodeURIComponent(`${title} ${String(artist || "").split("/")[0].trim()}`);
    return {
      apple: appleUrl || `https://music.apple.com/jp/search?term=${q}`,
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
      }, timeoutMs || 8000);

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

  async function searchItunesJp(term, limit) {
    const url =
      "https://itunes.apple.com/search?term=" +
      encodeURIComponent(term) +
      "&country=jp&media=music&entity=song&limit=" +
      (limit || 22);
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch {
      return await fetchJsonp(url, 6000);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function scorePoolTrack(track, expanded) {
    const titleArtist = `${track.title || ""} ${track.artist || ""} ${track.anime_title || ""}`.toLowerCase();
    const metaHay = `${track.album || ""} ${track.genre || ""} ${(track.moods || []).join(" ")}`.toLowerCase();
    const reviewHay = String(track.review_text || "").toLowerCase();

    let score = 0;
    const rawLow = expanded.raw.toLowerCase();
    if (titleArtist.includes(rawLow)) score += 90;
    else if (metaHay.includes(rawLow)) score += 45;
    else if (reviewHay.includes(rawLow)) score += 20;

    expanded.terms.forEach((t) => {
      const tl = t.toLowerCase();
      if (titleArtist.includes(tl)) score += 60;
      else if (metaHay.includes(tl)) score += 25;
    });

    const isMoodOrGenrePrompt =
      PROMPT_SYNONYMS.some(
        (e) =>
          e.match.some((kw) => rawLow.includes(kw.toLowerCase())) &&
          ["citypop", "j_rnb", "j_jazz", "jpop", "anisong"].includes(e.genre) &&
          e.terms.length >= 3
      );
    if (isMoodOrGenrePrompt) {
      if (expanded.genreHint && track.genre === expanded.genreHint) score += 26;
      if (expanded.moodHint && (track.moods || []).includes(expanded.moodHint)) score += 22;
    }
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
      return { tracks: [], matchedPrompts: [], sourceCount: 0 };
    }

    const expandedList = cleaned.map(expandPrompt);
    const perPromptBuckets = [];

    // 并行拉取每个提示词的候选曲目（Apple iTunes JP + 本地池）
    const tasks = expandedList.map(async (exp) => {
      const bucketMap = new Map();

      // 1. 先从站内历期三端曲库池挑选高匹配曲目（仅保留直接强匹配，避免泛匹配压过精准搜索）
      const poolMatches = (localPool || [])
        .map((t) => ({ track: t, score: scorePoolTrack(t, exp) }))
        .filter((x) => x.score >= 45)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      poolMatches.forEach((m) => {
        const key = m.track.track_key || makeTrackKey(m.track.title, m.track.artist);
        bucketMap.set(key, {
          ...m.track,
          matched_prompt: exp.raw,
        });
      });

      // 2. 并行向 Apple Music 日区实时检索补充新鲜歌曲
      const searchLimit = Math.max(12, Math.ceil((MAX_RECOMMEND * 1.4) / expandedList.length));
      const itunesPerTerm = Math.max(8, Math.ceil(searchLimit / exp.terms.length));
      const responses = await Promise.allSettled(
        exp.terms.map((term) => searchItunesJp(term, itunesPerTerm))
      );

      responses.forEach((res) => {
        if (res.status !== "fulfilled" || !res.value || !Array.isArray(res.value.results)) return;
        res.value.results.forEach((r) => {
          const title = String(r.trackName || "").trim();
          const artist = String(r.artistName || "").trim();
          if (!title || !artist) return;
          if (NOISE_RE.test(title)) return;
          const key = makeTrackKey(title, artist);
          if (!key || key.endsWith("::") || bucketMap.has(key)) return;

          const genre = inferGenre(r.primaryGenreName, exp.genreHint);
          const moods = exp.moodHint ? [exp.moodHint] : [];
          bucketMap.set(key, {
            track_key: key,
            title,
            artist,
            album: String(r.collectionName || "").trim(),
            release_year: String(r.releaseDate || "").slice(0, 4),
            genre,
            sub_genres: [],
            moods,
            sources: ["apple"],
            source_ranks: { apple: { rank: 1, chart: `提示词「${exp.raw}」` } },
            resonance_score: 80,
            cover_url: upgradeCover(r.artworkUrl100 || ""),
            preview_url: r.previewUrl || "",
            duration_ms: Number(r.trackTimeMillis || 0),
            links: buildLinks(title, artist, r.trackViewUrl || ""),
            review_text: `根据你的偏好提示词「${exp.raw}」实时推荐的日系曲目。`,
            arrangement_note: `${r.primaryGenreName || "J-Pop"} · Apple Music 日区`,
            anime_title: exp.animeHint || "",
            matched_prompt: exp.raw,
          });
        });
      });

      const list = Array.from(bucketMap.values());
      return saltShuffle ? shuffle(list) : list;
    });

    const settled = await Promise.allSettled(tasks);
    settled.forEach((s) => {
      if (s.status === "fulfilled" && s.value.length) {
        perPromptBuckets.push(s.value);
      }
    });

    // 多提示词轮询交错去重合并，保证每种偏好都能均匀出现在 30 首里
    const finalTracks = [];
    const seenKeys = new Set();
    const artistCounts = new Map();
    const maxPerArtist = cleaned.length === 1 ? 4 : 2;

    let round = 0;
    let progressed = true;
    while (finalTracks.length < MAX_RECOMMEND && progressed && round < 40) {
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

    // 如因艺人限额未满 30 首，放宽限额补齐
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
    };
  }

  window.TVD_PROMPTS = {
    MAX_RECOMMEND,
    SUGGESTED_PROMPTS,
    recommendByPrompts,
    expandPrompt,
  };
})();
