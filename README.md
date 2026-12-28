# EATHER AI – Intelligence Beyond Limits

A complete, futuristic, user-focused all-in-one AI platform built with **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma ORM**, and a **Liquid Glass UI** featuring Dark Mode and Light Mode, animated aurora gradients, floating galaxy particles, and an interactive 3D neural orb.

> **Strictly User-Focused:** There is **no admin dashboard**, **no admin login**, **no admin registration**, and **no admin panel** anywhere in this codebase. All backend integrations are configured strictly via server-side environment variables.

---

## Included Features

- **Authentication & Security:**
  - Continue with Google (real OAuth 2.0 + CSRF state JWT)
  - Continue with Apple (real OIDC + ES256 client secret + `form_post` callback)
  - Continue with Email: registration with `bcryptjs` password hashing, CSPRNG 6-digit email OTP verification (HMAC-SHA256 hashed, 5-minute expiry, 60-second resend countdown, 5-attempt limit), Remember Me sessions, Forgot/Reset Password with OTP, and optional two-step email verification (2FA).
- **Main AI Chat Interface (`/chat`):**
  - Collapsible Liquid Glass sidebar (New Chat, Search `Ctrl+K`, Pinned Chats, Chat History, Archived Chats, AI Studio, Explore AI, Custom Assistants, Team Workspaces, Subscription, Settings, Notifications, Theme Toggle, Install EATHER AI).
  - Real-time SSE streaming responses, Stop Generating, Regenerate, Edit & Resend, Copy, Markdown, GFM tables, KaTeX math, syntax highlighting with Code Copy button, timestamps, Temporary Chat mode, and revocable Share Links (`VIEW` / `CONTINUE`).
  - Branded Model Selector: **Eather Fast**, **Eather Smart**, **Eather Pro**, **Eather Reasoning**, **Eather Creative**, and **Eather Vision** mapped cleanly to authorized backend APIs (Gemini, OpenAI, or Anthropic).
  - File uploads (PDF, DOCX, XLSX, CSV, TXT, code, images/screenshots), Web Search toggle, Deep Research toggle (zero fabricated citations!), microphone speech input & read-aloud TTS.
- **10 Dedicated AI Studio Workspaces & Explore AI (`/explore`, `/studio/*`):**
  - AI Image Generator (`/studio/image`)
  - AI Video Generator (`/studio/video`)
  - AI Presentation Maker (`/studio/presentations`) — **real PPTX & PDF export**
  - AI Document Studio (`/studio/documents`) — **real PDF, DOCX, MD & TXT export**
  - AI Coding Assistant (`/studio/code`) — with sandboxed HTML live preview & file download
  - AI Research Assistant (`/studio/research`) — live cited web search & saved notes
  - AI PDF Analyzer (`/studio/pdf`) — server-side PDF/DOCX/XLSX text extraction & Q&A
  - AI Voice Assistant (`/studio/voice`) — browser STT/TTS + optional OpenAI Whisper/TTS
  - AI Learning Assistant (`/studio/learning`) — interactive graded quizzes, flip flashcards, vocab decks & step-by-step tutoring
  - AI Productivity (`/studio/productivity`) — meeting notes, email replies, 7-day planners & TL;DRs
- **Custom AI Assistants (`/assistants`):** Create, edit, delete, privately share, and chat with custom personas.
- **Subscriptions & Billing (`/subscription` / `/pricing`):** Free, Plus, Pro, and Business plans with Monthly/Yearly toggle, server-enforced quotas, billing history, and verified Stripe & Razorpay webhook handlers (paid plans are never activated from a frontend click).
- **Team Workspaces (`/workspaces`):** Business plan owners can create workspaces, invite members (with email/copyable link), assign workspace-scoped roles (`OWNER`, `EDITOR`, `MEMBER`), share conversations & assistants, and inspect Recharts monthly usage analytics.
- **Global Search (`/search` & `Ctrl+K`):** Search across conversations, messages, documents, assistants, images, videos, and presentations with filters & sorting.
- **User Account Dashboard & Settings (`/settings`):** Profile & avatar upload, Dark/Light theme, animated background toggle, multi-language UI (EN/ES/FR/HI/JA), notifications, custom AI instructions, privacy, change password, 2FA toggle, active session revocation, JSON data export, and account deletion.
- **Installable PWA:** `public/manifest.json`, `public/sw.js`, generated icons (`public/icons/`), `/offline` fallback page, and native `beforeinstallprompt` + iOS Add-to-Home-Screen guide.

---

## Quick Start

1. **Install dependencies** (already done if cloned/built here):
   ```bash
   npm install
   ```
2. **Environment variables:**
   Copy `.env.example` to `.env` and fill in your random `SESSION_SECRET` / `OTP_SECRET` and any authorized provider keys you want enabled:
   - AI LLM / Vision: `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`
   - Web Search / Research: `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, or `SERPER_API_KEY`
   - Image Generation: `OPENAI_API_KEY`, `GEMINI_API_KEY` (Imagen), or `REPLICATE_API_TOKEN`
   - Video Generation: `RUNWAY_API_KEY`, `LUMA_API_KEY`, or `REPLICATE_API_TOKEN`
   - Email OTP Delivery: `RESEND_API_KEY` **or** `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` + `EMAIL_FROM`
   - OAuth: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and/or `APPLE_CLIENT_ID` / `APPLE_TEAM_ID` / `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY`
   - Payments: `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_*` and/or `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET`
3. **Database setup:**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
4. **Run locally:**
   ```bash
   npm run dev
   ```
   Or build for production:
   ```bash
   npm run build
   npm start
   ```

## Production Database (PostgreSQL)

SQLite (`file:./dev.db`) works out-of-the-box with zero external setup. To deploy with PostgreSQL, change `provider = "sqlite"` to `provider = "postgresql"` in `prisma/schema.prisma`, update `DATABASE_URL`, and run `npx prisma db push && npm run db:seed`.

## OAuth Callback & Webhook URLs

- Google OAuth callback: `{NEXT_PUBLIC_APP_URL}/api/auth/oauth/google/callback`
- Apple Sign In callback: `{NEXT_PUBLIC_APP_URL}/api/auth/oauth/apple/callback`
- Stripe Webhook endpoint: `{NEXT_PUBLIC_APP_URL}/api/billing/stripe/webhook`
- Razorpay Webhook endpoint: `{NEXT_PUBLIC_APP_URL}/api/billing/razorpay/webhook`

