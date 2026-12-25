# Yoink

Swipe right on clothes you like, and an AI agent finds more like them and buys them for you.

Yoink is an autonomous shopping agent for online clothing. You set your sizes, style and budget once, then swipe through product cards. Each swipe trains a preference model, a discovery agent goes out and sources new products that match it, and a right swipe hands the item to a checkout agent that completes the purchase in a headless browser. A 60 second cancel window is the only safety valve between a swipe and a placed order.

Built by a four-person team at a ship-to-product agentic engineering hackathon.


## How it works

```
 user swipes ──▶ /api/swipe ──▶ swipes table (Postgres)
                                      │
                                      ▼
                         preference engine (lib/scoring)
                                      │  taste profile
                                      ▼
 agent loop (lib/agent/loop.ts) ──▶ discovery agent (Gemini)
        │                              │  product ideas
        │                              ▼
        │                        TinyFish search + ingest ──▶ products table ──▶ card queue ──▶ /discover
        │
        └── right swipe ──▶ checkout executor ──▶ TinyFish headless checkout ──▶ order + 60s cancel window
```

Three parts run side by side:

1. **Web app** (`app/`, `components/`): Next.js 14 App Router. Swipe UI at `/discover`, order confirmation and the cancel banner, and API routes for cards, swipes, ingestion and order cancel and status.
2. **Agent loop** (`lib/agent/`): a separate Node process. `discovery-agent.ts` asks Gemini for products that fit the user's taste profile, and `checkout-executor.ts` drives the purchase after a right swipe. The loop keeps the card queue full between sessions.
3. **Web automation** (`lib/tinyfish/`): TinyFish headless browser calls for product search, product detail ingestion, and checkout (variant selection, shipping, payment).

### How a swipe becomes an order

A right swipe writes a `pending` order with a `cancel_deadline` 60 seconds out. Cancelling and claiming are both single conditional `UPDATE`s on that deadline (cancel only while `cancel_deadline > now()`, the agent loop only claims once it has passed), so an order can never be both cancelled and sent to checkout. The loop then starts a TinyFish checkout run, polls it, and marks the order `confirmed` only when the agent reports an order number, or `failed` otherwise.

Checkout credentials live in the TinyFish vault, never in this repo or the browser. The demo checks out against Shopify's Bogus Gateway test card, so no real money moves.

### Preference engine

The preference engine (`lib/scoring/preference.ts`) scores swipe history stored in Postgres and feeds the result into the Gemini prompts, so the feed shifts as you swipe. Each liked attribute (brand, color, fit, material, style) gains weight and each passed one loses some, and `/api/cards` ranks unswiped products by that score.

## Stack

Next.js 14, React 18, TypeScript, Tailwind, Framer Motion, PostgreSQL (`pg`), Google Gemini (`@google/genai`), TinyFish, `tsx` for the agent process.

## Run it locally

```bash
npm install
# create .env.local with the keys below
npm run dev                  # Next.js and the agent loop together
```

| Variable | What it's for |
|---|---|
| `GEMINI_API_KEY` | Product discovery and preference prompts |
| `TINYFISH_API_KEY` | Headless browser search, ingest and checkout |
| `GHOST_DB_URL` | Postgres connection string |
| `DEMO_USER_ID` | The single demo user |
| `INGEST_SECRET` | Shared secret for the dev-only `/api/agent/ingest` endpoint |

Other scripts: `npm run next:dev` (web only), `npm run agent` (agent loop only), `npm run build`, `npm run lint`, `npm run typecheck`.

## Standalone prototype

`Yoink Standalone.html` is the front-end prototype: login and signup, a 7 step style questionnaire, tag search, the swipe deck, and the cart, all in one offline file that runs in any browser and installs as a PWA. It uses a fixed catalog of 15 products and browser storage, and its checkout is a mock. No real payment is made and no full card number is saved.


## What's next

- [ ] Real product photos on every card
- [ ] Multi-user accounts instead of a single demo user
- [ ] A confirm step or spending limit before autonomous checkout
- [ ] More retailers beyond the hackathon demo set
