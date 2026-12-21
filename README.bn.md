<div align="center">

# ⚡ SuperBotTG — Full Bot Summary & Command Guide

**Modular Telegram Multi-Bot Platform, Web Dashboard & Zero-Config Auto-Command Engine**

[![Version](https://img.shields.io/badge/Version-v4.6.0%20Pro-2563eb?style=for-the-badge)](https://github.com/CATHAXOR/SuperBotTG/releases/tag/v4.6.0)
[![Commands](https://img.shields.io/badge/Commands-120%2B%20Live-0ea5e9?style=for-the-badge)](#)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2024%20Ready-34d399?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-818cf8?style=for-the-badge)](./LICENSE)

[![Website](https://img.shields.io/badge/Website-cathaxor.com-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cathaxor.com)
[![Instagram](https://img.shields.io/badge/Instagram-@abdullah__trzz-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/abdullah_trzz)
[![GitHub](https://img.shields.io/badge/GitHub-CATHAXOR-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CATHAXOR)

<br/>

🌐 **Language:** **[English](./README.md)** &nbsp;|&nbsp; **বাংলা (Full Professional Guide)**

</div>

---

## 📌 ১. বটের ফুল সামারি (Platform Overview)

**SuperBotTG** হলো একটি প্রোডাকশন-রেডি, অল-ইন-ওয়ান **Telegram Multi-Bot Platform** যার সাথে বিল্ট-ইন **Crisp White & Royal Blue Web Dashboard** আছে। এর মাধ্যমে আপনি নিজের Main Bot চালানোর পাশাপাশি একই সার্ভারে **Unlimited Personal Sub-Bots** হোস্ট করতে পারবেন — কোনো License Key ছাড়াই।

### মূল আর্কিটেকচার ও হাইলাইটস (v4.6.0 Pro)
* **✨ Multi-Model AI Studio (`/gem`, `/ai` — NEW!):** ৩টি AI মোড ইনলাইন বাটনে — **⚡ Groq Fast** (`GPT-OSS 120B` / `Qwen 3.8`), **🧠 Cohere Pro** (`Command A+`), ও **☁️ Edge Coder** (**Cloudflare Workers AI** `Qwen 2.5 Coder 32B`), সাথে ১-ট্যাপ মডেল সুইচ ও **🔄 Regenerate**। পাবলিক ইউজাররা নিজেদের ফ্রি API Key শুধু `.env`-এ বসালেই চলবে (Key ছাড়াও বিল্ট-ইন ফ্রি ফলব্যাক চলে)!
* **🎵 Name-to-Song Downloader & Lyrics (`/song`, `/lyrics` — NEW!):** লিংক ছাড়াই শুধু গানের নাম লিখলেই টপ ৫টি রেজাল্ট বাটন আকারে দেখাবে ➜ ১ ক্লিকে HD M4A অডিও + লাইভ লিরিক্স (English/Hindi/Bangla)।
* **📑 Multi-Photo to PDF Studio (`/topdf`, `/pdf` — NEW!):** ১–৩০টি নোট বা ডকুমেন্টের ছবি (অ্যালবামসহ) পাঠিয়ে কাস্টম নাম ও **Auto-Fit / A4 Print** লেআউট সিলেক্ট করে ১ ক্লিকে ক্লিন PDF বানান (১০০% লোকাল ইঞ্জিন, কোনো এক্সটার্নাল API ছাড়াই)।
* **⏰ Scheduled Auto-Post (গ্রুপ ও চ্যানেল অটোমেশন — NEW!):** Web Dashboard-এর **Scheduled Posts** ট্যাব থেকে যেকোনো গ্রুপ বা চ্যানেলে **Daily (`09:00 Asia/Dhaka`)**, **Interval (প্রতি ৩০মি / ১ঘ / ৬ঘ / ১২ঘ)** অথবা **One-Time** পোস্ট শিডিউল করুন — ছবি, HTML টেমপ্লেট (`{date}`, `{time}`, `{day}`, `{botName}`), ইনলাইন বাটন, **Auto-Pin**, **Send Now** টেস্ট এবং টেলিগ্রামে `/schedules` ও `/chatid` কমান্ডসহ!
* **🎨 Pro White-Blue Web Dashboard + `Ctrl+K` Command Palette:** Workspace Hero Banner (`Open in Telegram ↗`), দ্রুত পেজ/বট সুইচ করার `Ctrl+K` Command Palette, Theme Accent Switcher (`Royal Blue` / `Ocean Sky` / `Indigo Pro`), Commands Filter Pills ও File Store-এ ১-ক্লিক Copy Share Link।
* **🏪 Plugin & Bot Marketplace + Custom Command Requests:** ১-ক্লিকে **১৭টি লাইভ-ভেরিফাইড অফিসিয়াল প্লাগইন** ইনস্টল — সম্পূর্ণ **AlAdhan & Al-Quran ইসলামিক স্যুট** (Prayer Times & Next Namaz, Monthly/Ramadan Calendar, Qibla Live PNG Compass, 99 Names of Allah, Hijri Converter/Holidays/12 Months, Al-Quran Arabic+বাংলা+English+Tilawat Audio) + **Siputzx Viral স্যুট** (Telegram Sticker Finder, Brat Meme/Sticker Maker, Fake Tweet & Spotify Card Studio, Flag/Logo/Math Quiz Arcade) + Live Crypto USD/BDT, Currency FX, Tech News, Giveaway, Stylish Fonts, Fun Pack, World Clocks — সাথে **Community Command Packs**, **Community Bot Directory**, এবং ইউজারদের **Custom Command Request** সিস্টেম!
* **🗄️ Smart TG File Store Button Wizard (`/file`, `/store`):** ক্যাটাগরি ও **⚡ Auto-Detect** বাটন মেনু, মাল্টি-ফাইল ব্যাচ কিউ, **`📝 Add / Edit Note`**, **`✅ Done & Save`**, **`🔍 Find by Hash`** এবং ফিল্টারসহ `/myfiles`।
* **💻 Web Code Studio (Superadmin IDE):** ব্রাউজার থেকেই সরাসরি `commands/*.js` ফাইল তৈরি, এডিট, ডিলিট ও লাইভ হট-রিলোড করুন — বিল্ট-ইন `vm.Script` সিনট্যাক্স চেকারসহ।
* **🤖 Multi-Bot Engine (48+ Modules, 110+ Commands):** মেইন বট + আনলিমিটেড সাব-বট, অটোমেটিক Telegram নেটিভ `/` মেনু বাটন (`setMyCommands`), এবং ইন্টারঅ্যাক্টিভ `<blockquote>` `/stats` ও `/help` UI।
* **⚡ Zero-Config Auto-Command Loader & Smart Diagnostics:** `commands/` ফোল্ডারে `.js` ফাইল রাখলেই সাথে সাথে লাইভ হট-লোড হয়; কোনো এরর থাকলে কনসোলে exact line number ও fix hint দেখায়।
* **📥 Live-Verified Multi-Engine Downloaders (Long Timeouts):** YouTube Video/Shorts/Audio (`@distube/ytdl-core` v5), Facebook, TikTok, Spotify এবং Auto-Link Detect (**90s–300s** টাইমআউটসহ)।
* **🔐 Security & Mandatory GBAN:** সব Sub-Bot token `AES-256-GCM` এনক্রিপ্টেড, সাথে `security/gban.js` গ্লোবাল ব্যান প্রটেকশন ও GitHub Update Alert সিস্টেম।
* **📱 Pterodactyl-Style Live Console + Mobile-First Dashboard:** ইমোজি-ফ্রি কাস্টম SVG আইকন UI, ফোনের জন্য অপ্টিমাইজড Bottom Nav, TrueColor ANSI লাইভ কনসোল + CPU/RAM টেলিমেট্রি এবং Pterodactyl-friendly GitHub ZIP Updater।

---

## 🔐 ২. পারমিশন লেভেল বুঝে নিন (Permission Tiers)

বটের কমান্ডগুলো **৫টি ক্লিয়ার পারমিশন লেভেলে** ভাগ করা আছে:

| লেভেল | কে ব্যবহার করতে পারবে? | এক্সেস স্কোপ |
| :--- | :--- | :--- |
| **👑 Host Super Admin** | শুধু সার্ভারের মেইন Owner (`.env`-এর `OWNER_ID` ও Web `ADMIN_USERNAME`) | সার্ভারের সব বট, `/addcmd`, `/run`, `/autoreset`, Web Admin Panel, GitHub Updater |
| **🛡️ Main Admin / Bot Owner** | বটের Owner এবং `/addadmin` দিয়ে অ্যাড করা Admin-রা | `/broadcast`, `/userlist`, `/addvip`, `/delvip`, `/store` (File Store Upload), Sub-Bot Control |
| **💎 VIP User** | `/addvip` দিয়ে অ্যাড করা VIP ইউজার + সব Admin/Owner | `/gpt`, `/img` (7-in-1 AI Image Tools), `/secret` |
| **👮 Group Admin** | যেকোনো টেলিগ্রাম গ্রুপের Admin/Creator + Bot Owner | সব গ্রুপ অটো-ম্যানেজমেন্ট, মডারেশন, ওয়েলকাম, অ্যান্টি-লিংক, নোটস ও ফিল্টার কমান্ড |
| **🌐 Public User** | যেকোনো সাধারণ টেলিগ্রাম ইউজার | সব ডাউনলোডার, AI, ইউটিলিটি, TTS, File Store Download, Recon, Anon Chat ইত্যাদি |

---

## 👑 ৩. Host Super Admin Commands (শুধু মেইন বট Owner-এর জন্য)

> ⚠️ এই কমান্ডগুলো **Strict Host-Only** — কোনো Sub-Bot-এ এগুলো লোড হয় না, তাই আপনার সার্ভার ১০০% নিরাপদ থাকে।

| কমান্ড | ব্যবহার পদ্ধতি (Usage) | কী কাজ করে? |
| :--- | :--- | :--- |
| `/addcmd` | `/addcmd` দিয়ে যেকোনো `.js` ফাইল পাঠান | Telegram থেকেই নতুন কমান্ড ইনস্টল ও সাথে সাথে লাইভ হট-লোড করে (ভুল থাকলে লাইন নম্বরসহ এরর দেখায়) |
| `/restart` / `/reboot` | `/restart` | পুরো Main Bot রিস্টার্ট করে *(Sub-Bot-এ দিলে শুধু ওই Sub-Bot রিস্টার্ট হয়)* |
| `/backup` | `/backup` | বটের ডাটা ZIP করে Telegram-এ পাঠায় *(Sub-Bot-এ শুধু ওই Sub-Bot-এর ডাটা ব্যাকআপ দেয়)* |
| `/autoreset` | `/autoreset on` বা `/autoreset off` | অটোমেটিক শিডিউলড রিস্টার্ট চালু বা বন্ধ করে |
| `/run` | `/run <lang> <code>` | সার্ভারে কুইক কোড/স্ক্রিপ্ট এক্সিকিউট করে (Strict Owner Only) |

### 🖥️ Web Superadmin Panel (ওয়েব ড্যাশবোর্ডে আপনার পাওয়ার)
ওয়েব ড্যাশবোর্ডে `ADMIN_USERNAME` দিয়ে লগইন করলে **Admin Panel** ট্যাব পাবেন:
* **Live Telemetry:** মোট কয়টা বট **ONLINE**, কয়টা Stopped/Error, রেজিস্টার্ড অ্যাকাউন্ট, RAM ও Uptime।
* **Global Bot Control:** হোস্ট করা যেকোনো Sub-Bot বা Main Bot ১ ক্লিকে Start / Stop / Restart / Delete করা।
* **Account Moderation:** যেকোনো ওয়েব ইউজারকে Ban বা Unban করা।
* **Maintenance / Load-Shedding Notice:** কারেন্ট চলে গেলে বা মেইনটেনেন্স চললে লগইন ও ড্যাশবোর্ডে লাইভ নোটিশ ব্যানার চালু করা।
* **1-Click GitHub ZIP Updater:** Git ছাড়াই (Pterodactyl Node.js 24 সাপোর্টেড) `.env` ও `data/` অক্ষত রেখে সরাসরি GitHub থেকে লেটেস্ট কোড আপডেট করা।

---

## 🛡️ ৪. Bot Owner & Main Admin Commands

> Main Bot এবং প্রতিটি Sub-Bot-এর নিজস্ব Owner ও Admin-রা এই কমান্ডগুলো নিজেদের বটে ব্যবহার করতে পারবে।

| কমান্ড | কে পারবে? | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- | :--- |
| `/addadmin` | Owner Only | `/addadmin 123456789` | নতুন Bot Admin যুক্ত করা |
| `/deladmin` | Owner Only | `/deladmin 123456789` | Bot Admin রিমুভ করা |
| `/adminlist` | Admin / Owner | `/adminlist` | সব Bot Admin-এর তালিকা দেখা |
| `/addvip` | Admin / Owner | `/addvip 123456789` | ইউজারকে VIP অ্যাক্সেস দেওয়া |
| `/delvip` | Admin / Owner | `/delvip 123456789` | VIP অ্যাক্সেস রিমুভ করা |
| `/viplist` | Admin / Owner | `/viplist` | সব VIP ইউজারের তালিকা দেখা |
| `/broadcast` / `/bc` | Admin / Owner | `/broadcast` লিখে মেসেজ/ফটো/ভিডিও পাঠান | বটের সব ইউজার ও গ্রুপে একসাথে ব্রডকাস্ট পাঠানো (`/cancel` দিয়ে ক্যান্সেল করা যায়) |
| `/userlist` / `/users` | Admin / Owner | `/userlist` | রেজিস্টার্ড ইউজার ও গ্রুপের কাউন্ট ও ডিটেইল দেখা |
| `/store` / `/savefile` / `/filestore` | Admin / Owner | যেকোনো ফাইলে রিপ্লাই করে `/store` (অথবা `/store` দিয়ে ফাইল পাঠান) | ফাইলটি TG File Store-এ সেভ করে ১২-ক্যারেক্টার **SHA-256 Hash** ও ডাইরেক্ট শেয়ার লিংক (`?start=file_<HASH>`) তৈরি করে |

---

## 💎 ৫. VIP & Admin Exclusive Commands

| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/gpt` | `/gpt Write a Node.js API` *(বা মেসেজে রিপ্লাই)* | ChatGPT AI দিয়ে যেকোনো প্রশ্নের উত্তর পাওয়া |
| `/img` | যেকোনো ছবিতে রিপ্লাই করে `/img` | **7-in-1 AI Image Studio:** Upscale, Enhance, Remove Text, Remove Watermark, OCR (ছবি থেকে টেক্সট), Remove Background, AI Prompt Edit |
| `/secret` | `/secret` | VIP স্ট্যাটাস ও এক্সক্লুসিভ ফিচার চেক |

---

## 👮 ৬. Group Auto-Management & Moderation Commands

> গ্রুপে বটকে **Admin** বানিয়ে নিচের কমান্ডগুলো গ্রুপ অ্যাডমিন বা বট Owner ব্যবহার করতে পারবে।

### ⚙️ অটো-ম্যানেজমেন্ট ও প্রটেকশন
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/welcome` | `/welcome on` \| `/welcome off` \| `/welcome Welcome {name} to {group}!` | নতুন মেম্বার জয়েন করলে অটো ওয়েলকাম মেসেজ (`{name}`, `{username}`, `{group}` সাপোর্ট করে) |
| `/goodbye` | `/goodbye on` \| `/goodbye off` \| `/goodbye Bye {name}!` | কেউ গ্রুপ লিভ নিলে অটো গুডবাই মেসেজ |
| `/antilink` | `/antilink on` বা `/antilink off` | নন-অ্যাডমিন কেউ লিংক দিলে অটো ডিলিট + ওয়ার্নিং |
| `/autokick` | `/autokick on` \| `/autokick off` \| `/autokick 3` | নির্দিষ্ট ওয়ার্নিং লিমিট ক্রস করলে অটোমেটিক গ্রুপ থেকে কিক |
| `/antiflood` | `/antiflood on` \| `/antiflood off` \| `/antiflood 5` | একসাথে দ্রুত স্প্যাম মেসেজ করলে অটো মিউট/ব্লক |
| `/addword` | `/addword badword` | নিষিদ্ধ শব্দের লিস্টে নতুন শব্দ যোগ করা (কেউ লিখলেই অটো ডিলিট) |
| `/delword` | `/delword badword` | নিষিদ্ধ লিস্ট থেকে শব্দ রিমুভ করা |
| `/wordlist` | `/wordlist` | গ্রুপের সব ব্যান্ড ওয়ার্ডের লিস্ট দেখা |
| `/lock` / `/unlock` | `/lock links` \| `media` \| `stickers` \| `all` | গ্রুপে নির্দিষ্ট কন্টেন্ট টাইপ লক বা আনলক করা |

### 🔨 মডারেশন অ্যাকশন
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/kick` | মেসেজে রিপ্লাই করে `/kick` বা `/kick <uid>` | ইউজারকে গ্রুপ থেকে কিক করা |
| `/kickme` | `/kickme` | নিজেই গ্রুপ থেকে লিভ নেওয়া (Public) |
| `/ban` / `/unban` | রিপ্লাই করে `/ban` বা `/unban <uid>` | ইউজারকে পার্মানেন্ট ব্যান বা আনব্যান করা |
| `/mute` / `/unmute` | রিপ্লাই করে `/mute 30` (মিনিট) বা `/unmute` | নির্দিষ্ট সময়ের জন্য ইউজারকে মিউট/আনমিউট করা |
| `/warn` / `/unwarn` / `/warns` | রিপ্লাই করে `/warn spam` | ইউজারকে ওয়ার্নিং দেওয়া (লিমিট পূরণ হলে অটো মিউট/কিক), ওয়ার্নিং কমানো বা চেক করা |
| `/pin` / `/unpin` | মেসেজে রিপ্লাই করে `/pin` বা `/unpin` | মেসেজ পিন বা আনপিন করা |
| `/del` / `/purge` | রিপ্লাই করে `/del` বা `/purge 20` | একটি মেসেজ বা একসাথে অনেকগুলো মেসেজ ডিলিট করা |
| `/promote` / `/demote` | রিপ্লাই করে `/promote` বা `/demote` | ইউজারকে গ্রুপ অ্যাডমিন বানানো বা রিমুভ করা |
| `/rules` | `/rules` বা `/rules set <text>` | গ্রুপের রুলস দেখা বা সেট করা |
| `/groupinfo` / `/userinfo` / `/admins` | `/groupinfo` \| রিপ্লাই করে `/userinfo` \| `/admins` | গ্রুপ ইনফো, ইউজার প্রোফাইল ও অ্যাডমিন লিস্ট দেখা |

### 📝 Notes & Auto-Reply Filters
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/save` / `/note` / `/notes` / `/delnote` | `/save price 500 BDT` → `/note price` | গ্রুপের জন্য পার্মানেন্ট নোট সেভ করা, পড়া, লিস্ট দেখা ও ডিলিট করা |
| `/filter` / `/filters` / `/delfilter` | `/filter hello \| Hi! How can I help?` | কেউ নির্দিষ্ট কীওয়ার্ড লিখলেই বট অটো রিপ্লাই দেবে |

---

## 🌐 ৭. Public User Commands (সবার জন্য উন্মুক্ত)

### 🧭 বেসিক ও হেল্প কমান্ড
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/start` / `/help` | `/help` বা `/help yt` | অটো-ডিসকভারি ইন্টারঅ্যাক্টিভ হেল্প মেনু (বটের সব সক্রিয় ও কাস্টম কমান্ড ক্যাটাগরি অনুযায়ী দেখায়) |
| `/myid` / `/id` | `/id` *(বা কারো মেসেজে রিপ্লাই)* | নিজের বা রিপ্লাই করা ইউজার ও চ্যাটের Telegram ID দেখা |
| `/ping` / `/stats` | `/ping` \| `/stats` | বটের রেসপন্স ল্যাটেন্সি, আপটাইম, RAM ও টোটাল স্ট্যাটাস দেখা |

### 📥 Media Downloaders (Auto-Detect + Long Timeout 5m)
> 💡 **Auto-Detect Active:** চ্যাটে কমান্ড ছাড়াই সরাসরি **YouTube Video, YouTube Shorts, Facebook, TikTok** বা পাবলিক **Instagram Reel** লিংক পেস্ট করলে বট নিজে থেকেই ডাউনলোড করে পাঠিয়ে দেবে! (Web Dashboard থেকে Auto-Downloader On/Off করা যায়)

| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/yt` / `/ytdl` / `/ytshorts` | `/yt <youtube_or_shorts_url>` | YouTube ভিডিও ও Shorts ডাউনলোড (`@distube/ytdl-core` v5) |
| `/yta` / `/ytmp3` | `/yta <youtube_url>` | YouTube থেকে শুধু হাই-কোয়ালিটি অডিও (M4A) ডাউনলোড |
| `/fbdl` | `/fbdl <facebook_url>` | Facebook ভিডিও ও Reels HD ডাউনলোড *(Siputzx → Nayan → PikoSave)* |
| `/tikdl` | `/tikdl <tiktok_url>` | TikTok নো-ওয়াটারমার্ক HD ডাউনলোড *(TikWM → PikoSave → Nayan)* |
| `/dl` | `/dl <any_supported_url>` | অল-ইন-ওয়ান ইউনিভার্সাল মিডিয়া ডাউনলোডার |
| `/spo` | `/spo <spotify_track_url>` | Spotify ট্র্যাক ডাউনলোড (অফিশিয়াল Spotify Metadata + YouTube Music Audio) |

### 🤖 AI & Image Generators
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/gem` / `/ai` | `/gem Explain quantum computing` *(বা শুধু `/gem`)* | **Multi-Model AI Studio** — `⚡ Groq Fast`, `🧠 Cohere Pro`, `☁️ Edge Coder` (Cloudflare AI) + ১-ট্যাপ সুইচ ও Regenerate |
| `/flux` | `/flux Cyberpunk Dhaka at night` | FLUX AI দিয়ে HD ইমেজ জেনারেট |
| `/sora` / `/imagine` / `/draw` | `/sora Futuristic neon car` | Sora AI টেক্সট-টু-ইমেজ জেনারেটর |
| `/deepimg` / `/deep` | `/deepimg Anime warrior` | Deep AI আর্ট জেনারেটর |

### 📂 Smart Telegram File Store (Button Wizard) & Secret Vault
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/file` / `/store` / `/filestore` | `/file` বা `/store` *(বা ফাইলে রিপ্লাই / ক্যাপশন)* | আধুনিক বাটন উইজার্ড ওপেন করে — **⚡ Auto-Detect** বা নির্দিষ্ট টাইপ (`Document`, `Video`, `Photo`, `Audio`, `GIF`) সিলেক্ট করে ব্যাচ আপলোড, **`📝 Add/Edit Note`** ও **`✅ Done & Save`**! |
| `/get` / `/file <hash>` | `/get <12-char-hash>` *(বা ডিরেক্ট শেয়ার লিংক)* | হ্যাশ বা শেয়ার লিংক (`?start=file_<HASH>`) দিয়ে সাথে সাথে ফাইল ডাউনলোড *(অথবা `🔍 Find by Hash` বাটন)* |
| `/fileinfo` | `/fileinfo <hash>` | সেভ করা ফাইলের ডিটেইলস, নোট, সাইজ, ডাউনলোড কাউন্ট ও এডিট/ডিলিট বাটন |
| `/myfiles` / `/delfile` | `/myfiles` \| `/delfile <hash>` | টাইপ-ফিল্টার (`All`/`Docs`/`Video`/`Photo`/`Audio`) ও ১-ক্লিক ডাউনলোড/ডিলিট বাটনসহ নিজের ফাইল লিস্ট |
| `/drop` / `/pickup` | `/drop` → কোড পাবেন → `/pickup <code>` | ওয়ান-টাইম সিক্রেট ডেড-ড্রপ ভল্ট (ফাইল/মেসেজ গোপনে শেয়ার করার জন্য) |

### 🎙️ Voice & Text-to-Speech
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/tts` | `/tts হ্যালো কেমন আছেন` *(বা রিপ্লাই)* | বাংলা ও ইংরেজি টেক্সট থেকে Telegram ভয়েস নোট তৈরি |
| `/text2voice` / `/txt2voice` / `/ttsfile` | `.txt` ফাইলে রিপ্লাই করে `/text2voice bn` | বড় `.txt` ফাইলকে অটো চাংক করে একটি সম্পূর্ণ MP3 অডিও ফাইলে কনভার্ট করা |

### 🛠️ Smart Utilities & Daily Tools
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/tr` | `/tr bn Good morning` *(বা রিপ্লাই করে `/tr bn`)* | যেকোনো ভাষায় ইনস্ট্যান্ট ট্রান্সলেশন |
| `/dict` | `/dict resilient` | ইংরেজি শব্দের অর্থ, উচ্চারণ ও উদাহরণ |
| `/wiki` | `/wiki Node.js` | উইকিপিডিয়া সামারি সার্চ |
| `/weather` | `/weather Dhaka` | লাইভ আবহাওয়া, তাপমাত্রা, আর্দ্রতা ও বাতাসের গতি |
| `/qr` | `/qr https://cathaxor.com` | যেকোনো টেক্সট/লিংকের QR কোড তৈরি |
| `/short` | `/short https://example.com/very-long-url` | TinyURL দিয়ে লিংক শর্ট করা |
| `/upload` / `/imgbb` | ছবিতে রিপ্লাই করে `/upload` | ছবি ImgBB ক্লাউডে আপলোড করে Direct Link, HTML ও BBCode নেওয়া |
| `/calc` | `/calc (45 * 12) / 5` | সেইফ ম্যাথ ক্যালকুলেটর |
| `/pass` | `/pass 20` | স্ট্রং র‍্যান্ডম পাসওয়ার্ড জেনারেটর |
| `/base64` | `/base64 enc hello` \| `/base64 dec aGVsbG8=` | Base64 এনকোড ও ডিকোড |
| `/hash` | `/hash sha256 mytext` | MD5, SHA256, SHA512 হ্যাশ জেনারেটর |
| `/poll` | `/poll Best language? \| JS \| Python \| Go` | ইনস্ট্যান্ট টেলিগ্রাম পোল তৈরি |
| `/remind` | `/remind 10m Check server` | টাইমড রিমাইন্ডার সেট করা (`s`, `m`, `h`) |
| `/quote` / `/choose` / `/coin` / `/dice` | `/choose Pizza \| Burger` \| `/coin` \| `/dice` | মোটিভেশনাল কোট, র‍্যান্ডম পিকার, কয়েন টস ও ডাইস রোল |

### 🕵️ Developer, Recon, TempMail & Social Tools
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/site` | `/site cathaxor.com` | ওয়েবসাইটের IP, Geo-location, Latency ও Security Headers স্ক্যান |
| `/ssweb` / `/screenshot` | `/ssweb cathaxor.com` | যেকোনো ওয়েবসাইটের লাইভ HD Desktop/Mobile ও Light/Dark স্ক্রিনশট |
| `/pinterest` / `/imgsearch` | `/pinterest cyberpunk wallpaper` | Pinterest ও Bing HD ছবি সার্চ (Prev/Next গ্যালারি বাটনসহ) |
| `/ghstalk` / `/subdomains` | `/ghstalk CATHAXOR` \| `/subdomains cathaxor.com` | GitHub প্রোফাইল স্টকার ও ডোমেইন সাব-ডোমেইন স্ক্যানার |
| `/country` | `/country Bangladesh` | যেকোনো দেশের পতাকা, রাজধানী, ফোন কোড, আয়তন, ভাষা ও ম্যাপ লিংক |
| `/ip` | `/ip 8.8.8.8` | IP অ্যাড্রেস ও ISP লুকআপ |
| `/tempmail` / `/inbox` / `/read` | `/tempmail` → `/inbox <mail>` → `/read <mail> <id>` | ডিসপোজেবল টেম্পোরারি ইমেইল তৈরি ও ইনবক্স পড়া |
| `/encode` | ফাইলে রিপ্লাই করে `/encode` | কোড এনকোডার টুল |
| `/obfuscate` / `/obf` | `/obf console.log('hi')` | JavaScript কোড Obfuscator |
| `/toolx` | `/toolx` | অ্যাডভান্সড টুলকিট মেনু |
| `/bin` / `/bininfo` | `/bin 453590` | ৬–৮ ডিজিট BIN ব্যাংক ও কান্ট্রি ইনফো চেক |
| `/gen` / `/ccgen` / `/namso` | `/gen 453590xxxxxxxxxx` | Luhn-valid টেস্ট কার্ড ফরম্যাট জেনারেটর |
| `/fake` | `/fake US` | টেস্টিংয়ের জন্য ফেক আইডেন্টিটি/অ্যাড্রেস জেনারেটর |
| `/igstalk` / `/ig` / `/instagram` | `/igstalk abdullah_trzz` | ইনস্টাগ্রাম পাবলিক প্রোফাইল স্টকার |
| `/ttstalk` / `/tiktok` | `/ttstalk username` | টিকটক পাবলিক প্রোফাইল স্টকার |
| `/chat` / `/search` / `/skip` / `/stop` | `/chat` → `/skip` → `/stop` | বটের ইউজারদের মধ্যে Anonymous Random Chat |

---

## ⚡ ৮. নতুন কমান্ড অ্যাড করার নিয়ম (Zero-Config Auto-Loader)

আগের মতো `index.js`-এ গিয়ে `require('./commands/...')` অ্যাড করার কোনো ঝামেলা নেই!

1. শুধু `commands/` ফোল্ডারে নতুন একটি ফাইল বানান (যেমন: `commands/hello.js`) — অথবা Telegram-এ Owner হিসেবে `/addcmd` দিয়ে ফাইল পাঠান।
2. নিচের ফরম্যাটে কোড লিখুন:
```js
module.exports = (bot) => {
    bot.onText(/^\/hello$/i, (msg) => {
        bot.sendMessage(msg.chat.id, '👋 <b>Hello from SuperBotTG!</b>', { parse_mode: 'HTML' });
    });
};
```
3. ফাইল সেভ করার **০.৫ সেকেন্ডের মধ্যেই** বট অটোমেটিক ফাইলটি লোড করে নেবে এবং কনসোলে দেখাবে:
   `[HOT-LOAD] commands/hello.js loaded live (/hello) → 1 bot(s) updated.`
4. ফাইলে কোনো ভুল থাকলে বট অফ হবে না — কনসোলে সরাসরি exact error ও line number দেখাবে:
   ```text
   [CMD-ERROR | HOT-LOAD] commands/hello.js:2
     ✖ SyntaxError: Unexpected token ';'
     │ Line 2: const x = [1, 2;
     💡 Hint: Check for missing brackets ), }, ], quotes, or commas near the line shown above.
   ```
> 💡 **টিপস:** কোনো কমান্ড সাময়িকভাবে বন্ধ করতে চাইলে ফাইলের নামের শুরুতে আন্ডারস্কোর `_` লাগিয়ে দিন (যেমন `_hello.js`), অথবা Web Dashboard-এর **Commands** ট্যাব থেকে ১ ক্লিকেই Off করে দিন।

---

## 🚀 ৯. দ্রুত সেটআপ গাইড (Self-Host / Pterodactyl + Cloudflare Tunnel)

### লোকাল বা VPS সেটআপ
```bash
git clone https://github.com/CATHAXOR/SuperBotTG.git
cd SuperBotTG
npm install
cp .env.example .env
# .env ফাইলে BOT_TOKEN, OWNER_ID, PORT, APP_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD বসান
# (অপশনাল) ফ্রি Multi-Model AI-এর জন্য .env-এ নিচের কীগুলো দিন (কোনো কার্ড লাগে না):
# GROQ_API_KEY=...            (https://console.groq.com/keys)
# COHERE_API_KEY=...          (https://dashboard.cohere.com/api-keys)
# CLOUDFLARE_API_TOKEN=...    (https://dash.cloudflare.com -> AI -> Workers AI)
# CLOUDFLARE_ACCOUNT_ID=...   (32-char Cloudflare Account ID)
npm start
```

### Pterodactyl Panel (Node.js 24) + Cloudflare Tunnel
1. আপনার Pterodactyl Node.js 24 সার্ভারে ফাইলগুলো আপলোড করুন (`node_modules/` বাদে) এবং `.env` কনফিগার করুন।
2. Startup Command:
   ```bash
   chmod -R u+rwX /home/container 2>/dev/null || true; if [ -f /home/container/package.json ]; then /usr/local/bin/npm install --omit=dev; fi; /usr/local/bin/node /home/container/${MAIN_FILE}
   ```
3. **Cloudflare Zero Trust ➜ Tunnels ➜ Public Hostname:**
   * **Service:** `HTTP` → `<Server-Local-IP>:<PORT>`
   * **HTTP Settings:** `HTTP2 Origin` **Off** রাখুন (Live SSE Console-এর জন্য)।

---

## 👤 ডেভেলপার ও যোগাযোগ

* 🌐 **Website:** [cathaxor.com](https://cathaxor.com)
* 📸 **Instagram:** [@abdullah_trzz](https://instagram.com/abdullah_trzz)
* 💻 **GitHub:** [@CATHAXOR](https://github.com/CATHAXOR)

---

## 📄 License

এই প্রজেক্টটি **MIT License**-এর অধীনে ওপেন সোর্স। বিস্তারিত জানতে [LICENSE](./LICENSE) দেখুন।
