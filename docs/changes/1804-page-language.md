# 1804. The page language matches the screen text

## What changed

- The scaffold's `frontend/index.html` has `lang="en"`. It said `ko` while the screens are English, so a screen reader read them with a Korean voice.
- `standards-check` reports `frontend/index.html` when `<html lang>` is not `en`, or not `ko` for an app with `features.koreanUi`.
- The app manifest takes its `lang` from `features.koreanUi`, so job-hunt gets `ko`.
- The shared sign-in screen and the Level page carry `lang="en"` on their root element, because their text is English in every app. The confirmation dialogs of the Level page open outside that element and keep the page language; no Korean app shows the Level page today.

## State of the apps

On 2026-12-30 every app has the right attribute except news-digest, which gets it in sirloinbh/news-digest#129. home and mock-trading were fixed before.
