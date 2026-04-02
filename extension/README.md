# Sprite Workshop Chrome Extension

This is a simple Chrome extension wrapper around the deployed Sprite Workshop web app.

## Load it in Chrome

1. Open `chrome://extensions`
2. Turn on `Developer mode`
3. Click `Load unpacked`
4. Select the `extension` folder

## Current behavior

- Clicking the extension icon opens the extension page.
- Opening a new tab also opens the extension page.
- The extension loads the deployed web app inside an embedded frame.
- The Gemini API key is still pasted by the user in the UI.

## Important note for paid/shared usage later

Do not ship your own shared Gemini key inside a Chrome extension.

If you later want to charge users a small monthly fee and let them use your shared Gemini quota:
- move Gemini calls to your backend
- authenticate users
- rate-limit requests
- bill users there

The current wrapper is safe for bring-your-own-key usage, not for exposing your own production Gemini key.
