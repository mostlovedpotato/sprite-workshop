import { dom } from "./dom.js";
import { state } from "./state.js";

export async function runGeminiDetection() {
  const apiKey = dom.geminiApiKeyInput.value.trim();
  const model = dom.geminiModelInput.value.trim() || "gemini-2.5-pro";

  if (!apiKey) {
    throw new Error("Gemini API key is required for Gemini mode.");
  }
  if (!state.loadedImageFile || !state.loadedImageDataUrl || !state.loadedImage) {
    throw new Error("Load an image before running Gemini detection.");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: buildGeminiPrompt(state.loadedImage.width, state.loadedImage.height) },
              {
                inline_data: {
                  mime_type: state.loadedImageFile.type || "image/png",
                  data: state.loadedImageDataUrl.split(",")[1],
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini request failed: ${response.status} ${await response.text()}`);
  }

  const payload = await response.json();
  const raw = extractGeminiText(payload);
  return dedupeBoxes(parseGeminiBoxes(raw, state.loadedImage.width, state.loadedImage.height, Number(dom.paddingInput.value)));
}

function buildGeminiPrompt(width, height) {
  return [
    "You are a sprite extraction assistant for 2D game art and pixel-art assets.",
    `The input image dimensions are width ${width} pixels and height ${height} pixels.`,
    "The image may contain multiple sprites, frames, poses, or asset variants that should be exported separately.",
    "The image may also contain pixelated background texture, uneven background colors, noisy filler, shadows, glows, or decorative details that are not part of the sprite boundary.",
    "Your task is to find each separate usable sprite or frame intended for export.",
    "Before deciding each box, mentally simulate drawing a thick high-contrast outline around the true sprite boundary to separate the foreground sprite from the noisy background.",
    "When reasoning about the outline color, prefer a bold artificial boundary color that contrasts with the sprite and background: use red if red is not dominant, otherwise use green if green is not dominant, otherwise use blue.",
    "Also mentally simulate adding a clean white gutter between neighboring sprites so each sprite becomes an isolated export region with visible separation from the next sprite.",
    "If two nearby sprites almost touch, imagine a narrow white artificial gutter between them and use that gutter to decide separate crop boundaries.",
    "Do not output the outline itself. Use this imagined outline only to reason about the true safe crop boundary.",
    "Return only strict JSON with this shape:",
    '{"sprites":[{"x":0,"y":0,"width":0,"height":0,"label":"sprite"}]}',
    "Detection rules:",
    "- Use pixel coordinates, not normalized coordinates.",
    "- x and y are the top-left corner.",
    "- width and height are the crop size.",
    "- Return one bounding box per separate sprite or frame.",
    "- Do not merge nearby sprites into one large box unless they are clearly a single combined asset.",
    "- Prefer separating sprites rather than combining multiple sprites into one box.",
    "- Always prefer a result that leaves a visible conceptual white gutter between neighboring sprites rather than a merged box.",
    "- If two sprites are adjacent, estimate the dividing line where a clean white gutter would exist and split there.",
    "- Include the full visible silhouette of each sprite.",
    "- Treat single-pixel outlines, anti-aliased edges, jagged pixel-art edges, and thin details as part of the sprite.",
    "- Do not crop too tightly if it would cut off outlines, hair, weapons, glow edges, or feet.",
    "- Imagine the boundary as a bold clean contour that wraps only the exportable sprite and excludes surrounding background noise.",
    "- If the sprite boundary is hard to see because the background is pixelated or visually similar, estimate where that bold artificial contour would go and crop from that estimated contour.",
    "- Ignore checkerboards, patterned backgrounds, empty spacing, decorative noise, and background texture unless they are clearly part of the sprite itself.",
    "- If a sprite has a soft shadow or glow that looks intentional and attached to the sprite, include it.",
    "- Ignore tiny isolated pixels or tiny debris that are not useful sprite content.",
    "- If a sprite is partially surrounded by messy background, still estimate the best tight but safe bounding box for the actual sprite.",
    "- If the image contains character sheets or item sheets, detect each frame or asset separately.",
    "- Do not include markdown fences or any explanation text.",
    "The goal is usable sprite export boxes for game-asset workflow, not generic object detection.",
  ].join("\n");
}

function extractGeminiText(payload) {
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) {
    throw new Error("Gemini returned no text content.");
  }
  return text;
}

function parseGeminiBoxes(rawText, imageWidth, imageHeight, padding) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = JSON.parse(rawText.replace(/```json|```/g, "").trim());
  }

  const rawSprites = Array.isArray(parsed) ? parsed : parsed.sprites;
  if (!Array.isArray(rawSprites)) {
    throw new Error("Gemini response did not contain a sprites array.");
  }

  return rawSprites.map((sprite) => normalizeGeminiBox(sprite, imageWidth, imageHeight, padding)).filter(Boolean);
}

function normalizeGeminiBox(sprite, imageWidth, imageHeight, padding) {
  if (!sprite || typeof sprite !== "object") return null;
  const x = Math.max(0, Math.round(Number(sprite.x)));
  const y = Math.max(0, Math.round(Number(sprite.y)));
  const width = Math.round(Number(sprite.width));
  const height = Math.round(Number(sprite.height));

  if ([x, y, width, height].some((value) => !Number.isFinite(value)) || width <= 1 || height <= 1) {
    return null;
  }

  return {
    minX: Math.max(0, x - padding),
    minY: Math.max(0, y - padding),
    maxX: Math.min(imageWidth - 1, x + width - 1 + padding),
    maxY: Math.min(imageHeight - 1, y + height - 1 + padding),
  };
}

function dedupeBoxes(boxes) {
  const unique = [];
  for (const box of boxes) {
    if (!unique.some((existing) => intersectionOverUnion(existing, box) > 0.92)) {
      unique.push(box);
    }
  }
  return unique.sort((a, b) => (Math.abs(a.minY - b.minY) > 8 ? a.minY - b.minY : a.minX - b.minX));
}

function intersectionOverUnion(a, b) {
  const minX = Math.max(a.minX, b.minX);
  const minY = Math.max(a.minY, b.minY);
  const maxX = Math.min(a.maxX, b.maxX);
  const maxY = Math.min(a.maxY, b.maxY);
  const width = Math.max(0, maxX - minX + 1);
  const height = Math.max(0, maxY - minY + 1);
  const overlap = width * height;
  const areaA = (a.maxX - a.minX + 1) * (a.maxY - a.minY + 1);
  const areaB = (b.maxX - b.minX + 1) * (b.maxY - b.minY + 1);
  const union = areaA + areaB - overlap;
  return union <= 0 ? 0 : overlap / union;
}
