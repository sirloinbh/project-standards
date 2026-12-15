# #1599 Profile fields in auth-client

The shared-auth side is sirloinbh/shared-auth#111 (profile form, `POST /account/profile`). `@sirloinbh/auth-client` (unreleased 1.2.0) puts `timeZone` and `locale` on `req.user` and the `User` type, with the Seoul and Korean defaults. Test: `scripts/test/auth-client.test.mjs`. Image upload is not built (follow-up issue).
