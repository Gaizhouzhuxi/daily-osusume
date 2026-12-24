# 永久免费公网上线指南（GitHub + 免费二级域名 + 每日自动更新）

本项目已内置 **动静双模式自适应** 与 **GitHub Actions 每日定时抓取工作流（`.github/workflows/daily-update.yml`）**。  
推上 GitHub 后，**每天北京时间 08:00 会自动采集 Apple Music / 网易云 / QQ 音乐更新当日 15 首精选并自动重新发布**，全程 \$0 费用。

---

## 第一步：创建 GitHub 仓库并推送代码（1 分钟）

1. 登录 [GitHub](https://github.com/new)，新建一个 **Public（公开）** 仓库，名称建议填 `jpop-daily`（不要勾选 Add README / .gitignore）。
2. 在你的电脑终端依次运行（把 `你的GitHub用户名` 替换成你自己的）：

```bash
cd "/Users/hestai/Documents/AI project/jpop-daily"
git remote add origin https://github.com/你的GitHub用户名/jpop-daily.git
git branch -M main
git push -u origin main
```

---

## 第二步：任选一种免费托管平台拿公网网址（1 分钟）

### 方式 1（最简单，不出 GitHub）：GitHub Pages
适合不想再注册任何其他平台的用户，免费域名：`https://你的GitHub用户名.github.io/jpop-daily/`

1. 打开你的 GitHub 仓库 → 顶部 **Settings** → 左侧 **Pages**。
2. 在 **Build and deployment → Source** 下拉菜单中，选择 **GitHub Actions**。
3. 切到顶部 **Actions** → 点击左侧 **Daily J-Pop Update & GitHub Pages Deploy** → 点击右上角 **Run workflow** 运行一次。
4. 等待约 30 秒，页面上就会显示你的公开 HTTPS 网址，任何人打开就能听歌！

---

### 方式 2（国内访问速度更快）：Cloudflare Pages
免费二级域名：`https://jpop-daily.pages.dev`（中国大陆及海外打开都非常快）

1. 打开 [Cloudflare Dashboard](https://dash.cloudflare.com/)（可直接用 GitHub 登录）→ **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
2. 选择你的 `jpop-daily` 仓库。
3. 构建配置按下面填（极简）：
   - **Framework preset**：`None`
   - **Build command**：留空
   - **Build output directory**：`public`
4. 点击 **Save and Deploy**，约 30 秒即可获得 `https://xxx.pages.dev` 公开网址。之后每天 GitHub Actions 自动提交新歌单后，Cloudflare Pages 会自动同步发布！

---

### 方式 3（同样秒开）：Vercel
免费二级域名：`https://jpop-daily.vercel.app`（项目已内置 `vercel.json` 零配置）

1. 打开 [Vercel](https://vercel.com/new)（直接用 GitHub 登录）。
2. 点击 **Import** 导入 `jpop-daily` 仓库，保持默认设置直接点 **Deploy** 即可上线。

---

## 第三步（可选）：开启 Gemini AI 每日自动写乐评

如果你希望每天早 8:00 自动更新时由 Gemini AI 撰写专属乐评：
1. 打开 GitHub 仓库 → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**。
2. Name 填 `GEMINI_API_KEY`，Secret 填你的 Gemini API Key，保存即可。
3. 未配置也没关系，会自动使用内置的东京电台乐评引擎。

## 常见问题
- **想手动马上更新今天歌单？** 进入 GitHub 仓库 → **Actions** → **Daily J-Pop Update & GitHub Pages Deploy** → 点 **Run workflow**，1 分钟内全网更新完毕。
- **以后想绑定自己的域名？** 在 GitHub Pages / Cloudflare Pages / Vercel 的 Custom Domain 设置里直接填你的域名并按提示加一条 CNAME 解析即可，自动配好免费 HTTPS 证书。
