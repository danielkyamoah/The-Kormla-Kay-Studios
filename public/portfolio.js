const portfolioGrid = document.querySelector("#portfolio-grid");
const portfolioFilters = document.querySelector("#portfolio-filters");
const portfolioCount = document.querySelector("#portfolio-count");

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
        <div class="work-card-image-frame">
          <img src="${source}" alt="${escapeHTML(image.alt)}" loading="lazy">
        </div>
        <figcaption>${escapeHTML(image.title)}</figcaption>
      </figure>`;
    }).join("")
    : `<p class="empty-message portfolio-empty">No pictures in this collection yet. A short selection will be added here.</p>`;
}

function renderFilters(images) {
  const categories = [
    { id: "all", label: "All work" },
    { id: "wedding", label: "Weddings" },
    { id: "funeral", label: "Funerals" },
    { id: "corporate", label: "Corporate" },
    { id: "other", label: "Others" }
  ];
  portfolioFilters.innerHTML = categories.map((category, index) =>
    `<button type="button" class="filter-button${index === 0 ? " is-active" : ""}" data-category="${category.id}" aria-pressed="${index === 0}">${category.label}</button>`
  ).join("");
  portfolioFilters.hidden = false;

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
    if (content.portfolioError) {
      portfolioFilters.hidden = true;
      portfolioCount.textContent = "The portfolio is temporarily unavailable.";
      portfolioGrid.innerHTML = `<p class="error-message">${escapeHTML(content.portfolioError)}</p>`;
      return;
    }
    const images = Array.isArray(content.portfolio) ? content.portfolio : [];
    renderFilters(images);
    renderPortfolio(images);
  } catch (error) {
    portfolioCount.textContent = "The portfolio could not be loaded.";
    portfolioGrid.innerHTML = `<p class="error-message">${escapeHTML(error.message)}</p>`;
  }
}

loadPortfolio();
