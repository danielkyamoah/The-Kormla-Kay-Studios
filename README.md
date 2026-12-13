# The Kormla Kay Studios

A small portfolio and booking website. It has no client-side framework. Package prices and studio settings start in `data/content.json`; portfolio uploads can be stored in Supabase Storage.

## Run locally

Use Node.js 20 or newer. In PowerShell:

```powershell
npm install
$env:ADMIN_PASSWORD = "replace-this-with-a-long-unique-password"
npm start
```

Use a unique password with at least 16 characters. Keep it private and do not commit it. The site opens at `http://localhost:3000`; the password-protected studio admin is at `http://localhost:3000/admin.html`.

In the admin, enter the studio’s WhatsApp number with its country code, update package and add-on prices, and upload portfolio images. The public booking link stays unavailable until a number is saved. Images must be JPEG, PNG or WebP and no larger than 12 MB. Add descriptive alt text for each image.

## Supabase portfolio storage

Create a Supabase project, then run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor. This creates a public `portfolio` image bucket and a private-to-the-server metadata table. Public visitors can read images, but admin uploads and metadata changes go through the server.

Set these server-side environment variables locally and in Vercel (Project Settings → Environment Variables):

- `SUPABASE_URL`: the project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: the project service-role key. Keep it secret; never use a `NEXT_PUBLIC_` prefix or put it in browser code.
- `SUPABASE_STORAGE_BUCKET`: optional; defaults to `portfolio`.

Vercel detects the Express app exported from `server.js` and routes API requests to it. In Vercel, set `ADMIN_PASSWORD` to the exact admin password you want to use (at least 16 characters) for the Production environment, then redeploy so the app receives the new variables. If the password was changed, the old one will no longer work.

## Content

- `data/content.json` contains the starting packages, prices and studio settings.
- `/about.html` introduces the studio and its founder.
- `/portfolio.html` shows all uploaded images; the home page shows up to four selected images.
- `public/terms.html` contains the studio’s supplied booking terms and conditions. Review them with appropriate legal counsel before publishing them as final terms.

The site currently has no client testimonials or portfolio photographs. Add genuine material through the admin before launch; no client names, quotes or sample work have been invented.

## Deployment

`server.js` exports the Express app for Vercel and starts a listener when run locally. Admin sessions are signed and do not depend on process memory. When Supabase is configured, portfolio images and their metadata persist there. Studio settings and package prices still use `data/content.json`; changes to those values should not be made through a serverless deployment until they are moved to persistent storage.

`npm test` runs the focused validation and admin API tests.
