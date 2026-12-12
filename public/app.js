const serviceList = document.querySelector("#service-list");
const featuredWork = document.querySelector("#featured-work");
const portfolioGrid = document.querySelector("#portfolio-grid");
const portfolioFilters = document.querySelector("#portfolio-filters");
const portfolioCount = document.querySelector("#portfolio-count");
const menuToggle = document.querySelector("#menu-toggle");
const mainNav = document.querySelector("#main-nav");

if (menuToggle && mainNav) {
  const setMenuOpen = (isOpen) => {
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    mainNav.classList.toggle("is-open", isOpen);
  };

  menuToggle.addEventListener("click", () => {
    setMenuOpen(menuToggle.getAttribute("aria-expanded") !== "true");
  });
  mainNav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenuOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setMenuOpen(false);
    menuToggle.focus();
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 620) setMenuOpen(false);
  });
}

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[character]);

const formatPrice = (amount) => new Intl.NumberFormat("en-GH", {
  style: "currency",
  currency: "GHS",
  maximumFractionDigits: 0
}).format(amount);

function renderService(service) {
  const packages = service.packages.map((packageItem, index) => {
    const rates = packageItem.rates.map((rate) => `
      <span class="package-rate">
        <span>${escapeHTML(rate.label)}</span>
        <strong>${formatPrice(rate.amount)}</strong>
      </span>`).join("");
    const inclusions = packageItem.inclusions.map((item) => `<li>${escapeHTML(item)}</li>`).join("");
    return `
      <article class="package-row package-row-${index + 1}">
        <div class="package-main">
          <h3>${escapeHTML(packageItem.name)}</h3>
          <div class="package-rates">${rates}</div>
        </div>
        <details class="package-details">
          <summary>What’s included</summary>
          <ul>${inclusions}</ul>
        </details>
      </article>`;
  }).join("");

  const addOns = service.addOns && service.addOns.length
    ? `<div class="service-extras">
        <h4>Optional add-ons</h4>
        <dl>${service.addOns.map((item) =>
          `<div><dt>${escapeHTML(item.label)}</dt><dd>${escapeHTML(item.price)}</dd></div>`
        ).join("")}</dl>
      </div>`
    : "";
  const notes = service.notes && service.notes.length
    ? `<ul class="service-notes">${service.notes.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>`
    : "";
  const styles = service.styles && service.styles.length
    ? `<p class="style-note">The approach: ${service.styles.map(escapeHTML).join(", ")}.</p>`
    : "";

  return `
    <section class="service-group reveal-item" id="service-${escapeHTML(service.id)}" aria-labelledby="heading-${escapeHTML(service.id)}">
      <div class="service-intro">
        <h3 id="heading-${escapeHTML(service.id)}">${escapeHTML(service.title)}</h3>
        <p>${escapeHTML(service.intro)}</p>
      </div>
      <div class="package-list">${packages}</div>
      ${addOns}
      ${notes}
      ${styles}
    </section>`;
}

function imageCard(image, className = "") {
  const source = `/uploads/${encodeURIComponent(image.fileName)}`;
  return `
    <figure class="work-card reveal-item ${className}">
      <img src="${source}" alt="${escapeHTML(image.alt)}" width="1200" height="900" loading="lazy">
      <figcaption>${escapeHTML(image.title)}</figcaption>
    </figure>`;
}

function renderImages(images, activeCategory = "all") {
  const filtered = activeCategory === "all"
    ? images
    : images.filter((image) => image.category === activeCategory);
  portfolioCount.textContent = filtered.length
    ? `${filtered.length} ${filtered.length === 1 ? "image" : "images"} in this collection.`
    : "There are no images in this collection yet.";
  portfolioGrid.innerHTML = filtered.length
    ? filtered.map((image, index) => imageCard(image, `portfolio-card portfolio-card-${index % 4 + 1}`)).join("")
    : `<p class="empty-message portfolio-empty">Portfolio images will appear here after the studio adds its work.</p>`;
}

function renderFilters(images) {
  portfolioFilters.hidden = images.length === 0;
  const categories = [
    { id: "all", label: "All work" },
    { id: "event", label: "Events" },
    { id: "corporate", label: "Corporate" },
    { id: "portrait", label: "Portraits" }
  ].filter((category) => category.id === "all" || images.some((image) => image.category === category.id));
  portfolioFilters.innerHTML = categories.map((category, index) =>
    `<button type="button" class="filter-button${index === 0 ? " is-active" : ""}" data-category="${category.id}" aria-pressed="${index === 0}">${category.label}</button>`
  ).join("");

  portfolioFilters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    portfolioFilters.querySelectorAll("button").forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderImages(images, button.dataset.category);
    observeReveals(portfolioGrid);
  });
}

function renderBooking(number) {
  const action = document.querySelector("#booking-action");
  if (!number) {
    action.innerHTML = `<p class="empty-message">WhatsApp booking will be available when the studio adds its contact number.</p>`;
    return;
  }
  const message = encodeURIComponent("Hello, I’d like to ask about booking a photography or videography package.");
  action.innerHTML = `<a class="button button-light" href="https://wa.me/${encodeURIComponent(number)}?text=${message}" target="_blank" rel="noopener noreferrer">Start a WhatsApp conversation</a>`;
}

function observeReveals(root = document) {
  const elements = root.querySelectorAll(".reveal, .reveal-item");
  if (!("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    elements.forEach((element) => element.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });

  elements.forEach((element) => observer.observe(element));
}

function setCurrentSection() {
  const links = [...document.querySelectorAll(".main-nav a")];
  const sections = links.map((link) => document.querySelector(link.getAttribute("href"))).filter(Boolean);
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting)
      .sort((first, second) => second.intersectionRatio - first.intersectionRatio)[0];
    if (!visible) return;
    links.forEach((link) => {
      if (link.getAttribute("href") === `#${visible.target.id}`) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }, { rootMargin: "-25% 0px -65% 0px", threshold: [0, 0.25, 0.5] });
  sections.forEach((section) => observer.observe(section));
}

async function loadSite() {
  try {
    const response = await fetch("/api/content");
    if (!response.ok) throw new Error("The site information could not be loaded.");
    const content = await response.json();
    const name = content.settings.studioName;
    document.querySelector("#studio-name").textContent = name;
    document.querySelector("#footer-name").textContent = name;
    document.querySelector("#current-year").textContent = new Date().getFullYear();
    document.title = `${name} — stories kept in frame`;
    serviceList.innerHTML = content.services.map(renderService).join("");

    const images = content.portfolio || [];
    const heroImage = images.find((image) => image.featured) || images[0];
    if (heroImage) {
      const heroFrame = document.querySelector("#hero-frame");
      heroFrame.innerHTML = `<img src="/uploads/${encodeURIComponent(heroImage.fileName)}" alt="${escapeHTML(heroImage.alt)}" width="1200" height="1500" fetchpriority="high"><span class="frame-corner frame-corner-top" aria-hidden="true"></span><span class="frame-corner frame-corner-bottom" aria-hidden="true"></span>`;
      featuredWork.innerHTML = images.filter((image) => image.featured).slice(0, 3)
        .map((image, index) => imageCard(image, `featured-card featured-card-${index + 1}`)).join("") ||
        `<p class="empty-message">The studio will feature selected photographs here.</p>`;
    }

    renderFilters(images);
    renderImages(images);
    renderBooking(content.settings.whatsappNumber);
    setCurrentSection();
    observeReveals();
  } catch (error) {
    serviceList.innerHTML = `<p class="error-message">${escapeHTML(error.message)} Refresh the page to try again.</p>`;
    featuredWork.innerHTML = `<p class="error-message">The selected work could not be loaded.</p>`;
  }
}

loadSite();
