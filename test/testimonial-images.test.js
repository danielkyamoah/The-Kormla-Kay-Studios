const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { listTestimonialImages } = require("../testimonial-images");

test("discovers new testimonial images in natural filename order", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "testimonial-images-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const directory = path.join(root, "images", "testimonials");
  await fs.mkdir(directory, { recursive: true });
  await Promise.all(["testimonial-10.jpg", "testimonial-2.png", "notes.txt"].map(
    (name) => fs.writeFile(path.join(directory, name), "")
  ));
  assert.deepEqual(await listTestimonialImages(root), [
    "/images/testimonials/testimonial-2.png",
    "/images/testimonials/testimonial-10.jpg"
  ]);
  await fs.writeFile(path.join(directory, "new message.webp"), "");
  assert.ok((await listTestimonialImages(root)).includes("/images/testimonials/new%20message.webp"));
});
