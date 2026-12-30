# Trackzio static migration audit

Compared the current static files with the original Next.js project in `.backup/` and its saved local browser snapshots. This list covers migration differences only. The four proposed redesigns remain in [TASKS.md](TASKS.md).

**No missing pages found.** All 43 pages and the custom 404 matched the original titles, initial body text after whitespace normalization, equivalent link destinations, normalized metadata and image counts. This comparison excludes hidden menus, transient framework elements and content generated after interaction. It does not establish pixel-level parity.

## Static fixes and checks

- [x] **Legacy links** — Added 51 directory fallback pages for the 53 original paths. Two encoded paths share files with decoded names. Tested 52 local destinations with a query and fragment. The external Coinzy target was inspected without visiting it. Eight obsolete test aliases show the custom 404 because their targets were absent in the original.
- [x] **Partner form** — Validated an offline sample through draft preview. Visitors can copy the application or open their mail app. No draft is marked as a submitted application.
- [x] **Account deletion** — Verified the confirmation checkbox and draft flow without sending any data. The existing API and reCAPTCHA flow remains available with public settings.
- [x] **Location** — Retained manual entry and locale detection. Tested the opt-in button with mocked coordinates and a mocked city response. The online lookup uses rounded coordinates.
- [x] **Images** — Added 306 local WebP variants for 108 sources. The Banknote third screenshot now has a 640-pixel option of about 99 KiB. All 88 browser checks decoded images successfully.
- [x] **Desktop menu** — Verified hover, click to close, click to reopen and Escape.
- [x] **FAQ navigation** — Verified Home, End and arrow navigation on Help, Partners and Rockzy. Keyboard focus skips hidden questions.
- [x] **Motion** — Added scroll entrances, staggered delays, the homepage arrow cue and menu transitions. Verified the entrance and cue run. Reduced motion disables the additions. Timing is an approximation of the original.
- [x] **Carousel timing** — Used a browser clock to verify the eight-second pause followed by the four-second rotation interval for screenshots and Coinzy reviews.
- [x] **Analytics hooks** — Restored social, hero, hiring, related-app and slow-load hooks, session handling and download names. Checked representative clicks with a local event recorder. No live analytics destination was configured.
- [x] **Shared content** — Added a read-only browser checker for shared navigation, app-specific footer groups, sitemap coverage, blog previews and structured data. All 44 documents passed. It reports differences for manual updates.

## Hosting and service work still open

- [ ] Configure and verify HTTP redirects, canonical URLs, directory indexes and the 404 response on the chosen host. Static fallback files cannot set HTTP response codes.
- [ ] Verify production form delivery, deletion processing and CAPTCHA with authorized endpoints. The offline draft option only prepares email. Confirm the support team accepts requests sent by email.
- [ ] Verify location lookup and analytics with live services if needed.

## Evidence

- [Original comparison](evidence/original-comparison.tsv) covers initial parity before these fixes.
- [Offline browser results](evidence/static-fixes.tsv) cover 44 pages at 390 and 1440 pixels. The workspace and extracted ZIP matched. All headings matched the reference. Only Partners and Account Deletion changed text length and height, due to the new draft and location controls.
- [Interaction checks](evidence/static-interactions.txt) record the tested controls, local event capture and alias coverage.
