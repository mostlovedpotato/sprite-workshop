import { API_BASE } from "./config.js";
import { dom } from "./dom.js";
import { state } from "./state.js";
import { dataUrlToFile } from "./utils.js";

export async function runBackendSplit(options) {
  if (!state.loadedImageFile) {
    throw new Error("Load an image before running backend detection.");
  }

  const form = new FormData();
  form.append("image", state.loadedImageFile, state.loadedImageFile.name || "sprite.png");
  form.append("tolerance", String(options.tolerance));
  form.append("alpha_threshold", String(options.alphaThreshold));
  form.append("min_pixels", String(options.minPixels));
  form.append("padding", String(options.padding));
  form.append("transparent_only", String(options.transparentOnly));

  const response = await fetch(`${API_BASE}/api/split`, { method: "POST", body: form });
  if (!response.ok) {
    throw new Error(`Backend split failed: ${response.status} ${await response.text()}`);
  }

  const payload = await response.json();
  return (payload.sprites || []).map((sprite, index) => ({
    box: {
      minX: sprite.box.min_x,
      minY: sprite.box.min_y,
      maxX: sprite.box.max_x,
      maxY: sprite.box.max_y,
    },
    width: sprite.width,
    height: sprite.height,
    dataUrl: `data:image/png;base64,${sprite.png_base64}`,
    filename: sprite.filename || `${state.loadedImageName}-${String(index + 1).padStart(2, "0")}.png`,
    selected: true,
    removed: false,
  }));
}

export async function buildSpriteSheetViaBackend(builderImages) {
  const form = new FormData();
  builderImages.forEach((item, index) => {
    const filename = item.name || `frame-${index + 1}.png`;
    form.append("images", dataUrlToFile(item.dataUrl, filename), filename);
  });
  form.append("columns", String(Number(dom.builderColumnsInput.value)));
  form.append("gap", String(Number(dom.builderGapInput.value)));
  form.append("padding", String(Number(dom.builderPaddingInput.value)));

  const response = await fetch(`${API_BASE}/api/sprite-sheet`, { method: "POST", body: form });
  if (!response.ok) {
    throw new Error(`Backend sheet build failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}
