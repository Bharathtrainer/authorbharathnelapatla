# Bharath Nelapatla — Private Reading Room

A personal flip-page reading experience for four books:

1. **THE ANSWER IS YES — A Long Story**
2. **UNKNOWN TO KNOWN — A Long Story Continues...**
3. **LIGHTS, CAMERA AND ENGINEERING** — editorial review draft
4. **KANNE SAAMI — A Journey to Ayyappa**

## Security and content policy

**This repository is public, but it deliberately contains NO complete book PDFs or EPUBs.**
Never commit manuscripts, paperback PDFs, KDP packages or private passwords here.

Visitors cannot access the bookshelf without `READER_PASSWORD`. After login, the owner imports the book's paperback interior PDF through the browser. The PDF remains in that browser's IndexedDB storage, not on GitHub or Render.

This is a private **per-browser** collection. Import the PDFs separately on every device or browser profile. Browser storage may be cleared or evicted. This is **not encryption at rest** on a shared computer; protect the computer account as well. A public Render URL is reachable by anyone who knows it, but the application requires the password to enter.

The third book is explicitly labelled an editorial review draft. The website does not imply KDP publication.

## Run locally

```bash
export READER_PASSWORD='choose-a-unique-passphrase-at-least-12-characters'
export SESSION_SECRET='long-random-session-secret-at-least-32-characters'
node server.js
```

Open http://localhost:3000. No dependencies or build step are required. Node.js 20 or newer.

## Render settings

Create a Node Web Service:

- Repository: `https://github.com/Bharathtrainer/authorbharathnelapatla.git`
- Branch: `main`
- Build: `node --version`
- Start: `node server.js`
- Region: Singapore
- Environment: `READER_PASSWORD` and `SESSION_SECRET` (long randomly generated values)
- Plan: Free (subject to Render service availability)

Do not put secrets in the repo. Set them only as Render environment variables.

## Read your books

1. Sign in to the reading room.
2. Under Book 1, click **Import PDF** and select its paperback interior PDF.
3. Repeat for Books 2, 3 and 4.
4. Click **Read now**, turn pages with the page corners or arrow keys, and use zoom/fullscreen.
5. Your last-opened page is remembered in this browser's local storage.

The PDF content is never uploaded from the browser to the service. The site loads PDF.js 4.10.38 and StPageFlip 2.0.7 from public CDNs; those JavaScript libraries render the PDF locally in your browser.

If the book is in KDP Select, review the current digital exclusivity rules before sharing ebook content through any website, even a password-protected one.

## Operations

- `GET /healthz`: service health check.
- `GET /api/session`: session state.
- `POST /api/login`: login.
- `POST /api/logout`: logout.
- Rotating `READER_PASSWORD` invalidates the previous login password; rotating `SESSION_SECRET` invalidates all session cookies.
- The application sends no book file to its backend.

## Known limitations

- Browser-local PDFs do not synchronize across devices.
- Reading position is local and does not synchronize.
- Import is currently PDF only; EPUB downloads are not distributed.
- Large PDFs may take more time to render or exceed low-memory device limits.
- Library JavaScript is loaded through CDNs, so internet connectivity is needed.
