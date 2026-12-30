# 1356. news-digest is live, so the daily checks include it

- `scripts/host-check-known.json`: the entry of `news-digest.daysofme.com` is gone. The daily host check now fails when the host does not answer.
- The weekly ZAP scan skips the hosts of the same list, so it now scans news-digest as well.
- First deploy on 2026-12-30 at 23:40 with commit `ff03c75d16c2`. The server's proxy config got only this one entry, not the generated folder (#1763).
