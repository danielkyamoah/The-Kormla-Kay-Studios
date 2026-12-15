const imageViewer = document.createElement("dialog");
imageViewer.className = "image-viewer";
imageViewer.setAttribute("aria-label", "Expanded image viewer");
imageViewer.innerHTML = `
  <button class="image-viewer-close" type="button" aria-label="Close expanded image">×</button>
  <img class="image-viewer-image" alt="">
`;
document.body.append(imageViewer);

const expandedImage = imageViewer.querySelector(".image-viewer-image");
const closeImageViewer = imageViewer.querySelector(".image-viewer-close");

function showExpandedImage(trigger) {
  const image = trigger.querySelector("img");
  if (!image) return false;
  expandedImage.src = image.currentSrc || image.src;
  expandedImage.alt = image.alt;
  imageViewer.showModal();
  return true;
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest(".work-card-image-frame, [data-image-viewer-trigger]");
  if (!trigger) return;
  showExpandedImage(trigger);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const trigger = event.target.closest("[data-image-viewer-trigger]");
  if (!trigger) return;
  event.preventDefault();
  showExpandedImage(trigger);
});

closeImageViewer.addEventListener("click", () => imageViewer.close());
imageViewer.addEventListener("click", (event) => {
  if (event.target === imageViewer) imageViewer.close();
});
imageViewer.addEventListener("close", () => {
  expandedImage.removeAttribute("src");
  expandedImage.alt = "";
});
