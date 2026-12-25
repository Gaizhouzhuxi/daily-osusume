/**
 * TOKYO VINYL DAILY · 纯前端 Canvas 1080x1680 高清杂志分享海报生成器
 */
(function () {
  const GENRE_COLORS = {
    citypop: "#e8a87c",
    j_rnb: "#c87d98",
    j_jazz: "#d4a656",
    jpop: "#7ab8a8",
    anisong: "#e06c75",
  };

  const GENRE_LABELS = {
    citypop: "CITY POP",
    j_rnb: "J-R&B",
    j_jazz: "J-JAZZ",
    jpop: "J-POP",
    anisong: "ANISONG",
  };

  function loadImageWithCors(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function loadPosterCover(url, useProxy) {
    if (!url) return null;
    // 动态模式优先走同源代理，保证 100% 无跨域限制
    if (useProxy) {
      const proxied = await loadImageWithCors("./api/image-proxy?url=" + encodeURIComponent(url));
      if (proxied) return proxied;
    }
    // 静态模式直接带 CORS 请求（Apple mzstatic 等 CDN 支持）
    return await loadImageWithCors(url);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function truncateText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out + "…";
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    let line = "";
    let curY = y;
    let lineCount = 0;
    for (let i = 0; i < text.length; i++) {
      const test = line + text[i];
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lineCount++;
        if (lineCount >= maxLines) {
          ctx.fillText(truncateText(ctx, line, maxWidth), x, curY);
          return curY + lineHeight;
        }
        ctx.fillText(line, x, curY);
        line = text[i];
        curY += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  }

  async function renderSharePoster(canvas, playlist, theme, options) {
    const useProxy = !(options && options.staticMode);
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const isSunset = theme === "sunset";

    // 背景渐变
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isSunset) {
      bgGrad.addColorStop(0, "#1c1230");
      bgGrad.addColorStop(0.42, "#341942");
      bgGrad.addColorStop(0.75, "#4f2544");
      bgGrad.addColorStop(1, "#181124");
    } else {
      bgGrad.addColorStop(0, "#161310");
      bgGrad.addColorStop(0.5, "#0f0d0b");
      bgGrad.addColorStop(1, "#181410");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 氛围柔光
    const glow = ctx.createRadialGradient(W * 0.82, 230, 20, W * 0.82, 230, 520);
    glow.addColorStop(0, isSunset ? "rgba(255, 145, 118, 0.28)" : "rgba(226, 168, 88, 0.22)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 外框装饰线
    const accent = isSunset ? "#ff9e7d" : "#e2a858";
    ctx.strokeStyle = isSunset ? "rgba(255, 178, 148, 0.26)" : "rgba(226, 168, 88, 0.28)";
    ctx.lineWidth = 2;
    roundRect(ctx, 34, 34, W - 68, H - 68, 22);
    ctx.stroke();

    // 顶部报头
    ctx.fillStyle = accent;
    ctx.font = '700 22px "SF Mono", Menlo, monospace';
    ctx.fillText("TOKYO VINYL DAILY", 74, 98);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(243, 236, 224, 0.72)";
    ctx.font = '600 20px "SF Mono", Menlo, monospace';
    ctx.fillText("VOL. " + (playlist.date || "").replace(/-/g, "."), W - 74, 98);
    ctx.textAlign = "left";

    // 分隔线
    ctx.strokeStyle = "rgba(243, 236, 224, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(74, 120);
    ctx.lineTo(W - 74, 120);
    ctx.stroke();

    // 主视觉左：主标题 + 副标题 + 卷首语
    ctx.fillStyle = "#f6efe4";
    ctx.font = '700 46px "Noto Serif SC", "Songti SC", Georgia, serif';
    const nextY = drawWrappedText(ctx, playlist.title || "东京深夜黑胶日推", 74, 190, 560, 58, 2);

    ctx.fillStyle = accent;
    ctx.font = '600 18px "SF Mono", Menlo, monospace';
    ctx.fillText((playlist.subtitle || "TOKYO LATE-NIGHT VINYL").toUpperCase(), 74, nextY + 8);

    ctx.fillStyle = "rgba(243, 236, 224, 0.78)";
    ctx.font = '400 22px -apple-system, "PingFang SC", sans-serif';
    drawWrappedText(ctx, playlist.editorial_note || "", 74, nextY + 52, 560, 34, 3);

    // 主视觉右：黑胶半抽封套
    const tracks = playlist.tracks || [];
    const leadCoverUrl = (tracks.find((t) => t.cover_url) || {}).cover_url || "";
    const leadImg = await loadPosterCover(leadCoverUrl, useProxy);

    const sleeveX = 685;
    const sleeveY = 152;
    const sleeveSize = 232;

    // 唱片半露出
    const discCx = sleeveX + sleeveSize + 10;
    const discCy = sleeveY + sleeveSize / 2;
    const discR = 104;
    ctx.save();
    ctx.beginPath();
    ctx.arc(discCx, discCy, discR, 0, Math.PI * 2);
    ctx.fillStyle = "#100f0e";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let r = 42; r < discR - 6; r += 8) {
      ctx.beginPath();
      ctx.arc(discCx, discCy, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(discCx, discCy, 34, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(discCx, discCy, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#141210";
    ctx.fill();
    ctx.restore();

    // 专辑封套
    ctx.save();
    roundRect(ctx, sleeveX, sleeveY, sleeveSize, sleeveSize, 14);
    ctx.clip();
    if (leadImg) {
      ctx.drawImage(leadImg, sleeveX, sleeveY, sleeveSize, sleeveSize);
    } else {
      ctx.fillStyle = "#26201b";
      ctx.fillRect(sleeveX, sleeveY, sleeveSize, sleeveSize);
      ctx.fillStyle = accent;
      ctx.font = '700 56px Georgia, serif';
      ctx.fillText("JP", sleeveX + 78, sleeveY + 135);
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 2;
    roundRect(ctx, sleeveX, sleeveY, sleeveSize, sleeveSize, 14);
    ctx.stroke();

    // 曲目清单头
    const tracksCount = tracks.length;
    const isTwoCol = tracksCount > 15;
    const displayTracks = tracks.slice(0, 30);

    const listTop = 432;
    ctx.fillStyle = "rgba(243, 236, 224, 0.5)";
    ctx.font = '600 17px "SF Mono", Menlo, monospace';
    ctx.fillText(
      `SIDE A / B · ${displayTracks.length} TRACKS`,
      74,
      listTop
    );

    ctx.strokeStyle = "rgba(243, 236, 224, 0.14)";
    ctx.beginPath();
    ctx.moveTo(74, listTop + 16);
    ctx.lineTo(W - 74, listTop + 16);
    ctx.stroke();

    // 绘制曲目清单（超过 15 首自动启用双栏排版，清晰呈现完整 30 首）
    const rowStart = listTop + 56;
    const rowGap = 70;

    if (isTwoCol) {
      const colW = 450;
      const colXs = [74, 556];
      displayTracks.forEach((t, idx) => {
        const col = idx < 15 ? 0 : 1;
        const row = idx < 15 ? idx : idx - 15;
        const x = colXs[col];
        const y = rowStart + row * rowGap;
        const gColor = GENRE_COLORS[t.genre] || accent;

        ctx.fillStyle = accent;
        ctx.font = '600 16px "SF Mono", Menlo, monospace';
        ctx.fillText(String(idx + 1).padStart(2, "0"), x, y);

        ctx.fillStyle = gColor;
        ctx.fillRect(x + 32, y - 18, 3, 28);

        ctx.fillStyle = "#f5eee3";
        ctx.font = '600 20px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(truncateText(ctx, t.title || "", colW - 60), x + 46, y - 2);

        const subParts = [t.artist || ""];
        if (t.anime_title) subParts.push(t.anime_title);
        else if (GENRE_LABELS[t.genre]) subParts.push(GENRE_LABELS[t.genre]);
        ctx.fillStyle = "rgba(243, 236, 224, 0.58)";
        ctx.font = '400 15px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(truncateText(ctx, subParts.join(" · "), colW - 60), x + 46, y + 20);

        if (row < 14) {
          ctx.strokeStyle = "rgba(243, 236, 224, 0.055)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y + 36);
          ctx.lineTo(x + colW - 14, y + 36);
          ctx.stroke();
        }
      });
    } else {
      displayTracks.forEach((t, idx) => {
        const y = rowStart + idx * 72;
        const gColor = GENRE_COLORS[t.genre] || accent;
        const gLabel = GENRE_LABELS[t.genre] || "J-POP";

        ctx.fillStyle = accent;
        ctx.font = '600 20px "SF Mono", Menlo, monospace';
        ctx.fillText(String(idx + 1).padStart(2, "0"), 74, y);

        ctx.fillStyle = gColor;
        ctx.fillRect(118, y - 22, 4, 34);

        ctx.fillStyle = "#f5eee3";
        ctx.font = '600 24px -apple-system, "PingFang SC", sans-serif';
        const titleLine = truncateText(ctx, t.title || "", 565);
        ctx.fillText(titleLine, 138, y - 3);

        const subParts = [t.artist || ""];
        if (t.anime_title) subParts.push(t.anime_title);
        if ((t.sources || []).length >= 2) subParts.push("✦ 多平台共振");
        ctx.fillStyle = "rgba(243, 236, 224, 0.62)";
        ctx.font = '400 18px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(truncateText(ctx, subParts.join(" · "), 580), 138, y + 23);

        ctx.textAlign = "right";
        ctx.fillStyle = gColor;
        ctx.font = '600 15px "SF Mono", Menlo, monospace';
        ctx.fillText(gLabel, W - 74, y + 2);
        ctx.textAlign = "left";

        if (idx < displayTracks.length - 1) {
          ctx.strokeStyle = "rgba(243, 236, 224, 0.065)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(74, y + 40);
          ctx.lineTo(W - 74, y + 40);
          ctx.stroke();
        }
      });
    }

    // 底部三平台落款
    const footerY = H - 96;
    ctx.strokeStyle = "rgba(243, 236, 224, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(74, footerY - 34);
    ctx.lineTo(W - 74, footerY - 34);
    ctx.stroke();

    ctx.fillStyle = "rgba(243, 236, 224, 0.72)";
    ctx.font = '500 18px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText("数据源聚合：Apple Music  ×  网易云音乐  ×  QQ 音乐", 74, footerY);

    ctx.fillStyle = "rgba(243, 236, 224, 0.45)";
    ctx.font = '400 16px "SF Mono", Menlo, monospace';
    ctx.fillText("CITY POP · J-R&B · J-JAZZ · J-POP · ANISONG", 74, footerY + 28);

    ctx.textAlign = "right";
    ctx.fillStyle = accent;
    ctx.font = '600 18px "SF Mono", Menlo, monospace';
    ctx.fillText("33⅓ RPM · STEREO", W - 74, footerY + 12);
    ctx.textAlign = "left";
  }

  window.renderSharePoster = renderSharePoster;
})();
