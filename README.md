# TOKYO VINYL DAILY · 日本 J-Pop / Jazz / R&B / City Pop / Anisong 每日推荐歌单站

一个以**东京深夜唱片店（Dark Vinyl）**为灵感打造的日系音乐每日精选站点。  
聚合 **Apple Music**、**网易云音乐**、**QQ 音乐** 三个平台的公开日系榜单与流派检索结果，经过跨平台标准化去重与多平台共振加权，每日推荐 **15 首**精选好歌，涵盖 **City Pop、日系 R&B、日系 Jazz、优质 J-Pop、日本动漫 Anisong** 五大流派。

## 核心特性
- **零外部依赖，开箱即用**：基于 macOS / Linux / Windows 自带的 **Python 3 标准库 + SQLite3**，无需安装 Node.js 或任何第三方依赖包。
- **三平台真实数据聚合**：
  - **Apple Music / iTunes**：日区 Top Songs RSS + 日区五大流派种子检索 + 600×600 高清封面与 30 秒官方高清试听补全。
  - **网易云音乐**：日本 Oricon 榜 + 云音乐 ACG 音乐榜 + 流派音乐人精准检索。
  - **QQ 音乐**：日本榜 + 动漫音乐榜实时批量抓取。
- **跨平台去重与共振加权**：自动统一中日英文艺人名与歌名括号差异，识别「双平台共振 / 三平台共振」热门佳作，并剔除非日系干扰项。
- **东京深夜黑胶交互体验**：
  - 旋转黑胶唱盘 + 金属唱臂联动动画
  - 底部常驻 30 秒官方高清试听播放器（支持拖拽进度条、音量、顺序连播与键盘快捷键 `Space` / `←` / `→`）
  - 每首歌一键直达 Apple Music / 网易云音乐 / QQ 音乐完整版
- **实用功能齐备**：
  - 五大流派 × 平台来源 × 7 大氛围场景 × 关键词搜索多维筛选
  - 往期日推日历归档（支持回溯历史日期，并按每日 08:00 后台定时自动更新）
  - 本地红心收藏夹与今日已听进度追踪
  - 一键复制「歌名 - 艺人」文本 / Markdown 乐评 / 下载 CSV 表格
  - 纯前端 **1080×1680 高清分享海报生成器**（支持「深夜黑金」「80s 落日霓虹」双主题，一键导出 PNG）
- **可选 Gemini AI 乐评**：配置 `GEMINI_API_KEY` 即可调用大模型每日生成专属中文乐评；未配置时自动启用高品味日系电台乐评引擎。

## 快速启动

```bash
cd "/Users/hestai/Documents/AI project/jpop-daily"
python3 server.py
```

启动后在浏览器访问：**http://127.0.0.1:8787**

### 可选环境变量

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `8787` | Web 服务监听端口 |
| `HOST` | `127.0.0.1` | 监听地址（如需局域网手机访问可设为 `0.0.0.0`） |
| `DAILY_REFRESH_HOUR` | `8` | 每日自动更新的小时（0-23） |
| `GEMINI_API_KEY` | 空 | 可选，配置后自动开启 Gemini AI 乐评生成 |
| `GEMINI_MODEL` | `gemini-2.5-flash` | 使用的 Gemini 模型名称 |

示例（开启局域网手机访问 + Gemini AI 乐评）：

```bash
HOST=0.0.0.0 PORT=8787 GEMINI_API_KEY=your_key python3 server.py
```

## 静态化导出（用于 GitHub Pages / Vercel / Cloudflare Pages）

```bash
python3 scripts/generate_static.py
```

会在 `public/static-data/` 下输出当日及归档 JSON，方便配合 GitHub Actions 定时托管。
