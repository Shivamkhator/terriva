# 🌸 Terriva by SkyBee

**Terriva** is a privacy-first, data-driven **Progressive Web App (PWA)** for menstrual cycle tracking.
It helps users log periods and daily flow, predicts upcoming cycles, visualizes cycle phases and fertility windows, answers personal cycle questions via a RAG-powered AI assistant, protects health data with WebAuthn passkeys and AES-256-GCM encryption, and sends automated reminders.

---

## ✨ Features

* 🩸 **Period Tracking** — Log start & end dates of cycles with debounced autosave and range validation
* 📊 **Daily Flow Logging** — Track flow intensity on a 0–3 scale (`None`, `Light`, `Medium`, `Heavy`/`High`) with interactive sliders and preset chips
* 🔮 **Cycle Predictions** — Predict next period using historical averages with custom baseline defaults as fallback
* 📈 **Insights & Analytics**
  * Animated cycle phase progress ring (`Menses`, `Follicular`, `Ovulation`, `Luteal`, and late-day indicator)
  * Interactive **Fertility Timeline** showing last period (dark red), fertile window (green), today's marker, and next predicted period (bright red)
  * Regularity score & health pattern notices
  * Daily phase-aware **Today's Insight**
* 🧠 **Your Assistant (AI + RAG)**
  * Context-aware Q&A inside `/insights` grounded in your tracked periods and daily flows
  * Powered by Gemini (`gemini-2.5-flash`) + PostgreSQL `pgvector` embeddings (`gemini-embedding-001`)
  * Embeddings are automatically updated on edits and deleted when records or cycle data are wiped
* 👤 **Profile & Safety Controls**
  * Tabbed **Account** & **Customize** views with deterministic `Blobatar` avatars
  * Account stats grid (`Logged Periods`, `Logged Flows`, `Passkey Lock`)
  * Custom baseline cycle/period lengths with clinical-range warnings and browser-local **Customize Lock** & **Reminders Lock** toggles
  * Hold-to-confirm **Logout** (1.2s) and **Delete Data** (4s, wiping periods, flows, insights, and embeddings while preserving your account)
* 📬 **Automated Email Reminders**
  * Sent **2 days before** predicted periods via daily Vercel cron
* 📉 **Visual Charts**
  * Current-month flow intensity bar chart & historical period length trend line chart
* 📱 **Progressive Web App & Fluid Mobile UI**
  * Installable on mobile & desktop with Workbox service worker
  * WebGL2 `GooeyNav` mobile bottom bar, `WakeSlider`, `JellyRadio`, `HoldButton`, and route loading skeletons
* 🔐 **Privacy-First**
  * Auth-protected APIs, JWT sessions, AES-256-GCM encrypted user fields, WebAuthn Passkey Lock, and zero third-party analytics

---

## 🧠 Tech Stack

| Category | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router) |
| UI & Styling | React 19, Tailwind CSS v4, Radix UI, Lucide Icons |
| Auth | NextAuth (Email Magic Link + Google OAuth, JWT + Encrypted Adapter) |
| Biometrics / Lock | WebAuthn Passkeys (`@simplewebauthn/browser`, `@simplewebauthn/server`) |
| AI & Vector Search | Google Gemini (`@google/generative-ai`), PostgreSQL `pgvector` |
| Database & ORM | PostgreSQL, Prisma v7 (`@prisma/adapter-pg` + `pg`) |
| Charts | Chart.js + `react-chartjs-2` |
| Animations & Avatars | Motion (`motion` + `framer-motion`), WebGL2 (`GooeyNav`), `@blobatar/react` |
| PWA | `next-pwa` + Workbox |
| Emails | Nodemailer |
| Dates | `date-fns` |
| Package Manager | Bun |

---

## 🏗️ Architecture Overview

Terriva follows a **layered full-stack architecture**:

```
Browser (PWA)
 ├── Landing Page (/)
 ├── Dashboard (/dashboard)
 ├── Insights & Your Assistant (/insights)
 └── Profile & Preferences (/profile)
        ↓
Server Components + Next.js Cache (unstable_cache + tag revalidation)
        ↓
Next.js API Routes
 ├── Auth & Passkeys (/api/auth, /api/passkey)
 ├── Periods & Daily Flow (/api/periods, /api/flows)
 ├── Insights & AI Assistant (/api/insights, /api/ai/chat)
 ├── User Preferences & Data Wipe (/api/user/me, /api/user/email-preference, /api/user/data)
 └── Daily Reminder Cron (/api/cron/period-reminder)
        ↓
Business Logic & Security Layer
 ├── Cycle Calculations & Predictions (lib/cycleInsights.ts)
 ├── RAG Embeddings & Vector Search (lib/embeddings.ts)
 └── AES-256-GCM Encryption & Hashing (lib/crypto.ts, lib/encryptedAdapter.ts)
        ↓
Prisma ORM (PrismaPg)
        ↓
PostgreSQL + pgvector
```

---

## 🔐 Authentication & Security

* **Email Magic Link** (10-minute expiry) & **Google OAuth 2.0**
* **JWT Session Strategy** backed by a custom **`EncryptedPrismaAdapter`** (`lib/encryptedAdapter.ts`)
* **Encryption at Rest:** User emails and names are encrypted with **AES-256-GCM** (`emailEnc`, `nameEnc`) and queried via **SHA-256** hashes (`emailHash`, `providerAccountIdHash`) using keys derived from `NEXTAUTH_SECRET`
* **WebAuthn Passkey Lock:** Protects `/dashboard`, `/insights`, and `/profile` in production via `PasskeyGuard` and signed `HttpOnly` unlock cookies (`terriva_passkey_unlock`, 4-hour TTL; bypassed in `development`)
* **Browser-Local Locks:** Optional lock cookies for `Reminders` and `Customize` settings on Profile
* **User-Controlled Data Wipe:** `DELETE /api/user/data` wipes all `Period`, `DailyFlow`, `CycleInsight`, and `Embedding` rows in a single transaction, alongside cascade deletes on account removal

---

## 🗄️ Database Models

Defined in `prisma/schema.prisma` (with PostgreSQL `vector` extension):

* **User** — Encrypted profile fields, email notification preference, and baseline cycle/period lengths
* **Account**, **Session**, **VerificationToken** — NextAuth credentials and tokens
* **Period** — Start & end dates per user
* **DailyFlow** — Daily flow intensity (0–3) per user
* **CycleInsight** — Precomputed cycle/period averages, next predicted period date, and reminder timestamp
* **Embedding** — `vector(3072)` embeddings for `period` and `flow` records used by `Your Assistant`
* **Passkey**, **PasskeyChallenge** — WebAuthn credentials and active challenges

---

## 📊 Core Business Logic

* **Cycle length** calculated from historical period start dates (falling back to Profile baseline defaults until 2+ cycles are logged)
* **Period length** calculated from completed periods (falling back to Profile baseline defaults until 1+ completed period is logged)
* **Next period prediction** & **fertility window** (`ovulationDay = cycleLength - 14`, fertile days `-4` to `+1`)
* **Regularity score** based on cycle-length standard deviation (unlocked after 3+ cycles)
* **Health warnings** for atypical cycle/period lengths or frequent heavy flow days
* Logic lives in:

```
lib/cycleInsights.ts
```

---

## 📬 Email Reminder System

* Daily cron job configured in `vercel.json` (`30 6 * * *` → `/api/cron/period-reminder`)
* Sends reminder **2 days before** predicted periods
* User-controlled notification toggle (`emailNotifications`)
* Idempotent delivery guarded by `lastPeriodReminderSent`

---

## 📱 Progressive Web App (PWA)

* Install prompt on supported browsers (`usePWAInstall` + `InstallPrompt`)
* Service worker powered by Workbox (`next-pwa`, disabled in `development`)
* Manifest with app icons & theme colors

---

## 🚀 Getting Started

### 1️⃣ Clone the repo

```bash
git clone https://github.com/Shivamkhator/terriva.git
cd terriva
```

### 2️⃣ Install dependencies

```bash
bun install
```

### 3️⃣ Environment variables

Create `.env`:

```env
DATABASE_URL=postgresql://...
NEXTAUTH_SECRET=your_secret
NEXTAUTH_URL=http://localhost:3000

EMAIL_SERVER_HOST=smtp.example.com
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=your_smtp_user
EMAIL_SERVER_PASS=your_smtp_password
EMAIL_FROM=Terriva <noreply@example.com>

GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GEMINI_API_KEY=...

NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

> **Note:** Ensure the `pgvector` extension is enabled on your PostgreSQL database (`CREATE EXTENSION IF NOT EXISTS vector;`). Also note that `lib/webauthn.ts` configures `rpID` and `origin` for `localhost:3000` in development and `terriva.vercel.app` in production—update it if deploying passkeys to a custom domain.

### 4️⃣ Prisma setup

```bash
bunx prisma migrate dev
bunx prisma generate
```

### 5️⃣ Run locally

```bash
bun dev
```

---

## 📂 Project Structure

```
app/
 ├── (auth)/
 │    ├── login/          # Email magic link & Google OAuth sign-in
 │    ├── check-email/    # Magic link confirmation & resend
 │    └── loading.tsx     # Auth route skeleton
 ├── (site)/
 │    ├── page.tsx        # Landing page & initial dashboard redirect
 │    ├── dashboard/      # Period & daily flow tracking
 │    ├── insights/       # Charts, fertility timeline, predictions & Your Assistant
 │    ├── profile/        # Account stats, locks, baseline customization & data controls
 │    └── loading.tsx     # Route loading skeletons
 ├── api/                 # Auth, passkey, periods, flows, insights, AI chat, user & cron routes
 └── layout.tsx           # Root layout, fonts, PWA prompt & providers

components/
 ├── Navbar.tsx           # Responsive desktop bar + WebGL2 GooeyNav mobile bar
 ├── PasskeyGuard.tsx     # Production biometric unlock gate
 ├── UnlockScreen.tsx     # WebAuthn registration & verification UI
 ├── CircularProgressBar.tsx
 ├── FlowChart.tsx
 ├── LineChart.tsx
 └── ui/                  # GooeyNav, HoldButton, JellyRadio, WakeSlider & Radix primitives

lib/
 ├── auth.ts              # NextAuth config
 ├── crypto.ts            # AES-256-GCM encryption & SHA-256 hashing
 ├── encryptedAdapter.ts  # Encrypted Prisma adapter
 ├── cycleInsights.ts     # Cycle calculations & predictions
 ├── embeddings.ts        # Gemini embeddings & pgvector search/cleanup
 ├── gemini.ts            # Gemini client
 ├── userData.ts          # Cached server queries & tag revalidation
 ├── passkeyCookie.ts     # Signed HttpOnly passkey unlock cookie helpers
 ├── passkeyLock.ts       # Client passkey lock state
 ├── webauthn.ts          # RP ID & origin config
 └── prisma.ts            # Prisma v7 + pg Pool client
```

---

## ⚠️ Disclaimer

Cycle predictions, fertility estimates, health notices, and **Your Assistant** responses are informational only and do not constitute medical advice. Consult a qualified healthcare professional for persistent or severe symptoms.

---

## 🧑‍💻 Author

Software Engineer
GitHub: [@Shivamkhator](https://github.com/Shivamkhator)

---

## 📄 License

MIT License — free to use, modify, and distribute.
