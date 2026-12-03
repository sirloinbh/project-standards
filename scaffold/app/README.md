# {{project.displayName}}

{{project.summary}}

<!-- The sections below are the app README outline (docs/conventions/readme.md in sirloinbh/project-standards).
     Keep their order. Replace each hint with this app's own text. -->

## What and why

Who uses this app and what problem it solves, in two or three sentences.

## Screenshots

Add one or two screenshots of the main screens, for example `docs/images/overview.png`.

## Demo

Link to the live app, or say how to try it.

## Features

- The first feature
- The second feature

## Architecture

React + Vite frontend, Express + PostgreSQL backend, one repo, one Docker Compose stack. Add a short diagram or a list of the main parts.

## Technical highlights

The two or three choices that are worth showing: a hard problem solved, a tested rule, an accessibility or performance result.

## Run

```powershell
Copy-Item .env.example .env   # change the password, then run
docker compose up --build -d
```

Open http://localhost:{{project.ports.web}} . Data is stored in the `{{project.db.name}}-data` volume. `docker compose down -v` deletes the data.

Commands, ports and the work procedure are in [CONTRIBUTING.md](CONTRIBUTING.md).
