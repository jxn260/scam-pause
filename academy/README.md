# Charging Asset Manager Academy

A mobile-first training app for a **Market Asset Manager, Charging** interview: part course, part simulator, part interview coach. It's built with Vite, React, TypeScript and Tailwind, works offline as a PWA, and keeps progress in your browser.

> All scenarios, sites, vendors, hosts and datasets are **fictional practice data**. Nothing here describes Tesla's internal tools, policies or numbers. See [SOURCES.md](SOURCES.md) for what each lesson draws on and the items marked **verify**.

## What's inside

| Area | What you do |
|---|---|
| **Readiness dashboard** | A 0–100 score for each of 11 job competencies, an overall readiness score, and "what to study next" |
| **Modules 1–5** | 22 lessons of 5–10 minutes each. Every lesson has a quick check (multiple choice, ordering, scenario) and an interview note. Module 2 lessons include a "how your experience maps" box |
| **Ticket Queue** | Triage live tickets on an SLA clock, with 3 difficulties, random events and an EN/ES toggle |
| **Site Visit** | Walk 2 site maps, find planted issues, document them, and plan follow-ups |
| **RFP Lab** | Build a scope of work, score 3 bids in a weighted matrix (insurance is a gate), defend your pick, then make a renewal call |
| **Budget & Invoice Audit** | Approve, reject or escalate POs, three-way-match invoices, and land the quarter on budget |
| **Host Portfolio Manager** | Run 10 hosts for 12 months with 3 actions a month, tracking retention, rating and spend |
| **Case Study Studio** | Austin and Houston cases plus a randomized generator. Prep timer, scratchpad, auto-checked numbers, 8-slide builder, presenting timer, 20-point rubric, and a model answer computed from the data |
| **Interview prep** | STAR builder (7 prefilled drafts, with a competency coverage check), 50 questions with timer, strong answers and self-rating, and voice recording (stays on your device) |
| **Spanish track** | 4 role-plays, 45 phrases and a 100+ term glossary |
| **Flashcards** | 83 cards with Leitner spaced repetition |
| **14-day plan** | 20–30 minutes a day, with mock cases on days 5, 10 and 14 |

## Run it locally

```bash
cd academy
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: scoring, SLA, budget, case math, content validation
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

## Deploy to GitHub Pages (one-time setup)

The workflow `.github/workflows/deploy-pages.yml` builds the app, runs the tests, and publishes:

- the repo's existing root pages (`index.html`, `privacy.html`, `terms.html`) unchanged at `/`
- the Academy at **`/academy/`**

Steps:

1. Merge this branch into `main`, or push to `main`.
2. On GitHub, open the repo → **Settings** → **Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**. (If it currently says "Deploy from a branch", switching is safe: the workflow republishes the existing root pages too.)
4. Open the **Actions** tab. The "Deploy GitHub Pages" run starts on the next push to `main`, or you can start it with **Run workflow**.
5. When it goes green, the app is live at:
   **`https://jxn260.github.io/scam-pause/academy/`**
   (If the repo uses a custom domain, it's `https://<your-domain>/academy/` instead.)

## Put it on your iPhone home screen

1. Open the URL above in **Safari** (it has to be Safari for "Add to Home Screen" to install it as an app).
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Launch it from the home screen. It opens full-screen and works offline after the first load.
4. Updates install automatically the next time you open the app while online.

**Back up your progress:** progress is stored on the device (localStorage). iOS can clear storage for home-screen apps that go unused for a few weeks, so use **More → Settings & data → Export progress** now and then. **Import progress** restores a backup or moves it to another device.

## Edit or add content (no code changes needed)

All content is JSON under `src/content/`:

| File | Contents |
|---|---|
| `modules/m1.json` … `m5.json` | Modules and lessons (`Module` type in `src/types.ts`). Add a file `m6.json` to add a module |
| `questions.json` | Interview question bank |
| `stories.json` | Default STAR story drafts (your edits in the app are saved separately) |
| `flashcards.json` | Flashcards |
| `plan.json` | 14-day study plan |
| `spanish.json` | Glossary, phrases, role-plays |
| `competencies.json` | Job competencies and their weights in the overall score |
| `sims/*.json` | Simulator data: tickets, site visits, RFP, budget, portfolio |
| `cases/*.json` | Built-in cases |

Lesson text supports a small markdown subset: blank-line paragraphs, `- ` bullets, `1. ` lists, `**bold**`, `*italic*`, and `[verify]`, which shows as a yellow badge. After editing, run `npm test`. `src/content/content.test.ts` catches broken answer indexes, unknown competency ids, and bad plan references.

## How scoring works

- **Lessons**: the check score is the average of the questions (ordering earns partial credit by position).
- **Simulators**: each has a pure scoring function in `src/lib/` with unit tests (`tickets.ts`, `sitevisit.ts`, `rfp.ts`, `budget.ts`, `portfolio.ts`, `cases.ts`). Your best score per simulator counts.
- **Readiness**: a competency's score is the weighted mean of every mapped activity, and unattempted activities count as 0. Simulators carry 2.5× the weight of a lesson. The overall score weights competencies by importance. Property management and host relations weigh the most, reflecting the hiring team's focus.

## Project layout

```
academy/
  src/
    content/     JSON content + loader + content validation test
    lib/         pure logic (scoring, SLA, budget, case math, generator, progress) + tests
    sims/        one folder per simulator UI
    pages/       dashboard, learn, lesson, interview, flashcards, plan, spanish, settings
    components/  UI kit, timer, language toggle
  public/        icons
  SOURCES.md
```
