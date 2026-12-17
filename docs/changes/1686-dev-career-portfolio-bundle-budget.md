# dev-career-portfolio bundle budget for the posting, tailoring and theme screens (#1686)

Two app PRs fail only the total JavaScript budget (299 KiB gzip): sirloinbh/dev-career-portfolio#481 (#461, review and print a tailored resume) at 301.4 KiB, and sirloinbh/dev-career-portfolio#485 (#466, company share link) at 299.7 KiB. The entry chunk stays within its 186 KiB budget (180 KiB); the growth is new lazy-loaded screens (postings, xlsx import, search notes, resume tailoring, company themes). Both PRs together come to about 303 KiB.

- `registry/projects.json`: dev-career-portfolio `features.bundleBudget.totalKb` 299 → 310. The entry budget stays 186.
- The user chose 310 KiB on 2026-12-18 instead of removing features from #481. That is less than the "current size plus 10%" of `docs/conventions/performance.md` (about 332 KiB): a smaller step keeps the budget a real check while the app grows; it leaves about 7 KiB after both PRs.
