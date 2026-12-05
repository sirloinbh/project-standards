# Let the managed service-worker test see every fetch listener

The managed test `templates/ui/frontend/src/service-worker.test.tsx` kept one listener per event type in a `Map`. An app with `features.shareTarget` has a second `fetch` listener (the share receiver in `sw.js`), which replaced the app's cache listener in the fake, so `handled('/journal', 'navigate')` returned false (money-ledger#493, found by the money-ledger owner lane).

The test now keeps an array of listeners per type and calls each one, as the browser does, and gives the fake request `headers`. It also checks that a POST to `/share` is handled only when the worker has the receiver, and that a GET to `/share` is never handled.

Checked by running the template test against the rendered `sw.js` with the flag on and off in a design-system clone (4 tests pass in both cases).
