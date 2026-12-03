# App README outline

An app README reads as a product page, top to bottom, so a visitor learns what the app is before how it is built. The agent procedure, the Node versions and the command table are in `CONTRIBUTING.md` (#1303, #1348).

| Section | What it holds |
|---|---|
| Title and one-line summary | The display name and the registry summary |
| What and why | Who uses it and the problem it solves, two or three sentences |
| Screenshots | One or two images of the main screens |
| Demo | A link to the live app, or how to try it |
| Features | The main features as a short list |
| Architecture | The main parts and how they connect |
| Technical highlights | The two or three choices worth showing |
| Run | How to start the app (Docker Compose), and a link to `CONTRIBUTING.md` |

## Who owns what

- `README.md` is project-owned: the scaffold writes the outline once and the app edits it. Existing app READMEs are moved to the outline by the per-app cards of #1303.
- `CONTRIBUTING.md` is centrally managed (`templates/app/CONTRIBUTING.md.tmpl`): the development baseline, the command table, the ports, the repo layout, and a link to the agent procedure in `AGENTS.md`. Change it in `sirloinbh/project-standards`, never in the app.
- `AGENTS.md` (managed) and `AGENTS.project.md` (project-owned) keep the agent procedure.
