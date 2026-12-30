# 1812. The security report fails when its token cannot read alerts

## What changed

Every API error counted as "not readable", so an expired `SECURITY_ALERTS_TOKEN` gave "0 open alerts" and a green job.

- A 401 stops the run: `security report: fail (GitHub rejected SECURITY_ALERTS_TOKEN: it is expired or wrong)`. The last private report stays as it was.
- When no repo gives an answer for a kind of alert, the run fails and names the kind. This also covers a token without access, because GitHub answers 404 for a private repo it cannot see.
- A repo where the feature is off (404, or a 403 that says disabled or not enabled) shows `off`. A missing permission or a failed request shows `?`. Before, both were `?`.
- The report says "0 open alerts" only when every source could be read.

The public log names the token and the kinds only, no repo and no alert.

`SECURITY_ALERTS_TOKEN` is not set yet (user step in #1611), so the job still skips this part.
