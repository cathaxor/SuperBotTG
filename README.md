<div align="center">

# ⚡ SuperBotTG

**Modular Telegram Multi-Bot Platform & Modern Web Dashboard**

![Version](https://img.shields.io/badge/version-3.0.0--beta.1-22d3ee?style=for-the-badge)
![Status](https://img.shields.io/badge/release-PUBLIC%20BETA-f59e0b?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2024%20Ready-34d399?style=for-the-badge&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-818cf8?style=for-the-badge)

*Self-host for free with zero license keys, or host unlimited customizable personal Sub-Bots from a sleek Obsidian Dark Glass Web Dashboard.*

</div>

---

> **🧪 Beta Release Notice (`v3.0.0-beta.1`):**
> This is the **Public Beta** release of **SuperBotTG**. Core features are live and tested, and frequent updates, UI refinements, and new modules will continue rolling out in upcoming releases!

---

## ✨ Key Features

### 🤖 Multi-Bot Engine & Web Dashboard
* **Unlimited Personal Sub-Bots:** Users can register on the Web Dashboard and launch their own Telegram bot with just their **Telegram User ID** and **Bot Token** — no license key required.
* **Full Per-Bot Customization:** Custom Bot Name, Brand Footer, Group Welcome Message, Anti-Link toggle, and Auto-Downloader toggle.
* **Live Command Manager:** Auto-detects all active commands and lets bot owners toggle any command **On / Off** instantly (disabled commands automatically hide from `/help`).
* **Custom Command Builder:** Create custom `/commands` directly from the web UI with dynamic variables (`{name}`, `{username}`, `{uid}`, `{botName}`, `{date}`), photo URLs, and inline link buttons.
* **Real-Time Live Console:** Color-coded Server-Sent Events (SSE) console log stream with Cloudflare-safe 15-second keepalive heartbeats.
* **Isolated Per-Bot Data & Backups:** Every bot stores its own data under `data/bots/<botId>/` and supports 1-click isolated ZIP backups without exposing host secrets.
* **AES-256-GCM Token Encryption:** Sub-bot tokens are encrypted immediately with `AES-256-GCM` and are never exposed in plaintext via APIs, logs, or backups.

### 🛡️ Host Superadmin Admin Panel
* **Live Bot Telemetry:** Real-time counts of **Online Bots**, Total Bots, Registered Accounts, RAM usage, and Node.js runtime info.
* **Global Bot & Account Control:** Start, Stop, Restart, or Delete any hosted bot, and manage web accounts.
* **Maintenance / Load-Shedding Banner:** Toggle a live notice banner on the login screen and dashboard header with one click.
* **Git-Free GitHub ZIP Updater:** Built for **Pterodactyl Panel (Node.js 24)** and VPS setups — downloads updates directly from GitHub ZIP while preserving `.env` and `data/`.

### 📦 Built-in Bot Modules
* **Auto-Discovery Help Menu (`/help`, `/start`):** Automatically reads all live registered & custom commands with interactive category buttons, descriptions, and beginner examples.
* **Telegram File Store (`/store`, `/get`, `/fileinfo`, `/myfiles`, `/delfile`):** Save any Telegram media and generate a permanent **12-char SHA-256 Hash** + direct share link (`?start=file_<HASH>`).
* **YouTube & Shorts Downloader (`/yt`, `/yta`):** Powered by `@distube/ytdl-core` with 49MB Telegram upload guard and temp file cleanup.
* **Social Media Downloaders:** Auto-downloader for Facebook, Instagram & TikTok links (`catdl.js`), plus `/fbdl`, `/tikdl`, `/spo`, `/dl`.
* **AI & Utilities:** `/gpt`, `/gem`, `/prp`, `/flux`, `/deepimg`, `/sora`, `/img`, `/upload` (ImgBB), `/tts`, `/text2voice`, `/qr`, `/short`, `/tr`, `/dict`, `/weather`, `/ip`, `/encode`, `/obfuscate`, `/tempmail`, `/chat` (Anonymous Chat), `/stats`, `/broadcast`, `/userlist`, `/myid`.
* **Mandatory Global Security & Update Alerts (`security/gban.js`):** Built-in global ban integrity protection + automatic console alerts whenever new updates or changed files are pushed to GitHub.

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    Browser["Web Browser (Domain / Localhost)"] --> CF["Cloudflare Tunnel / Direct HTTP"]
    CF --> Express["Express Dashboard & Admin Panel (0.0.0.0:PORT)"]
    Express --> BotMgr["Multi-Bot Manager (Main + Unlimited Sub-Bots)"]
    BotMgr --> TG["Telegram Bot API (Long Polling)"]
    BotMgr --> Data["Isolated Data (data/bots/<id>/)"]
    Express --> Updater["GitHub ZIP Updater"]
    Updater --> GH["GitHub: CATHAXOR/SuperBotTG"]
```

---

## 🚀 Quick Start (Self-Hosting)

### 1. Clone or Download
```bash
git clone https://github.com/CATHAXOR/SuperBotTG.git
cd SuperBotTG
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```

| Variable | Description |
| :--- | :--- |
| `BOT_TOKEN` | Main Telegram Bot Token from `@BotFather` |
| `OWNER_ID` | Your numeric Telegram User ID (from `@userinfobot`) |
| `PORT` | Web Dashboard port (Pterodactyl's `SERVER_PORT` is auto-detected) |
| `APP_SECRET` | Random 64-character secret string for AES-256-GCM encryption & sessions |
| `ADMIN_USERNAME` | Initial Superadmin username for the Web Admin Panel |
| `ADMIN_PASSWORD` | Initial Superadmin password (change before going public!) |
| `GITHUB_REPO` | Default `CATHAXOR/SuperBotTG` (used by update checker & ZIP updater) |
| `GBAN_URL` | Mandatory security & update feed URL (do not remove) |
| `IMGBB_API_KEY` | Optional ImgBB API key for `/upload` |

### 3. Run the Bot & Dashboard
```bash
npm start
```
Then open `http://localhost:3000` (or your configured port / domain) in your browser and sign in with your Superadmin credentials.

---

## ☁️ Deploying on Pterodactyl Panel (Node.js 24) + Cloudflare Tunnel

No public IP is required!

1. Upload the repository files to your **Pterodactyl Node.js 24** server (excluding `node_modules/`).
2. Create your `.env` file in the server root (`/home/container/.env`).
3. Set Startup Command to `npm start` (Pterodactyl automatically injects `SERVER_PORT`, which SuperBotTG binds on `0.0.0.0`).
4. In **Cloudflare Zero Trust ➜ Networks ➜ Tunnels ➜ Public Hostname**, add:
   * **Domain:** `bot.yourdomain.com`
   * **Service:** `HTTP` ➜ `http://<your-node-local-ip>:<SERVER_PORT>`
5. Visit `https://bot.yourdomain.com` — HTTPS, secure cookies, and SSE live logs work out of the box!

---

## 🗺️ Beta Roadmap
- [x] Multi-Bot Engine & Unlimited Sub-Bots
- [x] Obsidian Dark Glass Web Dashboard & Superadmin Admin Panel
- [x] AES-256-GCM Token Encryption & Isolated Per-Bot Storage
- [x] Telegram File Store (SHA-256 Hash + Deep-Link Sharing)
- [x] YouTube / Shorts Downloader (`@distube/ytdl-core`)
- [x] Pterodactyl-Safe 1-Click GitHub ZIP Updater
- [ ] Scheduled Auto-Broadcasts & Analytics Charts
- [ ] Webhook Mode Option alongside Long Polling
- [ ] Custom Plugin Marketplace for Sub-Bots

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](./LICENSE) for details.

Created with ⚡ by **CatHaxor (Abdulla Tech 49)** — [github.com/CATHAXOR](https://github.com/CATHAXOR)
