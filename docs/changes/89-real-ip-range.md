# 89. Visitor address on every Docker network range

- The app nginx also trusts 192.168.0.0/16 for `X-Forwarded-For`. Some app networks on the server are in that range,
  the others in 172.16.0.0/12.
- The web port stays published on loopback only, and the API keeps trusting one proxy hop: nginx passes on the address
  it resolved, so `rate-limit.ts` needs no change.
- The template test covers both ranges.
- Part of sirloinbh/shared-security#89.
