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
const testimonialStackStatus = document.querySelector("#testimonial-stack-status");
let testimonialPointer = null;
let suppressTestimonialClick = false;

function syncTestimonialStack() {
  if (!testimonialStack) return;
  const cards = [...testimonialStack.children];
  cards.forEach((card, index) => {
    const hidden = index < cards.length - 3;
    card.setAttribute("aria-hidden", String(hidden));
    card.tabIndex = hidden ? -1 : 0;
  });
  const front = cards.at(-1);
  if (front && testimonialStackStatus) {
    testimonialStackStatus.textContent = `Showing client message ${Number(front.dataset.testimonialIndex) + 1} of ${cards.length}`;
  }
}

async function loadTestimonials() {
  if (!testimonialStack) return;
  const originals = [...testimonialStack.children];
  originals.forEach((card, index) => { card.dataset.testimonialIndex = index; });
  syncTestimonialStack();
  try {
    let response = await fetch("/api/testimonials");
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
      response = await fetch("/images/testimonials/manifest.json");
    }
    if (!response.ok) throw new Error("Testimonials unavailable");
    const images = await response.json();
    if (!Array.isArray(images) || !images.length) return;
    const cards = images.map((src, index) => {
      const existing = originals.find((card) => card.querySelector("img")?.getAttribute("src") === src);
      const card = existing ? existing.cloneNode(true) : document.createElement("figure");
      if (!existing) {
        card.className = "testimonial-card reveal-item";
        card.setAttribute("data-image-viewer-trigger", "");
        card.setAttribute("role", "button");
        const image = document.createElement("img");
        image.src = src;
        image.alt = `Client testimonial ${index + 1}`;
        image.loading = "lazy";
        image.decoding = "async";
        card.append(image);
      }
      card.dataset.testimonialIndex = index;
      card.setAttribute("aria-label", `Open client testimonial ${index + 1} full size`);
      return card;
    });
    testimonialStack.replaceChildren(...cards);
    syncTestimonialStack();
    observeReveals(testimonialStack);
  } catch {
    // Keep the original cards available if the listing cannot be loaded.
  }
}

function moveTestimonialStack(direction) {
  if (!testimonialStack || testimonialStack.children.length < 2) return;
  [...testimonialStack.children].forEach((card) => card.classList.add("is-visible"));
  if (direction > 0) {
    testimonialStack.append(testimonialStack.firstElementChild);
  } else {
    testimonialStack.prepend(testimonialStack.lastElementChild);
  }
  syncTestimonialStack();
}

if (testimonialStack) {
  testimonialStack.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    moveTestimonialStack(event.key === "ArrowRight" ? 1 : -1);
  });

  testimonialStack.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    const card = event.target.closest(".testimonial-card");
    if (!card) return;
    testimonialPointer = {
      id: event.pointerId,
      card,
      startX: event.clientX,
      startY: event.clientY,
      deltaX: 0,
      deltaY: 0
    };
    testimonialStack.classList.add("is-dragging");
  });

  window.addEventListener("pointermove", (event) => {
    if (!testimonialPointer || event.pointerId !== testimonialPointer.id) return;
    testimonialPointer.deltaX = event.clientX - testimonialPointer.startX;
    testimonialPointer.deltaY = event.clientY - testimonialPointer.startY;
    if (Math.abs(testimonialPointer.deltaX) > 8 && Math.abs(testimonialPointer.deltaX) > Math.abs(testimonialPointer.deltaY)) {
      testimonialPointer.card.style.translate = `${testimonialPointer.deltaX}px 0`;
    }
  });

  const finishTestimonialPointer = (event, cancelled = false) => {
    if (!testimonialPointer || event.pointerId !== testimonialPointer.id) return;
    const pointer = testimonialPointer;
    testimonialPointer = null;
    testimonialStack.classList.remove("is-dragging");
    const isSwipe = !cancelled && Math.abs(pointer.deltaX) > 48 &&
      Math.abs(pointer.deltaX) > Math.abs(pointer.deltaY) * 1.2;
    if (isSwipe) {
      suppressTestimonialClick = true;
      moveTestimonialStack(pointer.deltaX < 0 ? 1 : -1);
      window.setTimeout(() => { suppressTestimonialClick = false; }, 150);
    }
    window.requestAnimationFrame(() => {
      pointer.card.style.translate = "0px 0";
      window.setTimeout(() => pointer.card.style.removeProperty("translate"), 900);
    });
  };

  window.addEventListener("pointerup", (event) => finishTestimonialPointer(event));
  window.addEventListener("pointercancel", (event) => finishTestimonialPointer(event, true));
  testimonialStack.addEventListener("click", (event) => {
    if (!suppressTestimonialClick) return;
    suppressTestimonialClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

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

function renderMobileServiceInfo(service) {
  const items = [
    ...(service.addOns || []).map((item) => `${item.label}: ${item.price}`),
    ...(service.notes || []),
    ...(service.styles?.length ? [`Approach: ${service.styles.join(", ")}`] : [])
  ];
  if (!items.length) return `<span class="price-table-empty">—</span>`;
  return `
    <details class="mobile-service-info">
      <summary>More for ${escapeHTML(service.title)}</summary>
      <ul>${items.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>
    </details>`;
}

function renderMobileComparison(title, id, services) {
  if (services.length < 2) return "";
  const packageRows = services[0].packages.map((packageItem) => `
    <tr>
      <th scope="row">${escapeHTML(packageItem.name)}</th>
      ${services.map((service) => {
        const matchingPackage = service.packages.find((item) => item.id === packageItem.id);
        if (!matchingPackage) return `<td><span class="price-table-empty">—</span></td>`;
        const rates = matchingPackage.rates.map((rate) => `
          <span class="mobile-package-rate">
            <span>${escapeHTML(rate.label)}</span>
            <strong>${formatPrice(rate.amount)}</strong>
          </span>`).join("");
        const inclusions = matchingPackage.inclusions.map((item) => `<li>${escapeHTML(item)}</li>`).join("");
        return `
          <td>
            <div class="mobile-package-rates">${rates}</div>
            <details class="mobile-package-inclusions">
              <summary>What’s included</summary>
              <ul>${inclusions}</ul>
            </details>
          </td>`;
      }).join("")}
    </tr>`).join("");

  return `
    <section class="mobile-price-group" aria-labelledby="mobile-comparison-title-${id}">
      <div class="mobile-price-heading">
        <h3 id="mobile-comparison-title-${id}">${escapeHTML(title)}</h3>
        <p>Swipe sideways to compare the options.</p>
      </div>
      <div class="mobile-price-scroll" role="region" aria-label="${escapeHTML(title)} price comparison" tabindex="0">
        <table class="mobile-price-table">
          <caption class="visually-hidden">${escapeHTML(title)} prices by package</caption>
          <thead>
            <tr>
              <th scope="col">Package</th>
              ${services.map((service) => `<th scope="col">${escapeHTML(service.title)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>${packageRows}</tbody>
          <tfoot>
            <tr>
              <th scope="row">More</th>
              ${services.map((service) => `<td>${renderMobileServiceInfo(service)}</td>`).join("")}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>`;
}

function renderMobileComparisons(services) {
  const groups = [
    {
      title: "Event coverage",
      id: "event",
      serviceIds: ["videography", "video-photography"]
    },
    {
      title: "Corporate coverage",
      id: "corporate",
      serviceIds: ["corporate-videography", "corporate-video-photography"]
    }
  ];

  return groups.map((group) => renderMobileComparison(
    group.title,
    group.id,
    group.serviceIds.map((serviceId) => services.find((service) => service.id === serviceId)).filter(Boolean)
  )).join("");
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
    serviceList.innerHTML = `
      <div class="desktop-price-list">${content.services.map(renderService).join("")}</div>
      <div class="mobile-price-list">${renderMobileComparisons(content.services)}</div>`;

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
loadTestimonials();
loadSite();
