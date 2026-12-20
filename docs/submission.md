# HackTheFashion Global'26 submission kit

Deadline: **1 Jan 2027, 3:30 am IST** (12 days from 20 Dec). The form promises the 100-credit key by email within 96 h of submitting it (form sent ~17 Dec 01:45 IST, so by ~21 Dec 01:45 IST).

## Before submitting

Items marked (you) need your accounts, real people or the live API.

- [x] Clothsy API key in `apps/web/.env` (`CLOTHSY_MODE=live`). Free platform key: 4 credits left. The organisers' 100-credit key comes by email from the form (not arrived as of 20 Dec; search all mail for `clothsy`, `fabricvton`, `hackthefashion`).
- [x] Vision key: Gemini (`VISION_MODE=live`, `gemini-3-flash-preview`).
- [x] Garment test, live: all 8 garments on the sample model succeeded (13–55 s each). The sample-model flow is pre-rendered in the local database.
- [x] All 8 renders checked by eye and marked `ok`.
- [x] Fit report evaluation: one hem error (mid-calf vs just below the knee) fixed by defining hem landmarks; all 8 reports now match their images. Wrong-garment pairs are refused, and a colour-shifted render of the right garment gets "Don't judge the fit from this one".
- [ ] (you) One real consenting adult for the video, with a signed release.
- [ ] (you) If possible, one blind or low-vision tester. Their words in the description beat anything we write.
- [x] Deployed on Fly.io: https://nyx-fitting-room.fly.dev. The sample model is pre-rendered there (8 try-ons). New try-ons are paused (credit floor 4 = the remaining balance) until the 100-credit hackathon key arrives; then run `fly secrets set CLOTHSY_API_KEY=<new key> CLOTHSY_CREDIT_FLOOR=30`. A scheduled job fills the last 6 sample fit reports after Gemini's daily quota resets and enables the fallback model.
- [ ] (you) Share the repo with the organisers. Devpost accepts a private repo shared with `hackthefashion@fabricvton.com` (no need to make it public) or a public repo with the MIT licence.
- [ ] (you) Record the video (1–3 min, script below), upload to YouTube as public or unlisted, and paste the link.
- [x] Screenshots in `docs/screenshots/`: `1`–`5` local, `6-live-catalog.jpg` and `7-live-tryon-report.jpg` from https://nyx-fitting-room.fly.dev (live Clothsy + Gemini).
- Note: judging criteria are the **try-on result, latency and accuracy**. With 4 credits left judges can't run new try-ons until the 100-credit key lands.

## Devpost: project description

**Nyx: the fitting room you can hear**

Every virtual try-on is a picture. For 300 million blind and low-vision people, a screen reader announces that picture as "image", and nothing else. Clothes shopping online is already a gamble; for them it's a blind one, and the returns pile up.

Nyx is a try-on you can hear. It puts a garment on a photo of you with the Clothsy AI try-on API, then tells you how it fits, out loud: "The sleeves end at your wrist bone. The hem lands at your hip. It's close at the chest and waist, and relaxed at the hips." It also tells you when not to trust the picture.

**Track:** Fashion for Everyone.

**How it works**

1. **Consent first, by voice.** Nyx reads the agreement aloud; you say "I agree". The exact wording and method are recorded.
2. **Guided photo.** The camera checks your framing several times a second and speaks one fix at a time ("Step back, your feet are cut off"), then takes the sharpest frame itself. Good input means fewer rejected try-ons and less waiting.
3. **Pick something.** The catalog is numbered and read aloud.
4. **Try it on.** While Clothsy renders, Nyx reads you the garment's fabric and fit notes, so there's no dead air.
5. **Hear the fit.** A vision model fills in a fixed checklist of what it can actually see in the result (shoulder seams, sleeve end, hem, closeness at chest, waist and hips, drape, strain), each with a confidence. "I can't tell" is always allowed. Nyx builds the report from templates, so it can't claim more than it saw.
6. **Know when not to trust it.** Nyx compares the render with the product photo for colour, neckline, length and pattern. If they don't match, it says "Don't judge the fit from this one" instead of describing a garment you won't receive.
7. **Ask anything.** "Is it tight at the waist?" "Can I tuck it in?" Answers come from the stored report and the shop's data, by voice or typed, at no extra cost.

**How we used the Clothsy API**

- `POST /images` for the consented photo, uploaded once and reused for every garment. Nyx keeps its own copy and re-uploads just before the 24-hour id expires. Catalog images are uploaded too, so no public hosting is needed.
- `POST /tryons` with the garment `title` and `consent: true`. A stable `Idempotency-Key` per try-on means retries never double-charge.
- `GET /tryons/{id}`, polled every 2.5 s. Results are stored byte-for-byte so Clothsy's AI label survives, and are labelled as AI on screen, in alt text and aloud.
- `GET /account` before every new try-on, with a credit floor and a per-visitor cap. Results are cached per photo and garment, so asking again is free.
- Every error code becomes a spoken next step. `PERSON_PHOTO_REJECTED` leads to a coached retake.

**Accuracy and latency.** The judging asks about try-on accuracy and latency. Nyx improves accuracy at the input, with guided capture and pose and lighting checks before a credit is spent. It audits accuracy at the output with the product-vs-render check. It hides latency by filling the render time with useful speech.

**Built with:** Next.js 16, oRPC, Drizzle and SQLite, the clothsy-ai SDK, MediaPipe pose, the Web Speech API, and an OpenAI-compatible vision model (Gemini).

**Accessibility:** zero axe-core violations (WCAG 2.2 AA) on every screen. Fully usable by keyboard, screen reader or voice. A single voice switch prevents the app talking over a screen reader.

**What's next:** testing with blind shoppers through local blindness organisations; size-chart reasoning; a drop-in widget for retailers.

## Demo video script (2:45 max)

| Time      | Picture                                                                                                             | Words (voice-over or captions)                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 0:00–0:15 | A normal try-on site with VoiceOver on. Focus lands on the result. VoiceOver says "image".                          | "This is how a blind shopper experiences virtual try-on: 'image'. That's all."              |
| 0:15–0:30 | Nyx welcome screen. Press Start. Nyx reads the consent; the person says "I agree".                                  | "Nyx is a fitting room you can hear. It asks for consent out loud, and you agree out loud." |
| 0:30–0:55 | Guided camera. The person stands too close; Nyx: "Your feet are cut off. Step back." They step back; Nyx: "Got it." | "It guides the photo by voice, so the try-on gets a good input the first time."             |
| 0:55–1:10 | Catalog read aloud; pick the blazer. Nyx reads the fabric while Clothsy renders.                                    | "While the Clothsy API renders, Nyx reads you the garment, so there's no dead air."         |
| 1:10–1:40 | **Screen black.** Audio only: the full fit report.                                                                  | Let the report play.                                                                        |
| 1:40–1:55 | Screen back on. The render matches what was said.                                                                   | "What you heard is what the picture shows."                                                 |
| 1:55–2:15 | A render where the colour or length drifted. Nyx: "Don't judge the fit from this one…"                              | "And when the picture doesn't match the product, Nyx says so."                              |
| 2:15–2:30 | Ask by voice: "Can I tuck it in?" Nyx answers.                                                                      | "Follow-up questions cost nothing: no new try-on."                                          |
| 2:30–2:45 | Architecture card: Clothsy `images`, `tryons` and `account`; idempotency; credit floor; AI label.                   | "Built on the Clothsy try-on API, for everyone fashion forgets."                            |

Notes: use the real consenting adult, not the synthetic model. No copyrighted music. Show it running on the device it's built for (a laptop browser; a phone browser works too). To film the drift moment, keep a real drifted render from the garment test, or run in mock mode with `[mock:drift]` in a garment title and say on screen that it's a staged example.

## Testing access for judges

- URL: https://nyx-fitting-room.fly.dev
- No login. Press Start, then "Try with a sample model" for a free, instant tour on pre-rendered try-ons, or use your own photo (counts against the per-visitor cap).
- Best in Chrome or Edge (speech recognition). Safari and Firefox work with typed consent and questions.
