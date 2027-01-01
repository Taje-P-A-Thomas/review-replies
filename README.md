# AI Review Reply Assistant

![CI](https://github.com/Taje-P-A-Thomas/review-replies/actions/workflows/ci.yml/badge.svg)

Drafts on-brand replies to a local business's Google reviews. The owner sets the business's voice once (how it sounds, its policies, phrases it never uses), picks a tone and length, and Claude writes a reply that answers what the customer actually said. Complaints about health, safety or staff are flagged for the owner to handle personally, and risky wording is caught before anything goes public.

Part of Tajé Thomas's AI portfolio. Designed and Developed by Tajé Pierre André Thomas. Powered by Claude.

**Live demo:** https://taje-review-replies.vercel.app  
**Portfolio pillar:** AI & Software Systems  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

## Screenshots

![Google reviews waiting for a reply, with the average rating](docs/screenshots/home.jpg)
_Google reviews waiting for a reply, with the average rating._

![A drafted reply with tags, a risk check and a note for the owner](docs/screenshots/reply.jpg)
_A drafted reply with tags, a risk check and a note for the owner._

![The account panel for the shared demo account](docs/screenshots/account.jpg)
_The account panel for the shared demo account._

The demo business is Riverside Jerk Shack in Port Antonio, a fictional jerk centre with eight sample reviews: glowing, mixed, a long wait, a food-safety complaint, a stars-only rating, and one review that tries to give the AI instructions.

## How it works

- Each reply is one Claude call with structured output: sentiment, topics, language, whether the owner should step in (and why), whether the review looks suspicious, the reply, a shorter alternative, and a private tip for the owner.
- Tone (warm, professional, playful, concise), length and three switches (invite back, sign-off, contact details for complaints) change the prompt.
- The prompt never lets a reply promise refunds or freebies, admit or deny fault on health claims, or argue with the customer. Review text is treated as data, so instructions hidden in a review are ignored.
- The server double-checks every reply: money or freebie promises, legal-sounding wording, phrases from the never-say list, links, and length. Those show as pills above the reply.
- "Draft all unanswered" works through up to 10 reviews in one go.
- The owner edits, copies and marks a reply as posted. Nothing is posted automatically.
- Owners can paste in real reviews from Google or any other site.

## Posting to Google for real

The Google Business Profile API can list reviews and post replies (`accounts.locations.reviews.list` and `updateReply`). It needs the business owner to approve API access for their profile and sign in with Google (OAuth). A sensible upgrade is to pull new reviews every hour, draft replies, and post only the ones the owner approves.

## Demo mode and shared interface

- **Works without a key.** `GET /api/ai-status` tells the page whether `ANTHROPIC_API_KEY` is set. Without it, the header shows "Demo mode", a short note explains that the AI steps are paused, and any AI button opens a friendly explanation instead of a bare error.
- **All 11 apps menu** in the header links every live demo in the portfolio.
- **Look and feel:** a slow-moving light in the hero, cards that fade in and light up under the pointer, phone-safe layouts, and a footer linking the other apps. The shared files are `public/ui.js` and the stylesheets `public/base.css`, `controls.css`, `visuals.css`, `status.css` and `footer-and-access.css`, loaded in that order.

## Quality pass (December 22, 2026)

Every page scores 99 to 100 in Google Lighthouse for performance, accessibility, best practices and SEO on phone and desktop. The font is self-hosted, each page has a description, share preview and its own icon, the app menu works by keyboard with a "Skip to the app" link, unknown addresses get a friendly 404 page, and `vercel.json` adds security headers.

## Accounts

The **Sign in** button in the header opens a small dialog: sign in, create an account with an email and password, or **Try the demo account** in one tap.

- **Signed out** works as before: the shared demo data, cleared at midnight Jamaica time.
- **With your own account** the app saves their own business profile, the reviews they add and the replies they save to your account, with no daily reset. Only you can see or change it. You can delete the account and everything in it from the account panel.
- **The demo account** is shared by every visitor who taps it and uses the live demo data. It can look at owner views but not change them.
- AI limits don't change when you sign in: the same per-visitor rate limits and sample mode apply to everyone.

Passwords are hashed with scrypt and a salt per user; a session is a random token sent as `Authorization: Bearer …`, of which only a SHA-256 hash is stored (30 days, 1 day for the demo). Sign-in attempts are limited per visitor and per email (10 per 10 minutes) in Postgres. Accounts live in tables `aip_users` and `aip_auth_sessions`; a member's saved work is filed under their own workspace key, so no account can read another's.

| Route | What it does |
|-------|--------------|
| `POST /api/account/signup` | `{ email, password, name? }` → `{ token, account }` |
| `POST /api/account/signin` | `{ email, password }` → `{ token, account }` |
| `POST /api/account/demo` | signs in to the shared demo account |
| `POST /api/account/signout`, `GET /api/account/me` | sign out; who is signed in |
| `DELETE /api/account` | `{ password }` → deletes the account and its saved work |
| `GET /api/account/members` | owner only: how many accounts, and the newest |

Settings: `OWNER_EMAILS` (comma-separated, also read as `ADMIN_EMAILS`) names the owner's sign-in emails; `SIGN_IN_LIMIT_MAX` changes the sign-in limit. Without a database the account routes answer 503 and the app carries on signed out.

## Run it locally

```bash
npm install
cp .env.example .env   # then add your ANTHROPIC_API_KEY
export $(grep -v '^#' .env | xargs)
npm start
```

Open http://localhost:3009

## Settings

See `.env.example`. `ANTHROPIC_API_KEY` and `DATABASE_URL` are required.

## API

- `GET /api/meta`
- `GET /api/business`, `PUT /api/business` {business}, `POST /api/business/reset`
- `GET /api/reviews`, `POST /api/reviews` {author, stars, text}, `DELETE /api/reviews/:id` (pasted reviews only)
- `POST /api/reply` {reviewId, tone, length, invite, signoff, contact}
- `POST /api/reply-all` {tone, length, invite, signoff, contact}
- `PUT /api/replies/:reviewId` {reply, status: draft or posted}
- `GET /health`

## Deploy

Import this repository into Vercel as a new project and leave **Root Directory** empty. Add `ANTHROPIC_API_KEY` (your Claude key) and `DATABASE_URL` (a Neon pooled connection string), then deploy. The app creates its own tables on the first visit. Optional: `CLAUDE_MODEL`, `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_MIN`.

## Rebuild or extend it with Claude Code

`CLAUDE_CODE_PROMPT.md` has the prompt that describes this app, ready to paste into Claude Code.

## Built with

| | |
|---|---|
| **Languages** | JavaScript, HTML, CSS, SQL |
| **Tools** | Node.js 24, Express 5, Anthropic SDK (Claude API), Neon Postgres (pg), Vercel Functions, Claude structured outputs (JSON schema) |
| **Architecture** | Review feed → Express 5 API on Vercel Functions → Claude drafts a reply in the brand voice as structured JSON → risky wording flagged → owner approves → Neon Postgres |

## Checks

- `npm run lint`, `npm run typecheck` and `npm run format:check`: ESLint, the JSDoc type check (TypeScript) and Prettier
- `npm test`: unit tests, plus the end-to-end smoke test when `TEST_DATABASE_URL` points at an empty Postgres database (CI runs it on Postgres 16)

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
