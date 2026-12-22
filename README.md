# Pan-Cancer: read the genes

Demo site for the project *An intelligent gene biomarker identification framework for pan-cancer classification using genetic algorithms and deep learning* (Tiwary, Mutha, Patil, Shanoj, Vankayalapati, Tashev).

Research demo, not a medical test. Every number on the site comes from the project notebooks (held-out test or validation sets, labelled on the page).

## Run

```bash
npm install
npm run dev            # local preview
npm run build          # production build into dist/ (what Vercel runs)
npm run build:single   # one self-contained index.html
```

## Deploy on Vercel (free Hobby plan, no card)

Import this GitHub repo at vercel.com/new. Vercel reads `vercel.json` (Vite, `npm run build`, output `dist`). Every push to `main` redeploys.

## What is where

- `src/cell.ts`: the 3D cell (microscope-style shaders, no external assets)
- `src/inside.ts`: scroll story, nucleus to DNA to RNA
- `src/data.ts`: 33 cancer types, SAINT validation numbers and gradient genes
- `src/sections.ts`: gene search barcode, results chart, doctors lookup, section reveals
- `src/pile.ts`: footer cells piled on the wordmark (matter-js)

No trackers, no analytics, no outside requests: fonts and code are self-hosted.
