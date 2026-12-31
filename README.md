# Trackzio

Double-click `index.html` to browse locally. Keep the folders together. No server, package install or build step is needed. Refresh after editing HTML, CSS or JavaScript.

Pages use relative URLs and explicit `index.html` links. Shared navigation and footer markup repeat across pages. The `data-page` attribute identifies the page for scripts even when opened from disk. For a new page, match the relative path depth and set this attribute.

For optional HTTP testing, run `python3 -B server.py` with Python 3.9+ and visit http://127.0.0.1:3000/. Only use this development server locally. Never publish the whole workspace. Keep `.backup/`, Git metadata, server code and evidence private. Legacy redirects and custom 404 handling require host support.

## Forms

Without endpoints, the partner and account-deletion forms validate input and prepare an unsent draft. Visitors can review it and open their email app or copy the text to contact developer@trackzio.com. No application or deletion is recorded by the site. Email delivery requires a mail provider. Help keeps its email link.

Location defaults to the browser locale and can be changed manually. The optional location button requests permission and uses BigDataCloud online. It never needs a local server.

For a static host, define public values on `window.TRACKZIO_CONFIG` before loading `forms.js`. The endpoints must accept requests from the site origin. Never expose secrets in browser code. The optional Python server supplies these public settings from its environment when serving `forms.js`.

- `NEXT_PUBLIC_PARTNER_APPLICATION_ENDPOINT` selects the partner endpoint. The local handler is `/api/partner-application`.
- `NEXT_PUBLIC_ACCOUNT_DELETION_ENDPOINT` and `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` enable the account deletion workflow.
- Keep `GOOGLE_SHEETS_WEBHOOK_URL` and `GOOGLE_SHEETS_WEBHOOK_SECRET` server-side. Without these, the local partner API simulates success in development and fails closed when `NODE_ENV=production`. A simulated success saves no application.

The Help form opens the visitor's email client. No live submissions were made during migration.

## Static distribution

Extract `releases/Trackzio-static.zip` and open `index.html`. The archive contains only public site files. Preserve the folder structure. Some legacy paths contain colons and require a compatible filesystem. Local fallback pages preserve internal queries and fragments. A host must map directory indexes and serve `404.html` for unknown URLs. HTTP status codes require hosting support.

After editing content, open `check-site.html` in desktop Chrome or Edge, select the site root and check the shared navigation, footer groups, article titles, structured data and sitemap. This local helper is separate from the public ZIP. Update its page list when adding pages. Repackage after edits.

The migration work lives on branch `migration/static-site`; pull request #40 tracks its merge into `main`.
