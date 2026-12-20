<div align="center">

# ⚡ SuperBotTG

**Modular Telegram Multi-Bot Platform & Modern Web Dashboard**

[![Version](https://img.shields.io/badge/Version-v4.1.0%20Marketplace-2563eb?style=for-the-badge)](https://github.com/CATHAXOR/SuperBotTG/releases/tag/v4.1.0)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2024%20Ready-34d399?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-818cf8?style=for-the-badge)](./LICENSE)

[![Website](https://img.shields.io/badge/Website-cathaxor.com-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cathaxor.com)
[![Instagram](https://img.shields.io/badge/Instagram-@abdullah__trzz-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/abdullah_trzz)
[![GitHub](https://img.shields.io/badge/GitHub-CATHAXOR-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CATHAXOR)

<br/>

🌐 **Read this README in:** **English** &nbsp;|&nbsp; **[বাংলা (Bengali)](./README.bn.md)**

</div>

---

**SuperBotTG** is a complete, production-ready Telegram Multi-Bot platform with a crisp **White & Royal Blue Web Dashboard**, built-in **Plugin & Bot Marketplace**, **Web Code Studio**, and **Pterodactyl-Style Live Console**. Self-host it freely on your VPS, Proxmox, or Pterodactyl Panel (Node.js 24) with zero license keys, or host unlimited customizable personal Sub-Bots for your community behind a Cloudflare Tunnel.

---

## ✨ Key Features

### 🏪 Plugin & Bot Marketplace + Web Code Studio (NEW in v4.1)
* **1-Click Official Plugin Store:** Install 8 live-verified plugins directly into any bot with instant hot-reload — **BD Prayer Times & Hijri**, **Live Crypto (USD/BDT)**, **Currency FX Converter**, **Tech News (HN)**, **Interactive Giveaways**, **Stylish Unicode Fonts**, **Fun Pack (Truth/Dare/8Ball/Love)**, and **World Clocks**.
* **Community Command Packs:** Any user can publish reusable `/commands` with inline buttons to the Marketplace, and other bot owners can 1-click install them.
* **Community Bot Directory:** Users can showcase & list their hosted Telegram bots in the Marketplace directory with live online status, command counts, Featured badges, and direct `Open Bot ↗` links.
* **Web Code Studio (Superadmin IDE):** Browse, create, edit, syntax-check (`vm.Script`), delete, and live hot-reload `commands/*.js` modules right from the browser with zero downtime.

### 🤖 Multi-Bot Engine & Mobile-First Web Dashboard
* **Unlimited Personal Sub-Bots:** Users register on the Web Dashboard and launch their own Telegram bot using just their **Telegram User ID** and **Bot Token** — zero license key required.
* **Crisp White & Royal Blue UI:** Self-hosted **SVG icons** (zero emojis, zero CDN lag), smooth 60fps animations, custom sidebar Bot Switcher, and a dedicated **mobile bottom navigation bar** & slide-over drawer.
* **Pterodactyl-Style Full Live Console:** Real-time TrueColor ANSI stdout/stderr log streaming, live Web HTTP traffic logs, CPU/RAM/Uptime telemetry cards, and an interactive `container@superbottg:~$` command bar.
* **Full Per-Bot Customization:** Custom Bot Name, Brand Footer, Group Welcome Message, Anti-Link protection, and Auto-Downloader toggles.
* **Live Command Toggle Manager:** Auto-detects all 94+ live commands and lets bot owners enable/disable any command instantly (disabled commands also hide from `/help`).
* **Custom Command Builder:** Create custom `/commands` directly from the web UI with dynamic variables (`{name}`, `{username}`, `{uid}`, `{botName}`, `{date}`), photo URLs, and inline buttons.
* **AES-256-GCM Encrypted Token Storage:** Sub-bot tokens are encrypted immediately with `AES-256-GCM` and are never exposed in plaintext in APIs, logs, or backups.
* **Isolated Per-Bot Data & Backup ZIP:** Every bot stores its own data in `data/bots/<botId>/` and supports 1-click isolated ZIP backups.

### 🛡️ Host Superadmin Admin Panel
* **Live Telemetry:** Real-time counts of **Online Bots**, Total Bots, Registered Accounts, RAM usage, and Node.js runtime info.
* **Full Host Oversight:** Force Start, Stop, Restart, or Delete any hosted bot, and Ban/Unban web accounts.
* **Global Maintenance / Load-Shedding Notice:** Toggle a live notice banner on the login page & dashboard header with one click.
* **Git-Free GitHub ZIP Updater:** Built for **Pterodactyl Panel (Node.js 24)** and VPS setups — safely updates code files from GitHub ZIP while preserving `.env` and `data/`.

### 📦 Built-in Bot Command Suites (66+ Commands)
* **Auto-Detect Downloaders:** Paste any **YouTube Video, YouTube Shorts**, Facebook, Instagram, or TikTok link directly in chat for automatic download (`/yt`, `/yta`, `/fbdl`, `/tikdl`, `/spo`, `/dl`).
* **Complete Group Moderation Suite (20+ Commands):** `/welcome`, `/antilink`, `/kick`, `/ban`, `/unban`, `/mute`, `/unmute`, `/warn` (3-strike auto-mute), `/unwarn`, `/warns`, `/pin`, `/unpin`, `/del`, `/purge`, `/promote`, `/demote`, `/lock`, `/unlock`, `/rules`, `/groupinfo`.
* **Telegram File Store:** `/store`, `/get`, `/fileinfo`, `/myfiles`, `/delfile` — permanent **12-char SHA-256 Hash** + direct Telegram share link (`?start=file_<HASH>`).
* **AI & Daily Utilities:** `/gpt`, `/gem`, `/prp`, `/flux`, `/deepimg`, `/sora`, `/img`, `/upload` (ImgBB), `/tts`, `/text2voice`, `/qr`, `/short`, `/tr`, `/dict`, `/weather`, `/ip`, `/encode`, `/obfuscate`, `/tempmail`, `/chat`, `/ping`, `/stats`, `/broadcast`, `/userlist`, `/myid`.
* **Auto-Discovery Help Menu (`/help`, `/start`):** Automatically reads all active & custom commands with interactive category buttons, descriptions, and usage examples.
* **Mandatory Security & Update Feed (`security/gban.js`):** Built-in global ban integrity protection and automatic console notifications whenever new updates or changed files are pushed to GitHub.

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    Browser["Web Browser (Desktop & Mobile)"] --> CF["Cloudflare Tunnel / Direct HTTP"]
    CF --> Express["Express Dashboard & Admin Panel (0.0.0.0:PORT)"]
    Express --> BotMgr["Multi-Bot Manager (Main + Unlimited Sub-Bots)"]
    BotMgr --> TG["Telegram Bot API (Long Polling)"]
    BotMgr --> Data["Isolated Data (data/bots/<id>/)"]
    Express --> Updater["Git-Free GitHub ZIP Updater"]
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

### 2. Configure `.env`
Copy `.env.example` to `.env` and fill in your credentials:
```bash
cp .env.example .env
```

| Variable | Description |
| :--- | :--- |
| `BOT_TOKEN` | Main Telegram Bot Token from `@BotFather` |
| `OWNER_ID` | Your numeric Telegram User ID (from `@userinfobot`) |
| `PORT` | Web Dashboard port (Pterodactyl `SERVER_PORT` is auto-detected) |
| `APP_SECRET` | Random 64-character secret string for AES-256-GCM encryption & sessions |
| `ADMIN_USERNAME` | Initial Superadmin username for the Web Admin Panel |
| `ADMIN_PASSWORD` | Initial Superadmin password (use a strong password!) |
| `GITHUB_REPO` | Default `CATHAXOR/SuperBotTG` (update checker & ZIP updater) |
| `GBAN_URL` | Mandatory security & update feed URL (do not remove) |
| `IMGBB_API_KEY` | Optional ImgBB API key for `/upload` |

### 3. Start the Bot & Web Dashboard
```bash
npm start
```
Open `http://localhost:3000` (or your configured port / domain) and sign in with your Superadmin account.

---

## ☁️ Pterodactyl Panel (Node.js 24) + Cloudflare Tunnel Setup

No public IP required!

1. Upload the files to your **Pterodactyl Node.js 24** container (excluding `node_modules/`).
2. Create `.env` in `/home/container/.env`.
3. Set Startup Command:
   ```bash
   chmod -R u+rwX /home/container 2>/dev/null || true; if [ -f /home/container/package.json ]; then /usr/local/bin/npm install --omit=dev; fi; /usr/local/bin/node /home/container/index.js
   ```
4. In **Cloudflare Zero Trust ➜ Networks ➜ Tunnels ➜ Public Hostname**, add:
   * **Subdomain / Domain:** `bot.yourdomain.com`
   * **Service Type:** `HTTP`
   * **URL:** `<your-server-local-ip>:<SERVER_PORT>`
   * Turn **HTTP2 Origin** `Off` under HTTP Settings for smooth SSE live console streaming.

---

## 👤 Author & Links

* 🌐 **Website:** [cathaxor.com](https://cathaxor.com)
* 📸 **Instagram:** [@abdullah_trzz](https://instagram.com/abdullah_trzz)
* 💻 **GitHub:** [@CATHAXOR](https://github.com/CATHAXOR)

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](./LICENSE) for details.
