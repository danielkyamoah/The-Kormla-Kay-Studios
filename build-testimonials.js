const fs = require("node:fs/promises");
const path = require("node:path");
const { listTestimonialImages } = require("./testimonial-images");

async function build() {
  const publicDir = path.join(__dirname, "public");
  const images = await listTestimonialImages(publicDir);
  await fs.writeFile(
    path.join(publicDir, "images", "testimonials", "manifest.json"),
    JSON.stringify(images, null, 2) + "\n"
  );
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
