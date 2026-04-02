import { addBuilderFiles, buildSpriteSheet, renderBuilderImages } from "./builder.js";
import { dom, splitterCtx } from "./dom.js";
import { state } from "./state.js";
import { downloadBlob, downloadDataUrl, fileToDataUrl, loadImage, sanitizeBaseName } from "./utils.js";
import { downloadSpriteZip, hookSplitterToolbar, renderResults, runDetection, updateSpriteActionButtons } from "./splitter.js";

dom.sliderBindings.forEach(([input, output, formatter]) => {
  output.textContent = formatter(input.value);
  input.addEventListener("input", () => {
    output.textContent = formatter(input.value);
  });
});

dom.tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const isSplitter = button.dataset.tab === "splitter";
    dom.tabButtons.forEach((candidate) => candidate.classList.toggle("active", candidate === button));
    dom.splitterPanel.classList.toggle("active", isSplitter);
    dom.builderPanel.classList.toggle("active", !isSplitter);
  });
});

dom.fileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (file) await loadSourceImage(file);
});

dom.builderInput.addEventListener("change", async (event) => {
  const files = Array.from(event.target.files || []);
  if (files.length) await addBuilderFiles(files);
});

dom.detectButton.addEventListener("click", async () => {
  if (!state.loadedImage) return;
  dom.detectButton.disabled = true;
  dom.downloadZipButton.disabled = true;
  try {
    await runDetection();
  } catch (error) {
    dom.statusMessage.textContent = error.message || "Detection failed.";
    console.error(error);
  } finally {
    dom.detectButton.disabled = false;
    updateSpriteActionButtons();
  }
});

dom.downloadZipButton.addEventListener("click", downloadSpriteZip);
dom.buildSheetButton.addEventListener("click", buildSpriteSheet);
dom.downloadSheetButton.addEventListener("click", () => state.builderSheetDataUrl && downloadDataUrl(state.builderSheetDataUrl, "sprite-sheet.png"));
dom.downloadSheetJsonButton.addEventListener("click", () => {
  if (!state.builderLayoutData) return;
  downloadBlob(new Blob([JSON.stringify(state.builderLayoutData, null, 2)], { type: "application/json" }), "sprite-sheet-layout.json");
});

hookSplitterToolbar();
wireDropZone(dom.uploadZone, async (files) => {
  const [file] = files;
  if (file) await loadSourceImage(file);
});
wireDropZone(dom.builderUploadZone, async (files) => {
  if (files.length) await addBuilderFiles(files);
});

renderResults();
renderBuilderImages();

async function loadSourceImage(file) {
  try {
    state.loadedImageName = sanitizeBaseName(file.name);
    state.loadedImageFile = file;
    state.loadedImageDataUrl = await fileToDataUrl(file);
    state.loadedImage = await loadImage(state.loadedImageDataUrl);
    dom.sourceCanvas.width = state.loadedImage.width;
    dom.sourceCanvas.height = state.loadedImage.height;
    splitterCtx.clearRect(0, 0, state.loadedImage.width, state.loadedImage.height);
    splitterCtx.drawImage(state.loadedImage, 0, 0);
    state.spriteResults = [];
    dom.resultsGrid.innerHTML = "";
    dom.resultsSummary.textContent = "Ready to detect sprites.";
    dom.detectButton.disabled = false;
    dom.downloadZipButton.disabled = true;
    dom.statusMessage.textContent = `Loaded ${file.name} (${state.loadedImage.width} x ${state.loadedImage.height}).`;
    updateSpriteActionButtons();
  } catch (error) {
    state.loadedImage = null;
    state.loadedImageFile = null;
    state.loadedImageDataUrl = null;
    dom.detectButton.disabled = true;
    dom.downloadZipButton.disabled = true;
    dom.resultsGrid.innerHTML = "";
    dom.resultsSummary.textContent = "No sprites detected yet.";
    dom.statusMessage.textContent = "That file could not be read as an image.";
    updateSpriteActionButtons();
    console.error(error);
  }
}

function wireDropZone(zone, onFiles) {
  ["dragenter", "dragover"].forEach((eventName) => {
    zone.addEventListener(eventName, (event) => {
      event.preventDefault();
      zone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    zone.addEventListener(eventName, (event) => {
      event.preventDefault();
      zone.classList.remove("drag-over");
    });
  });

  zone.addEventListener("drop", async (event) => {
    const files = Array.from(event.dataTransfer.files || []);
    await onFiles(files);
  });
}
