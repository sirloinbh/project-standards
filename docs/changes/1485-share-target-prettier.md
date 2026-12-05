# Format the share-target page file with the app prettier config

`templates/share-target/frontend/src/lib/share-target.ts` (#1318) was longer than the apps' line width, so the sync PR for money-ledger failed `prettier --check`. The file is now formatted with the shared prettier config; the content is unchanged. Found by the money-ledger owner lane.

Lesson: a template that is delivered into an app's `frontend/src` must pass the app's prettier check; format it with the shared config before merging.
