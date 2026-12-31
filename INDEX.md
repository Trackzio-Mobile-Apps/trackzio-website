# Trackzio website

Open `index.html` directly from disk. No server or npm required. Page scripts use `data-page` on the HTML element. Local links include relative paths and explicit filenames. See README.md for optional environment variables and local form behavior.

- Pages use plain HTML, beginning at `index.html`. Named routes use `<route>/index.html`. The eight app pages live in `apps/`, ten posts in `blog/`, and app legal pages in top-level directories. Preserve the literal colon in `habit-eazy:-terms`. Missing pages use `404.html`.
- `site.css` contains the shared styles and local font faces. `assets/media/` holds migrated media. Additional images live in `content/team/`, `assets/blog/`, `assets/culture/`, `coinzy/` and `og/`.
- `site.js` handles menus, downloads and tracking. `ui.js` handles the app showcase, carousels, review filters, FAQs, careers photos and blog previews. FAQ copy comes from each page's structured data.
- `forms.js` handles Help, Partners and account deletion. Optional `server.py` serves pages, `/config.js`, visitor location and partner requests. `partner.py` and `countries.json` support validation and submission. `redirects.json` holds legacy paths. Update `sitemap.xml` manually.
- `TASKS.md` tracks the separate redesign briefs. No redesign tasks were closed by this migration.
- `evidence/migration.tsv` compares 43 pages plus the 404 at 1440 and 390 px. Tests compared document heights, visible character counts, headings, titles and link destinations. The mobile Careers page now fits 390 px instead of overflowing to 394 px. These are layout checks, not pixel comparisons.
- `.backup/` holds the original Next.js site and original project documentation. It is untracked and is not ignored. Stage named files only. Do not publish this directory.
- `evidence/static.tsv` records offline Chromium checks of 44 HTML files at 390 and 1440 px with the server stopped. The reference is the previous HTTP version. Counts cover local links, failed requests, images and browser errors.

## Static migration fixes

- See MIGRATION-GAPS.md for status and evidence. The 44 original HTML documents use relative paths. Another 51 fallback files handle legacy routes. Identify original pages using the list in check-site.html. Avoid treating aliases as new pages.
- Responsive WebP files live in assets/responsive/. The imageWidths table in ui.js covers dynamic articles and careers. Recheck widths and srcsets after replacing source assets.
- forms.js provides local email drafts when endpoints are absent. Location lookup is opt-in. site.js handles entry animations and tracking. ui.js handles accordion keys and carousel delays.
- check-site.html is an offline maintenance check. releases/Trackzio-static.zip is the tested public snapshot. Keep the checker, project notes, Python code, evidence and private backup out of public packages.
- `migration/static-site` is tracked by PR #40 against `main`. Netlify `trackziowebap` deploy checks currently fail with "Deploy failed" on commit `f26830f`.
