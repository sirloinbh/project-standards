# #1318 Turn on the phone share target for life-journal

- `registry/projects.json`: `features.shareTarget: true` for life-journal (requested by lane-6, docs/share-target.md step 1). The next sync adds the manifest `share_target`, the receiver block in `sw.js` and `frontend/src/lib/share-target.ts`; the app then adds its `/share` route.
- Snapshot: the files life-journal receives change; reviewed in this PR.
