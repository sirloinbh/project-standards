# #1712 Bring the assistant design in line with shared-ai#91, shared-ai#92 and home#43

Another session (#1715, ADR-0036) built part of phase 4 and added a channel on 2026-12-22. The design now says so.

| File | Change |
|---|---|
| `docs/personal-assistant.md` | Section 6: the day and month reviews (`POST /api/service/review` with `{ period }`, shared-ai#91) and the per-app insights (`POST /api/service/insights`, shared-ai#92). Section 7: KakaoTalk as a channel for reviews and insights (home#43). Section 10: the shared-ai card is done; a KakaoTalk card |

shared-ai#88 (the original period review card) is closed as done by shared-ai#91 and shared-ai#92.

## Checks

- `npm run check:docs`
