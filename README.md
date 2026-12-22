# 🌱 Bele Mitra (ಬೆಳೆ ಮಿತ್ರ) — Farmer's Friend

**Bele Mitra** is an AI-powered agricultural companion app built for farmers in Karnataka and across India, providing live APMC mandi prices, hyperlocal weather forecasts, crop advisory, and farm record tracking in **English** and **Kannada (ಕನ್ನಡ)**.

---

## 📲 Download & Live App

* **Android App (APK):** [Download Latest Release (v1.3.0)](https://https://github.comsamxkhxn09-debug/bele-mitra/releases/latest)
* **Live Web App:** [Open Bele Mitra Web](https://onrender.com)

---

## ✨ Key Features

* **Live APMC Market Prices:** Real-time daily minimum, maximum, and modal mandi rates powered by the Government of India's Open Government Data (`data.gov.in` / Agmarknet) API with automatic offline caching and native fallback.
* **Bilingual Support (English & ಕನ್ನಡ):** Instant language toggle across market rates, weather advisories, and farming tools.
* **Hyperlocal Weather & Spray Advisories:** Real-time temperature, humidity, wind, and rainfall forecasts tailored to your district.
* **Farm Diary & Expense Tracker:** Log sowing dates, fertilizer usage, irrigation schedules, and harvest yields.
* **AI Crop Assistant:** Grounded agricultural guidance for pest management, soil health, and seasonal crop planning.

---

## 🛠️ Tech Stack

* **Frontend:** React, TypeScript, Tailwind CSS, Vite
* **Mobile Wrapper:** Capacitor (Android APK + Native `CapacitorHttp`)
* **Backend:** Node.js, Express (`server.ts`) hosted on Render
* **APIs:** Open Government Data (`api.data.gov.in` Agmarknet), Open-Meteo, Google Gemini

---

## 🚀 Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com
   cd bele-mitra
   ```
2. Install dependencies and configure environment variables:
   ```bash
   npm install
   cp .env.example .env
   ```
3. Add your `DATA_GOV_API_KEY` and `GEMINI_API_KEY` inside `.env`, then start the server:
   ```bash
   npm run start
   ```
