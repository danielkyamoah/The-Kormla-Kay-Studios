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

function renderPortfolio(images, activeCategory = "all") {
  const filtered = activeCategory === "all"
    ? images
    : images.filter((image) => image.category === activeCategory);
  portfolioCount.textContent = filtered.length
    ? `${filtered.length} ${filtered.length === 1 ? "image" : "images"} in this collection.`
    : "There are no images in this collection yet.";
  portfolioGrid.innerHTML = filtered.length
    ? filtered.map((image, index) => {
      const source = escapeHTML(image.url || `/uploads/${encodeURIComponent(image.fileName)}`);
      return `<figure class="work-card portfolio-card portfolio-card-${index % 4 + 1}">
        <img src="${source}" alt="${escapeHTML(image.alt)}" width="1200" height="900" loading="lazy">
        <figcaption>${escapeHTML(image.title)}</figcaption>
      </figure>`;
    }).join("")
    : `<p class="empty-message portfolio-empty">Portfolio images will appear here after the studio adds its work.</p>`;
}

function renderFilters(images) {
  const categories = [
    { id: "all", label: "All work" },
    { id: "event", label: "Events" },
    { id: "corporate", label: "Corporate" },
    { id: "portrait", label: "Portraits" }
  ].filter((category) => category.id === "all" || images.some((image) => image.category === category.id));
  portfolioFilters.innerHTML = categories.map((category, index) =>
    `<button type="button" class="filter-button${index === 0 ? " is-active" : ""}" data-category="${category.id}" aria-pressed="${index === 0}">${category.label}</button>`
  ).join("");
  portfolioFilters.hidden = images.length === 0;

  portfolioFilters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    portfolioFilters.querySelectorAll("button").forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderPortfolio(images, button.dataset.category);
  });
}

async function loadPortfolio() {
  try {
    const response = await fetch("/api/content");
    if (!response.ok) throw new Error("The portfolio could not be loaded. Refresh the page to try again.");
    const content = await response.json();
    const images = content.portfolio || [];
    renderFilters(images);
    renderPortfolio(images);
  } catch (error) {
    portfolioCount.textContent = "The portfolio could not be loaded.";
    portfolioGrid.innerHTML = `<p class="error-message">${escapeHTML(error.message)}</p>`;
  }
}

loadPortfolio();
