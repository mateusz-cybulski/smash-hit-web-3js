# Smash Hit Web

Built on the [base-web](https://github.com/mateusz-cybulski/base-web) platform: every `src/<name>/Dockerfile`
is a Cloud Run service on its own subdomain, deployed by Terraform from GitHub Actions on every push to `main`.

| Component | What it is | Production URL |
|---|---|---|
| `src/frontend` | Vite + Three.js game (desktop + mobile controller) | https://smash-hit-web-3js.mateuszcybulski.cv |
| `src/server` | WebSocket signalling server (rooms kept in memory, so one instance) | https://server.smash-hit-web-3js.mateuszcybulski.cv |

The frontend gets the server's URL at runtime: Cloud Run sets `SERVER_URL`, and the frontend image writes it to
`/config.js` at startup.

## Quick setup

1. Install [mise](https://mise.jdx.dev) and run Docker Desktop (enable Rosetta for x86_64/amd64 emulation on Apple Silicon).
2. Run:
```
mise install --monorepo
lefthook install
mise run dev          # docker compose: frontend, testable, server
```
   `mise tasks --all` lists every command, including each component's own (`//src/frontend:lint`, `//src/frontend:test`, ...).
3. On desktop go to https://YOUR_IP:8080 and accept the unsafe connection - necessary to enable the WS server, then open https://YOUR_IP:3000
4. On mobile go to https://YOUR_IP:8080 and accept the unsafe connection, then scan the QR code from desktop to start the game.
5. localhost:3001 is a library of separate modules displayed in an isolated environment. Something like Storybook, but I found it unnecessarily complex to use Storybook in this kind of project.

## Deployment

One-time: `gcloud auth login`, then `mise run setup` sets the repository's GitHub variables from the platform's
Google Cloud project. After that every push to `main` deploys (`.github/workflows/terraform.yml`).
