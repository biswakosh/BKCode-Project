<div align="center">

<img src="./docs/images/bkcode-showcase.jpg" alt="BKCode — Open-Source Offline AI Coding Workspace & Autonomous Codex Agent" width="100%" />

<br />
<br />

# BKCode

**Free & Open-Source Offline-Capable AI Coding Workspace, Autonomous Codex Agent, and Workshop CMS Theme**

[![License: GPL v2](https://img.shields.io/badge/License-GPLv2-blue.svg)](./license.txt)
[![Open Source](https://img.shields.io/badge/Open%20Source-100%25%20Free-22c55e.svg)](#license)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PWA Offline](https://img.shields.io/badge/Desktop%20PWA-Offline%20Ready-8b5cf6.svg)](#4-install-as-an-offline-desktop-app-pwa)

<p>
  <a href="#quick-start-a-to-z">Quick Start</a> •
  <a href="#developer-usage-guide-a-to-z">Developer Guide</a> •
  <a href="#codex-agent-modes--real-project-workbench">Codex Modes</a> •
  <a href="#free-local--cloud-ai-providers">AI Providers</a> •
  <a href="#workshop-cms-admin--bkcode-theme">Workshop Admin &amp; Theme</a> •
  <a href="#api-reference">API Reference</a>
</p>

</div>

---

## Table of Contents

1. [Overview](#overview)
2. [UI & GitHub Template Preview](#ui--github-template-preview)
3. [Key Features](#key-features)
4. [System Architecture](#system-architecture)
5. [Prerequisites](#prerequisites)
6. [Quick Start (A to Z)](#quick-start-a-to-z)
7. [Environment Configuration (`.env`)](#environment-configuration-env)
8. [Developer Usage Guide (A to Z)](#developer-usage-guide-a-to-z)
   - [1. Create & Manage Real Disk Projects](#1-create--manage-real-disk-projects)
   - [2. Codex Agent Modes & Multi-File Patching](#2-codex-agent-modes--multi-file-patching)
   - [3. Connect Free Local & Cloud AI Models](#3-connect-free-local--cloud-ai-models)
   - [4. Install as an Offline Desktop App (PWA)](#4-install-as-an-offline-desktop-app-pwa)
   - [5. Workshop CMS Admin & BKCode Theme Engine](#5-workshop-cms-admin--bkcode-theme-engine)
   - [6. Publish Worldwide via Tunnel or Production Build](#6-publish-worldwide-via-tunnel-or-production-build)
9. [API Reference](#api-reference)
10. [Repository Structure](#repository-structure)
11. [Security & Sandbox Guardrails](#security--sandbox-guardrails)
12. [Contributing](#contributing)
13. [License](#license)

---

## Overview

**BKCode** is a free, open-source developer workspace combining an **autonomous Codex-style coding agent**, a **real disk-backed multi-file project workbench**, **in-browser WebGPU & local Ollama AI support**, and the **Workshop CMS backend + BKCode native block theme**.

Developers can clone this repository, run it locally or offline on any machine, scaffold real TypeScript/React/Node/Python projects on disk, let the AI inspect files and apply multi-file patches autonomously, customize themes and content through the Workshop Admin panel, and extend or deploy their own applications freely.

---

## UI & GitHub Template Preview

> Designed open-source template showcase (`./docs/images/bkcode-showcase.jpg`) and full desktop workspace interface (`./docs/images/bkcode-workspace.png`):

<details open>
<summary><strong>Full Desktop Workspace Interface</strong></summary>

<p align="center">
  <img src="./docs/images/bkcode-workspace.png" alt="BKCode Desktop Workspace Interface" width="100%" />
</p>

</details>

---

## Key Features

- **Autonomous Codex Agent Loop (`server/codexAgent.ts`)**
  - Supports **`Suggest`**, **`Auto Edit`**, and **`Full Auto`** execution modes.
  - Parses structured code fences (`` ```ts file=src/index.ts `` or `` ```tsx:src/App.tsx ``), writes multi-file changes directly to disk, executes allowlisted build/check commands, and feeds compiler errors back into automated repair iterations.
- **Real Disk Project Workbench (`server/projectManager.ts`)**
  - Stores projects natively inside `.bkcode-projects/<project-id>/` with directory tree explorer, in-app code editor, safe terminal command runner, and one-click `.zip` project export.
  - Includes 5 starter templates: `fullstack-ts`, `react-saas`, `node-api`, `python-service`, and `blank`.
- **100% Free & Offline-Ready AI Stack**
  - **Browser WebGPU (WebLLM)**: Run `Qwen 2.5 Coder 1.5B/3B`, `DeepSeek R1 1.5B`, and `Llama 3.2 3B` directly on your local GPU inside the browser with zero external API keys.
  - **Local Ollama / LM Studio / vLLM**: Auto-discovers locally hosted models (`qwen2.5-coder:32b`, `deepseek-r1`, `llama3.3:70b`, `devstral`, `starcoder2:15b`).
  - **Free Cloud Tiers & Gemini**: Supports Gemini (`@google/genai`), OpenRouter `:free` endpoints, Groq, and Hugging Face Inference Router.
  - **Built-in Offline Fallback**: Remains functional with local context-aware scaffolding even when completely disconnected from the internet.
- **Workshop CMS Backend & Native `BKCode` Theme (`ws-content/themes/bkcode/`)**
  - Full Python CMS engine running seamlessly behind Express (`127.0.0.1:3099` proxied via port `3000`).
  - Dedicated Admin screens under `/ws-admin/` for managing **BKCode Theme** (all 10 theme functions & style variations), **BKCode Projects**, and **AI & Codex Engine** defaults.
- **Built-In Cybersecurity & WAF Engine (`ws_admin/includes/class_ws_security.py`)**
  - Path confinement (`PROJECTS_ROOT`), command allowlisting, first-run admin credential claiming, same-origin mutation protection, and configurable Web Application Firewall (SQLi / XSS / Path Traversal protection).

---

## System Architecture

```text
+-----------------------------------------------------------------------+
|  Browser / Installable Desktop PWA (React 19 + Tailwind v4 + WebGPU)  |
+----------------------------------+------------------------------------+
                                   | HTTP / REST (:3000)
                                   v
+-----------------------------------------------------------------------+
|  Express + Vite Server (server.ts)                                    |
|  - /api/projects/*     -> Disk Workspace (.bkcode-projects/)          |
|  - /api/agent/execute  -> Codex Agent Loop (Suggest / Auto / Full)    |
|  - /api/chat           -> Ollama / OpenRouter / Groq / HF / Gemini    |
|  - /api/conversations  -> Persistent Chat & Meta (.bkcode-data/)      |
|  - /ws-admin, /ws-login, /ws-json, / -> Reverse Proxy to :3099        |
+----------------------------------+------------------------------------+
                                   | Loopback Proxy (127.0.0.1:3099)
                                   v
+-----------------------------------------------------------------------+
|  Workshop CMS Python Engine (manage.py / workshop/server.py)          |
|  - Native Theme: ws-content/themes/bkcode/ (theme.json + templates)   |
|  - Admin Controllers: ws_admin/views.py & ws_admin/views_bkcode.py    |
|  - Security WAF: ws_admin/includes/class_ws_security.py               |
|  - Database: SQLite (ws-content/workshop.db) / MySQL / PostgreSQL     |
+-----------------------------------------------------------------------+
```

---

## Prerequisites

Ensure the following tools are installed on your system:

- **Node.js** `20.x` or newer (`npm` included)
- **Python** `3.11` or newer (standard library only required for SQLite mode)
- **Git** (to clone and manage your repository)
- *(Optional)* **Ollama** ([ollama.com](https://ollama.com/)) for offline local open-weight models

---

## Quick Start (A to Z)

### Step 1: Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git bkcode
cd bkcode
```

### Step 2: Install Dependencies

```bash
npm install
```

> **Note:** The Workshop CMS Python backend uses Python's built-in standard library (`sqlite3`, `http.server`, `json`, `hashlib`, `zipfile`) out of the box—no external Python package installation is required for default SQLite usage.

### Step 3: Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` to add any optional API keys or local Ollama endpoint (see [Environment Configuration](#environment-configuration-env)). You can leave API keys blank to use **Browser WebGPU**, **Ollama**, or **Built-in Offline Mode**.

### Step 4: Start the Development Server

```bash
npm run dev
```

Open your browser and visit:

- **BKCode AI IDE Workspace:** `http://localhost:3000/` (or `http://localhost:3000/bkcode`)
- **Workshop CMS Admin Panel:** `http://localhost:3000/ws-admin/` (or `http://localhost:3000/admin`)

On your first visit to `/ws-admin/`, complete the one-time **Admin Account Setup** form to set your administrator username, email, and password.

### Step 5: Verify Build & TypeScript Linting

```bash
npm run lint
npm run build
python3 manage.py check
```

For production startup after `npm run build`:

```bash
NODE_ENV=production npm start
```

---

## Environment Configuration (`.env`)

All configuration options are defined in `.env.example` (never commit real `.env` secrets to GitHub):

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | *(optional)* | Server-side Gemini API key for cloud coding models |
| `APP_URL` | `http://localhost:3000` | Public base URL (used for links and reverse-proxy origin verification) |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | Local Ollama server URL for private open-weight models |
| `OPENROUTER_API_KEY` | *(optional)* | OpenRouter key for `:free` open-weight models |
| `GROQ_API_KEY` | *(optional)* | Groq API key for high-speed Llama / DeepSeek / Qwen inference |
| `HUGGINGFACE_API_KEY` | *(optional)* | Hugging Face Inference Router token |
| `OPENAI_COMPATIBLE_BASE_URL` | *(optional)* | Custom LM Studio / vLLM / llama.cpp OpenAI-compatible base URL |
| `OPENAI_COMPATIBLE_API_KEY` | *(optional)* | Optional bearer key for custom OpenAI-compatible endpoints |
| `WORKSHOP_PORT` | `3099` | Internal loopback port for the Workshop CMS Python process |
| `WS_ADMIN_USERNAME` | *(optional)* | Override admin username via environment variable |
| `WS_ADMIN_PASSWORD` | *(optional)* | Override admin password via environment variable |

---

## Developer Usage Guide (A to Z)

Follow this complete workflow to use BKCode as your personal AI coding assistant, project scaffold engine, and CMS platform.

### 1. Create & Manage Real Disk Projects

1. Click **`New Project`** (top-right or sidebar **`Create new project`**).
2. Enter a project name, repository target, and choose one of 5 templates:
   - `fullstack-ts` — Express + TypeScript + React starter
   - `react-saas` — Modern React SaaS workspace
   - `node-api` — Modular Node.js REST API
   - `python-service` — Python HTTP/CLI service
   - `blank` — Empty workspace ready for custom files
3. BKCode creates a real directory under `.bkcode-projects/<id>/` with `.bkcode-meta.json`.
4. Open the **Project Workbench** to browse the file tree, edit code, create folders, execute safe allowlisted commands (`node`, `python3`, `npm`, `npx`, `tsc`, `ls`, `cat`, `find`, `grep`, etc.), or download the full project as a `.zip` archive.

### 2. Codex Agent Modes & Multi-File Patching

Switch execution modes directly from the prompt composer bar:

| Mode | Behavior | Best For |
| --- | --- | --- |
| **`Suggest`** | Generates diffs/code blocks without modifying disk files | Code review, learning, architecture planning |
| **`Auto Edit`** | Automatically writes parsed multi-file patches to `.bkcode-projects/` | Rapid feature implementation |
| **`Full Auto`** | Inspects project tree → writes multi-file patches → runs verification commands → self-repairs errors | End-to-end autonomous building & debugging |

**Supported multi-file patch syntax in AI responses:**

````markdown
```tsx file=src/components/Button.tsx
export function Button() { return <button>Click</button>; }
```
````

or

````markdown
```ts:src/utils/format.ts
export const trimText = (s: string) => s.trim();
```
````

### 3. Connect Free Local & Cloud AI Models

1. **Zero-Config Browser GPU (WebGPU)**: Open the **Model Selector** and pick any `Workstation Browser` model (`Qwen 2.5 Coder 1.5B/3B`, `DeepSeek R1 1.5B`, `Llama 3.2 3B`). Weights cache locally in browser storage via WebLLM.
2. **Local Ollama**:
   ```bash
   ollama pull qwen2.5-coder:7b
   ollama serve
   ```
   BKCode automatically detects `http://127.0.0.1:11434` (or use **Workstation Bridge** in the sidebar to probe any LAN/localhost Ollama or LM Studio server).
3. **Free Cloud Providers**: Add `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `HUGGINGFACE_API_KEY`, or `GEMINI_API_KEY` in `.env` and choose **`Auto`** or your specific provider in the composer.

### 4. Install as an Offline Desktop App (PWA)

BKCode includes a configured Web App Manifest and Workbox Service Worker (`vite-plugin-pwa`):

1. Click **`Offline App`** in the top header (or your browser's **Install App** icon in Chrome/Edge).
2. Launch BKCode directly from your OS Desktop / Applications launcher in standalone window mode.
3. Static assets, UI components, WebGPU models, and local project state continue working offline.

### 5. Workshop CMS Admin & BKCode Theme Engine

Access the built-in CMS backend at **`/ws-admin/`** to manage both your web presence and BKCode configuration:

- **BKCode Theme (`/ws-admin/bkcode-theme`)** — Lists and manages all 10 native theme modules & functions:
  1. Theme Functions & Files Overview (`get_bkcode_theme_options`, `save_bkcode_theme_options`)
  2. Workspace & Layout Options (`root_mode`: `workspace` IDE vs `editorial` CMS homepage, hero/CTA/footer, custom CSS override)
  3. Block Patterns (`patterns/hero-workspace.html`, `patterns/feature-grid.html`, `patterns/cta-offline.html`)
  4. Site Editor (FSE) (`/ws-admin/site-editor`)
  5. Customize & Style Variations (`default`, `dark-terminal`, `midnight-amber`, `obsidian-amber`)
  6. Header & Background (`/ws-admin/custom-header`)
  7. Navigation Menus (`/ws-admin/nav-menus`)
  8. Theme Widgets (`/ws-admin/widgets`)
  9. Font Library (`/ws-admin/font-library`)
  10. Theme File Editor (`/ws-admin/theme-editor?theme=bkcode`)
- **BKCode Projects (`/ws-admin/bkcode-projects`)** — Inspect `.bkcode-projects/` folders, create/edit files, export ZIPs, and run builds from Admin.
- **AI & Codex Engine (`/ws-admin/bkcode-ai`)** — Configure default Codex mode, default provider, system prompt policy addon, suggested prompt cards, workspaces, and saved sessions.
- **Security & WAF (`/ws-admin/security`)** — Configure firewall rules, inspect security health scores, and review blocked threat logs.

### 6. Publish Worldwide via Tunnel or Production Build

To share your local BKCode + Workshop CMS server securely over HTTPS without router port forwarding:

```bash
# Install cloudflared binary into Tunnel/bin/
python3 Tunnel/tunnel_manager.py --install-cloudflared

# Start instant public HTTPS tunnel targeting port 3000
python3 Tunnel/tunnel_manager.py --provider cloudflare --port 3000
```

See [`Tunnel/README.md`](./Tunnel/README.md) for custom domain ingress, Linux `systemd` units, and one-click `.sh` / `.bat` launchers.

---

## API Reference

### Express Workspace & Agent Endpoints (`/api/*`)

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/workshop/status` | Active theme, theme options, admin URLs, and CMS status |
| `GET /api/models` | Lists available local, browser WebGPU, and cloud models |
| `GET /api/projects` | Lists all disk projects in `.bkcode-projects/` |
| `POST /api/projects` | Creates a new disk project from a template |
| `GET /api/projects/:id/files` | Returns hierarchical project file tree |
| `GET /api/projects/:id/file?path=...` | Reads a file safely within project boundaries |
| `PUT /api/projects/:id/file` | Writes/updates a file inside the project |
| `POST /api/projects/:id/folder` | Creates a subdirectory in the project |
| `POST /api/projects/:id/apply-files` | Applies batch multi-file patches |
| `DELETE /api/projects/:id/file?path=...` | Deletes a file or folder inside the project |
| `POST /api/projects/:id/run` | Runs an allowlisted build/test command in the project root |
| `GET /api/projects/:id/export` | Streams a `.zip` archive of the project |
| `POST /api/agent/execute` | Executes the autonomous Codex agent loop |
| `POST /api/chat` | Single-turn or suggest-mode coding assistant response |
| `GET / PUT / DELETE /api/conversations` | Persists chat threads and workspace metadata |
| `GET / POST /api/workstation/*` | Checks/connects external Ollama or OpenAI-compatible workstations |

### Workshop CMS REST Endpoints

- `GET /ws-json/ws/v2` — Workshop REST API discovery index
- `GET /ws-json/ws/v2/bkcode` — BKCode active theme status, options, and disk projects summary

---

## Repository Structure

```text
.
├── docs/
│   └── images/                 # README showcase & workspace screenshots
├── public/                     # PWA icons & static assets
├── server/
│   ├── codexAgent.ts           # Autonomous Codex multi-file agent loop
│   ├── conversationStore.ts    # Persistent JSON store for chats & workspace meta
│   └── projectManager.ts       # Safe disk workspace CRUD, ZIP export & command runner
├── src/
│   ├── components/             # React UI (Sidebar, ChatComposer, ProjectWorkbench, etc.)
│   ├── data/mockData.ts        # Model catalog, workspaces, repos & default prompts
│   ├── hooks/                  # React hooks (conversations, WebGPU, offline state)
│   ├── services/               # Client API & WebLLM browser inference integration
│   ├── types/                  # TypeScript interfaces
│   ├── App.tsx                 # Root application shell
│   └── index.css               # Tailwind CSS v4 styling
├── Tunnel/                     # Worldwide HTTPS Cloudflare/Ngrok/SSH tunnel scripts
├── workshop/                   # Core Python HTTP server, URL router & WSGI entry
├── ws-content/
│   ├── themes/bkcode/          # Native BKCode Workshop theme (functions, templates, styles)
│   └── workshop.db             # Local SQLite CMS database (auto-initialized)
├── ws_admin/                   # Workshop Admin UI, security WAF & BKCode controllers
├── ws_includes/                # Auth, sessions, multi-DB layer, hooks & REST API
├── .env.example                # Safe environment variable template
├── manage.py                   # Workshop CLI (`runserver`, `check`)
├── package.json                # Node scripts & dependencies
├── server.ts                   # Main Express + Vite + Workshop reverse-proxy entrypoint
└── vite.config.ts              # Vite + Tailwind v4 + VitePWA build config
```

---

## Security & Sandbox Guardrails

- **Strict Path Confinement**: Project file read/write/delete operations validate resolved paths against `.bkcode-projects/<id>/` to prevent directory traversal.
- **Command Allowlisting**: The sandbox runner only permits allowlisted developer binaries (`node`, `python3`, `npm`, `npx`, `tsc`, `ls`, `cat`, `find`, `grep`, etc.) via `execFile` (no arbitrary shell injection).
- **Reverse-Proxy Same-Origin Verification**: Cookie-authenticated state-changing requests verify `Origin` / `Referer` against `X-Forwarded-Host`, `Host`, and `APP_URL`.
- **No Secrets Committed**: `.gitignore` excludes `.env*`, `.bkcode-projects/`, `.bkcode-data/`, and `.bkcode-workstation/`. Never commit personal API keys or database files with production credentials.

---

## Contributing

Contributions from the open-source community are welcome!

1. **Fork** this repository on GitHub.
2. **Create a feature branch**:
   ```bash
   git checkout -b feat/your-feature-name
   ```
3. **Make your changes** and verify all checks pass:
   ```bash
   npm run lint
   npm run build
   python3 manage.py check
   ```
4. **Commit** with a clear message and open a **Pull Request**.

---

## License

This project is released as **Free & Open-Source Software** under the **GNU General Public License v2.0 (GPLv2)** — see [`license.txt`](./license.txt) for complete terms. Anyone is free to download, inspect, modify, host, and build projects with BKCode.
