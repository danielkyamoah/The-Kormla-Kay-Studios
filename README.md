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

Deploy behind HTTPS and set `ADMIN_PASSWORD` in the hosting provider’s secret/environment settings. The app writes to `data/content.json` and `public/uploads`, so the host must provide persistent writable storage for both paths. Some serverless hosts use temporary filesystems; those need a persistent volume or object-storage adapter before use. The admin session is held in server memory and ends when the server restarts.

`npm test` runs the focused validation and admin API tests.
