import { dom, splitterCtx } from "./dom.js";
import { state } from "./state.js";
import { runBackendSplit } from "./api.js";
import { runGeminiDetection } from "./gemini.js";
import { downloadBlob } from "./utils.js";

export function getLocalOptions() {
  return {
    tolerance: Number(dom.toleranceInput.value),
    alphaThreshold: Number(dom.alphaThresholdInput.value),
    minPixels: Number(dom.minSizeInput.value),
    padding: Number(dom.paddingInput.value),
    transparentOnly: dom.transparentOnlyInput.checked,
  };
}

export function getDetectionMode() {
  const selected = dom.detectionModeInputs.find((input) => input.checked);
  return selected ? selected.value : "gemini";
}

export async function runDetection() {
  const mode = getDetectionMode();
  const imageData = splitterCtx.getImageData(0, 0, dom.sourceCanvas.width, dom.sourceCanvas.height);
  const localOptions = getLocalOptions();
  let sourceLabel = "";

  dom.statusMessage.textContent = mode === "local" ? "Running backend sprite detection..." : `Running ${mode === "gemini" ? "Gemini" : "Hybrid"} detection...`;

  if (mode === "local") {
    state.spriteResults = await runBackendSplit(localOptions);
    sourceLabel = "Backend local detection";
  } else if (mode === "gemini") {
    const boxes = await runGeminiDetection();
    state.spriteResults = boxes.map((box, index) => exportSprite(imageData, box, index));
    sourceLabel = "Gemini detection";
  } else {
    try {
      const boxes = await runGeminiDetection();
      if (boxes.length) {
        state.spriteResults = boxes.map((box, index) => exportSprite(imageData, box, index));
        sourceLabel = "Gemini detection";
      } else {
        state.spriteResults = await runBackendSplit(localOptions);
        sourceLabel = "Hybrid fallback to backend local detection";
      }
    } catch (error) {
      console.error(error);
      state.spriteResults = await runBackendSplit(localOptions);
      sourceLabel = "Hybrid fallback to backend local detection";
    }
  }

  redrawCanvas(state.spriteResults.map((sprite) => sprite.box));
  renderResults();
  dom.statusMessage.textContent = state.spriteResults.length
    ? `${sourceLabel} found ${state.spriteResults.length} sprite${state.spriteResults.length === 1 ? "" : "s"}. Review them, remove any bad ones, then download the ZIP.`
    : `${sourceLabel} found no sprites. Try another mode or adjust the settings.`;
}

export async function downloadSpriteZip() {
  const activeSprites = state.spriteResults.filter((sprite) => !sprite.removed);
  if (!activeSprites.length) return;
  if (!window.JSZip) {
    dom.statusMessage.textContent = "ZIP library did not load. Refresh and try again.";
    return;
  }

  dom.downloadZipButton.disabled = true;
  dom.statusMessage.textContent = `Preparing ZIP with ${activeSprites.length} sprite${activeSprites.length === 1 ? "" : "s"}...`;

  try {
    const zip = new window.JSZip();
    activeSprites.forEach((sprite) => {
      zip.file(sprite.filename, sprite.dataUrl.split(",")[1], { base64: true });
    });
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `${state.loadedImageName || "sprites"}-sprites.zip`);
    dom.statusMessage.textContent = `ZIP downloaded with ${activeSprites.length} sprite${activeSprites.length === 1 ? "" : "s"}.`;
  } finally {
    dom.downloadZipButton.disabled = false;
    updateSpriteActionButtons();
  }
}

export function hookSplitterToolbar() {
  dom.selectAllSpritesButton.addEventListener("click", () => {
    state.spriteResults.forEach((sprite) => {
      if (!sprite.removed) sprite.selected = true;
    });
    renderResults();
  });

  dom.keepOnlySelectedButton.addEventListener("click", () => {
    state.spriteResults.forEach((sprite) => {
      if (!sprite.selected) sprite.removed = true;
    });
    renderResults();
    redrawCanvas(state.spriteResults.filter((sprite) => !sprite.removed).map((sprite) => sprite.box));
  });

  dom.restoreSpritesButton.addEventListener("click", () => {
    state.spriteResults.forEach((sprite) => {
      sprite.removed = false;
      sprite.selected = true;
    });
    renderResults();
    redrawCanvas(state.spriteResults.map((sprite) => sprite.box));
  });
}

export function renderResults() {
  dom.resultsGrid.innerHTML = "";
  const activeSprites = state.spriteResults.filter((sprite) => !sprite.removed);
  const selectedSprites = activeSprites.filter((sprite) => sprite.selected);

  if (!state.spriteResults.length) {
    dom.resultsSummary.textContent = "No sprites detected yet.";
    updateSpriteActionButtons();
    return;
  }

  dom.resultsSummary.textContent = `${activeSprites.length} of ${state.spriteResults.length} sprite${state.spriteResults.length === 1 ? "" : "s"} kept. ${selectedSprites.length} selected for keep actions.`;

  state.spriteResults.forEach((sprite, index) => {
    const card = document.createElement("article");
    card.className = `sprite-card${sprite.removed ? " removed" : ""}`;

    const preview = document.createElement("div");
    preview.className = "sprite-preview";
    const image = document.createElement("img");
    image.src = sprite.dataUrl;
    image.alt = `Sprite ${index + 1}`;
    preview.appendChild(image);

    const meta = document.createElement("div");
    meta.className = "sprite-meta";
    meta.textContent = `#${index + 1} | ${sprite.width} x ${sprite.height}`;

    const controls = document.createElement("div");
    controls.className = "card-controls";

    const label = document.createElement("label");
    label.className = "inline-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(sprite.selected);
    checkbox.disabled = Boolean(sprite.removed);
    checkbox.addEventListener("change", () => {
      sprite.selected = checkbox.checked;
      renderResults();
    });
    const text = document.createElement("span");
    text.textContent = "Select";
    label.append(checkbox, text);

    const toggle = document.createElement("button");
    toggle.className = "secondary";
    toggle.textContent = sprite.removed ? "Restore" : "Remove";
    toggle.addEventListener("click", () => {
      sprite.removed = !sprite.removed;
      sprite.selected = !sprite.removed;
      renderResults();
      redrawCanvas(state.spriteResults.filter((item) => !item.removed).map((item) => item.box));
    });

    controls.append(label, toggle);
    card.append(preview, meta, controls);
    dom.resultsGrid.appendChild(card);
  });

  updateSpriteActionButtons();
}

export function redrawCanvas(boxes) {
  splitterCtx.clearRect(0, 0, dom.sourceCanvas.width, dom.sourceCanvas.height);
  splitterCtx.drawImage(state.loadedImage, 0, 0);
  splitterCtx.save();
  splitterCtx.lineWidth = 2;
  splitterCtx.font = "16px Georgia";
  boxes.forEach((box, index) => {
    const width = box.maxX - box.minX + 1;
    const height = box.maxY - box.minY + 1;
    splitterCtx.strokeStyle = "rgba(214, 90, 49, 0.95)";
    splitterCtx.fillStyle = "rgba(214, 90, 49, 0.14)";
    splitterCtx.strokeRect(box.minX, box.minY, width, height);
    splitterCtx.fillRect(box.minX, box.minY, width, height);
    splitterCtx.fillStyle = "#1d1a16";
    splitterCtx.fillText(String(index + 1), box.minX + 6, Math.max(16, box.minY + 18));
  });
  splitterCtx.restore();
}

export function updateSpriteActionButtons() {
  const activeSprites = state.spriteResults.filter((sprite) => !sprite.removed);
  const selectedSprites = activeSprites.filter((sprite) => sprite.selected);
  dom.downloadZipButton.disabled = !activeSprites.length;
  dom.selectAllSpritesButton.disabled = !activeSprites.length;
  dom.keepOnlySelectedButton.disabled = !selectedSprites.length;
  dom.restoreSpritesButton.disabled = activeSprites.length === state.spriteResults.length || !state.spriteResults.length;
}

function exportSprite(imageData, box, index) {
  const width = box.maxX - box.minX + 1;
  const height = box.maxY - box.minY + 1;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const spriteData = ctx.createImageData(width, height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((box.minY + y) * imageData.width + (box.minX + x)) * 4;
      const target = (y * width + x) * 4;
      spriteData.data[target] = imageData.data[source];
      spriteData.data[target + 1] = imageData.data[source + 1];
      spriteData.data[target + 2] = imageData.data[source + 2];
      spriteData.data[target + 3] = imageData.data[source + 3];
    }
  }

  ctx.putImageData(spriteData, 0, 0);
  return {
    box,
    width,
    height,
    dataUrl: canvas.toDataURL("image/png"),
    filename: `${state.loadedImageName}-${String(index + 1).padStart(2, "0")}.png`,
    selected: true,
    removed: false,
  };
}
