<div align="center">

# ⚡ SuperBotTG

**Next-Gen Modular Telegram Multi-Bot Platform, Plugin Marketplace & Web Control Plane**

[![Version](https://img.shields.io/badge/Version-v4.6.0%20Pro-2563eb?style=for-the-badge)](https://github.com/CATHAXOR/SuperBotTG/releases/tag/v4.6.0)
[![Commands](https://img.shields.io/badge/Commands-120%2B%20Live-0ea5e9?style=for-the-badge)](#built-in-bot-command-suites-110-commands)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2024%20Ready-10b981?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-4f46e5?style=for-the-badge)](./LICENSE)

[![Website](https://img.shields.io/badge/Website-cathaxor.com-0284c7?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cathaxor.com)
[![Instagram](https://img.shields.io/badge/Instagram-@abdullah__trzz-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/abdullah_trzz)
[![GitHub](https://img.shields.io/badge/GitHub-CATHAXOR-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CATHAXOR)

<br/>

🌐 **Read this README in:** **English** &nbsp;|&nbsp; **[বাংলা (Full Professional Guide)](./README.bn.md)**

</div>

---

**SuperBotTG** is a complete, production-grade **Telegram Multi-Bot Cloud Platform** powered by a crisp **White & Royal Blue Web Dashboard**. Self-host freely on any VPS, Proxmox VM, or **Pterodactyl Panel (Node.js 24)** with zero license keys — run your Main Bot and host **unlimited customizable personal Sub-Bots** behind a Cloudflare Tunnel.

---

## ✨ What's New in v4.6.0

| Module | Highlights |
| :--- | :--- |
| **✨ Multi-Model AI Studio (`/gem`, `/ai`)** | Switch between **⚡ Groq Fast** (`GPT-OSS 120B` / `Qwen 3.8`), **🧠 Cohere Pro** (`Command A+`), and **☁️ Edge Coder** (**Cloudflare Workers AI** `Qwen 2.5 Coder 32B` / `Llama 3.3 70B`) with 1-tap inline buttons, Regenerate & smart failover — plug in your own free no-card API keys in `.env` (or use built-in free fallback)! |
| **🎵 Smart Song Downloader & Lyrics** | Send `/song <name>` (no URL required!) to browse Top 5 interactive track buttons and download HD audio in 1 tap — paired with live `/lyrics` (English, Hindi & Bangla via LRCLIB) and 1-tap Lyrics ⇄ Audio buttons! |
| **📑 Multi-Photo to PDF Studio (`/topdf`)** | Zero-dependency native PDF 1.4 engine (`core/pdfBuilder.js`, JPEG & PNG supported) with an interactive button wizard: upload 1–30 photos/albums, set custom PDF filename, toggle **📱 Auto-Fit** or **🖨️ A4 Print**, Undo/Clear, and build instantly! |
| **⏰ Scheduled Auto-Post Engine** | Automate **Daily (`HH:MM` in Asia/Dhaka or any IANA timezone)**, **Recurring Interval (5m–30d)**, or **One-Time** posts to any Group or Channel — with Photos, HTML variables (`{date}`, `{time}`, `{day}`, `{botName}`), Inline Buttons, **Auto-Pin**, instant **Send Now** test, and Telegram `/schedules` + `/chatid` commands! |
| **🎨 Pro White-Blue Dashboard UI** | Executive Workspace Hero Banner (`Open in Telegram ↗`), **`Ctrl+K` Global Quick Command Palette**, Theme Accent Switcher (`Royal Blue` / `Ocean Sky` / `Indigo Pro`), Commands Filter Pills (`All` / `Enabled` / `Disabled`), and 1-click Copy Hash & Share Link in File Store Manager — zero lag on Mobile & PC. |
| **🗄️ Smart File Store Button Wizard** | Send `/file` or `/store` to open an interactive category & **⚡ Auto-Detect** button wizard (`Document`, `Video`, `Photo`, `Audio/Voice`, `GIF/Sticker`), batch/album staging queue, **`📝 Add / Edit Note`** button, **`✅ Done & Save`**, **`🔍 Find by Hash`**, and filtered `/myfiles` cards. |
| **📩 Custom Command Request System** | Users request tailored custom commands right from the Marketplace — triggers an **instant Telegram alert to Admin `OWNER_ID`** + live **Superadmin Request Inbox** with status tracking, Admin replies (notifies requester on Telegram), and **1-click Code in Studio**. |
| **🏪 Plugin & Bot Marketplace** | 1-click install/disable **17 live-verified Official Plugins** (full **AlAdhan & Al-Quran Islamic Suite** + **Siputzx Viral Tools & Quiz Arcade**), publish/install **Community Command Packs**, and showcase hosted bots in the **Community Bot Directory** with live online status & Featured badges. |
| **💻 Web Code Studio (Superadmin IDE)** | Browse, create, edit, delete, and live hot-reload `commands/*.js` directly in the browser with `vm.Script` syntax diagnostics & zero downtime. |
| **🖥️ Pterodactyl-Style Live Console** | TrueColor ANSI `stdout`/`stderr` log streaming, live HTTP request monitor, real-time CPU/RAM/Uptime telemetry cards, and an interactive `container@superbottg:~$` terminal bar. |
| **🤖 Native Bot `/` Menu & Modern Telemetry** | Auto-syncs Telegram's native bottom-left `/` Command Menu on boot (`setMyCommands`), interactive `<blockquote>` `/stats` & `/ping` monitor tabs (`Overview` / `Hardware` / `Bot Info`), and paginated `/help`. |

---

## 🧩 Official 1-Click Marketplace Plugins (17 Live-Verified)

Every external API used by Official Plugins is verified live (or runs 100% natively offline):

| Plugin | Commands | Description |
| :--- | :--- | :--- |
| **Prayer Times & Next Namaz** | `/prayer`, `/namaz`, `/nextprayer` | Daily Imsak/Sehri, Fajr–Isha prayer times, Hijri date & exact Next Prayer lookup (AlAdhan API) |
| **Monthly Prayer & Ramadan Calendar** | `/prayermonth`, `/ramadan` | Paginated monthly Sehri, Fajr, Dhuhr, Asr, Iftar & Isha timetable for any city (AlAdhan Calendar API) |
| **Qibla Direction & Live Compass** | `/qibla` | Exact Qibla angle, Kaaba distance & official live PNG Compass for any city/coordinates (AlAdhan Qibla API) |
| **99 Names of Allah (Asma Al-Husna)** | `/asma`, `/99names` | Interactive 99 Names viewer with Arabic, Transliteration, Meanings, Random & Search (AlAdhan API) |
| **Hijri Calendar, Converter & Holidays** | `/hijri`, `/gtoh`, `/htog`, `/holidays`, `/islamicmonths` | Live Hijri date, Gregorian ⇄ Hijri converter, Next Holiday, Special Days & 12 Islamic Months (AlAdhan API) |
| **Al-Quran Studio (Arabic, Bangla & Audio)** | `/quran`, `/ayah`, `/surah` | Read any Ayah/Surah in Arabic, বাংলা & English + 1-tap Mishary Alafasy Tilawat Audio & Search (AlQuran Cloud) |
| **Live Crypto Tracker** | `/crypto`, `/btc` | Real-time BTC, ETH, TON, SOL, BNB & USDT prices in **USD & BDT** (CoinGecko) |
| **Currency FX Converter** | `/rate`, `/fx` | Live global currency conversion (USD, BDT, EUR, GBP, SAR, INR — ExchangeRate API) |
| **Tech & Dev News** | `/technews`, `/hn` | Top trending developer & startup stories from HackerNews |
| **Interactive Giveaway** | `/giveaway` | 1-click Join button & automatic fair random winner draw in groups |
| **Stylish Unicode Fonts** | `/font`, `/stylish` | Convert any text into 6 stylish Unicode fonts (100% offline) |
| **Group Fun Pack** | `/truth`, `/dare`, `/8ball`, `/love` | Classic interactive group party games (100% offline) |
| **World Clocks** | `/time`, `/clock` | Live synced clocks for Dhaka, Makkah, London, New York & Tokyo (100% offline) |
| **Telegram Sticker Pack Finder** | `/sticker`, `/stickers` | Search Telegram sticker packs with 1-tap Add links & instant WebP previews (Siputzx Combot API) |
| **Viral Brat Meme & Sticker Maker** | `/brat` | Generate viral Brat meme PNGs & 1-tap Telegram stickers (Siputzx Maker API) |
| **Fake Tweet & Spotify Card Studio** | `/tweet`, `/spocard` | Render realistic Verified Tweet cards & HD Spotify Now-Playing cards (Siputzx Canvas API) |
| **Flag, Logo & Math Quiz Arcade** | `/flagquiz`, `/logoquiz`, `/mathquiz` | Interactive Flag Guess, Brand Logo & Speed Math quizzes with live chat scoring (Siputzx Games API) |

---

## 🤖 Multi-Bot Engine & Security

* **Unlimited Personal Sub-Bots:** Users create a free dashboard account and deploy their personal Telegram bot using only their **Telegram User ID** and **@BotFather Token** — zero license keys.
* **AES-256-GCM Encrypted Vault:** Bot tokens are encrypted immediately with `AES-256-GCM` and are never exposed in plaintext in APIs, logs, or ZIP backups.
* **Isolated Per-Bot Workspaces:** Each bot stores its own `users.json`, `groups.json`, `admins.json`, `vips.json`, `filestore.json`, `settings.json`, and `custom_commands.json` inside `data/bots/<botId>/`, with 1-click isolated ZIP backup downloads.
* **Zero-Config Command Auto-Loader:** Drop any `.js` file into `commands/` (or save via Web Code Studio / `/addcmd`) and it auto-validates & hot-reloads live across running bots in `< 1s` with line-numbered console error diagnostics.
* **Dual Mobile-Safe Auth:** Seamless `HttpOnly` cookie + `Bearer` token auth + in-app **Change Password** modal (with `.env` Superadmin sync).
* **Node 24 IPv4 & NAT Stability:** Built-in IPv4-first DNS + fresh-socket long-polling recovery prevents `AggregateError` and NAT `ETIMEDOUT` drops.
* **Mandatory Security & Update Feed (`security/gban.js`):** Global ban integrity guard (`CATHAXOR/gbantg`) and automatic console update alerts whenever new releases ship to GitHub.

---

## 📦 Built-in Bot Command Suites (110+ Commands)

* **Smart TG File Store Wizard:** `/file`, `/store`, `/get`, `/myfiles`, `/fileinfo`, `/delfile` — category picker + **Auto-Detect**, batch/album queue, Add/Edit Note buttons, permanent **12-char SHA-256 Hash**, Share Links (`?start=file_<HASH>`), plus Secret Vault (`/drop`, `/pickup`).
* **Auto-Detect Downloaders (90s–300s Long Timeouts):** Paste any YouTube Video, YouTube Shorts, Facebook, or TikTok link directly in chat — or use `/yt`, `/yta`, `/fbdl`, `/tikdl`, `/spo`, `/dl`.
* **Complete Group Auto-Moderation (30+ Commands):** `/welcome`, `/goodbye`, `/antilink`, `/autokick`, `/antiflood`, `/addword`, `/delword`, `/wordlist`, `/save`, `/note`, `/notes`, `/delnote`, `/filter`, `/filters`, `/delfilter`, `/kick`, `/ban`, `/unban`, `/mute`, `/unmute`, `/warn`, `/unwarn`, `/warns`, `/pin`, `/unpin`, `/del`, `/purge`, `/promote`, `/demote`, `/lock`, `/unlock`, `/rules`, `/groupinfo`, `/userinfo`, `/admins`.
* **AI Studio, Voice & Utilities:** `/gem`, `/ai` (Multi-Model AI: Groq / Cohere / Cloudflare AI), `/gpt`, `/flux`, `/deepimg`, `/sora`, `/ssweb` (Live Website Screenshot), `/pinterest`, `/imgsearch` (HD Image Gallery), `/ghstalk`, `/subdomains`, `/country`, `/upload` (ImgBB), `/tts`, `/text2voice`, `/qr`, `/short`, `/tr`, `/dict`, `/wiki`, `/weather`, `/calc`, `/pass`, `/base64`, `/hash`, `/poll`, `/remind`, `/site`, `/ip`, `/tempmail`, `/inbox`, `/read`, `/encode`, `/obfuscate`, `/chat`, `/stats`, `/ping`, `/myid`, `/broadcast`, `/userlist`.
* **Git-Free GitHub ZIP Updater:** Safely update code files directly from GitHub inside Pterodactyl Panel without needing `git` — preserves `.env` and `data/`.

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    Browser["Web Dashboard (PC & Mobile • Ctrl+K)"] --> CF["Cloudflare Tunnel / HTTP"]
    CF --> Express["Express Control Plane (0.0.0.0:PORT)"]
    Express --> Market["Marketplace, Requests & Web Code Studio"]
    Express --> Console["Pterodactyl Live ANSI Console (SSE)"]
    Express --> BotMgr["Multi-Bot Manager (Main + Unlimited Sub-Bots)"]
    BotMgr --> TG["Telegram Bot API (IPv4 Auto-Heal Polling)"]
    BotMgr --> Data["Isolated Data (data/bots/<id>/)"]
    Express --> Updater["Git-Free GitHub ZIP Updater"]
    Updater --> GH["GitHub: CATHAXOR/SuperBotTG"]
```

---

## 🚀 Quick Start (Self-Hosting)

### 1. Clone & Install
```bash
git clone https://github.com/CATHAXOR/SuperBotTG.git
cd SuperBotTG
npm install
```

### 2. Configure `.env`
```bash
cp .env.example .env
```

| Variable | Description |
| :--- | :--- |
| `BOT_TOKEN` | Main Telegram Bot Token from `@BotFather` |
| `OWNER_ID` | Your numeric Telegram User ID (from `@userinfobot` — also receives Custom Command Requests!) |
| `PORT` | Web Dashboard port (Pterodactyl `SERVER_PORT` is auto-detected) |
| `APP_SECRET` | Random 64-character secret string for `AES-256-GCM` encryption & auth sessions |
| `ADMIN_USERNAME` | Superadmin username for the Web Admin Panel |
| `ADMIN_PASSWORD` | Superadmin password (use a strong password — synced on restart) |
| `GITHUB_REPO` | Default `CATHAXOR/SuperBotTG` (update checker & ZIP updater) |
| `GBAN_URL` | Mandatory security & update feed URL (`CATHAXOR/gbantg`) — do not remove |
| `IMGBB_API_KEY` | Optional ImgBB API key for `/upload` |
| `GROQ_API_KEY` | Optional free Groq LPU API key (`~1,000 req/day`, no card) for `/gem` — [Get Key](https://console.groq.com/keys) |
| `COHERE_API_KEY` | Optional free Cohere Trial key (`1,000 calls/month`, no card) for `/gem` — [Get Key](https://dashboard.cohere.com/api-keys) |
| `CLOUDFLARE_API_TOKEN` | Optional free Cloudflare Workers AI token (`10,000 neurons/day`) for `/gem` — [Cloudflare Dashboard](https://dash.cloudflare.com) |
| `CLOUDFLARE_ACCOUNT_ID` | Your 32-char Cloudflare Account ID (paired with `CLOUDFLARE_API_TOKEN`) |

### 3. Launch
```bash
npm start
```
Open `http://localhost:3000` (or your domain) and sign in with your Superadmin credentials.

---

## ☁️ Pterodactyl Panel (Node.js 24) + Cloudflare Tunnel

No public IP required!

1. Upload all project files to your **Pterodactyl Node.js 24** container (excluding `node_modules/`).
2. Create `/home/container/.env` with your configuration.
3. Startup Command:
   ```bash
   chmod -R u+rwX /home/container 2>/dev/null || true; if [ -f /home/container/package.json ]; then /usr/local/bin/npm install --omit=dev; fi; /usr/local/bin/node /home/container/index.js
   ```
4. In **Cloudflare Zero Trust ➜ Networks ➜ Tunnels ➜ Public Hostname**:
   * **Service:** `HTTP` → `<your-server-local-ip>:<SERVER_PORT>`
   * **HTTP Settings:** Turn **HTTP2 Origin** `Off` for uninterrupted SSE live console streaming.

---

## 👤 Author & Connect

* 🌐 **Website:** [cathaxor.com](https://cathaxor.com)
* 📸 **Instagram:** [@abdullah_trzz](https://instagram.com/abdullah_trzz)
* 💻 **GitHub:** [@CATHAXOR](https://github.com/CATHAXOR)

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](./LICENSE) for details.
