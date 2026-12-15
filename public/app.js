const serviceList = document.querySelector("#service-list");
const featuredWork = document.querySelector("#featured-work");
const featuredFilters = document.querySelector("#featured-filters");
const featuredReelLink = document.querySelector("#featured-reel-link");
const featuredPrevious = document.querySelector("#featured-previous");
const featuredNext = document.querySelector("#featured-next");
const featuredCarouselStatus = document.querySelector("#featured-carousel-status");
let currentFeaturedImages = [];
let currentFeaturedIndex = 0;
let currentFeaturedCategory = "all";
let allFeaturedImages = [];
const testimonialStack = document.querySelector("#testimonial-stack");
const testimonialNext = document.querySelector("#testimonial-next");
const testimonialStackStatus = document.querySelector("#testimonial-stack-status");
let testimonialFrontIndex = 2;

testimonialNext?.addEventListener("click", () => {
  if (!testimonialStack?.firstElementChild) return;
  testimonialStack.append(testimonialStack.firstElementChild);
  testimonialFrontIndex = (testimonialFrontIndex + 1) % 3;
  testimonialStackStatus.textContent = `Showing client message ${testimonialFrontIndex + 1} of 3`;
});

const featuredCategories = [
  { id: "all", label: "All work" },
  { id: "wedding", label: "Weddings" },
  { id: "funeral", label: "Funerals" },
  { id: "corporate", label: "Corporate" },
  { id: "other", label: "Others" }
];

const categoryReels = {
  wedding: { label: "traditional marriage", url: "https://www.instagram.com/reel/Dg2JIGoudD5/?dmpr=MWZsbTExMmcyN3ExdA==ll" },
  funeral: { label: "funeral", url: "https://www.instagram.com/reel/DZD0Ok7uqaQ/?hvrq=MWV0bDI0Y3phdzlmZg==" },
  corporate: { label: "corporate", url: "https://www.instagram.com/reel/Dd9pmyzvloo/?jplx=MW16dTN4dXZlYm5sZw==" },
  other: { label: "lifestyle", url: "https://www.instagram.com/reel/DcQ3JYKAc_0/?bqrl=MWdjZjE2eHN3Zmw2Mg==" }
};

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
  const source = escapeHTML(image.url || `/uploads/${encodeURIComponent(image.fileName)}`);
  return `
    <figure class="work-card ${className}">
      <button class="work-card-image-frame" type="button" aria-label="View full size: ${escapeHTML(image.alt)}">
        <img src="${source}" alt="${escapeHTML(image.alt)}" loading="lazy" draggable="false">
      </button>
      <figcaption>${escapeHTML(image.title)}</figcaption>
    </figure>`;
}

async function getPortfolioImages(apiImages) {
  let bundledImages = [];
  try {
    const response = await fetch("/assets/portfolio-web/portfolio.json");
    if (response.ok) bundledImages = await response.json();
  } catch {}
  const uniqueImages = new Map();
  [...bundledImages, ...(Array.isArray(apiImages) ? apiImages : [])].forEach((image) => {
    uniqueImages.set(image.id || image.fileName, image);
  });
  return [...uniqueImages.values()];
}

function showFeaturedSlide(index) {
  if (!currentFeaturedImages.length) return;
  currentFeaturedIndex = Math.max(0, Math.min(index, currentFeaturedImages.length - 1));
  featuredWork.style.transform = `translateX(-${currentFeaturedIndex * 100}%)`;
  featuredWork.querySelectorAll(".carousel-slide").forEach((slide, slideIndex) => {
    slide.setAttribute("aria-hidden", String(slideIndex !== currentFeaturedIndex));
    slide.inert = slideIndex !== currentFeaturedIndex;
  });
  const categoryLabel = featuredCategories.find((category) => category.id === currentFeaturedCategory)?.label || "Selected work";
  featuredCarouselStatus.textContent = `${categoryLabel}: image ${currentFeaturedIndex + 1} of ${currentFeaturedImages.length}, ${currentFeaturedImages[currentFeaturedIndex].title}`;
  featuredPrevious.disabled = currentFeaturedImages.length === 0;
  featuredNext.disabled = currentFeaturedImages.length === 0;
}

function renderFeaturedWork(images, category = "all") {
  currentFeaturedCategory = category;
  currentFeaturedImages = category === "all"
    ? images.filter((image) => image.featured).slice(0, 4)
    : images.filter((image) => image.category === category).slice(0, 4);
  featuredWork.innerHTML = currentFeaturedImages.length
    ? currentFeaturedImages.map((image) => imageCard(image, "carousel-slide")).join("")
    : `<p class="empty-message">A short selection for this category will appear here soon.</p>`;

  const reel = categoryReels[category];
  featuredReelLink.innerHTML = reel
    ? `<a href="${escapeHTML(reel.url)}" target="_blank" rel="noopener noreferrer">Watch more ${escapeHTML(reel.label)} films on Instagram <span aria-hidden="true">↗</span></a>`
    : `<a href="https://www.instagram.com/kormlakay/" target="_blank" rel="noopener noreferrer">Explore more films and photographs on Instagram <span aria-hidden="true">↗</span></a>`;
  showFeaturedSlide(0);
}

function activateFeaturedCategory(category, direction = 1) {
  featuredFilters.querySelectorAll("button[data-category]").forEach((button) => {
    const active = button.dataset.category === category;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderFeaturedWork(allFeaturedImages, category);
  if (direction < 0) showFeaturedSlide(currentFeaturedImages.length - 1);
}

function advanceFeaturedSlide(direction) {
  if (!currentFeaturedImages.length) return;
  const nextIndex = currentFeaturedIndex + direction;
  if (nextIndex >= 0 && nextIndex < currentFeaturedImages.length) {
    showFeaturedSlide(nextIndex);
    return;
  }

  const categories = featuredCategories.filter((category) => category.id !== "all").map((category) => category.id);
  const categoryIndex = categories.indexOf(currentFeaturedCategory);
  const nextCategory = currentFeaturedCategory === "all"
    ? (direction > 0 ? categories[0] : categories[categories.length - 1])
    : categories[(categoryIndex + direction + categories.length) % categories.length];
  activateFeaturedCategory(nextCategory, direction);
}

featuredPrevious.addEventListener("click", () => advanceFeaturedSlide(-1));
featuredNext.addEventListener("click", () => advanceFeaturedSlide(1));

const carouselViewport = document.querySelector(".featured-carousel-viewport");
carouselViewport.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    advanceFeaturedSlide(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    advanceFeaturedSlide(1);
  }
});

let carouselTouchStartX = null;
carouselViewport.addEventListener("touchstart", (event) => {
  carouselTouchStartX = event.changedTouches[0].clientX;
}, { passive: true });
carouselViewport.addEventListener("touchend", (event) => {
  if (carouselTouchStartX === null) return;
  const distance = event.changedTouches[0].clientX - carouselTouchStartX;
  if (Math.abs(distance) > 45) advanceFeaturedSlide(distance < 0 ? 1 : -1);
  carouselTouchStartX = null;
}, { passive: true });

function renderFeaturedFilters(images) {
  allFeaturedImages = images;
  featuredFilters.innerHTML = featuredCategories.map((category, index) =>
    `<button type="button" class="filter-button${index === 0 ? " is-active" : ""}" data-category="${category.id}" aria-pressed="${index === 0}">${category.label}</button>`
  ).join("");

  featuredFilters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    activateFeaturedCategory(button.dataset.category);
  });

  renderFeaturedWork(images);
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
  }, { threshold: 0, rootMargin: "0px 0px 18% 0px" });

  elements.forEach((element) => observer.observe(element));
}

function setCurrentSection() {
  const links = [...document.querySelectorAll(".main-nav a")]
    .filter((link) => link.getAttribute("href").startsWith("#"));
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
  observeReveals();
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

    const images = await getPortfolioImages(content.portfolio);
    const heroImage = images.find((image) => image.featured) || images[0];
    if (heroImage) {
      const heroFrame = document.querySelector("#hero-frame");
      const heroSource = escapeHTML(heroImage.url || `/uploads/${encodeURIComponent(heroImage.fileName)}`);
      heroFrame.innerHTML = `<img src="${heroSource}" alt="${escapeHTML(heroImage.alt)}" width="1200" height="1500" fetchpriority="high"><span class="frame-corner frame-corner-top" aria-hidden="true"></span><span class="frame-corner frame-corner-bottom" aria-hidden="true"></span>`;
    }

    renderFeaturedFilters(images);
    renderBooking(content.settings.whatsappNumber);
    setCurrentSection();
    observeReveals(serviceList);
  } catch (error) {
    serviceList.innerHTML = `<p class="error-message">${escapeHTML(error.message)} Refresh the page to try again.</p>`;
    getPortfolioImages([]).then((images) => {
      const heroImage = images.find((image) => image.featured) || images[0];
      if (heroImage) {
        const heroSource = escapeHTML(heroImage.url || `/uploads/${encodeURIComponent(heroImage.fileName)}`);
        document.querySelector("#hero-frame").innerHTML = `<img src="${heroSource}" alt="${escapeHTML(heroImage.alt)}" width="1200" height="1500" fetchpriority="high"><span class="frame-corner frame-corner-top" aria-hidden="true"></span><span class="frame-corner frame-corner-bottom" aria-hidden="true"></span>`;
      }
      renderFeaturedFilters(images);
    }).catch(() => {
      featuredWork.innerHTML = `<p class="error-message">The selected work could not be loaded.</p>`;
    });
  }
}

document.documentElement.classList.add("js");
loadSite();
