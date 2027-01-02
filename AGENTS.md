# AGENTS.md

Guidance for AI agents and contributors working on this repository.

## Project Overview

Static portfolio website for Kaushik Paul, hosted on **Cloudflare Pages** at
https://www.kaushikpaul.co.in/. Plain HTML/CSS/JavaScript with a Cloudflare
Pages Function for chatbot configuration; no build step. The publishable site
root is `main/`.

## Repository Layout

```
main/
├── index.html                        # Main portfolio page (hero, about, skills, projects, experience, contact)
├── style.css                         # Main site styles and light/dark/system design tokens
├── app.js                            # Navigation, theme switching, animations, interactive UI
├── 404.html                          # Custom not-found page
├── _headers                          # Cloudflare Pages response headers
├── _redirects                        # Cloudflare Pages redirect rules
├── robots.txt                        # Crawler rules
├── sitemap.xml                       # SEO sitemap
├── chatbot/                          # Isolated AI assistant widget
│   ├── chat-widget.html              # Widget markup fetched at runtime
│   ├── chat-widget.css               # Widget layout, theme tokens, markdown & responsive styles
│   └── chat-widget.js                # Streaming SSE client, session state, warm-up, markdown rendering
├── functions/
│   └── api/chatbot/config.js         # Cloudflare Pages Function returning chatbot API keys from env
└── resources/                        # Site assets and featured project SVGs
.github/workflows/indexnow.yml        # Pings IndexNow after pushes to master touching main/**
```

## Conventions

- **Indentation**: 4-space indentation in HTML, CSS, and JS, matching existing files.
- **Chatbot isolation & cache busting**: Keep chatbot code inside `main/chatbot/`. After editing `main/chatbot/chat-widget.css` or `main/chatbot/chat-widget.js`, bump the `?v=` query parameter on both references in `main/index.html` so browsers bypass cached copies.
- **Chatbot API environments**: On `localhost` / `127.0.0.1`, the widget calls `http://127.0.0.1:8000`. In production, it calls `https://api.ai-chat.pp.ua` using secrets loaded via `/api/chatbot/config`.
- **Theming**: `chat-widget.css` inherits CSS custom properties from `style.css`; keep light, dark, and system themes in sync.
- **Public URLs**: Use `https://www.kaushikpaul.co.in/` for this site and `https://projects.kaushikpaul.co.in/` for project hub links.
- **Secrets**: Never commit API keys or Cloudflare deploy hook URLs (`deployment.txt` is gitignored).

## Local Development

```bash
cd main && python3 -m http.server 8080
```

Open http://127.0.0.1:8080. Serve `main/` over HTTP (not `file://`) so the
chatbot can fetch `chatbot/chat-widget.html`.

## Git & Pull Request Workflow

- Default branch is `master` (protected: changes must go through pull requests).
- **Prefer small, focused PRs**: Do **not** bundle an entire issue or multi-part task into one big PR, which is hard to review and follow. Break work into small, logical, self-contained PRs (one cohesive change per PR) targeting `master`.
- **Auto-merge each PR into `master`**: After verifying a PR's changes, create it against `master` and merge it automatically (for example with `gh pr create --base master` and `gh pr merge --merge --delete-branch`), then sync local `master` (`git checkout master && git pull`) before starting the next PR.

## Deployment

- After fixing an issue or completing a task and merging all PRs into `master`, **automatically trigger the deployment hook** at the end so the user can immediately verify the final live status.
- Read and run the `curl` command from the local gitignored file `deployment.txt` at the repo root (do not commit the webhook URL), and report the returned deployment ID / status.
