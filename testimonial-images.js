const fs = require("node:fs/promises");
const path = require("node:path");

async function listTestimonialImages(publicDir) {
  const directory = path.join(publicDir, "images", "testimonials");
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /\.(jpe?g|png|webp|gif|avif)$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((name) => `/images/testimonials/${encodeURIComponent(name)}`);
}

module.exports = { listTestimonialImages };
