# 1829. A signal for a reboot that is pending for a week

## What changed

`signals.sh evaluate`, which runs on the server every 5 minutes, writes one signal of its own: `server.reboot`. It fails when Ubuntu has asked for a reboot for more than 7 days, so the existing CloudWatch metric and SNS message tell the owner. After the reboot it is ok again.

## Decision

Ubuntu writes `/var/run/reboot-required` again with each update, so the age of the file can stay under a week for months. The script keeps the time it first saw the file and counts from there. The first time is the file's own time.

## State of the server on 2026-12-30 (read only)

Up for 30 days on kernel 7.0.0-1018. A reboot is pending since 2026-12-25 06:30 (kernel 7.0.0-1021, libc6, dbus, linux-base). With the new script the signal fails from 2027-01-01 06:30 on, unless the server is rebooted before.

## Steps left

- [User] The script takes effect after the regenerated proxy files are on the server ([server-proxy.md](../server-proxy.md)), and the reboot is a user step.
- sirloinbh/shared-aws-infrastructure#213 adds the host patching section to the operations doc.
