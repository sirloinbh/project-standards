# #1305 Platform architecture diagrams

- New `docs/architecture.md` with four Mermaid diagrams: server and network, sign-in, AI shell and tool hub, standards sync and compliance. Each links to the ADRs and docs that hold the reasons.
- Linked from `README.md`. The link from `docs/design.md` is left for the coordinator, because design.md is not an owned path for this lane.
- Verification: `npm run check:docs`.
