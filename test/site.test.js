const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const server = require("../server");
const {
  createApp,
  imageExtension,
  normalizeWhatsAppNumber,
  safeEqual,
  validatePriceUpdate
} = server;

const contentPath = path.join(__dirname, "..", "data", "content.json");

test("exports an Express app and serves the public pages", async (t) => {
  assert.equal(typeof server, "function");
  assert.equal(typeof server.createApp, "function");
  const httpServer = http.createServer(server);
  httpServer.listen(0);
  await new Promise((resolve) => httpServer.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    httpServer.close((error) => error ? reject(error) : resolve());
  }));

  const { port } = httpServer.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/content`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).settings.studioName, "The Kormla Kay Studios");

  const aboutPage = await fetch(`http://127.0.0.1:${port}/about.html`);
  assert.equal(aboutPage.status, 200);
  const aboutHtml = await aboutPage.text();
  assert.match(aboutHtml, /Stories Worth Remembering/);
  assert.match(aboutHtml, /founded by Kelvin Amegbor/);
  assert.match(aboutHtml, /We don’t just capture moments/);
});

test("price updates keep package structure and reject invalid amounts", async () => {
  const content = JSON.parse(await fs.readFile(contentPath, "utf8"));
  const firstPackage = content.services[0].packages[0];
  const prices = content.services.flatMap((service) => service.packages.map((packageItem) => ({
      serviceId: service.id,
      packageId: packageItem.id,
      amounts: packageItem.rates.map((rate, index) =>
        service.id === "videography" && packageItem.id === "standard" && index === 0
          ? 3200
          : rate.amount
      )
    })));
  const addOns = content.services.flatMap((service) =>
    (service.addOns || []).map((addOn, index) => ({
      serviceId: service.id,
      index,
      price: addOn.price
    }))
  );
  const updated = validatePriceUpdate(content, { prices, addOns });

  assert.equal(updated.services[0].packages[0].rates[0].amount, 3200);
  assert.equal(content.services[0].packages[0].rates[0].amount, 3000);
  const negativePrices = structuredClone(prices);
  negativePrices[0].amounts[0] = -1;
  assert.throws(() => validatePriceUpdate(content, {
    prices: negativePrices,
    addOns
  }), /whole-number price/);
  const unknownPrices = structuredClone(prices);
  unknownPrices[0].serviceId = "unknown";
  assert.throws(() => validatePriceUpdate(content, {
    prices: unknownPrices,
    addOns
  }), /whole-number price/);
  assert.throws(() => validatePriceUpdate(content, {
    prices,
    addOns: addOns.slice(1)
  }), /add-on price list is incomplete/);
  assert.equal(firstPackage.name, "Standard");
});

test("image uploads must match an allowed image signature and MIME type", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const webp = Buffer.from("RIFF0000WEBP", "ascii");

  assert.equal(imageExtension("image/png", png), ".png");
  assert.equal(imageExtension("image/jpeg", jpeg), ".jpg");
  assert.equal(imageExtension("image/webp", webp), ".webp");
  assert.equal(imageExtension("image/svg+xml", Buffer.from("<svg/>")), "");
  assert.equal(imageExtension("image/png", jpeg), "");
});

test("WhatsApp numbers are normalized and bounded", () => {
  assert.equal(normalizeWhatsAppNumber("+233 20 123 4567"), "233201234567");
  assert.equal(normalizeWhatsAppNumber(""), "");
  assert.throws(() => normalizeWhatsAppNumber("123"), /8 to 15 digits/);
  assert.throws(() => normalizeWhatsAppNumber(233201234567), /country code and digits/);
});

test("admin API authenticates, protects updates and persists studio settings", async (t) => {
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "kormla-kay-"));
  const temporaryDataPath = path.join(temporaryDirectory, "content.json");
  const temporaryUploadPath = path.join(temporaryDirectory, "uploads");
  await fs.copyFile(contentPath, temporaryDataPath);
  await fs.mkdir(temporaryUploadPath);

  const app = await createApp({
    dataPath: temporaryDataPath,
    uploadDir: temporaryUploadPath,
    publicDir: path.join(__dirname, "..", "public"),
    adminPassword: "test-password-long-enough"
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(temporaryDirectory, { recursive: true, force: true });
  });

  const blockedLogin = await fetch(`${baseUrl}/api/admin/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://another-site.example"
    },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  assert.equal(blockedLogin.status, 403);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { csrfToken } = await login.json();

  const otherApp = await createApp({
    dataPath: temporaryDataPath,
    uploadDir: temporaryUploadPath,
    publicDir: path.join(__dirname, "..", "public"),
    adminPassword: "test-password-long-enough"
  });
  const otherServer = otherApp.listen(0);
  await new Promise((resolve) => otherServer.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => otherServer.close((error) => error ? reject(error) : resolve()));
  });
  const otherAddress = otherServer.address();
  const otherBaseUrl = `http://127.0.0.1:${otherAddress.port}`;
  const crossInstanceSession = await fetch(`${otherBaseUrl}/api/session`, {
    headers: { Cookie: cookie }
  });
  assert.equal(crossInstanceSession.status, 200);
  assert.equal((await crossInstanceSession.json()).authenticated, true);

  const rejectedUpdate = await fetch(`${baseUrl}/api/admin/settings`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie
    },
    body: JSON.stringify({ studioName: "Kormla Kay", whatsappNumber: "+233 20 123 4567" })
  });
  assert.equal(rejectedUpdate.status, 403);

  const update = await fetch(`${baseUrl}/api/admin/settings`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({ studioName: "Kormla Kay", whatsappNumber: "+233 20 123 4567" })
  });
  assert.equal(update.status, 200);
  assert.deepEqual((await update.json()).settings, {
    studioName: "Kormla Kay",
    whatsappNumber: "233201234567"
  });

  const savedContent = JSON.parse(await fs.readFile(temporaryDataPath, "utf8"));
  assert.equal(savedContent.settings.whatsappNumber, "233201234567");

  const prices = savedContent.services.flatMap((service) => service.packages.map((packageItem) => ({
    serviceId: service.id,
    packageId: packageItem.id,
    amounts: packageItem.rates.map((rate, index) =>
      service.id === "videography" && packageItem.id === "standard" && index === 0
        ? 3100
        : rate.amount
    )
  })));
  const addOns = savedContent.services.flatMap((service) =>
    (service.addOns || []).map((addOn, index) => ({
      serviceId: service.id,
      index,
      price: service.id === "videography" && index === 0
        ? "GH₵2,750 per day"
        : addOn.price
    }))
  );
  const priceUpdate = await fetch(`${baseUrl}/api/admin/prices`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({ prices, addOns })
  });
  assert.equal(priceUpdate.status, 200);
  const updatedServices = (await priceUpdate.json()).services;
  assert.equal(updatedServices[0].packages[0].rates[0].amount, 3100);
  assert.equal(updatedServices[0].addOns[0].price, "GH₵2,750 per day");

  const imageForm = new FormData();
  imageForm.append("image", new Blob([
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lSQAAAAASUVORK5CYII=", "base64")
  ], { type: "image/png" }), "event.png");
  imageForm.append("title", "Test event frame");
  imageForm.append("alt", "A test image for an event");
  imageForm.append("category", "wedding");
  imageForm.append("featured", "true");
  const imageUpload = await fetch(`${baseUrl}/api/admin/images`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      "X-CSRF-Token": csrfToken
    },
    body: imageForm
  });
  assert.equal(imageUpload.status, 201);
  const { image } = await imageUpload.json();
  const publicImage = await fetch(`${baseUrl}/uploads/${image.fileName}`);
  assert.equal(publicImage.status, 200);
  assert.equal(publicImage.headers.get("content-type"), "image/png");

  const imageRemoval = await fetch(`${baseUrl}/api/admin/images/${image.id}`, {
    method: "DELETE",
    headers: {
      Cookie: cookie,
      "X-CSRF-Token": csrfToken
    }
  });
  assert.equal(imageRemoval.status, 200);
  assert.equal(JSON.parse(await fs.readFile(temporaryDataPath, "utf8")).portfolio.length, 0);
});

test("Supabase portfolio listing failures do not block admin sign-in or core content", async (t) => {
  const app = createApp({
    adminPassword: "test-password-long-enough",
    supabase: {
      url: "https://project.supabase.co",
      serviceRoleKey: "test-service-role-key",
      fetch: async () => new Response('{"message":"table unavailable"}', { status: 500 })
    }
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const contentResponse = await fetch(`${baseUrl}/api/content`);
  assert.equal(contentResponse.status, 200);
  const content = await contentResponse.json();
  assert.equal(content.portfolio, null);
  assert.match(content.portfolioError, /portfolio_images table/);
  assert.ok(Array.isArray(content.services));

  const loginResponse = await fetch(`${baseUrl}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  assert.equal(loginResponse.status, 200);
  const cookie = loginResponse.headers.get("set-cookie").split(";")[0];
  const sessionResponse = await fetch(`${baseUrl}/api/session`, {
    headers: { Cookie: cookie }
  });
  assert.equal((await sessionResponse.json()).authenticated, true);
});

test("Supabase portfolio uploads and metadata remain available across app instances", async (t) => {
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "kormla-supabase-"));
  const temporaryDataPath = path.join(temporaryDirectory, "content.json");
  const temporaryUploadPath = path.join(temporaryDirectory, "uploads");
  await fs.copyFile(contentPath, temporaryDataPath);
  await fs.mkdir(temporaryUploadPath);

  const rows = [];
  const objects = new Map();
  const mockFetch = async (input, options = {}) => {
    const url = new URL(input);
    if (!(url.pathname.startsWith("/storage/v1/object/upload/sign/") && options.method === "PUT") &&
        !(url.pathname.startsWith("/storage/v1/object/public/") && options.headers.Range)) {
      assert.equal(options.headers.apikey, "test-service-role-key");
    }
    if (url.pathname === "/storage/v1/object/portfolio" && options.method === "DELETE") {
      const { prefixes } = JSON.parse(options.body);
      prefixes.forEach((fileName) => objects.delete(fileName));
      return new Response("", { status: 200 });
    }
    if (url.pathname.startsWith("/storage/v1/object/upload/sign/portfolio/") && options.method === "POST") {
      const fileName = decodeURIComponent(url.pathname.split("/").pop());
      return new Response(JSON.stringify({
        url: `/object/upload/sign/portfolio/${fileName}?token=test-upload-token`
      }), { status: 200 });
    }
    if (url.pathname.startsWith("/storage/v1/object/upload/sign/portfolio/") && options.method === "PUT") {
      objects.set(decodeURIComponent(url.pathname.split("/").pop()), options.body);
      return new Response(JSON.stringify({ Key: url.pathname }), { status: 200 });
    }
    if (url.pathname.startsWith("/storage/v1/object/public/portfolio/") && options.headers.Range) {
      const fileName = decodeURIComponent(url.pathname.split("/").pop());
      const file = objects.get(fileName);
      return file
        ? new Response(file, { status: 206 })
        : new Response("Not found", { status: 404 });
    }
    if (url.pathname === "/rest/v1/portfolio_images" && !options.method) {
      return new Response(JSON.stringify(rows), { status: 200 });
    }
    if (url.pathname === "/rest/v1/portfolio_images" && options.method === "POST") {
      const row = { ...JSON.parse(options.body), created_at: new Date().toISOString() };
      rows.push(row);
      return new Response(JSON.stringify([row]), { status: 201 });
    }
    if (url.pathname === "/rest/v1/portfolio_images" && options.method === "DELETE") {
      const id = url.searchParams.get("id").replace("eq.", "");
      const rowIndex = rows.findIndex((row) => row.id === id);
      if (rowIndex >= 0) rows.splice(rowIndex, 1);
      return new Response(null, { status: 204 });
    }
    return new Response("Not found", { status: 404 });
  };

  const app = await createApp({
    dataPath: temporaryDataPath,
    uploadDir: temporaryUploadPath,
    publicDir: path.join(__dirname, "..", "public"),
    adminPassword: "test-password-long-enough",
    supabase: {
      url: "https://project.supabase.co",
      serviceRoleKey: "test-service-role-key",
      fetch: mockFetch
    }
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(temporaryDirectory, { recursive: true, force: true });
  });

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "test-password-long-enough" })
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { csrfToken } = await login.json();
  const imageBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lSQAAAAASUVORK5CYII=", "base64");
  const signedUrlResponse = await fetch(`${baseUrl}/api/admin/images/upload-url`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      "X-CSRF-Token": csrfToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ contentType: "image/png", fileSize: imageBytes.length })
  });
  assert.equal(signedUrlResponse.status, 200);
  const signedUrl = await signedUrlResponse.json();
  assert.equal((await mockFetch(signedUrl.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/png" },
    body: imageBytes
  })).status, 200);

  const upload = await fetch(`${baseUrl}/api/admin/images`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      "X-CSRF-Token": csrfToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      id: signedUrl.id,
      fileName: signedUrl.fileName,
      contentType: "image/png",
      title: "Test event frame",
      alt: "A test image for an event",
      category: "wedding",
      featured: true
    })
  });
  assert.equal(upload.status, 201);
  const { image } = await upload.json();
  assert.match(image.url, /^https:\/\/project\.supabase\.co\/storage\/v1\/object\/public\/portfolio\//);
  assert.equal(objects.has(image.fileName), true);

  const publicContent = await fetch(`${baseUrl}/api/content`);
  assert.equal((await publicContent.json()).portfolio[0].id, image.id);
  assert.match(publicContent.headers.get("content-security-policy"), /img-src 'self' data: https:\/\/project\.supabase\.co/);
  assert.match(publicContent.headers.get("content-security-policy"), /connect-src 'self' https:\/\/project\.supabase\.co/);

  const removal = await fetch(`${baseUrl}/api/admin/images/${image.id}`, {
    method: "DELETE",
    headers: { Cookie: cookie, "X-CSRF-Token": csrfToken }
  });
  assert.equal(removal.status, 200);
  assert.equal(rows.length, 0);
  assert.equal(objects.size, 0);
});

test("timing-safe password comparison handles equal and different strings", () => {
  assert.equal(safeEqual("same", "same"), true);
  assert.equal(safeEqual("same", "different"), false);
  assert.equal(safeEqual("", ""), true);
});
