# The develop-skill wiki in the registry and the server proxy (#1760)

## Purpose

The owner decided on 2026-12-26 to serve the study notes wiki from the app server behind the shared sign-in (sirloinbh/develop-skill#103, #1131).

## Changes

- `registry/projects.json` has a new list, `sites`: web pages behind the shared sign-in with no API, database or SSM keys. The wiki is its first entry: slot 19, web port 8119, `wiki.daysofme.com`, `owner-only`. Slot 12, named in the notes of 2026-11-24, belongs to design-system now.
- Sites follow the slot, port, name, subdomain and display name checks. `auth.mode` is required, so a site is never open by accident.
- The proxy and the public URL probe include sites. The shared-auth app list check expects them too.
- `apps.json` is unchanged. Listing the wiki there would make Terraform create a second `wiki` record next to the one in `wiki.tf`, and an SSM reader user that nothing needs.

## Why not a shared service

`sharedServices` entries need a database and feed the DNS records, the SSM reader users, the restore drill and the service deploy files. None of these fits a static site.

## On the server

Nothing changes until the wiki host is added to the proxy. The order is in [server-proxy.md](../server-proxy.md) "Sites".
