# The Kormla Kay Studios

A Node.js and Express website for the Kormla Kay Studios, a Ghana-based filmmaking and photography brand. The front end is plain HTML, CSS and JavaScript; there is no client-side framework.

## Pages and features

- `/` — home page with up to four featured-work images, services and prices with expandable package details, booking information, and an editorial occasions index.
- `/portfolio.html` — image gallery with wedding, funeral, corporate and other filters, plus a link to the studio Instagram.
- `/about.html` — the studio story and founder introduction.
- `/terms.html` — supplied booking terms and conditions. Have these reviewed by legal counsel before treating them as final.
- `/admin.html` — password-protected editing for studio details, package prices, add-ons and portfolio images.

The occasions index covers weddings, funerals, birthdays, commercials, lifestyle videos, summits, conferences, expos and exhibitions, dinner events, music shows, and documentaries. It is a static, responsive layout, not a carousel. The shared navigation has an animated mobile menu and stays sticky while scrolling. Home-page sections use progressive reveal animations; the services and prices stay visible while scrolling. Content remains visible if JavaScript or the content API is unavailable. The site currently has no client testimonials or portfolio photographs. Add a short genuine selection through the admin page so Supabase can store it. Visitors can see the wider collection on Instagram. No client names, quotes or sample work have been invented.

## Preview locally in VS Code

You can view changes in your browser before committing or pushing to GitHub.

1. Open the project folder in VS Code. The correct folder contains `package.json`, `server.js` and `public`.
2. Open **Terminal → New Terminal**. On Windows, PowerShell works well.
3. Install Node.js 20 or newer if it is not already installed. After installing it, reopen VS Code so the terminal can find it.
4. Run `npm install` the first time you open the project, or after dependencies change.
5. Follow the environment setup in **Run locally** below, then run `npm start`.
6. Keep the terminal running and open **http://localhost:3000** in your browser. The admin page is **http://localhost:3000/admin.html**.
7. Save your edits in VS Code and refresh the browser. For server or startup changes, stop the server with **Ctrl+C** and run `npm start` again.

### If the preview does not open

- If `npm` is not recognized, check that Node.js is installed and reopen VS Code.
- If PowerShell cannot find `package.json`, open the folder containing that file in VS Code and start a new terminal there.
- If port 3000 is already in use, stop the other local server or choose another port using the `PORT` environment variable in the terminal, then open the address printed by the server.
- If you see a blank page or missing content, check the terminal for startup errors and refresh the page. Use the Express address above rather than opening an HTML file directly or using Live Server, since the site also needs the API.
- New testimonial images in `public/images/testimonials/` are discovered by the running server. Refresh the page after adding them. Hosted copies need a new deployment to include the files.

## Run locally

Use Node.js 20 or newer. From PowerShell:

```powershell
npm install
$env:ADMIN_PASSWORD = "replace-this-with-a-long-unique-password"
npm start
```

The site runs at `http://localhost:3000`; the admin page is at `http://localhost:3000/admin.html`. The admin password must be at least 16 characters. It is independent of Supabase credentials. Do not commit the password or any service-role key.

For local Supabase-backed image storage, set the Supabase variables in the same PowerShell session before `npm start`:

```powershell
$env:SUPABASE_URL = "https://your-project-ref.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "your-server-only-service-role-key"
$env:SUPABASE_STORAGE_BUCKET = "portfolio"
```

The project does not load `.env` files automatically. `.env` is ignored by Git, but setting a value there alone will not configure the local server.

## Supabase image storage

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. It creates the public `portfolio` Storage bucket and the `public.portfolio_images` metadata table. The table grants access to the server's `service_role`; browser clients do not need or receive that key.
3. Configure these server-side environment variables:
   - `SUPABASE_URL` — the project's URL.
   - `SUPABASE_SERVICE_ROLE_KEY` — the project's service-role key. Keep it secret; never add it to browser code or use a `NEXT_PUBLIC_` prefix.
   - `SUPABASE_STORAGE_BUCKET` — optional; defaults to `portfolio`.

When Supabase is configured, image bytes are uploaded to Storage using a short-lived signed upload URL; image metadata is stored in `portfolio_images`. This avoids sending large image files through a Vercel function. Images must be JPEG, PNG or WebP and no larger than 12 MB. Admins provide a title, alt text and category.

If Supabase cannot list portfolio metadata, the API still returns the site's core content so admin sign-in and service editing can continue. The response sets `portfolio` to `null` and includes `portfolioError`; the admin and public portfolio views display a warning. The server logs the underlying Supabase error. Check that the SQL schema was run and review the Vercel function logs for the exact Supabase response.

Without Supabase, local development stores uploaded files in `public/uploads` and image metadata in `data/content.json`. This filesystem fallback is not durable on Vercel.

## Admin and API

- `ADMIN_PASSWORD` is the admin sign-in secret; it is not connected to Supabase.
- Admin sessions use a signed, HTTP-only, same-site cookie and do not rely on in-memory session state.
- `GET /api/session` reports whether the browser has a valid admin session. An unauthenticated session is a normal `200` response with `authenticated: false`.
- `GET /api/content` returns site settings, services and portfolio data. When portfolio storage is unavailable, inspect its `portfolioError` field.
- Admin routes include `POST /api/admin/login`, `POST /api/admin/logout`, `PATCH /api/admin/settings`, `PATCH /api/admin/prices` and portfolio image upload/delete endpoints. Mutating requests use a CSRF token from the session response.

### Admin troubleshooting

1. In the browser's Network panel, inspect `GET /api/session`. If it fails, check the Vercel function logs and verify the deployment is running the Express app exported from `server.js`.
2. If `/api/session` succeeds but the admin shows a portfolio warning, authentication is separate from the issue. Check the Supabase `portfolio_images` table, confirm `supabase/schema.sql` was run, then use Vercel function logs to identify the underlying Supabase error.
3. If login responds that the password is incorrect, set `ADMIN_PASSWORD` in Vercel for the environment being tested. The value must match exactly and contain at least 16 characters.

## Vercel deployment and persistence

Vercel detects the Express app exported from the root `server.js`; no `vercel.json` is required. Add `ADMIN_PASSWORD`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in **Project Settings → Environment Variables** for Production (and separately for Preview or Development if needed). Add `SUPABASE_STORAGE_BUCKET` only if using a bucket name other than `portfolio`. Redeploy after changing environment variables.

Important persistence limit: package prices, studio name and WhatsApp number are still read from and written to `data/content.json`. Vercel's serverless filesystem is not a durable store, so admin edits to these fields may disappear between invocations or deployments. Do not rely on production edits to these fields until they are moved to persistent storage. Supabase currently persists portfolio images and their metadata only.

## Project layout

- `server.js` — Express app, API routes, admin authentication and Supabase Storage integration.
- `public/index.html`, `public/about.html`, `public/portfolio.html`, `public/terms.html` — public pages.
- `public/styles.css` — shared responsive styling, mobile navigation, sticky header and page layouts.
- `public/navigation.js` — shared mobile navigation behavior.
- `public/app.js` — home-page content, booking link and reveal behavior.
- `public/portfolio.js` — portfolio loading and filtering.
- `public/admin.html`, `public/admin.js` — admin interface and API interactions.
- `data/content.json` — starting site settings, services, prices and local portfolio metadata.
- `supabase/schema.sql` — Storage bucket and portfolio metadata table setup.
- `test/site.test.js` — API, authentication, storage and regression tests.

## Tests

Run the test suite with:

```powershell
npm test
```
