# 1933. Raise the workout-memo JavaScript total budget to 565 KiB

- `registry/projects.json`: workout-memo `features.bundleBudget.totalKb` 507 to 565. The entry budget stays 249, so first load is still guarded.
- Reason: sirloinbh/workout-memo#730 serves the Tesseract OCR files from the app, because the page's security policy blocks the CDN. They load only for the photo import.
- The owner approved the number on 2026-12-30.
