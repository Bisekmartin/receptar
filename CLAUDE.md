# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start development server at http://localhost:3000
npm run build        # prisma generate + production build
npm run db:push      # Sync PostgreSQL schema from Prisma schema
npm run db:studio    # Open Prisma Studio (visual DB browser)
npm run push         # npm version minor + git push --follow-tags
```

First-time setup: `npm install && npm run db:push && npm run dev`

### Environment (`.env`, never committed)
- `DATABASE_URL` — PostgreSQL connection string (Railway in production)
- `ADMIN_PASSWORD` — the single admin password for login
- `SESSION_SECRET` — iron-session encryption key, min. 32 characters

### Versioning
- `.githooks/post-commit` runs `npm version minor` after every commit (skips commits whose message is a bare version like `0.9.0`), so every feature commit is followed by a version commit + tag
- `prepare` script sets `core.hooksPath .githooks`; it must not fail outside a git repo (Railway build)
- Version is exposed to the client as `NEXT_PUBLIC_APP_VERSION` via `next.config.js`

## Architecture

**Stack:** Next.js 15 App Router + React 19 + Prisma 5 + PostgreSQL + Tailwind CSS 3, deployed on Railway

### Data layer
- Single model: `Recipe` (id, title, ingredients, instructions, category, favorite, timestamps)
- `category` is a plain string: `"vareni"` or `"peceni"` (not a DB enum)
- Prisma client singleton in `lib/db.ts` (global cache prevents hot-reload connection leaks)
- `scripts/export-recipes.mjs` — one-off migration helper: reads the legacy local SQLite `prisma/dev.db` and prints SQL `INSERT`s for PostgreSQL

### Auth (`lib/session.ts`, `lib/auth.ts`, `middleware.ts`)
- Single admin, no user accounts: `POST /api/auth/login` compares `{ password }` with `ADMIN_PASSWORD` and sets `isAdmin` in an iron-session cookie (`receptar-session`, 30 days, httpOnly)
- `POST /api/auth/logout` destroys the session
- `isAdmin()` helper in `lib/auth.ts` for server components and API routes
- `middleware.ts` redirects non-admins to `/login?from=…` for `/recipes/new`, `/recipes/[id]/edit` and `/import`
- Reading recipes is public; write and import API handlers (`POST /api/recipes`, `PUT/PATCH/DELETE /api/recipes/[id]`, `POST /api/import/*`) check `isAdmin()` themselves — middleware does not cover `/api`, so every new non-public route must too
- Pages pass `isAdmin` down to client components to hide edit/delete/favorite controls

### API routes (`app/api/`)
- `GET/POST /api/recipes` — list with optional `?q=`, `?category=`, `?favorite=1` filters; create
- `GET/PUT/PATCH/DELETE /api/recipes/[id]` — PATCH is for partial updates (e.g. toggling favorite)
- `POST /api/import/url` — fetches URL, parses schema.org JSON-LD first, falls back to HTML heuristics
- `POST /api/import/file` — accepts multipart form with `file` field; routes to PDF or image handler by MIME type
- `POST /api/auth/login`, `POST /api/auth/logout`

### Import pipeline (`lib/import/`)
- `url.ts` → `importFromUrl()`: tries `<script type="application/ld+json">` with schema.org Recipe first; heuristic CSS selectors as fallback
- `pdf.ts` → `importFromPdf()`: uses `pdf-parse`; `parseRecipeText()` splits text by keyword headers (surovin/postup)
- `image.ts` → `importFromImage()`: uses `tesseract.js` with `ces+eng` languages (`ces.traineddata` / `eng.traineddata` in repo root); result passed to `parseRecipeText()`
- `tesseract.js` and `pdf-parse` are in `serverExternalPackages` (`next.config.js`)
- All importers return `{ title, ingredients, instructions }` — the UI always shows an editable form before saving

### Pages
- `/` — server component, fetches all recipes, passes to `RecipeList` client component (handles search/filter in-memory)
- `/recipes/[id]` — server component; `RecipeActions.tsx` is a co-located client component for favorite toggle + delete
- `/recipes/new` and `/recipes/[id]/edit` — both use `RecipeForm` component; edit mode detected via `recipeId` prop
- `/import` — fully client-side; two-step flow: method selection → prefilled RecipeForm
- `/login` — `LoginForm.tsx` client component, redirects back to `?from=`

### Styling
- Custom design tokens in `tailwind.config.ts`: `cream-*` palette, `gold` accent (#9B7E46), `card` shadow utilities
- CSS classes: `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.input-field`, `.card` defined in `globals.css`
- Fonts: Playfair Display (headings) + Inter (body) via `next/font/google`, injected as CSS variables
- Dark mode: Tailwind `darkMode: 'class'`; inline script in `app/layout.tsx` applies `dark` before paint (localStorage `theme`, else `prefers-color-scheme`); `components/ThemeProvider.tsx` exposes `useTheme()` toggle used in `Navigation`. Every new UI needs `dark:` variants
- Print: `.no-print` hides UI chrome; `.print-content` is the visible area — no separate print route needed
