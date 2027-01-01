<div align="center">

<img src="./dashboard/public/social-preview.jpg" alt="SuperBotTG — All-in-One Open-Source Telegram Multi-Bot Cloud Platform" width="100%" />

<br/><br/>

# ⚡ SuperBotTG — Full Bot Summary & Command Guide

**Modular Telegram Multi-Bot Platform, Offline AI Voice Engine, Web Dashboard & Auto-Command Loader**

[![Version](https://img.shields.io/badge/Version-v4.6.0%20Pro-2563eb?style=for-the-badge)](https://github.com/CATHAXOR/SuperBotTG/releases/tag/v4.6.0)
[![Modules](https://img.shields.io/badge/Modules-57%20Active-0284c7?style=for-the-badge)](#)
[![Commands](https://img.shields.io/badge/Commands-122%2B%20Live-0ea5e9?style=for-the-badge)](#)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2022%20%7C%2024%20ARM64%2Fx64-34d399?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-818cf8?style=for-the-badge)](./LICENSE)

[![Website](https://img.shields.io/badge/Website-cathaxor.com-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cathaxor.com)
[![Instagram](https://img.shields.io/badge/Instagram-@abdullah__trzz-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/abdullah_trzz)
[![GitHub](https://img.shields.io/badge/GitHub-CATHAXOR-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CATHAXOR)

<br/>

🌐 **Language:** **[English](./README.md)** &nbsp;|&nbsp; **বাংলা (Full Professional Guide)**

</div>

---

## 📌 ১. বটের ফুল সামারি (Platform Overview)

**SuperBotTG** হলো একটি প্রোডাকশন-রেডি, অল-ইন-ওয়ান **Telegram Multi-Bot Cloud Platform** যার সাথে বিল্ট-ইন **White & Royal Blue Web Dashboard** এবং বাংলা/ইংরেজি (`EN | বাংলা`) Auth Homepage আছে। এর মাধ্যমে আপনি নিজের Main Bot চালানোর পাশাপাশি একই সার্ভারে (VPS, Proxmox, **ARM64 Orange Pi / Raspberry Pi**, NETHIVO বা Pterodactyl Node.js 22/24) **Unlimited Personal Sub-Bots** হোস্ট করতে পারবেন — কোনো License Key ছাড়াই।

### মূল আর্কিটেকচার ও নতুন ফিচারস (`v4.6.0 Pro`)
* **🎙️ 100% Offline Voice-to-Text (`/tinyasr`, `/stt` — NEW!):** সম্পূর্ণ অফলাইন **Telegram TinyASR WASM + TinyLID + Silero VAD + TinyPar** ইঞ্জিন — কোনো এক্সটার্নাল API বা API Key লাগে না! **৭৫+ ভাষা** অটো-ডিটেক্ট (বাংলা `bn.tzf`, English, Hindi, Urdu, Arabic, Japanese সহ ৩৭টি মডেল), **Voice Note (`.oga`), MP3, WAV** চলে pure-WASM-এ এবং **M4A, MP4, Video Note ও Video** ডিকোড হয় অটো-ক্যাশড স্ট্যাটিক `ffmpeg`-এ (`0 MB` idle RAM child worker)।
* **📸 Photo OCR & AI Study Solver (`/ocr`, `/solve` — NEW!):** খাতার নোট, বইয়ের পাতা বা অঙ্কের ছবিতে রিপ্লাই করে বাংলা/ইংরেজি/আরবি টেক্সট এক্সট্রাক্ট ও ধাপে ধাপে ম্যাথ/সায়েন্স/MCQ/কোড সলভ করুন (Cloudflare AI Vision + Zero-Key OCR.space ফলব্যাক + ১-ট্যাপ `Solve / বাংলায় বোঝাও / English / Copy`)।
* **📝 YouTube & Article AI Summarizer (`/tldr`, `/summary` — NEW!):** যেকোনো YouTube ভিডিওর পুরো স্পোকেন ট্রান্সক্রিপ্ট, ওয়েব আর্টিকেল, লম্বা মেসেজ বা `.txt` ফাইলকে ১ ক্লিকে `বাংলা সামারি / English / Key Points / 3-Line TL;DR` বানান।
* **🌐 Smart Translator (`/tr`, `/translate` — UPGRADED!):** ২০+ ভাষা, অটো **🇧🇩 বাংলা ⇄ 🇺🇸 English** ডিটেকশন, সুপার-ফাস্ট Chrome Dict (`~250ms`) + AI ফলব্যাক, ১-ট্যাপ ল্যাঙ্গুয়েজ সুইচ ও **🔊 Voice Audio**।
* **✨ Multi-Model AI Studio (`/gem`, `/ai`):** ৩টি AI মোড ইনলাইন বাটনে — **⚡ Groq Fast** (`GPT-OSS 120B` / `Qwen 3.8`), **🧠 Cohere Pro** (`Command A+`), ও **☁️ Edge Coder** (**Cloudflare Workers AI** `Qwen 2.5 Coder 32B`), সাথে ১-ট্যাপ মডেল সুইচ ও **🔄 Regenerate**।
* **🎬 ID-Verified Facebook Downloader (`core/fbEngine.js`):** `/share/r/`, `/share/v/`, `fb.watch`, Reels ও Watch লিংকে স্ট্রিক্ট `video_id` ভেরিফিকেশন (কখনোই ভুল/র‍্যান্ডম ভিডিও ডাউনলোড করবে না!), সাথে অটো HD → SD ফলব্যাক।
* **⚡ Ultra-Low Latency Engine & Zero-Conflict Poller:** Persistent LIFO `keepAlive` HTTPS Agent + RAM JSON Cache (`0.03ms` রিড — SD-card ল্যাগ ফ্রি) এবং কাস্টম **Generation-Guarded Single-Loop Poller** যা `409 Conflict` স্প্যাম চিরতরে বন্ধ করে এবং Telegram API পিং ~৩ গুণ ফাস্ট করে।
* **🎵 Smart Song Downloader & Lyrics (`/song`, `/lyrics`):** লিংক ছাড়াই শুধু গানের নাম লিখলেই টপ ৫টি রেজাল্ট বাটন ➜ ১ ক্লিকে HD M4A অডিও + লাইভ লিরিক্স (English/Hindi/Bangla)।
* **📑 Multi-Photo to PDF Studio (`/topdf`, `/pdf`):** ১–৩০টি ছবি (অ্যালবামসহ) দিয়ে কাস্টম নাম ও **Auto-Fit / A4 Print** লেআউটে ১ ক্লিকে ক্লিন PDF বানান (১০০% লোকাল ইঞ্জিন)।
* **⏰ Scheduled Auto-Post (`/schedules`, `/chatid`):** যেকোনো গ্রুপ বা চ্যানেলে **Daily (`09:00 Asia/Dhaka`)**, **Interval (5m–30d)** বা **One-Time** অটো-পোস্ট — ছবি, HTML টেমপ্লেট, ইনলাইন বাটন, **Auto-Pin** ও **Send Now** টেস্টসহ।
* **🏪 Plugin & Bot Marketplace + Custom Command Requests:** ১-ক্লিকে **১৭টি লাইভ-ভেরিফাইড অফিসিয়াল প্লাগইন** (সম্পূর্ণ **AlAdhan & Al-Quran ইসলামিক স্যুট** + **Siputzx Viral স্যুট** + Crypto, FX, Tech News, Giveaway, Fonts, Fun Pack, World Clocks), Community Bot Directory ও ইউজারদের **Custom Command Request** ইনবক্স।
* **🗄️ Smart TG File Store Button Wizard (`/file`, `/store`):** **⚡ Auto-Detect** বাটন মেনু, মাল্টি-ফাইল ব্যাচ কিউ, **`📝 Add / Edit Note`**, **`✅ Done & Save`**, **`🔍 Find by Hash`** এবং ফিল্টারসহ `/myfiles`।
* **💻 Web Code Studio + Superadmin Telemetry + Live Console:** ব্রাউজার IDE দিয়ে লাইভ কোড এডিট ও হট-রিলোড, TrueColor ANSI লাইভ কনসোল, এবং সুপার-অ্যাডমিন প্যানেলে প্রতিটি হোস্টেড বটের IP, ডিভাইস, RAM, CPU, ইউজার ও কমান্ড টেলিমেট্রি।

---

## 🔐 ২. পারমিশন লেভেল বুঝে নিন (Permission Tiers)

বটের কমান্ডগুলো **৫টি ক্লিয়ার পারমিশন লেভেলে** ভাগ করা আছে:

| লেভেল | কে ব্যবহার করতে পারবে? | এক্সেস স্কোপ |
| :--- | :--- | :--- |
| **👑 Host Super Admin** | শুধু সার্ভারের মেইন Owner (`.env`-এর `OWNER_ID` ও Web `ADMIN_USERNAME`) | সার্ভারের সব বট, `/addcmd`, `/run`, `/autoreset`, Web Admin Panel, Code Studio, GitHub Updater |
| **🛡️ Main Admin / Bot Owner** | বটের Owner এবং `/addadmin` দিয়ে অ্যাড করা Admin-রা | `/broadcast`, `/userlist`, `/addvip`, `/delvip`, `/schedules`, Sub-Bot Control |
| **💎 VIP User** | `/addvip` দিয়ে অ্যাড করা VIP ইউজার + সব Admin/Owner | `/gpt`, `/secret` |
| **👮 Group Admin** | যেকোনো টেলিগ্রাম গ্রুপের Admin/Creator + Bot Owner | সব গ্রুপ অটো-ম্যানেজমেন্ট, মডারেশন, ওয়েলকাম, অ্যান্টি-লিংক, নোটস ও ফিল্টার কমান্ড |
| **🌐 Public User** | যেকোনো সাধারণ টেলিগ্রাম ইউজার | TinyASR অফলাইন STT, AI Studio, OCR/Solve, Summarizer, Translator, সব ডাউনলোডার, File Store, PDF, Recon, Utilities |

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
ওয়েব ড্যাশবোর্ডে `ADMIN_USERNAME` দিয়ে লগইন করলে **Admin Panel** ও **Code Studio** পাবেন:
* **Live Telemetry:** মোট কয়টা বট **ONLINE**, প্রতিটি বটের RAM/CPU/Users/Commands, এবং নতুন রেজিস্টার্ড ইউজারদের IP ও ডিভাইস ইনফো।
* **Global Bot Control:** হোস্ট করা যেকোনো Sub-Bot বা Main Bot ১ ক্লিকে Start / Stop / Restart / Delete করা।
* **Custom Command Requests:** ইউজারদের রিকোয়েস্ট ইনবক্স, Telegram-এ অটো নোটিফিকেশন, রিপ্লাই ও **1-Click Code in Studio**।
* **Maintenance / Load-Shedding Notice:** লোডশেডিং বা মেইনটেনেন্স চললে লগইন ও ড্যাশবোর্ডে লাইভ নোটিশ ব্যানার।
* **1-Click GitHub ZIP Updater:** Git ছাড়াই `.env` ও `data/` অক্ষত রেখে সরাসরি GitHub থেকে লেটেস্ট কোড আপডেট করা।

---

## 🛡️ ৪. Bot Owner & Main Admin Commands

> Main Bot এবং প্রতিটি Sub-Bot-এর নিজস্ব Owner ও Admin-রা এই কমান্ডগুলো নিজেদের বটে ব্যবহার করতে পারবে।

| কমান্ড | কে পারবে? | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- | :--- |
| `/addadmin` / `/deladmin` | Owner Only | `/addadmin 123456789` | নতুন Bot Admin যুক্ত বা রিমুভ করা |
| `/adminlist` | Admin / Owner | `/adminlist` | সব Bot Admin-এর তালিকা দেখা |
| `/addvip` / `/delvip` / `/viplist` | Admin / Owner | `/addvip 123456789` | VIP অ্যাক্সেস দেওয়া, রিমুভ করা ও তালিকা দেখা |
| `/broadcast` / `/bc` | Admin / Owner | `/broadcast` লিখে মেসেজ/ফটো/ভিডিও পাঠান | বটের সব ইউজার ও গ্রুপে একসাথে ব্রডকাস্ট পাঠানো (`/cancel` দিয়ে ক্যান্সেল করা যায়) |
| `/userlist` / `/users` | Admin / Owner | `/userlist` | রেজিস্টার্ড ইউজার ও গ্রুপের কাউন্ট ও ডিটেইল দেখা |
| `/schedules` / `/chatid` | Admin / Owner | `/schedules` \| `/chatid` | শিডিউলড অটো-পোস্ট দেখা/ম্যানেজ করা ও গ্রুপ/চ্যানেলের ID বের করা |

---

## 👮 ৫. Group Auto-Management & Moderation Commands

> গ্রুপে বটকে **Admin** বানিয়ে নিচের কমান্ডগুলো গ্রুপ অ্যাডমিন বা বট Owner ব্যবহার করতে পারবে।

### ⚙️ অটো-ম্যানেজমেন্ট ও প্রটেকশন
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/welcome` / `/goodbye` | `/welcome on` \| `/welcome Welcome {name} to {group}!` | নতুন মেম্বার জয়েন বা লিভ নিলে অটো মেসেজ (`{name}`, `{username}`, `{group}` সাপোর্ট করে) |
| `/antilink` | `/antilink on` বা `/antilink off` | নন-অ্যাডমিন কেউ লিংক দিলে অটো ডিলিট + ওয়ার্নিং |
| `/autokick` | `/autokick on` \| `/autokick 3` | নির্দিষ্ট ওয়ার্নিং লিমিট ক্রস করলে অটোমেটিক গ্রুপ থেকে কিক |
| `/antiflood` | `/antiflood on` \| `/antiflood 6` | একসাথে দ্রুত স্প্যাম মেসেজ করলে অটো মিউট/ব্লক |
| `/addword` / `/delword` / `/wordlist` | `/addword spamword` | নিষিদ্ধ শব্দ অটো-ডিলিট ফিল্টার ম্যানেজমেন্ট |
| `/lock` / `/unlock` | `/lock links` \| `media` \| `stickers` \| `all` | গ্রুপে নির্দিষ্ট কন্টেন্ট টাইপ লক বা আনলক করা |

### 🔨 মডারেশন, নোটস ও অটো-ফিল্টার
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/kick` / `/kickme` / `/ban` / `/unban` | রিপ্লাই করে `/kick` বা `/ban` \| `/unban <uid>` | মেম্বার কিক, নিজে লিভ, ব্যান বা আনব্যান করা |
| `/mute` / `/unmute` | রিপ্লাই করে `/mute 30` (মিনিট) বা `/unmute` | নির্দিষ্ট সময়ের জন্য ইউজার মিউট/আনমিউট করা |
| `/warn` / `/unwarn` / `/warns` | রিপ্লাই করে `/warn spam` | ওয়ার্নিং দেওয়া (লিমিট পূরণ হলে অটো মিউট/কিক), কমানো বা চেক করা |
| `/pin` / `/unpin` / `/del` / `/purge` | রিপ্লাই করে `/pin` \| `/purge 20` | মেসেজ পিন, আনপিন, ডিলিট বা একসাথে বাল্ক ডিলিট (১০০টি পর্যন্ত) |
| `/promote` / `/demote` | রিপ্লাই করে `/promote` বা `/demote` | ইউজারকে গ্রুপ অ্যাডমিন বানানো বা রিমুভ করা |
| `/rules` / `/groupinfo` / `/userinfo` / `/admins` | `/rules set <text>` \| `/groupinfo` | গ্রুপ রুলস, ইনফো, ইউজার প্রোফাইল ও অ্যাডমিন লিস্ট দেখা |
| `/save` / `/note` / `/notes` / `/delnote` | `/save site https://cathaxor.com` → `#site` | গ্রুপের জন্য পার্মানেন্ট নোট সেভ করা, পড়া ও ডিলিট করা |
| `/filter` / `/filters` / `/delfilter` | `/filter hello \| Hi! How can I help?` | কেউ নির্দিষ্ট কীওয়ার্ড লিখলেই বট অটো রিপ্লাই দেবে |

---

## 🌐 ৬. Public User Commands (সবার জন্য উন্মুক্ত — 122+ Commands)

### 🎙️ Offline Voice-to-Text & TTS
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/tinyasr` / `/stt` / `/voice2text` / `/transcribe` | যেকোনো Voice Note, MP3, M4A, MP4, WAV বা Video Note-এ রিপ্লাই করে `/tinyasr` (বা `/tinyasr bn`) | **১০০% অফলাইন Telegram TinyASR + TinyLID (Silero VAD)** — ৭৫+ ভাষা অটো-ডিটেক্ট করে নিখুঁত টেক্সট বানায়, কোনো এক্সটার্নাল API ছাড়াই! |
| `/tts` | `/tts হ্যালো কেমন আছেন` *(বা রিপ্লাই)* | বাংলা ও ইংরেজি টেক্সট থেকে Telegram ভয়েস নোট তৈরি |
| `/text2voice` / `/txt2voice` | `.txt` ফাইলে রিপ্লাই করে `/text2voice bn` | বড় `.txt` ফাইলকে অটো চাংক করে সম্পূর্ণ MP3 অডিও ফাইলে কনভার্ট করা |

### 🤖 AI Studio, Vision OCR, Summarizer & Translator
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/gem` / `/ai` | `/gem Explain Docker in Bangla` *(বা শুধু `/gem`)* | **Multi-Model AI Studio** — `⚡ Groq Fast`, `🧠 Cohere Pro`, `☁️ Edge Coder` (Cloudflare AI) + ১-ট্যাপ সুইচ ও Regenerate |
| `/ocr` / `/solve` | নোট/অঙ্কের ছবিতে রিপ্লাই করে `/ocr` বা `/solve` | ছবি থেকে বাংলা/ইংরেজি/আরবি/ম্যাথ টেক্সট এক্সট্রাক্ট ও ধাপে ধাপে AI সলিউশন |
| `/tldr` / `/summary` / `/summarize` | `/tldr <youtube_or_article_url>` *(বা লম্বা টেক্সট/ফাইলে রিপ্লাই)* | YouTube ভিডিও ট্রান্সক্রিপ্ট, আর্টিকেল ও লম্বা টেক্সটের ইনস্ট্যান্ট সামারি (`বাংলা / EN / Key Points / 3-Line`) |
| `/tr` / `/translate` | `/tr bn Good morning` *(বা রিপ্লাই করে `/tr`)* | ২০+ ভাষায় স্মার্ট ট্রান্সলেটর (অটো 🇧🇩⇄🇺🇸, ১-ট্যাপ সুইচ + 🔊 Voice Audio) |
| `/gpt` | `/gpt Write an Express API` *(VIP/Admin)* | ChatGPT AI অ্যাসিস্ট্যান্ট |
| `/flux` / `/sora` / `/deepimg` | `/flux Cyberpunk Dhaka at night` | FLUX, Sora ও DeepImg দিয়ে HD AI ইমেজ জেনারেট |

### 📥 Media Downloaders (Auto-Detect + Long Timeout 5m)
> 💡 **Auto-Detect Active:** চ্যাটে কমান্ড ছাড়াই সরাসরি **YouTube Video, YouTube Shorts, Facebook** বা **TikTok** লিংক পেস্ট করলে বট নিজে থেকেই ডাউনলোড করে পাঠিয়ে দেবে!

| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/yt` / `/yta` | `/yt <youtube_url>` \| `/yta <youtube_url>` | YouTube ভিডিও/Shorts এবং হাই-কোয়ালিটি M4A অডিও ডাউনলোড |
| `/fbdl` | `/fbdl <facebook_url>` | **ID-Verified** Facebook ভিডিও ও Reels HD/SD ডাউনলোড (`/share/r/`, `/share/v/`, `fb.watch` সাপোর্টেড) |
| `/tikdl` / `/dl` | `/tikdl <tiktok_url>` \| `/dl <any_url>` | TikTok নো-ওয়াটারমার্ক HD ও অল-ইন-ওয়ান ইউনিভার্সাল ডাউনলোডার |
| `/song` / `/lyrics` / `/spo` | `/song Alan Walker Faded` \| `/lyrics Kesariya` | গানের নাম দিয়ে সার্চ + ১-ট্যাপ HD অডিও, লাইভ লিরিক্স এবং Spotify ডাউনলোড |

### 📂 Smart Telegram File Store, PDF Studio & Secret Vault
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/file` / `/store` / `/get` | `/file` (উইজার্ড) \| `/get <12-char-hash>` | ব্যাচ/অ্যালবাম ফাইল স্টোর উইজার্ড, **SHA-256 Hash** ও ডিরেক্ট শেয়ার লিংক (`?start=file_<HASH>`) |
| `/myfiles` / `/fileinfo` / `/delfile` | `/myfiles` \| `/fileinfo <hash>` | ক্যাটাগরি ফিল্টার ও ১-ক্লিক ডাউনলোড/ডিলিটসহ নিজের ফাইল ম্যানেজার |
| `/topdf` / `/pdf` | `/topdf Physics Notes` | ১–৩০টি ছবি থেকে লোকালি ক্লিন Auto-Fit বা A4 Print PDF তৈরি |
| `/drop` / `/pickup` | `/drop` → ৬-অক্ষরের কোড → `/pickup <code>` | ওয়ান-টাইম সিক্রেট ডেড-ড্রপ ভল্ট |

### 🛠️ Utilities, Recon, TempMail & Social
| কমান্ড | ব্যবহার পদ্ধতি | কাজ |
| :--- | :--- | :--- |
| `/start` / `/help` / `/myid` / `/id` | `/help` \| `/help tinyasr` \| `/myid` | অটো-ডিসকভারি ইন্টারঅ্যাক্টিভ হেল্প মেনু ও প্রোফাইল/ID ভিউয়ার |
| `/stats` / `/ping` | `/stats` \| `/ping` | লাইভ API ল্যাটেন্সি, RAM, CPU, আপটাইম ও হার্ডওয়্যার মনিটর |
| `/dict` / `/wiki` / `/weather` / `/qr` / `/short` | `/weather Dhaka` \| `/qr https://cathaxor.com` | ডিকশনারি, উইকিপিডিয়া, লাইভ আবহাওয়া, HD QR কোড ও TinyURL শর্টনার |
| `/calc` / `/pass` / `/base64` / `/hash` / `/poll` / `/remind` | `/remind 15m Check server` \| `/calc (12*8)+4` | ক্যালকুলেটর, পাসওয়ার্ড, Base64, Hash, পোল ও রিমাইন্ডার |
| `/upload` / `/ssweb` / `/pinterest` / `/imgsearch` | ছবিতে রিপ্লাই করে `/upload` \| `/ssweb cathaxor.com` | ImgBB আপলোড, লাইভ ওয়েবসাইট স্ক্রিনশট, Pinterest ও HD ইমেজ গ্যালারি |
| `/site` / `/ip` / `/subdomains` / `/country` | `/site cathaxor.com` \| `/country Bangladesh` | ওয়েবসাইট/IP/সাব-ডোমেইন স্ক্যানার ও কান্ট্রি ইনফো |
| `/ghstalk` / `/igstalk` / `/ttstalk` | `/ghstalk CATHAXOR` \| `/igstalk abdullah_trzz` | GitHub, Instagram ও TikTok পাবলিক প্রোফাইল স্টকার |
| `/tempmail` / `/inbox` / `/read` | `/tempmail` → `/inbox <mail>` | ডিসপোজেবল টেম্পোরারি ইমেইল তৈরি ও ইনবক্স পড়া |
| `/encode` / `/obfuscate` / `/bin` / `/gen` / `/fake` / `/chat` | `/obf console.log('hi')` \| `/chat` | JS কোড Obfuscator, BIN/Test Card/Fake Info ও Anonymous Random Chat |

---

## ⚡ ৭. নতুন কমান্ড অ্যাড করার নিয়ম (Zero-Config Auto-Loader)

`index.js`-এ হাত না দিয়েই নতুন কমান্ড অ্যাড করা যায়:
1. শুধু `commands/` ফোল্ডারে নতুন `.js` ফাইল সেভ করুন (অথবা Web Code Studio / `/addcmd` ব্যবহার করুন)।
2. ০.৫ সেকেন্ডের মধ্যেই বট অটোমেটিক হট-লোড করে নেবে এবং কনসোলে স্ট্যাটাস দেখাবে; কোনো সিনট্যাক্স ভুল থাকলে বট ক্র্যাশ না করে লাইন নম্বরসহ এরর দেখাবে।
3. কোনো কমান্ড সাময়িকভাবে বন্ধ রাখতে ফাইলের নামের শুরুতে `_` লাগিয়ে দিন (যেমন `_img.js`) অথবা Web Dashboard-এর **Commands** ট্যাব থেকে ১ ক্লিকেই Off করুন।

---

## 🚀 ৮. দ্রুত সেটআপ গাইড (Self-Host / ARM64 / Pterodactyl + Cloudflare Tunnel)

```bash
git clone https://github.com/CATHAXOR/SuperBotTG.git
cd SuperBotTG
npm install
cp .env.example .env
# .env ফাইলে BOT_TOKEN, OWNER_ID, PORT, APP_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD বসান
# (অপশনাল) ফ্রি AI-এর জন্য .env-এ GROQ_API_KEY, COHERE_API_KEY, CLOUDFLARE_API_TOKEN & CLOUDFLARE_ACCOUNT_ID দিন
# (অপশনাল) ফাস্টার Telegram রাউটিংয়ের জন্য TELEGRAM_API_BASE সেট করতে পারেন
npm start
```

> 💡 **Pterodactyl / NETHIVO + Cloudflare Tunnel:** Cloudflare Zero Trust ➜ Public Hostname-এ Service `HTTP` → `<Server-Local-IP>:<PORT>` সেট করুন এবং Live SSE কনসোলের জন্য **HTTP2 Origin** `Off` রাখুন।

---

## ❓ সাধারণ প্রশ্নাবলি (FAQ — Telegram Bot Self-Hosting)

<details>
<summary><b>Node.js-এ সেরা ফ্রি ওপেন-সোর্স অল-ইন-ওয়ান টেলিগ্রাম বট কোনটি?</b></summary>
<br/>
<b>SuperBotTG</b> একটি ১০০% ফ্রি ও ওপেন-সোর্স (MIT License) Node.js Telegram Multi-Bot Platform, যেখানে ১২২+ বিল্ট-ইন কমান্ড, মডার্ন ওয়েব ড্যাশবোর্ড, আনলিমিটেড সাব-বট হোস্টিং, ১০০% অফলাইন TinyASR ভয়েস-টু-টেক্সট, AI Studio, Photo OCR সলভার, YouTube/Facebook/TikTok ডাউনলোডার, গ্রুপ অটো-মডারেশন ও TG File Store একসাথে দেওয়া আছে।
</details>

<details>
<summary><b>পাবলিক IP ছাড়াই কি নিজের সার্ভারে আনলিমিটেড টেলিগ্রাম সাব-বট চালানো যাবে?</b></summary>
<br/>
হ্যাঁ! যেকোনো VPS, Proxmox, Orange Pi / Raspberry Pi (ARM64), NETHIVO বা Pterodactyl Node.js 22/24 প্যানেলে বট চালিয়ে ফ্রি <b>Cloudflare Tunnel</b> দিয়ে ডোমেইনে লাইভ করতে পারবেন। সব সাব-বট টোকেন <code>AES-256-GCM</code> এনক্রিপ্টেড থাকে।
</details>

---

## 👤 ডেভেলপার ও যোগাযোগ

* 🌐 **Website:** [cathaxor.com](https://cathaxor.com)
* 📸 **Instagram:** [@abdullah_trzz](https://instagram.com/abdullah_trzz)
* 💻 **GitHub:** [@CATHAXOR](https://github.com/CATHAXOR)

---

## 📄 License

এই প্রজেক্টটি **MIT License**-এর অধীনে ওপেন সোর্স। বিস্তারিত জানতে [LICENSE](./LICENSE) দেখুন।

---

## 🏷️ Tags & Hashtags

`#TelegramBot` `#BanglaTelegramBot` `#TelegramMultiBot` `#NodejsTelegramBot` `#TelegramBotDashboard` `#OpenSourceTelegramBot` `#TelegramGroupBot` `#TelegramDownloaderBot` `#YouTubeDownloaderBot` `#FacebookDownloaderBot` `#TikTokDownloaderBot` `#TelegramFileStore` `#TelegramAIBot` `#OfflineVoiceToText` `#TinyASR` `#SelfHostedTelegramBot` `#PterodactylBot` `#CloudflareTunnel` `#SuperBotTG` `#CatHaxor`
