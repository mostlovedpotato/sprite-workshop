# Sprite Crop Studio

A small local website with two workflows.

## Split And Review

- Upload one image.
- Detect separate sprites with `Gemini`, `Hybrid`, or `Local`.
- Review the detected crops.
- Remove the bad ones.
- Download the kept sprites as a ZIP file.

## Build Sprite Sheet

- Upload multiple images.
- Remove any frame you do not want.
- Build one sprite sheet PNG.
- Download the sprite sheet and matching layout JSON.

## Notes

- Gemini mode sends the uploaded image directly to the Gemini Developer API.
- The Gemini API key stays in the page session only.
- ZIP download uses a browser-side JSZip script loaded from CDN.
