const loginPanel = document.querySelector("#login-panel");
const adminTools = document.querySelector("#admin-tools");
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const passwordVisibility = document.querySelector("#password-visibility");
const priceEditor = document.querySelector("#price-editor");
const addOnEditor = document.querySelector("#addon-editor");
let csrfToken = "";
let imageUploadMode = "multipart";
let siteContent = null;

passwordVisibility.addEventListener("click", () => {
  const passwordInput = document.querySelector("#admin-password");
  const shouldShow = passwordInput.type === "password";
  passwordInput.type = shouldShow ? "text" : "password";
  passwordVisibility.setAttribute("aria-label", `${shouldShow ? "Hide" : "Show"} password`);
  passwordVisibility.setAttribute("aria-pressed", String(shouldShow));
});

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[character]);

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (csrfToken && options.method && options.method !== "GET") {
    headers.set("X-CSRF-Token", csrfToken);
  }
  const response = await fetch(path, { ...options, headers, credentials: "same-origin" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("is-error", isError);
  element.classList.toggle("is-success", Boolean(message) && !isError);
}

function renderPrices(services) {
  priceEditor.innerHTML = services.map((service) => `
    <fieldset class="price-service">
      <legend>${escapeHTML(service.title)}</legend>
      ${service.packages.map((packageItem) => `
        <div class="price-package">
          <h3>${escapeHTML(packageItem.name)}</h3>
          <div class="price-inputs">
            ${packageItem.rates.map((rate, index) => {
              const id = `price-${service.id}-${packageItem.id}-${index}`;
              return `<div class="field">
                <label for="${escapeHTML(id)}">${escapeHTML(rate.label)} price (GH₵)</label>
                <input id="${escapeHTML(id)}" type="number" min="0" max="10000000" step="1" value="${rate.amount}" required data-service="${escapeHTML(service.id)}" data-package="${escapeHTML(packageItem.id)}" data-index="${index}">
              </div>`;
            }).join("")}
          </div>
        </div>`).join("")}
    </fieldset>`).join("");
  addOnEditor.innerHTML = services.filter((service) => service.addOns && service.addOns.length)
    .map((service) => `
      <fieldset class="price-service">
        <legend>${escapeHTML(service.title)} add-ons</legend>
        ${service.addOns.map((addOn, index) => {
        const id = `addon-${service.id}-${index}`;
        return `<div class="price-package">
          <div class="field">
            <label for="${escapeHTML(id)}">${escapeHTML(addOn.label)} price</label>
            <input id="${escapeHTML(id)}" type="text" maxlength="100" value="${escapeHTML(addOn.price)}" required data-service="${escapeHTML(service.id)}" data-addon-index="${index}">
          </div>
        </div>`;
        }).join("")}
      </fieldset>`).join("");
}

function renderGallery(images) {
  const gallery = document.querySelector("#admin-gallery");
  if (!images.length) {
    gallery.innerHTML = `<p class="empty-message">No portfolio images have been uploaded.</p>`;
    return;
  }
  gallery.innerHTML = images.map((image) => `
    <article class="admin-image">
      <img src="${escapeHTML(image.url || `/uploads/${encodeURIComponent(image.fileName)}`)}" alt="${escapeHTML(image.alt)}" width="360" height="270" loading="lazy">
      <div class="admin-image-info">
        <h3>${escapeHTML(image.title)}</h3>
        <p>${escapeHTML(image.category)}</p>
        ${image.featured ? `<p>Featured on home page</p>` : ""}
        ${image.bundled ? `<p>Included with the website</p>` : `<button class="button button-outline delete-image" type="button" data-image-id="${escapeHTML(image.id)}">Remove image</button>`}
      </div>
    </article>`).join("");
}

function renderContent(content) {
  siteContent = {
    ...content,
    portfolio: Array.isArray(content.portfolio) ? content.portfolio : []
  };
  document.querySelector("#studio-name-input").value = siteContent.settings.studioName;
  document.querySelector("#whatsapp-number").value = siteContent.settings.whatsappNumber
    ? `+${content.settings.whatsappNumber}`
    : "";
  renderPrices(siteContent.services);
  renderGallery(siteContent.portfolio);
  const portfolioWarning = document.querySelector("#portfolio-storage-warning");
  showMessage(portfolioWarning, content.portfolioError || "", Boolean(content.portfolioError));
  portfolioWarning.hidden = !content.portfolioError;
}

async function loadAdmin() {
  const session = await request("/api/session");
  csrfToken = session.csrfToken;
  imageUploadMode = session.imageUploadMode || "multipart";
  if (!session.authenticated) {
    loginPanel.hidden = false;
    adminTools.hidden = true;
    document.querySelector("#admin-password").focus();
    return;
  }
  const content = await request("/api/content");
  loginPanel.hidden = true;
  adminTools.hidden = false;
  renderContent(content);
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = loginForm.querySelector("button");
  button.disabled = true;
  button.textContent = "Signing in…";
  showMessage(loginMessage, "");
  try {
    const result = await request("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: loginForm.elements.password.value })
    });
    csrfToken = result.csrfToken;
    loginForm.reset();
    await loadAdmin();
  } catch (error) {
    showMessage(loginMessage, error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
});

document.querySelector("#logout-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await request("/api/admin/logout", { method: "POST" });
    csrfToken = "";
    loginPanel.hidden = false;
    adminTools.hidden = true;
    showMessage(loginMessage, "You have signed out.");
  } catch (error) {
    showMessage(loginMessage, error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  const message = document.querySelector("#settings-message");
  button.disabled = true;
  button.textContent = "Saving…";
  showMessage(message, "");
  try {
    const result = await request("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studioName: form.elements.studioName.value,
        whatsappNumber: form.elements.whatsappNumber.value
      })
    });
    siteContent.settings = result.settings;
    showMessage(message, "Studio details saved.");
  } catch (error) {
    showMessage(message, error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Save studio details";
  }
});

document.querySelector("#prices-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  const message = document.querySelector("#prices-message");
  button.disabled = true;
  button.textContent = "Saving…";
  showMessage(message, "");
  const grouped = new Map();
  form.querySelectorAll("input[data-service]").forEach((input) => {
    if (input.hasAttribute("data-addon-index")) return;
    const key = `${input.dataset.service}/${input.dataset.package}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        serviceId: input.dataset.service,
        packageId: input.dataset.package,
        amounts: []
      });
    }
    grouped.get(key).amounts[Number(input.dataset.index)] = Number(input.value);
  });
  const addOns = [...document.querySelectorAll("#addon-editor input[data-addon-index]")].map((input) => ({
    serviceId: input.dataset.service,
    index: Number(input.dataset.addonIndex),
    price: input.value
  }));
  try {
    const result = await request("/api/admin/prices", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prices: [...grouped.values()], addOns })
    });
    siteContent.services = result.services;
    renderPrices(siteContent.services);
    showMessage(message, "Package prices saved.");
  } catch (error) {
    showMessage(message, error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Save all prices";
  }
});

document.querySelector("#image-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  const message = document.querySelector("#image-message");
  button.disabled = true;
  button.textContent = "Uploading…";
  showMessage(message, "");
  const formData = new FormData(form);
  formData.set("featured", String(form.elements.featured.checked));
  try {
    let result;
    if (imageUploadMode === "direct") {
      const file = form.elements.image.files[0];
      const metadata = {
        title: form.elements.title.value,
        alt: form.elements.alt.value,
        category: form.elements.category.value,
        featured: form.elements.featured.checked
      };
      const signedUpload = await request("/api/admin/images/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType: file.type, fileSize: file.size })
      });
      const uploadResponse = await fetch(signedUpload.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file
      });
      if (!uploadResponse.ok) {
        const detail = await uploadResponse.text();
        throw new Error(detail || "The image could not be uploaded to storage.");
      }
      result = await request("/api/admin/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...metadata,
          id: signedUpload.id,
          fileName: signedUpload.fileName,
          contentType: file.type
        })
      });
    } else {
      result = await request("/api/admin/images", {
        method: "POST",
        body: formData
      });
    }
    siteContent.portfolio.push(result.image);
    renderGallery(siteContent.portfolio);
    form.reset();
    showMessage(message, "Image added to the portfolio.");
  } catch (error) {
    showMessage(message, error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Upload image";
  }
});

document.querySelector("#admin-gallery").addEventListener("click", async (event) => {
  const button = event.target.closest("button.delete-image");
  if (!button) return;
  button.disabled = true;
  try {
    await request(`/api/admin/images/${encodeURIComponent(button.dataset.imageId)}`, { method: "DELETE" });
    siteContent.portfolio = siteContent.portfolio.filter((image) => image.id !== button.dataset.imageId);
    renderGallery(siteContent.portfolio);
  } catch (error) {
    button.disabled = false;
    const message = document.querySelector("#image-message");
    showMessage(message, error.message, true);
  }
});

loadAdmin().catch((error) => {
  loginPanel.hidden = false;
  showMessage(loginMessage, error.message, true);
});
