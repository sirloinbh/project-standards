# 1232. Call money-ledger "Ledger and Assets"

Mock trading left money-ledger (sirloinbh/money-ledger#383, sirloinbh/money-ledger#384) and has its own app, so the registry no longer names it there.

- `displayName` is "Ledger and Assets", the name the app already shows. The proposal "Ledger & Assets" of #1232 is not used; #1277 asked for this spelling.
- `summary` and `tagline` no longer mention mock trading.
- `title` stays "Money Ledger", because it never had the old name.

Apps get it through the sync: the app switcher (`frontend/src/lib/apps.ts`) everywhere, and the manifest and offline page of money-ledger. It goes out in the same round as design-system 1.13.0 (#1173).

Closes #1232 and #1277.
