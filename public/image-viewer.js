const imageViewer = document.createElement("dialog");
imageViewer.className = "image-viewer";
imageViewer.setAttribute("aria-label", "Expanded portfolio image");
imageViewer.innerHTML = `
  <button class="image-viewer-close" type="button" aria-label="Close expanded image">×</button>
  <img class="image-viewer-image" alt="">
`;
document.body.append(imageViewer);

const expandedImage = imageViewer.querySelector(".image-viewer-image");
const closeImageViewer = imageViewer.querySelector(".image-viewer-close");

document.addEventListener("click", (event) => {
  const trigger = event.target.closest(".work-card-image-frame");
  if (!trigger) return;
  const image = trigger.querySelector("img");
  if (!image) return;
  expandedImage.src = image.currentSrc || image.src;
  expandedImage.alt = image.alt;
  imageViewer.showModal();
});

closeImageViewer.addEventListener("click", () => imageViewer.close());
imageViewer.addEventListener("click", (event) => {
  if (event.target === imageViewer) imageViewer.close();
});
imageViewer.addEventListener("close", () => {
  expandedImage.removeAttribute("src");
  expandedImage.alt = "";
});
