import { buildSpriteSheetViaBackend } from "./api.js";
import { builderCtx, dom } from "./dom.js";
import { state } from "./state.js";
import { createId, fileToDataUrl, loadImage } from "./utils.js";

export async function addBuilderFiles(files) {
  dom.builderStatusMessage.textContent = `Loading ${files.length} file${files.length === 1 ? "" : "s"}...`;

  for (const file of files) {
    try {
      const dataUrl = await fileToDataUrl(file);
      const image = await loadImage(dataUrl);
      state.builderImages.push({
        id: createId(),
        name: file.name,
        width: image.width,
        height: image.height,
        dataUrl,
        image,
      });
    } catch (error) {
      console.error(error);
    }
  }

  state.builderSheetDataUrl = null;
  state.builderLayoutData = null;
  renderBuilderImages();
  dom.buildSheetButton.disabled = state.builderImages.length === 0;
  dom.downloadSheetButton.disabled = true;
  dom.downloadSheetJsonButton.disabled = true;
  dom.builderStatusMessage.textContent = state.builderImages.length
    ? `${state.builderImages.length} frame${state.builderImages.length === 1 ? "" : "s"} ready to build.`
    : "Upload multiple images to begin building a sprite sheet.";
}

export async function buildSpriteSheet() {
  if (!state.builderImages.length) return;

  dom.buildSheetButton.disabled = true;
  dom.builderStatusMessage.textContent = "Building sprite sheet with backend...";

  try {
    const payload = await buildSpriteSheetViaBackend(state.builderImages);
    state.builderSheetDataUrl = `data:image/png;base64,${payload.image_base64}`;
    state.builderLayoutData = {
      meta: {
        image: "sprite-sheet.png",
        sheetWidth: payload.sheet_width,
        sheetHeight: payload.sheet_height,
        columns: Number(dom.builderColumnsInput.value),
        gap: Number(dom.builderGapInput.value),
        padding: Number(dom.builderPaddingInput.value),
        count: state.builderImages.length,
      },
      frames: (payload.frames || []).map((frame) => ({
        name: frame.name,
        source: frame.source,
        frame: { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
      })),
    };
    await drawBuilderPreview(state.builderSheetDataUrl, payload.sheet_width, payload.sheet_height);
    dom.builderStatusMessage.textContent = `Built sprite sheet with ${state.builderImages.length} frame${state.builderImages.length === 1 ? "" : "s"}.`;
    dom.downloadSheetButton.disabled = false;
    dom.downloadSheetJsonButton.disabled = false;
  } catch (error) {
    dom.builderStatusMessage.textContent = error.message || "Sprite sheet build failed.";
    console.error(error);
  } finally {
    dom.buildSheetButton.disabled = false;
  }
}

export function renderBuilderImages() {
  dom.builderResultsGrid.innerHTML = "";

  if (!state.builderImages.length) {
    dom.builderSummary.textContent = "No frames uploaded yet.";
    return;
  }

  dom.builderSummary.textContent = `${state.builderImages.length} frame${state.builderImages.length === 1 ? "" : "s"} loaded.`;

  state.builderImages.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "sprite-card";

    const preview = document.createElement("div");
    preview.className = "sprite-preview";
    const image = document.createElement("img");
    image.src = item.dataUrl;
    image.alt = item.name;
    preview.appendChild(image);

    const meta = document.createElement("div");
    meta.className = "sprite-meta";
    meta.textContent = `#${index + 1} | ${item.width} x ${item.height}`;

    const removeButton = document.createElement("button");
    removeButton.className = "secondary";
    removeButton.textContent = "Remove Frame";
    removeButton.addEventListener("click", () => {
      state.builderImages = state.builderImages.filter((candidate) => candidate.id !== item.id);
      state.builderSheetDataUrl = null;
      state.builderLayoutData = null;
      renderBuilderImages();
      dom.buildSheetButton.disabled = state.builderImages.length === 0;
      dom.downloadSheetButton.disabled = true;
      dom.downloadSheetJsonButton.disabled = true;
      dom.builderStatusMessage.textContent = state.builderImages.length
        ? `${state.builderImages.length} frame${state.builderImages.length === 1 ? "" : "s"} ready to build.`
        : "Upload multiple images to begin building a sprite sheet.";
      builderCtx.clearRect(0, 0, dom.builderCanvas.width, dom.builderCanvas.height);
    });

    card.append(preview, meta, removeButton);
    dom.builderResultsGrid.appendChild(card);
  });
}

async function drawBuilderPreview(dataUrl, width, height) {
  const image = await loadImage(dataUrl);
  dom.builderCanvas.width = width;
  dom.builderCanvas.height = height;
  builderCtx.clearRect(0, 0, width, height);
  builderCtx.drawImage(image, 0, 0);
}
