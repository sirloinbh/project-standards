# 1806. The feature boundary rule works from nested folders

The rule of `@sirloinbh/eslint-config` that keeps features apart matched `../*/*`, and `*` also matches `..`. From a nested folder it refused shared code and the contract. No app has the option on yet.

- Version 1.3.1 has one entry per folder depth, so the rule knows which import leaves the feature. An import between two folders of one feature is now allowed too.
- The lint fixtures cover nested files. They run in real ESLint in the `scaffold-tests` job, now with the rules of the commit under test instead of the released package.

**Left:** the owner pushes the tag `eslint-config/v1.3.1`; after the release, a pull request raises the version in `versions.json`.
