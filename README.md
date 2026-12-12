# The Kormla Kay Studios

A small, self-hosted portfolio and booking website. It has no client-side framework or third-party runtime services. Package prices and image metadata are stored in `data/content.json`; uploaded images are stored in `public/uploads`.

## Run locally

Use Node.js 20 or newer. In PowerShell:

```powershell
npm install
$env:ADMIN_PASSWORD = "replace-this-with-a-long-unique-password"
npm start
```

Use a unique password with at least 16 characters. Keep it private and do not commit it. The site opens at `http://localhost:3000`; the password-protected studio admin is at `http://localhost:3000/admin.html`.

In the admin, enter the studio’s WhatsApp number with its country code, update package and add-on prices, and upload portfolio images. The public booking link stays unavailable until a number is saved. Images must be JPEG, PNG or WebP and no larger than 12 MB. Add descriptive alt text for each image.

## Content

- `data/content.json` contains the starting packages, prices and studio settings.
- `public/uploads` contains uploaded portfolio images.
- `public/terms.html` is a working draft. Confirm the highlighted policy sections and replace or approve the draft before publishing it as final terms.

The site currently has no client testimonials or portfolio photographs. Add genuine material through the admin before launch; no client names, quotes or sample work have been invented.

## Deployment

`server.js` exports an HTTP handler for serverless runtimes such as Vercel and still starts a listener when run locally. This handler export only fixes the hosting runtime contract; the current admin is not ready for serverless production use. It writes to `data/content.json` and `public/uploads`, and stores sessions in process memory. Serverless filesystems and process memory are not reliable persistent storage. The planned Supabase Auth, database, and Storage integration must replace these before enabling admin updates and uploads in production.

`npm test` runs the focused validation and admin API tests.
