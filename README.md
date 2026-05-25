# wakemebot.app — landing site

Marketing + legal site for the [WakeMeBot iOS app](https://github.com/therealUV/WakeMeBot). Built as plain HTML + Babel-in-browser React, deployed to Vercel.

## Structure

```
.
├── index.html              Landing page entry (mounts React)
├── styles.css              Shared design tokens + .doc-page layout
├── src/
│   ├── landing.jsx         Page sections (Hero, Voices, FAQ, CTA, etc.)
│   └── landing-bits.jsx    Visual atoms (SunDisc, GlassCard, PhoneFrame)
├── privacy.html            Static legal page (no JS)
├── terms.html              Static legal page (no JS)
├── support.html            Static support page (no JS)
├── favicon.svg             Sunrise sun glyph
└── vercel.json             cleanUrls + security headers
```

## Why Babel-in-browser

The landing page is small and traffic-light at launch. Babel-in-browser keeps the toolchain at zero (no bundler, no build step) so anyone can clone, edit, and ship. When traffic grows, swap to a precompiled build (Vite or esbuild) — the JSX is already split into atoms + composition, so the migration is just running the source through a compiler.

The legal + support pages are pure HTML — no JS, no React. They're indexable and load instantly.

## Local dev

**Open it via a local server, not `file://`.** Most browsers block Babel-in-browser from fetching local `.jsx` files via XHR over `file://`, so opening `index.html` directly off the filesystem renders a blank page. Use any static server — the simplest options:

```
# Python (already on every Mac)
python3 -m http.server 4831
#  → http://localhost:4831

# OR Node
npx serve .
#  → http://localhost:3000
```

The legal + support pages are plain HTML so they DO work over `file://` — only the React-mounted landing needs a server.

## Deploy to Vercel

```
vercel deploy --prod
```

Or push to GitHub and import the repo in the Vercel dashboard — Vercel autodetects this as a static site.

### Custom domain

Once `wakemebot.app` is purchased, point its A/CNAME records at Vercel per
their custom-domain instructions, then add the domain in the Vercel project
dashboard.

## Editing content

- **Pricing / voices / FAQ / footer**: `src/landing.jsx`.
- **Visual atoms (sun, glass card, phone frame)**: `src/landing-bits.jsx`.
- **Privacy / Terms / Support**: edit the static HTML files directly. They mirror the source in the iOS app's `launch-prep/` folder — keep them in sync when policy changes.
- **Design tokens (colors, fonts, animations)**: `styles.css`.

## Source of truth for legal text

The `launch-prep/legal/` folder in the iOS app repo holds the markdown source for the privacy policy + terms. When those change, port the changes into the matching HTML files here. The two should always agree.

## What this site does not do (yet)

- No analytics (no Plausible, no Amplitude — add when needed)
- No newsletter signup
- No App Store badge link (replace the placeholder `#download` with the real App Store URL once the app ships)
- No Open Graph image (`/og.png` referenced in `<meta>` is a placeholder — generate one at 1200×630 before launch)
