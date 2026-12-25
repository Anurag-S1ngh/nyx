# Nyx: the fitting room you can hear

Nyx is virtual try-on for blind and low-vision shoppers. It puts a garment on a photo of you with the [Clothsy AI try-on API](https://clothsyai.fabricvton.com/docs/api/), then tells you, out loud, how it fits: where the sleeves end, where the hem lands, where it's close or loose. It also tells you when the picture can't be trusted.

**Track:** Fashion for Everyone (accessibility), with a Try-On Commerce angle: a fit you can hear is a return you don't make.

Try-on interfaces are image-first. A screen reader announces the result as "image" and nothing else. Nyx treats the try-on image as an input, not the product: a vision model checks it against the product photo and fills in a fixed list of things it can actually see, and Nyx speaks a report built from templates, so it can never claim more than it saw.

## What it does

- **Spoken consent** ("say I agree") or typed consent, recorded with the exact wording, before any photo is taken.
- **Guided photo capture.** The camera checks your framing a few times a second (MediaPipe pose) and says one thing to fix at a time: "Step back, your feet are cut off." It takes the sharpest of five frames once you're in position. Photos are re-encoded in the browser, which drops location data.
- **The catalog, read aloud.** Numbered, keyboard- and screen-reader-friendly, with fabric and fit notes.
- **Try-on, with no dead air.** While Clothsy renders (about 20–30 s), Nyx reads you the garment's details.
- **A fit report you can hear:** shoulder seams, sleeve end, hem, closeness at chest, waist and hips, drape and visible strain. Every point carries a confidence; Nyx says what it can't tell and what it's less sure of.
- **An accuracy check.** The render is compared with the product photo for colour, neckline, length and pattern. If they don't match, Nyx says "Don't judge the fit from this one" and won't describe it.
- **Follow-up questions,** by voice or typed: "Is it tight at the waist?", "Can I tuck it in?", "What's it made of?". Answers come from the stored report and the shop's own data, attributed as such. No new try-on, no credits.
- **Compare** two try-ons back to back.
- **One voice.** With "Nyx voice" on, Nyx speaks. Screen reader users turn it off, and every message goes to a live region instead, so nothing talks twice.
- **Try with a sample model** (an AI-generated person) to explore without a photo. Its try-ons are cached, so they're free and instant.
- **Delete everything** from the privacy page: photo, try-ons and consent.

Accessibility: axe-core (WCAG 2.2 AA + best practice) reports zero violations on every screen in light and dark mode. Targets are 44–56 px, every screen focuses its heading, and the whole flow works without looking at the screen.

## How Nyx uses the Clothsy API

All calls are server-side through the official [`clothsy-ai`](https://clothsyai.fabricvton.com/docs/api/sdk) SDK (`packages/api/src/tryon.ts`).

| Step    | Clothsy call          | Details                                                                                                                                                          |
| ------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Photo   | `POST /images`        | The consented photo is uploaded once and its id reused for every garment. Ids expire after 24 h, so Nyx keeps its own copy and re-uploads it just before expiry. |
| Garment | `POST /images` or URL | Catalog images in `public/` are uploaded (free); HTTPS URLs are passed through.                                                                                  |
| Try-on  | `POST /tryons`        | With the garment `title` (it improves placement) and `consent: true`. Each try-on row sends a stable `Idempotency-Key`, so retries never charge twice.           |
| Result  | `GET /tryons/{id}`    | Polled every 2.5 s. The result is downloaded straight away and stored byte-for-byte, so Clothsy's embedded AI label survives; `resultUrl` dies after 24 h.       |
| Credits | `GET /account`        | Checked before every new try-on. Below `CLOTHSY_CREDIT_FLOOR`, new try-ons pause.                                                                                |

- **Credit discipline:** results are cached per photo + garment + title, so asking again is free. A failed try-on stays in the ledger and a retry starts a fresh one; Clothsy refunds the failure. Each visitor may start `CLOTHSY_TRYONS_PER_PERSON` new try-ons.
- **Errors become speech:** every Clothsy error code maps to a plain message with a next step. `PERSON_PHOTO_REJECTED` sends you back to a coached retake, `GARMENT_REJECTED` hides the item, and `RATE_LIMITED` waits and retries with the same key.
- **Latency:** the guided capture avoids rejected photos (no 30-second wait for a bad input), and the wait is filled with the garment briefing.

## Run it

Requires [Bun](https://bun.sh) 1.4+.

```bash
bun install
bun run db:push                                        # create local.db
cd apps/web && bun run garments seed garments.json     # load the catalog
cd ../.. && bun run dev                                # http://localhost:3001
```

It starts in **mock mode**: an in-process fake of the Clothsy API (same shapes, error codes, idempotency, rate limits and credit rules; `packages/clothsy`) and test fit reports derived from the catalog, labelled as such on screen and aloud. No keys needed.

### Live mode

Add to `apps/web/.env`:

```bash
CLOTHSY_MODE=live
CLOTHSY_API_KEY=clothsy_live_...
VISION_MODE=live
VISION_API_KEY=...            # Gemini key from aistudio.google.com, or any OpenAI-compatible vision API
# VISION_BASE_URL=...         # default: Gemini's OpenAI-compatible endpoint
# VISION_MODEL=...            # default: gemini-3-flash-preview (about 6 s per report)
```

Every setting is declared, typed and documented in `apps/web/.env.schema` (varlock).

### Catalog and evaluation tools (run from `apps/web`)

```bash
bun run garments seed garments.json                     # load or update garments
bun run garments test public/samples/model-a.jpg --yes  # try every untested garment on a photo (1 credit each, live)
bun run garments report                                 # print every fit report beside its image, for rating
```

`garments test` on the sample model also pre-renders the "Try with a sample model" flow, which judges can then use for free.

### Tests

```bash
bun run test          # mock Clothsy API, try-on pipeline, fit report and answers
bun run check-types
bun run check         # Biome (formats in place)
```

## Deploy

Nyx keeps SQLite, photos and results on disk, so it runs as one container, not on a serverless platform. The `Dockerfile` builds the app with its catalog and the finished sample-model try-ons (`apps/web/demo/`), so it works on a free host with no disk: visitors' photos and try-ons are lost on restart, the samples always come back. To keep visitor data, mount a volume at `/data`. Set the live-mode variables above as secrets.

**Live:** https://nyx-try-on.onrender.com. This static front page (branch `front-page`) never sleeps: it wakes the app and forwards to it. The app itself is at https://nyx-fitting-room.onrender.com (Render free plan, Singapore); it sleeps after 15 minutes without visitors, and opening it directly while it sleeps can show Render's 502 page.

## Project structure

```
nyx/
├── apps/web/            Next.js app: screens, speech, guided capture, API routes
│   ├── garments.json    the catalog
│   ├── public/garments  catalog photos
│   ├── public/samples   synthetic sample models (no real person)
│   └── scripts/         catalog, garment test and report tools
├── packages/api/        oRPC routes, try-on pipeline, fit report and answers
├── packages/clothsy/    Clothsy SDK client + mock of the API
├── packages/db/         Drizzle schema and migrations
└── packages/ui/         shared UI primitives
```

## Privacy and consent

Adults only, consent before any upload, photos re-encoded in the browser, try-ons labelled as AI on screen, in alt text, aloud and in the file's metadata, and one-step deletion. See `/privacy` in the app.

## License

MIT. See [LICENSE](LICENSE). Built for HackTheFashion Global'26 with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack).
