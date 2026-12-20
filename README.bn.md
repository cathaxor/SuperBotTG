<div align="center">

# ⚡ SuperBotTG

**মডুলার টেলিগ্রাম মাল্টি-বট প্ল্যাটফর্ম ও মডার্ন ওয়েব ড্যাশবোর্ড**

[![Version](https://img.shields.io/badge/Version-v3.0.0%20Stable-22d3ee?style=for-the-badge)](https://github.com/CATHAXOR/SuperBotTG/releases/tag/v3.0.0)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2024%20Ready-34d399?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-818cf8?style=for-the-badge)](./LICENSE)

[![Website](https://img.shields.io/badge/Website-cathaxor.com-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cathaxor.com)
[![Instagram](https://img.shields.io/badge/Instagram-@abdullah__trzz-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/abdullah_trzz)
[![GitHub](https://img.shields.io/badge/GitHub-CATHAXOR-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/CATHAXOR)

<br/>

🌐 **ভাষা পরিবর্তন করুন:** **[English](./README.md)** &nbsp;|&nbsp; **বাংলা (Bengali)**

</div>

---

**SuperBotTG** হলো একটি সম্পূর্ণ, প্রোডাকশন-রেডি টেলিগ্রাম মাল্টি-বট প্ল্যাটফর্ম, যার সাথে রয়েছে প্রিমিয়াম **Obsidian Dark Glassmorphism ওয়েব ড্যাশবোর্ড**। কোনো লাইসেন্স ছাড়াই আপনি এটি নিজের VPS, Proxmox বা Pterodactyl Panel (Node.js 24)-এ ফ্রি সেলফ-হোস্ট করতে পারবেন — অথবা Cloudflare Tunnel ব্যবহার করে নিজের সার্ভারে আনলিমিটেড কাস্টমাইজেবল **Sub-Bot** হোস্ট করতে পারবেন।

---

## ✨ প্রধান ফিচারসমূহ

### 🤖 মাল্টি-বট ইঞ্জিন ও মোবাইল-ফ্রেন্ডলি ওয়েব ড্যাশবোর্ড
* **আনলিমিটেড পার্সোনাল Sub-Bot:** ইউজাররা ওয়েব ড্যাশবোর্ডে অ্যাকাউন্ট খুলে শুধুমাত্র তাদের **Telegram User ID** আর **Bot Token** দিলেই নিজের পার্সোনাল বট চালু করতে পারবে — কোনো লাইসেন্স কী লাগবে না।
* **প্রিমিয়াম আইকন-ভিত্তিক UI:** ইমোজি ছাড়া ক্লিন **Lucide SVG Icons**, Obsidian ডার্ক গ্লাস ডিজাইন, স্মুথ অ্যানিমেশন এবং ফোনের জন্য ডেডিকেটেড **বটম নেভিগেশন বার**।
* **ফুল বট কাস্টমাইজেশন:** বটের নাম, কাস্টম ফুটার, গ্রুপ ওয়েলকাম মেসেজ, অ্যান্টি-লিংক এবং অটো-ডাউনলোডার ওয়েব থেকেই কাস্টমাইজ করা যায়।
* **লাইভ কমান্ড On/Off ম্যানেজার:** বটের ৬৬+ অটো-ডিটেক্টেড কমান্ড ১ ক্লিকেই চালু বা বন্ধ করা যায় (বন্ধ করা কমান্ড `/help` থেকেও লুকিয়ে যায়)।
* **কাস্টম কমান্ড বিল্ডার:** ওয়েব ড্যাশবোর্ড থেকেই নতুন `/command` বানানো যায় — `{name}`, `{username}`, `{uid}`, `{botName}`, `{date}` ভেরিয়েবল, ফটো URL ও ইনলাইন বাটনসহ।
* **লাইভ SSE কনসোল টার্মিনাল:** রিয়েল-টাইম রঙিন কনসোল লগ (Cloudflare Tunnel-এর জন্য ১৫ সেকেন্ডে অটো keepalive heartbeat সহ)।
* **AES-256-GCM এনক্রিপ্টেড টোকেন:** সব সাব-বটের টোকেন `AES-256-GCM` দিয়ে এনক্রিপ্ট করা থাকে — কখনোই প্লেইনটেক্সটে সংরক্ষণ বা API/লগে দেখানো হয় না।
* **আলাদা ডাটা ও ১-ক্লিক ZIP ব্যাকআপ:** প্রতিটি বটের ডাটা আলাদা `data/bots/<botId>/` ফোল্ডারে থাকে এবং ইউজাররা নিজের বটের ব্যাকআপ ZIP ডাউনলোড করতে পারে।

### 🛡️ হোস্ট সুপারঅ্যাডমিন প্যানেল (Admin Panel)
* **লাইভ টেলিমেট্রি:** বর্তমানে **কয়টা বট অনলাইন আছে**, মোট বট, রেজিস্টার্ড অ্যাকাউন্ট, RAM ও Node.js স্ট্যাটাস এক নজরে দেখা যায়।
* **সেন্ট্রাল কন্ট্রোল:** যেকোনো বট Start / Stop / Restart / Delete করা এবং ওয়েব ইউজার Ban / Unban করা।
* **গ্লোবাল মেইনটেনেন্স / লোডশেডিং ব্যানার:** ১ ক্লিকে লগইন ও ড্যাশবোর্ডে নোটিশ ব্যানার চালু/বন্ধ করা যায়।
* **Git-ছাড়াই GitHub ZIP আপডেটার:** **Pterodactyl Panel (Node.js 24)** ও VPS-এর জন্য ১-ক্লিক ZIP আপডেট — `.env` ও `data/` অক্ষত রেখে শুধু কোড ফাইল আপডেট করে।

### 📦 বিল্ট-ইন বট কমান্ড সুইট (৬৬+ কমান্ড)
* **অটো-ডিটেক্ট মিডিয়া ডাউনলোডার:** চ্যাটে যেকোনো **YouTube ভিডিও, YouTube Shorts**, Facebook, Instagram বা TikTok লিংক দিলেই অটোমেটিক ডাউনলোড হয়ে যাবে (`/yt`, `/yta`, `/fbdl`, `/tikdl`, `/spo`, `/dl`)।
* **সম্পূর্ণ গ্রুপ মডারেশন সুইট (২০+ কমান্ড):** `/welcome`, `/antilink`, `/kick`, `/ban`, `/unban`, `/mute`, `/unmute`, `/warn` (৩ ওয়ার্নিংয়ে অটো ১ ঘণ্টা মিউট), `/unwarn`, `/warns`, `/pin`, `/unpin`, `/del`, `/purge`, `/promote`, `/demote`, `/lock`, `/unlock`, `/rules`, `/groupinfo`।
* **টেলিগ্রাম ফাইল স্টোর (TG File Store):** `/store`, `/get`, `/fileinfo`, `/myfiles`, `/delfile` — যেকোনো ফাইল সেভ করে স্থায়ী **১২-ক্যারেক্টার SHA-256 Hash** ও ডাইরেক্ট শেয়ার লিংক (`?start=file_<HASH>`)।
* **AI ও ডেইলি ইউটিলিটি:** `/gpt`, `/gem`, `/prp`, `/flux`, `/deepimg`, `/sora`, `/img`, `/upload` (ImgBB), `/tts`, `/text2voice`, `/qr`, `/short`, `/tr`, `/dict`, `/weather`, `/ip`, `/encode`, `/obfuscate`, `/tempmail`, `/chat`, `/ping`, `/stats`, `/broadcast`, `/userlist`, `/myid`।
* **অটো-রিডিং হেল্প মেনু (`/help`, `/start`):** বটের সব সক্রিয় ও কাস্টম কমান্ড নিজে থেকেই পড়ে ক্যাটাগরি বাটন, বর্ণনা ও উদাহরণসহ দেখায়।
* **বাধ্যতামূলক সিকিউরিটি ও আপডেট অ্যালার্ট (`security/gban.js`):** গ্লোবাল ব্যান সুরক্ষা এবং গিটহাবে নতুন আপডেট পুশ হলেই সবার কনসোলে অটো ওয়ার্নিং ও চেঞ্জ হওয়া ফাইলের লিস্ট।

---

## 🚀 দ্রুত সেটআপ গাইড (Self-Hosting)

### ১. রিপোজিটরি ক্লোন বা ডাউনলোড করুন
```bash
git clone https://github.com/CATHAXOR/SuperBotTG.git
cd SuperBotTG
npm install
```

### ২. `.env` ফাইল কনফিগার করুন
`.env.example` কপি করে `.env` বানান এবং আপনার তথ্য বসান:
```bash
cp .env.example .env
```

| ভেরিয়েবল | বিবরণ |
| :--- | :--- |
| `BOT_TOKEN` | `@BotFather` থেকে পাওয়া আপনার মেইন বটের টোকেন |
| `OWNER_ID` | আপনার টেলিগ্রাম ইউজার আইডি (`@userinfobot` থেকে পাবেন) |
| `PORT` | ওয়েব ড্যাশবোর্ডের পোর্ট (Pterodactyl-এ `SERVER_PORT` অটো ধরে নেয়) |
| `APP_SECRET` | AES-256-GCM এনক্রিপশন ও সেশনের জন্য ৬৪-ক্যারেক্টার র‍্যান্ডম সিক্রেট |
| `ADMIN_USERNAME` | ওয়েব অ্যাডমিন প্যানেলের সুপারঅ্যাডমিন ইউজারনেম |
| `ADMIN_PASSWORD` | ওয়েব অ্যাডমিন প্যানেলের শক্তিশালী পাসওয়ার্ড |
| `GITHUB_REPO` | ডিফল্ট `CATHAXOR/SuperBotTG` (আপডেট চেকার ও ZIP আপডেটার) |
| `GBAN_URL` | বাধ্যতামূলক সিকিউরিটি ও আপডেট ফিড URL (এটি রিমুভ করবেন না) |
| `IMGBB_API_KEY` | `/upload` কমান্ডের জন্য ImgBB API কী (অপশনাল) |

### ৩. বট ও ড্যাশবোর্ড চালু করুন
```bash
npm start
```
এরপর ব্রাউজারে `http://localhost:3000` (অথবা আপনার সেট করা পোর্ট/ডোমেইন) ওপেন করে সুপারঅ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন।

---

## ☁️ Pterodactyl Panel (Node.js 24) + Cloudflare Tunnel সেটআপ

কোনো পাবলিক IP ছাড়াই নিজের ডোমেইনে হোস্ট করুন:

1. আপনার **Pterodactyl Node.js 24** সার্ভারে ফাইলগুলো আপলোড করুন (`node_modules/` বাদে)।
2. `/home/container/.env` ফাইল তৈরি করে আপনার টোকেন ও কনফিগ দিন।
3. Startup Command হিসেবে দিন:
   ```bash
   chmod -R u+rwX /home/container 2>/dev/null || true; if [ -f /home/container/package.json ]; then /usr/local/bin/npm install --omit=dev; fi; /usr/local/bin/node /home/container/index.js
   ```
4. **Cloudflare Zero Trust ➜ Networks ➜ Tunnels ➜ Public Hostname**-এ গিয়ে অ্যাড করুন:
   * **Domain:** `bot.yourdomain.com`
   * **Service Type:** `HTTP`
   * **URL:** `<আপনার-লোকাল-সার্ভার-IP>:<SERVER_PORT>`
   * HTTP Settings থেকে `HTTP2 Origin` **Off** রাখুন যাতে লাইভ কনসোল স্ট্রিম স্মুথ চলে।

---

## 👤 ডেভেলপার ও যোগাযোগ

* 🌐 **ওয়েবসাইট:** [cathaxor.com](https://cathaxor.com)
* 📸 **ইনস্টাগ্রাম:** [@abdullah_trzz](https://instagram.com/abdullah_trzz)
* 💻 **গিটহাব:** [@CATHAXOR](https://github.com/CATHAXOR)

---

## 📄 লাইসেন্স

এই প্রজেক্টটি **MIT License**-এর অধীনে উন্মুক্ত। বিস্তারিত জানতে [LICENSE](./LICENSE) দেখুন।
