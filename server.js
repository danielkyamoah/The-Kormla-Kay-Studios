const crypto = require("node:crypto");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { listTestimonialImages } = require("./testimonial-images");
const express = require("express");
const multer = require("multer");

const ROOT = __dirname;
const DEFAULT_DATA_PATH = path.join(ROOT, "data", "content.json");
const DEFAULT_UPLOAD_DIR = path.join(ROOT, "public", "uploads");
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const ALLOWED_CATEGORIES = new Set(["wedding", "funeral", "corporate", "other"]);
const IMAGE_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};

function safeEqual(first, second) {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);
  return firstBuffer.length === secondBuffer.length &&
    crypto.timingSafeEqual(firstBuffer, secondBuffer);
}

function createSession(adminPassword, expiresAt) {
  const session = {
    csrfToken: crypto.randomBytes(32).toString("base64url"),
    expiresAt
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const signature = crypto.createHmac("sha256", adminPassword).update(payload).digest("base64url");
  return { session, cookieValue: `${payload}.${signature}` };
}

function readSession(cookieValue, adminPassword) {
  const [payload, signature, ...extra] = cookieValue.split(".");
  if (!payload || !signature || extra.length) return null;

  const expectedSignature = crypto.createHmac("sha256", adminPassword)
    .update(payload)
    .digest("base64url");
  if (!safeEqual(signature, expectedSignature)) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session || typeof session.csrfToken !== "string" ||
        !Number.isSafeInteger(session.expiresAt) || session.expiresAt <= Date.now()) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function readCookie(request, name) {
  const cookies = request.headers.cookie || "";
  const match = cookies.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : "";
}

function imageExtension(mimeType, buffer) {
  const signatures = [
    { mimeType: "image/jpeg", extension: ".jpg", matches: buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
    { mimeType: "image/png", extension: ".png", matches: buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { mimeType: "image/webp", extension: ".webp", matches: buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP" }
  ];
  const match = signatures.find((signature) => signature.mimeType === mimeType && signature.matches);
  return match ? match.extension : "";
}

function createSupabaseStorage(options = {}) {
  const url = options.url || process.env.SUPABASE_URL || "";
  const serviceRoleKey = options.serviceRoleKey || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const bucket = options.bucket || process.env.SUPABASE_STORAGE_BUCKET || "portfolio";
  if (!url && !serviceRoleKey) return null;
  if (!url || !serviceRoleKey) {
    throw new Error("Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable Supabase portfolio storage.");
  }

  const baseUrl = new URL(url);
  if (!["http:", "https:"].includes(baseUrl.protocol)) {
    throw new Error("SUPABASE_URL must use HTTP or HTTPS.");
  }
  const fetchRequest = options.fetch || globalThis.fetch;
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`
  };
  const restUrl = `${baseUrl.origin}/rest/v1/portfolio_images`;
  const storageUrl = `${baseUrl.origin}/storage/v1/object/${encodeURIComponent(bucket)}`;
  const publicStorageUrl = `${baseUrl.origin}/storage/v1/object/public/${encodeURIComponent(bucket)}`;

  async function request(url, requestOptions = {}) {
    const response = await fetchRequest(url, {
      ...requestOptions,
      headers: { ...headers, ...(requestOptions.headers || {}) }
    });
    const body = await response.text();
    if (!response.ok) {
      throw new Error(`Supabase request failed (${response.status}): ${body || response.statusText}`);
    }
    return body ? JSON.parse(body) : null;
  }

  function toImage(row) {
    return {
      id: row.id,
      fileName: row.file_name,
      url: `${publicStorageUrl}/${encodeURIComponent(row.file_name)}`,
      title: row.title,
      alt: row.alt,
      category: row.category,
      featured: row.featured
    };
  }

  async function saveMetadata(image) {
    const [row] = await request(restUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({
        id: image.id,
        file_name: image.fileName,
        title: image.title,
        alt: image.alt,
        category: image.category,
        featured: image.featured
      })
    });
    if (!row) throw new Error("Supabase did not return the saved portfolio image.");
    return toImage(row);
  }

  async function removeObject(fileName) {
    await request(storageUrl, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [fileName] })
    });
  }

  return {
    origin: baseUrl.origin,
    async list() {
      const rows = await request(`${restUrl}?select=*&order=created_at.desc`);
      if (!Array.isArray(rows)) throw new Error("Supabase returned an invalid portfolio image list.");
      return rows.map(toImage);
    },
    async add(image, buffer, mimeType) {
      const objectUrl = `${storageUrl}/${encodeURIComponent(image.fileName)}`;
      await request(objectUrl, {
        method: "POST",
        headers: { "Content-Type": mimeType, "x-upsert": "false" },
        body: buffer
      });
      try {
        return await saveMetadata(image);
      } catch (error) {
        try {
          await removeObject(image.fileName);
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            "The image metadata could not be saved and the uploaded file could not be cleaned up."
          );
        }
        throw error;
      }
    },
    async createSignedUploadUrl(fileName) {
      const signed = await request(
        `${baseUrl.origin}/storage/v1/object/upload/sign/${encodeURIComponent(bucket)}/${encodeURIComponent(fileName)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ upsert: false })
        }
      );
      if (!signed || typeof signed.url !== "string") {
        throw new Error("Supabase did not return an image upload URL.");
      }
      const signedPath = signed.url.startsWith("/")
        ? signed.url
        : `/${signed.url}`;
      const signedUrl = signed.url.startsWith("http")
        ? signed.url
        : `${baseUrl.origin}/storage/v1${signedPath}`;
      if (new URL(signedUrl).origin !== baseUrl.origin) {
        throw new Error("Supabase returned an upload URL for an unexpected host.");
      }
      return signedUrl;
    },
    async confirmUpload(image, mimeType) {
      const objectUrl = `${publicStorageUrl}/${encodeURIComponent(image.fileName)}`;
      const response = await fetchRequest(objectUrl, { headers: { Range: "bytes=0-11" } });
      if (!response.ok) {
        throw Object.assign(new Error("The uploaded image could not be found in Supabase."), { status: 400 });
      }
      const signature = Buffer.from(await response.arrayBuffer());
      if (!imageExtension(mimeType, signature)) {
        throw Object.assign(new Error("The uploaded file is not a valid JPEG, PNG or WebP image."), { status: 415 });
      }
      try {
        return await saveMetadata(image);
      } catch (error) {
        try {
          await removeObject(image.fileName);
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            "The image metadata could not be saved and the uploaded file could not be cleaned up."
          );
        }
        throw error;
      }
    },
    async remove(image) {
      await request(`${restUrl}?id=eq.${encodeURIComponent(image.id)}`, {
        method: "DELETE"
      });
      await removeObject(image.fileName);
    }
  };
}

function validatePriceUpdate(content, body) {
  if (!body || !Array.isArray(body.prices)) {
    throw Object.assign(new Error("Send the updated package prices."), { status: 400 });
  }

  const expectedPackages = content.services.flatMap((service) =>
    service.packages.map((packageItem) => ({ serviceId: service.id, packageItem }))
  );
  const expectedAddOns = content.services.flatMap((service) =>
    (service.addOns || []).map((addOn, index) => ({ serviceId: service.id, index, addOn }))
  );
  if (body.prices.length !== expectedPackages.length) {
    throw Object.assign(new Error("The price list is incomplete. Reload the page and try again."), { status: 400 });
  }
  if (!Array.isArray(body.addOns) || body.addOns.length !== expectedAddOns.length) {
    throw Object.assign(new Error("The add-on price list is incomplete. Reload the page and try again."), { status: 400 });
  }

  const updated = structuredClone(content);
  const seen = new Set();
  for (const update of body.prices) {
    const key = `${update.serviceId}/${update.packageId}`;
    if (seen.has(key)) {
      throw Object.assign(new Error("A package appears more than once in the update."), { status: 400 });
    }
    seen.add(key);

    const expected = expectedPackages.find((entry) =>
      entry.serviceId === update.serviceId && entry.packageItem.id === update.packageId
    );
    if (!expected || !Array.isArray(update.amounts) ||
        update.amounts.length !== expected.packageItem.rates.length ||
        update.amounts.some((amount) =>
          !Number.isSafeInteger(amount) || amount < 0 || amount > 10000000
        )) {
      throw Object.assign(new Error("Enter a whole-number price from GH₵0 to GH₵10,000,000 for every package."), { status: 400 });
    }

    const service = updated.services.find((item) => item.id === update.serviceId);
    const packageItem = service.packages.find((item) => item.id === update.packageId);
    packageItem.rates.forEach((rate, index) => {
      rate.amount = update.amounts[index];
    });
  }

  const seenAddOns = new Set();
  for (const update of body.addOns) {
    const key = `${update.serviceId}/${update.index}`;
    if (seenAddOns.has(key)) {
      throw Object.assign(new Error("An add-on appears more than once in the update."), { status: 400 });
    }
    seenAddOns.add(key);

    const expected = expectedAddOns.find((entry) =>
      entry.serviceId === update.serviceId && entry.index === update.index
    );
    if (!expected || typeof update.price !== "string" ||
        update.price.trim().length < 1 || update.price.trim().length > 100) {
      throw Object.assign(new Error("Enter an add-on rate from 1 to 100 characters for every add-on."), { status: 400 });
    }

    const service = updated.services.find((item) => item.id === update.serviceId);
    service.addOns[update.index].price = update.price.trim();
  }

  return updated;
}

function normalizeWhatsAppNumber(value) {
  if (typeof value !== "string") {
    throw Object.assign(new Error("Enter a WhatsApp number using country code and digits only."), { status: 400 });
  }
  const digits = value.replace(/\D/g, "");
  if (value.trim() && (digits.length < 8 || digits.length > 15)) {
    throw Object.assign(new Error("Enter a WhatsApp number with 8 to 15 digits, including its country code."), { status: 400 });
  }
  return digits;
}

function createApp(options = {}) {
  const dataPath = options.dataPath || DEFAULT_DATA_PATH;
  const uploadDir = options.uploadDir || DEFAULT_UPLOAD_DIR;
  const publicDir = options.publicDir || path.join(ROOT, "public");
  const adminPassword = options.adminPassword || process.env.ADMIN_PASSWORD || "";
  const loginAttempts = new Map();
  const supabaseStorage = createSupabaseStorage(options.supabase || {});
  const content = JSON.parse(fsSync.readFileSync(dataPath, "utf8"));
  const app = express();

  app.disable("x-powered-by");
  app.use((request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    const supabaseOrigin = supabaseStorage ? ` ${supabaseStorage.origin}` : "";
    response.setHeader("Content-Security-Policy", `default-src 'self'; img-src 'self' data:${supabaseOrigin}; style-src 'self'; script-src 'self'; connect-src 'self'${supabaseOrigin}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`);
    next();
  });
  app.use(express.json({ limit: "32kb" }));
  app.use("/api", (request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  const persist = async (nextContent) => {
    const temporaryPath = `${dataPath}.${crypto.randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporaryPath, `${JSON.stringify(nextContent, null, 2)}\n`, { flag: "wx" });
      await fs.rename(temporaryPath, dataPath);
    } finally {
      await fs.rm(temporaryPath, { force: true });
    }
    Object.assign(content, nextContent);
  };

  const sessionFromRequest = (request) => {
    return readSession(readCookie(request, "studio_session"), adminPassword);
  };

  const sameOrigin = (request, response, next) => {
    const origin = request.get("origin");
    const host = request.get("host");
    if (origin) {
      try {
        if (new URL(origin).host !== host) {
          return response.status(403).json({ error: "This request did not come from this site." });
        }
      } catch {
        return response.status(403).json({ error: "This request did not come from this site." });
      }
    }
    next();
  };

  const requireAdmin = (request, response, next) => {
    const session = sessionFromRequest(request);
    if (!session) return response.status(401).json({ error: "Sign in to manage the studio site." });
    request.adminSession = session;
    next();
  };

  const requireCsrf = (request, response, next) => {
    if (!request.adminSession || !safeEqual(request.get("x-csrf-token") || "", request.adminSession.csrfToken)) {
      return response.status(403).json({ error: "Your session expired. Sign in again and retry." });
    }
    next();
  };

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    fileFilter(request, file, callback) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
        return callback(Object.assign(new Error("Upload a JPEG, PNG or WebP image."), { status: 415 }));
      }
      callback(null, true);
    }
  });

  app.get("/api/testimonials", async (request, response, next) => {
    try {
      return response.json(await listTestimonialImages(publicDir));
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/content", async (request, response) => {
    if (!supabaseStorage) {
      return response.json({ ...content, portfolio: content.portfolio });
    }

    try {
      const uploadedPortfolio = await supabaseStorage.list();
      return response.json({ ...content, portfolio: [...content.portfolio, ...uploadedPortfolio] });
    } catch (error) {
      console.error("Supabase portfolio metadata could not be loaded:", error);
      return response.json({
        ...content,
        portfolio: null,
        portfolioError: "Portfolio images are unavailable. Check the Supabase portfolio_images table and Vercel function logs."
      });
    }
  });

  app.get("/api/session", (request, response) => {
    const session = sessionFromRequest(request);
    response.json({
      authenticated: Boolean(session),
      csrfToken: session ? session.csrfToken : "",
      imageUploadMode: supabaseStorage ? "direct" : "multipart"
    });
  });

  app.post("/api/admin/login", sameOrigin, (request, response) => {
    if (!adminPassword || adminPassword.length < 16) {
      return response.status(503).json({ error: "Admin sign-in is not configured. Set ADMIN_PASSWORD to a password with at least 16 characters, then restart the server." });
    }

    const address = request.ip;
    const now = Date.now();
    const attempt = loginAttempts.get(address);
    if (attempt && attempt.count >= 10 && now - attempt.startedAt < 15 * 60 * 1000) {
      return response.status(429).json({ error: "Too many sign-in attempts. Wait 15 minutes and try again." });
    }
    if (!request.body || typeof request.body.password !== "string" ||
        !safeEqual(request.body.password, adminPassword)) {
      const current = attempt && now - attempt.startedAt < 15 * 60 * 1000
        ? attempt
        : { count: 0, startedAt: now };
      current.count += 1;
      loginAttempts.set(address, current);
      return response.status(401).json({ error: "That password did not match. Try again." });
    }

    loginAttempts.delete(address);
    const { session, cookieValue } = createSession(adminPassword, now + SESSION_TTL_MS);
    response.setHeader("Set-Cookie", `studio_session=${cookieValue}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
    response.json({ authenticated: true, csrfToken: session.csrfToken });
  });

  app.post("/api/admin/logout", sameOrigin, requireAdmin, requireCsrf, (request, response) => {
    response.setHeader("Set-Cookie", "studio_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
    response.json({ authenticated: false });
  });

  app.patch("/api/admin/settings", sameOrigin, requireAdmin, requireCsrf, async (request, response, next) => {
    try {
      if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
        return response.status(400).json({ error: "Send the studio name and WhatsApp number." });
      }
      const studioName = typeof request.body.studioName === "string" ? request.body.studioName.trim() : "";
      const whatsappNumber = normalizeWhatsAppNumber(request.body.whatsappNumber);
      if (studioName.length < 2 || studioName.length > 80) {
        return response.status(400).json({ error: "The studio name must be between 2 and 80 characters." });
      }
      const updated = structuredClone(content);
      updated.settings = { studioName, whatsappNumber };
      await persist(updated);
      response.json({ settings: content.settings });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/admin/prices", sameOrigin, requireAdmin, requireCsrf, async (request, response, next) => {
    try {
      const updated = validatePriceUpdate(content, request.body);
      await persist(updated);
      response.json({ services: content.services });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/admin/images/upload-url", sameOrigin, requireAdmin, requireCsrf, async (request, response, next) => {
    try {
      if (!supabaseStorage) {
        return response.status(404).json({ error: "Direct image uploads are not configured." });
      }
      const { contentType, fileSize } = request.body || {};
      if (!IMAGE_EXTENSIONS[contentType]) {
        return response.status(415).json({ error: "Upload a JPEG, PNG or WebP image." });
      }
      if (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_IMAGE_BYTES) {
        return response.status(413).json({ error: "Images must be 12 MB or smaller." });
      }

      const id = crypto.randomUUID();
      const fileName = `${id}${IMAGE_EXTENSIONS[contentType]}`;
      const uploadUrl = await supabaseStorage.createSignedUploadUrl(fileName);
      response.json({ id, fileName, uploadUrl });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/admin/images", sameOrigin, requireAdmin, requireCsrf, (request, response, next) => {
    if (supabaseStorage && request.is("application/json")) return next();
    upload.single("image")(request, response, next);
  }, async (request, response, next) => {
    try {
      if (supabaseStorage && !request.file) {
        const { id, fileName, contentType } = request.body || {};
        const extension = IMAGE_EXTENSIONS[contentType];
        const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!extension || !uuidPattern.test(id || "") || fileName !== `${id}${extension}`) {
          return response.status(400).json({ error: "The image upload details are invalid. Please try uploading again." });
        }
        const title = typeof request.body.title === "string" ? request.body.title.trim() : "";
        const alt = typeof request.body.alt === "string" ? request.body.alt.trim() : "";
        const category = request.body.category;
        if (title.length < 2 || title.length > 100) {
          return response.status(400).json({ error: "Give the image a title between 2 and 100 characters." });
        }
        if (alt.length < 5 || alt.length > 250) {
          return response.status(400).json({ error: "Write descriptive alt text between 5 and 250 characters." });
        }
        if (!ALLOWED_CATEGORIES.has(category)) {
          return response.status(400).json({ error: "Choose an available portfolio category." });
        }
        const image = {
          id,
          fileName,
          title,
          alt,
          category,
          featured: request.body.featured === true
        };
        const savedImage = await supabaseStorage.confirmUpload(image, contentType);
        return response.status(201).json({ image: savedImage });
      }
      if (!request.file) return response.status(400).json({ error: "Choose an image to upload." });
      const extension = imageExtension(request.file.mimetype, request.file.buffer);
      if (!extension) return response.status(415).json({ error: "The file contents do not match a supported JPEG, PNG or WebP image." });

      const title = typeof request.body.title === "string" ? request.body.title.trim() : "";
      const alt = typeof request.body.alt === "string" ? request.body.alt.trim() : "";
      const category = request.body.category;
      if (title.length < 2 || title.length > 100) {
        return response.status(400).json({ error: "Give the image a title between 2 and 100 characters." });
      }
      if (alt.length < 5 || alt.length > 250) {
        return response.status(400).json({ error: "Write descriptive alt text between 5 and 250 characters." });
      }
      if (!ALLOWED_CATEGORIES.has(category)) {
        return response.status(400).json({ error: "Choose an available portfolio category." });
      }

      const fileName = `${crypto.randomUUID()}${extension}`;
      const destination = path.join(uploadDir, fileName);
      const updated = structuredClone(content);
      const image = {
        id: crypto.randomUUID(),
        fileName,
        title,
        alt,
        category,
        featured: request.body.featured === "true"
      };
      let savedImage = image;
      if (supabaseStorage) {
        savedImage = await supabaseStorage.add(image, request.file.buffer, request.file.mimetype);
      } else {
        await fs.writeFile(destination, request.file.buffer, { flag: "wx" });
        updated.portfolio.push(image);
        try {
          await persist(updated);
        } catch (error) {
          await fs.rm(destination, { force: true });
          throw error;
        }
      }
      response.status(201).json({ image: savedImage });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/admin/images/:id", sameOrigin, requireAdmin, requireCsrf, async (request, response, next) => {
    try {
      const images = supabaseStorage ? await supabaseStorage.list() : content.portfolio;
      const image = images.find((item) => item.id === request.params.id);
      if (!image) return response.status(404).json({ error: "That portfolio image was not found." });
      if (supabaseStorage) {
        await supabaseStorage.remove(image);
      } else {
        const updated = structuredClone(content);
        updated.portfolio = updated.portfolio.filter((item) => item.id !== image.id);
        await persist(updated);
        await fs.rm(path.join(uploadDir, path.basename(image.fileName)), { force: true });
      }
      response.json({ removed: true });
    } catch (error) {
      next(error);
    }
  });

  app.use("/uploads", express.static(uploadDir, {
    fallthrough: false,
    index: false,
    maxAge: "1d"
  }));
  app.use(express.static(publicDir, { extensions: ["html"] }));

  app.use((request, response) => {
    response.status(404).sendFile(path.join(publicDir, "404.html"));
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return response.status(413).json({ error: "Images must be 12 MB or smaller." });
    }
    if (error.status) return response.status(error.status).json({ error: error.message });
    console.error(error);
    if (request.path.startsWith("/api/admin/images") &&
        /^Supabase request failed \(\d+\):/.test(error.message || "")) {
      return response.status(502).json({
        error: `Supabase could not complete the portfolio upload. ${error.message}`
      });
    }
    response.status(500).json({ error: "The request could not be completed. Please try again." });
  });

  return app;
}

const app = createApp();

if (require.main === module) {
  const password = process.env.ADMIN_PASSWORD || "";
  if (password.length < 16) {
    console.error("Set ADMIN_PASSWORD to a password with at least 16 characters before starting the site.");
    process.exitCode = 1;
  } else {
    const port = Number(process.env.PORT) || 3000;
    app.listen(port, () => {
      console.log(`Kormla Kay Studios site is available at http://localhost:${port}`);
    });
  }
}

module.exports = Object.assign(app, {
  createApp,
  createSupabaseStorage,
  imageExtension,
  normalizeWhatsAppNumber,
  safeEqual,
  validatePriceUpdate
});
