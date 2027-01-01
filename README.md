<div align="center">

<img src="./dashboard/public/social-preview.jpg" alt="SuperBotTG — All-in-One Open-Source Telegram Multi-Bot Cloud Platform" width="100%" />

<br/><br/>

# ⚡ SuperBotTG

**Next-Gen Modular Telegram Multi-Bot Platform, Offline AI Voice Engine, Plugin Marketplace & Web Control Plane**

[![Version](https://img.shields.io/badge/Version-v4.6.0%20Pro-2563eb?style=for-the-badge)](https://github.com/CATHAXOR/SuperBotTG/releases/tag/v4.6.0)
[![Modules](https://img.shields.io/badge/Modules-57%20Active-0284c7?style=for-the-badge)](#built-in-bot-command-suites-122-commands)
[![Commands](https://img.shields.io/badge/Commands-122%2B%20Live-0ea5e9?style=for-the-badge)](#built-in-bot-command-suites-122-commands)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2022%20%7C%2024%20ARM64%2Fx64-10b981?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-4f46e5?style=for-the-badge)](./LICENSE)

[![Website](https://img.shields.io/badge/Website-cathaxor.com-0284c7?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cathaxor.com)
[![Instagram](https://img.shields.io/badge/Instagram-@abdullah__trzz-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/abdullah_trzz)
[![GitHub](https://img.shields.io/badge/GitHub-CATHAXOR-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CATHAXOR)

<br/>

🌐 **Read this README in:** **English** &nbsp;|&nbsp; **[বাংলা (Full Professional Guide)](./README.bn.md)**

</div>

---

**SuperBotTG** is a complete, production-grade **Telegram Multi-Bot Cloud Platform** powered by a sleek **White & Royal Blue Web Dashboard** with bilingual (`EN | বাংলা`) Auth Homepage. Self-host freely on any VPS, Proxmox VM, **ARM64 SBC (Orange Pi / Raspberry Pi)**, **NETHIVO**, or **Pterodactyl Panel (Node.js 22/24)** with zero license keys — run your Main Bot and host **unlimited customizable personal Sub-Bots** behind a Cloudflare Tunnel.

---

## ✨ Highlights & Latest Upgrades (`v4.6.0 Pro`)

| Module | Highlights |
| :--- | :--- |
| **🎙️ 100% Offline Voice-to-Text (`/tinyasr`, `/stt`)** | Powered strictly by **Telegram TinyASR WASM (`dkaraush/tinyasr`) + TinyLID + Silero VAD + TinyPar** — **zero external APIs & zero API keys!** Auto-detects **75+ languages** (37 official INT4 Zipformer models: Bengali `bn.tzf`, English, Hindi, Urdu, Arabic, Japanese, Korean, Spanish & more), decodes **OGG/MP3/WAV** via pure-WASM and **M4A/MP4/AAC/FLAC/Video Notes** via auto-cached static FFmpeg, in an isolated child worker (`0 MB` idle RAM). |
| **📸 Photo OCR & AI Study Solver (`/ocr`, `/solve`)** | Extract Bengali, English, Arabic & math text from any photo/note and solve equations, MCQs & code step-by-step via Cloudflare Workers AI Vision + zero-key OCR.space fallback — with 1-tap `Solve / বাংলায় বোঝাও / English / Translate / Copy`. |
| **📝 Smart AI Summarizer (`/tldr`, `/summary`)** | Summarizes **YouTube videos** (extracts full spoken transcripts via `@distube/ytdl-core` v5), web articles, long messages & `.txt`/`.md` files — with 1-tap `বাংলা সামারি / English / Key Points / 3-Line TL;DR`. |
| **🌐 Smart Translator (`/tr`, `/translate`)** | 20+ languages with automatic **🇧🇩 Bangla ⇄ 🇺🇸 English** detection, instant Chrome Dict (`~250ms`) + AI Context fallback, 1-tap language switcher, **🔊 Voice Audio** & Copy. |
| **✨ Multi-Model AI Studio (`/gem`, `/ai`)** | Switch between **⚡ Groq Fast** (`GPT-OSS 120B` / `Qwen 3.8`), **🧠 Cohere Pro** (`Command A+`), and **☁️ Edge Coder** (**Cloudflare Workers AI** `Qwen 2.5 Coder 32B` / `Llama 3.3 70B`) with 1-tap inline buttons, Regenerate & smart failover. |
| **🎬 ID-Verified Facebook & Media Engine** | Dedicated `core/fbEngine.js` with strict `video_id` verification across `/share/r/`, `/share/v/`, `fb.watch`, Reels & Watch links (never downloads random feed videos!), automatic HD → SD fallback, plus Direct TikTok Stalker & Fast YouTube Search. |
| **⚡ 3× Faster Low-Latency Engine & Zero-Conflict Poller** | Persistent LIFO `keepAlive` HTTPS Agent + 20s keep-warm (cuts Telegram API latency ~3×), write-through RAM JSON cache (`0.03ms/read`, zero SD-card lag), and a custom **Single-Loop Generation-Guarded Poller** that permanently eliminates `409 Conflict` polling loops. |
| **🎵 Smart Song Downloader & Lyrics (`/song`, `/lyrics`)** | Send `/song <name>` (no URL needed!) for Top 5 interactive track buttons & 1-tap HD audio download — paired with live `/lyrics` (English, Hindi & Bangla via LRCLIB) and 1-tap Lyrics ⇄ Audio switcher. |
| **📑 Multi-Photo to PDF Studio (`/topdf`)** | Zero-dependency native PDF 1.4 engine (`core/pdfBuilder.js`, JPEG & PNG) with interactive wizard: upload 1–30 photos/albums, custom filename, **📱 Auto-Fit** or **🖨️ A4 Print**, Undo/Clear, and instant build. |
| **⏰ Scheduled Auto-Post Engine (`/schedules`)** | Automate **Daily (`HH:MM` in Asia/Dhaka or any timezone)**, **Recurring Interval (5m–30d)**, or **One-Time** posts to any Group or Channel with Photos, HTML variables (`{date}`, `{time}`, `{day}`, `{botName}`), Inline Buttons, **Auto-Pin** & instant **Send Now** test. |
| **🗄️ Smart File Store Button Wizard (`/file`, `/store`)** | Interactive category & **⚡ Auto-Detect** wizard (`Document`, `Video`, `Photo`, `Audio/Voice`, `GIF/Sticker`), batch/album queue, **`📝 Add / Edit Note`**, **`✅ Done & Save`**, **`🔍 Find by Hash`**, and filtered `/myfiles` cards. |
| **🎨 Pro White-Blue Dashboard & Superadmin Telemetry** | Bilingual (`EN | বাংলা`) Auth Homepage, custom branding logo, **`Ctrl+K` Command Palette**, Theme Accent Switcher, **Web Code Studio IDE**, **Pterodactyl-Style Live ANSI Console**, **Custom Command Request Inbox**, and live **Superadmin IP/Device/RAM/CPU/Bot Telemetry**. |

---

## 🧩 Official 1-Click Marketplace Plugins (17 Live-Verified)

Every external API used by Official Plugins is live-verified (or runs 100% natively offline):

| Plugin | Commands | Description |
| :--- | :--- | :--- |
| **Prayer Times & Next Namaz** | `/prayer`, `/namaz`, `/nextprayer` | Daily Imsak/Sehri, Fajr–Isha prayer times, Hijri date & exact Next Prayer lookup (AlAdhan API) |
| **Monthly Prayer & Ramadan Calendar** | `/prayermonth`, `/ramadan` | Paginated monthly Sehri, Fajr, Dhuhr, Asr, Iftar & Isha timetable for any city (AlAdhan API) |
| **Qibla Direction & Live Compass** | `/qibla` | Exact Qibla angle, Kaaba distance & live PNG Compass for any city/coordinates (AlAdhan API) |
| **99 Names of Allah (Asma Al-Husna)** | `/asma`, `/99names` | Interactive 99 Names viewer with Arabic, Transliteration, Meanings, Random & Search |
| **Hijri Calendar, Converter & Holidays** | `/hijri`, `/gtoh`, `/htog`, `/holidays`, `/islamicmonths` | Live Hijri date, Gregorian ⇄ Hijri converter, Next Holiday, Special Days & 12 Islamic Months |
| **Al-Quran Studio (Arabic, Bangla & Audio)** | `/quran`, `/ayah`, `/surah` | Read any Ayah/Surah in Arabic, বাংলা & English + 1-tap Mishary Alafasy Tilawat Audio & Search |
| **Live Crypto Tracker** | `/crypto`, `/btc` | Real-time BTC, ETH, TON, SOL, BNB & USDT prices in **USD & BDT** (CoinGecko) |
| **Currency FX Converter** | `/rate`, `/fx` | Live global currency conversion (USD, BDT, EUR, GBP, SAR, INR — ExchangeRate API) |
| **Tech & Dev News** | `/technews`, `/hn` | Top trending developer & startup stories from HackerNews |
| **Interactive Giveaway** | `/giveaway` | 1-click Join button & automatic fair random winner draw in groups |
| **Stylish Unicode Fonts** | `/font`, `/stylish` | Convert any text into 6 stylish Unicode fonts (100% offline) |
| **Group Fun Pack** | `/truth`, `/dare`, `/8ball`, `/love` | Classic interactive group party games (100% offline) |
| **World Clocks** | `/time`, `/clock` | Live synced clocks for Dhaka, Makkah, London, New York & Tokyo (100% offline) |
| **Telegram Sticker Pack Finder** | `/sticker`, `/stickers` | Search Telegram sticker packs with 1-tap Add links & instant WebP previews |
| **Viral Brat Meme & Sticker Maker** | `/brat` | Generate viral Brat meme PNGs & 1-tap Telegram stickers |
| **Fake Tweet & Spotify Card Studio** | `/tweet`, `/spocard` | Render realistic Verified Tweet cards & HD Spotify Now-Playing cards |
| **Flag, Logo & Math Quiz Arcade** | `/flagquiz`, `/logoquiz`, `/mathquiz` | Interactive Flag Guess, Brand Logo & Speed Math quizzes with live chat scoring |

---

## 🤖 Multi-Bot Engine, Performance & Security

* **Unlimited Personal Sub-Bots:** Users create a free dashboard account and deploy their personal Telegram bot using only their **Telegram User ID** and **@BotFather Token** — zero license keys.
* **AES-256-GCM Encrypted Vault:** Bot tokens are encrypted immediately with `AES-256-GCM` and are never exposed in plaintext in APIs, logs, or ZIP backups.
* **Isolated Per-Bot Workspaces:** Each bot stores its own `users.json`, `groups.json`, `admins.json`, `vips.json`, `filestore.json`, `settings.json`, `schedules.json`, and `custom_commands.json` inside `data/bots/<botId>/`, with 1-click isolated ZIP backup downloads.
* **Zero-Config Command Auto-Loader:** Drop any `.js` file into `commands/` (or save via Web Code Studio / `/addcmd`) and it auto-validates & hot-reloads live across running bots in `< 1s` with line-numbered console error diagnostics.
* **Low-RAM ARM64 Optimized:** Runs smoothly on 512MB–1GB ARM64 boards (Orange Pi / Raspberry Pi) with write-through JSON RAM caching (`~55 MB` idle RSS) and isolated WASM child processes (`0 MB` idle overhead).
* **Custom Single-Loop Poller + Persistent HTTPS Keep-Alive:** Generation-guarded polling loop eliminates `409 Conflict` storms, while persistent IPv4 LIFO TLS sockets cut Telegram API latency ~3×.
* **Mandatory Security & Update Feed (`security/gban.js`):** Global ban integrity guard (`CATHAXOR/gbantg`) and automatic console update alerts whenever new releases ship to GitHub.

---

## 📦 Built-in Bot Command Suites (122+ Commands)

* **Offline Voice & Audio:** `/tinyasr`, `/stt`, `/voice2text`, `/transcribe` (100% offline Telegram TinyASR + TinyLID + Silero VAD, 75+ languages, all audio/video formats), `/tts`, `/text2voice`.
* **AI Studio, Vision & Smart Study:** `/gem`, `/ai` (Groq / Cohere / Cloudflare AI), `/ocr`, `/solve` (Photo-to-Text OCR & Step-by-Step Study Solver), `/tldr`, `/summary` (YouTube Transcript, Article & Text Summarizer), `/tr`, `/translate` (20+ Languages + Voice), `/gpt`, `/flux`, `/deepimg`, `/sora`.
* **Smart TG File Store & Secret Vault:** `/file`, `/store`, `/get`, `/myfiles`, `/fileinfo`, `/delfile` (Button Wizard, batch/album queue, SHA-256 Hash & Share Links), plus `/drop` & `/pickup`.
* **Auto-Detect Downloaders (Long Timeout 90s–300s):** Paste any YouTube Video, YouTube Shorts, Facebook, or TikTok link directly in chat — or use `/yt`, `/yta`, `/fbdl` (ID-verified HD/SD), `/tikdl`, `/spo`, `/song`, `/lyrics`, `/dl`.
* **Complete Group Auto-Moderation (30+ Commands):** `/welcome`, `/goodbye`, `/antilink`, `/autokick`, `/antiflood`, `/addword`, `/delword`, `/wordlist`, `/save`, `/note`, `/notes`, `/delnote`, `/filter`, `/filters`, `/delfilter`, `/kick`, `/kickme`, `/ban`, `/unban`, `/mute`, `/unmute`, `/warn`, `/unwarn`, `/warns`, `/pin`, `/unpin`, `/del`, `/purge`, `/promote`, `/demote`, `/lock`, `/unlock`, `/rules`, `/groupinfo`, `/userinfo`, `/admins`.
* **Utilities, PDF, Recon & Social:** `/topdf`, `/schedules`, `/chatid`, `/ssweb`, `/pinterest`, `/imgsearch`, `/ghstalk`, `/igstalk`, `/ttstalk`, `/subdomains`, `/country`, `/upload` (ImgBB), `/qr`, `/short`, `/dict`, `/wiki`, `/weather`, `/calc`, `/pass`, `/base64`, `/hash`, `/poll`, `/remind`, `/site`, `/ip`, `/tempmail`, `/inbox`, `/read`, `/encode`, `/obfuscate`, `/chat`, `/stats`, `/ping`, `/myid`, `/broadcast`, `/userlist`.
* **Git-Free GitHub ZIP Updater:** Safely update code files directly from GitHub inside Pterodactyl/NETHIVO without needing `git` — preserves `.env` and `data/`.

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    Browser["Web Dashboard (PC & Mobile • Ctrl+K • EN/বাংলা)"] --> CF["Cloudflare Tunnel / HTTP"]
    CF --> Express["Express Control Plane (0.0.0.0:PORT)"]
    Express --> Market["Marketplace, Requests & Web Code Studio"]
    Express --> Console["Live ANSI Console (SSE) & Superadmin Telemetry"]
    Express --> BotMgr["Multi-Bot Manager (Main + Unlimited Sub-Bots)"]
    BotMgr --> TG["Telegram Bot API (Keep-Alive IPv4 + Guarded Poller)"]
    BotMgr --> ASR["Isolated TinyASR WASM Worker (0 MB Idle RAM)"]
    BotMgr --> Data["RAM-Cached Isolated Data (data/bots/<id>/)"]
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
| `PORT` | Web Dashboard port (`SERVER_PORT` is auto-detected on Pterodactyl / NETHIVO) |
| `APP_SECRET` | Random 64-character secret string for `AES-256-GCM` encryption & auth sessions |
| `ADMIN_USERNAME` | Superadmin username for the Web Admin Panel |
| `ADMIN_PASSWORD` | Superadmin password (use a strong password — synced on restart) |
| `GITHUB_REPO` | Default `CATHAXOR/SuperBotTG` (update checker & ZIP updater) |
| `GBAN_URL` | Mandatory security & update feed URL (`CATHAXOR/gbantg`) — do not remove |
| `IMGBB_API_KEY` | Optional ImgBB API key for `/upload` |
| `GROQ_API_KEY` | Optional free Groq LPU API key (`~1,000 req/day`, no card) for `/gem`, `/tldr`, `/tr` — [Get Key](https://console.groq.com/keys) |
| `COHERE_API_KEY` | Optional free Cohere Trial key (`1,000 calls/month`, no card) for `/gem` — [Get Key](https://dashboard.cohere.com/api-keys) |
| `CLOUDFLARE_API_TOKEN` | Optional free Cloudflare Workers AI token (`10,000 neurons/day`) for `/gem`, `/ocr`, `/solve` — [Dashboard](https://dash.cloudflare.com) |
| `CLOUDFLARE_ACCOUNT_ID` | Your 32-char Cloudflare Account ID (paired with `CLOUDFLARE_API_TOKEN`) |
| `TELEGRAM_API_BASE` | Optional custom Telegram Bot API reverse proxy URL (e.g. Cloudflare Worker / Local Bot API) |

> 💡 **Zero-Key Ready:** `/tinyasr` (offline WASM), `/tr` (Chrome Dict), `/ocr` (OCR.space fallback), `/topdf`, `/song`, `/lyrics`, all downloaders, File Store & Group Auto-Mod work out-of-the-box with **zero extra API keys**!

### 3. Launch
```bash
npm start
```
Open `http://localhost:3000` (or your domain) and sign in with your Superadmin credentials.

---

## ☁️ Pterodactyl / NETHIVO Panel (Node.js 22/24) + Cloudflare Tunnel

No public IP required!

1. Upload all project files to your **Node.js 22 / 24** panel container (excluding `node_modules/`).
2. Create `.env` with your configuration.
3. Startup Command (Pterodactyl):
   ```bash
   chmod -R u+rwX /home/container 2>/dev/null || true; if [ -f /home/container/package.json ]; then /usr/local/bin/npm install --omit=dev; fi; /usr/local/bin/node /home/container/index.js
   ```
4. In **Cloudflare Zero Trust ➜ Networks ➜ Tunnels ➜ Public Hostname**:
   * **Service:** `HTTP` → `<your-server-local-ip>:<PORT>`
   * **HTTP Settings:** Turn **HTTP2 Origin** `Off` for uninterrupted SSE live console streaming.

---

## ❓ Frequently Asked Questions (Telegram Bot Hosting & Setup)

<details>
<summary><b>What is the best open-source all-in-one Telegram Bot in Node.js?</b></summary>
<br/>
<b>SuperBotTG</b> is an open-source, MIT-licensed Node.js Telegram Bot &amp; Multi-Bot Platform with 122+ built-in commands, a responsive Web Dashboard, 17 1-click Marketplace plugins, AI Studio, Photo OCR Solver, 100% offline Voice-to-Text (TinyASR), Video Downloaders (YouTube/Facebook/TikTok), Group Auto-Moderation, and Telegram File Store.
</details>

<details>
<summary><b>Can I host unlimited Telegram Sub-Bots on one server without a public IP?</b></summary>
<br/>
Yes! Run SuperBotTG on any VPS, Proxmox VM, Orange Pi / Raspberry Pi (ARM64), NETHIVO, or Pterodactyl Node.js 22/24 server and expose the Web Dashboard securely using a free <b>Cloudflare Tunnel</b>. Every user can launch their own personal Sub-Bot using just their Telegram UID and <code>@BotFather</code> token (encrypted via <code>AES-256-GCM</code>).
</details>

<details>
<summary><b>Does SuperBotTG require paid API keys to run?</b></summary>
<br/>
No! Core modules — including <b>100% Offline TinyASR Voice-to-Text (75+ languages)</b>, Smart Translator, Photo OCR fallback, Multi-Photo PDF Builder, Song &amp; Video Downloaders, File Store, Scheduled Auto-Post, and Group Auto-Moderation — work out of the box with zero paid keys. Optional free-tier keys (Groq, Cohere, Cloudflare Workers AI) unlock extra multi-model AI capabilities.
</details>

---

## 👤 Author & Connect

* 🌐 **Website:** [cathaxor.com](https://cathaxor.com)
* 📸 **Instagram:** [@abdullah_trzz](https://instagram.com/abdullah_trzz)
* 💻 **GitHub:** [@CATHAXOR](https://github.com/CATHAXOR)

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](./LICENSE) for details.

---

## 🏷️ Tags & Hashtags

`#TelegramBot` `#TelegramMultiBot` `#NodejsTelegramBot` `#TelegramBotDashboard` `#OpenSourceTelegramBot` `#TelegramGroupBot` `#TelegramDownloaderBot` `#YouTubeDownloaderBot` `#FacebookDownloaderBot` `#TikTokDownloaderBot` `#TelegramFileStore` `#TelegramAIBot` `#OfflineVoiceToText` `#TinyASR` `#TelegramOCRBot` `#SelfHostedTelegramBot` `#PterodactylBot` `#CloudflareTunnel` `#BanglaTelegramBot` `#SuperBotTG` `#CatHaxor`
