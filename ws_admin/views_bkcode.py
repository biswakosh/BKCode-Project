"""
BKCode Theme & Project Backend Controller (`ws_admin/views_bkcode.py`).

Provides complete Workshop Admin management for:
1. BKCode Theme Functions, Options, Files Inventory & Block Patterns (`/ws-admin/bkcode-theme`)
2. BKCode Projects Disk Workspace, Templates, File Editor, ZIP Export & Sandbox Runner (`/ws-admin/bkcode-projects`)
3. AI & Codex Engine Config, Workspaces/Repositories & Saved Conversations (`/ws-admin/bkcode-ai`)
"""

import importlib.util
import io
import json
import os
import re
import shlex
import shutil
import subprocess
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import ws_config
from ws_admin.templates import render_admin_shell
from ws_includes.auth import current_user_can
from ws_includes.db import get_option, update_option, wsdb
from ws_includes.formatting import esc_attr, esc_html, esc_url, now_iso, slugify

PROJECTS_ROOT = (ws_config.BASE_DIR / ".bkcode-projects").resolve()
DATA_ROOT = (ws_config.BASE_DIR / ".bkcode-data").resolve()
CONVERSATIONS_FILE = DATA_ROOT / "conversations.json"
WORKSPACE_META_FILE = DATA_ROOT / "workspace-meta.json"
BKCODE_THEME_DIR = (ws_config.WS_THEMES_DIR / "bkcode").resolve()

ALLOWED_BINARIES = frozenset(
    {
        "node",
        "python3",
        "ls",
        "cat",
        "pwd",
        "find",
        "wc",
        "echo",
        "npx",
        "npm",
        "tsc",
        "mkdir",
        "touch",
        "head",
        "tail",
        "grep",
    }
)

VALID_TEMPLATES = (
    ("fullstack-ts", "Full-Stack TypeScript (Express + React)"),
    ("react-saas", "React SaaS Workspace"),
    ("node-api", "Modular Node.js API"),
    ("python-service", "Python Service"),
    ("blank", "Blank Project"),
)


def _load_bkcode_functions():
    fn_file = (BKCODE_THEME_DIR / "functions.py").resolve()
    spec = importlib.util.spec_from_file_location("bkcode_theme_functions", str(fn_file))
    if not spec or not spec.loader:
        raise RuntimeError("Missing ws-content/themes/bkcode/functions.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _forbidden_response(
    user: dict[str, Any], active_menu: str, title: str
) -> tuple[int, str, str, dict[str, str]]:
    uname = esc_html(str(user.get("user_login", "user")))
    urole = esc_html(str(user.get("user_role", "subscriber")))
    body = (
        '<div class="ws-card">'
        f'<p>Administrator privileges (<code>manage_options</code>) are required for <strong>{esc_html(title)}</strong>. '
        f'You are currently signed in as <code>{uname}</code> (role: <code>{urole}</code>).</p>'
        '<p style="margin-top:12px;">'
        '<a href="/ws-login?action=logout" class="ws-btn ws-btn-primary">Sign Out &amp; Sign In as Administrator</a> '
        '<a href="/ws-admin/" class="ws-btn ws-btn-secondary" style="margin-left:8px;">Return to Dashboard</a>'
        '</p></div>'
    )
    return (
        403,
        "text/html; charset=utf-8",
        render_admin_shell(
            "Access Denied",
            active_menu,
            body,
            user,
            "",
            "Forbidden",
        ),
        {},
    )


def _sanitize_project_id(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", str(raw or "").strip())
    if not cleaned:
        raise ValueError("Invalid project identifier.")
    return cleaned


def _get_safe_project_dir(project_id: str) -> Path:
    safe_id = _sanitize_project_id(project_id)
    target = (PROJECTS_ROOT / safe_id).resolve()
    if target.parent != PROJECTS_ROOT:
        raise ValueError("Invalid project directory boundary.")
    return target


def _resolve_safe_project_path(project_id: str, rel_path: str) -> Path:
    project_dir = _get_safe_project_dir(project_id)
    normalized = str(rel_path or "").lstrip("/\\")
    if not normalized:
        raise ValueError("Relative file path is required.")
    target = (project_dir / normalized).resolve()
    project_prefix = str(project_dir) + os.sep
    if str(target) != str(project_dir) and not str(target).startswith(project_prefix):
        raise ValueError("Access outside project workspace is prohibited.")
    if target.name == ".bkcode-meta.json":
        raise ValueError("Direct modification of metadata archive is restricted.")
    return target


def _count_project_files(project_dir: Path) -> int:
    count = 0
    if not project_dir.is_dir():
        return 0
    for f in project_dir.rglob("*"):
        if not f.is_file():
            continue
        if f.name == ".bkcode-meta.json" or "node_modules" in f.parts or ".git" in f.parts:
            continue
        count += 1
    return count


def _touch_project_meta(project_id: str) -> None:
    project_dir = _get_safe_project_dir(project_id)
    meta_path = project_dir / ".bkcode-meta.json"
    if not meta_path.is_file():
        return
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if isinstance(meta, dict):
            meta["updatedAt"] = datetime.now(timezone.utc).isoformat()
            meta["fileCount"] = _count_project_files(project_dir)
            meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    except Exception:
        pass


def _get_template_files(name: str, template: str, description: str) -> dict[str, str]:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "bkcode-app"
    desc = description or ""
    if template == "fullstack-ts":
        return {
            "package.json": json.dumps(
                {
                    "name": slug,
                    "version": "0.1.0",
                    "type": "module",
                    "scripts": {
                        "dev": "tsx src/server/index.ts",
                        "build": "tsc --noEmit",
                        "start": "node dist/server/index.js",
                    },
                    "dependencies": {"express": "^4.21.2"},
                    "devDependencies": {"@types/express": "^4.17.21", "typescript": "^5.7.0"},
                },
                indent=2,
            ),
            "tsconfig.json": json.dumps(
                {
                    "compilerOptions": {
                        "target": "ES2022",
                        "module": "ESNext",
                        "moduleResolution": "bundler",
                        "strict": True,
                        "esModuleInterop": True,
                        "skipLibCheck": True,
                    }
                },
                indent=2,
            ),
            "src/server/index.ts": (
                "import express from 'express';\n"
                "import { healthRouter } from './routes/health.js';\n\n"
                "const app = express();\n"
                "app.use(express.json());\n"
                "app.use('/api/health', healthRouter);\n\n"
                "const PORT = process.env.PORT || 4000;\n"
                "app.listen(PORT, () => {\n"
                f"  console.log({json.dumps(name + ' API listening on port')}, PORT);\n"
                "});\n"
            ),
            "src/server/routes/health.ts": (
                "import { Router } from 'express';\n\n"
                "export const healthRouter = Router();\n\n"
                "healthRouter.get('/', (_req, res) => {\n"
                f"  res.json({{ ok: true, service: {json.dumps(slug)}, timestamp: new Date().toISOString() }});\n"
                "});\n"
            ),
            "src/client/App.tsx": (
                "export function App() {\n"
                "  return (\n"
                '    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-8">\n'
                f"      <h1 className=\"text-2xl font-semibold\">{esc_html(name)}</h1>\n"
                f"      <p className=\"mt-2 text-neutral-400\">{esc_html(desc or 'Full-stack TypeScript workspace.')}</p>\n"
                "    </main>\n"
                "  );\n"
                "}\n"
            ),
            "README.md": f"# {name}\n\n{desc or 'Full-stack TypeScript & React project created in BKCode.'}\n",
        }
    if template == "react-saas":
        return {
            "package.json": json.dumps(
                {
                    "name": slug,
                    "version": "0.1.0",
                    "type": "module",
                    "scripts": {"dev": "vite", "build": "vite build", "lint": "tsc --noEmit"},
                    "dependencies": {"react": "^19.0.0", "react-dom": "^19.0.0", "lucide-react": "^0.475.0"},
                },
                indent=2,
            ),
            "src/App.tsx": (
                "import { Sidebar } from './components/Sidebar';\n\n"
                "export default function App() {\n"
                "  return (\n"
                '    <div className="flex min-h-screen bg-neutral-950 text-neutral-100">\n'
                "      <Sidebar />\n"
                '      <main className="flex-1 p-8">\n'
                f'        <h1 className="text-2xl font-semibold">{esc_html(name)}</h1>\n'
                f'        <p className="mt-2 text-sm text-neutral-400">{esc_html(desc or "React SaaS application scaffold.")}</p>\n'
                "      </main>\n"
                "    </div>\n"
                "  );\n"
                "}\n"
            ),
            "src/components/Sidebar.tsx": (
                "export function Sidebar() {\n"
                '  return <aside className="w-64 border-r border-neutral-800 p-4"><div className="text-sm font-semibold">'
                f"{esc_html(name)}"
                "</div></aside>;\n}\n"
            ),
            "README.md": f"# {name}\n\n{desc or 'React + TypeScript SaaS application.'}\n",
        }
    if template == "node-api":
        return {
            "package.json": json.dumps(
                {"name": slug, "version": "0.1.0", "type": "module", "scripts": {"start": "node src/index.mjs"}},
                indent=2,
            ),
            "src/index.mjs": (
                "import { createStore } from './services/store.mjs';\n\n"
                "const store = createStore();\n"
                f"store.add({{ id: '1', title: {json.dumps(name + ' initialized')} }});\n"
                "console.log('Records:', store.list());\n"
            ),
            "src/services/store.mjs": (
                "export function createStore() {\n"
                "  const items = [];\n"
                "  return {\n"
                "    add(item) { items.push(item); return item; },\n"
                "    list() { return [...items]; },\n"
                "  };\n"
                "}\n"
            ),
            "README.md": f"# {name}\n\n{desc or 'Modular Node.js service.'}\n",
        }
    if template == "python-service":
        return {
            "main.py": (
                "from app.service import ProjectService\n\n"
                "def main():\n"
                f"    service = ProjectService({json.dumps(name)})\n"
                "    print(service.summary())\n\n"
                'if __name__ == "__main__":\n'
                "    main()\n"
            ),
            "app/__init__.py": "",
            "app/service.py": (
                "class ProjectService:\n"
                "    def __init__(self, name: str):\n"
                "        self.name = name\n\n"
                "    def summary(self) -> dict:\n"
                '        return {"project": self.name, "status": "ready"}\n'
            ),
            "requirements.txt": "fastapi>=0.115.0\nuvicorn>=0.32.0\n",
            "README.md": f"# {name}\n\n{desc or 'Python service scaffolded in BKCode.'}\n",
        }
    return {
        "src/index.js": f"console.log({json.dumps('Hello from ' + name)});\n",
        "README.md": f"# {name}\n\n{desc or 'Blank workspace ready for development.'}\n",
    }


def _create_project_on_disk(
    name: str, repository: str, template: str, description: str
) -> dict[str, Any]:
    PROJECTS_ROOT.mkdir(parents=True, exist_ok=True)
    slug_part = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:32]
    suffix = str(int(time.time() * 1000))[-4:]
    project_id = _sanitize_project_id(f"proj-{slug_part}-{suffix}" if slug_part else f"proj-{suffix}")
    project_dir = _get_safe_project_dir(project_id)
    project_dir.mkdir(parents=True, exist_ok=True)

    valid_tpl_keys = {t[0] for t in VALID_TEMPLATES}
    chosen_tpl = template if template in valid_tpl_keys else "fullstack-ts"
    repo_clean = re.sub(r"[^a-zA-Z0-9._/-]+", "-", (repository or slug_part or "monorepo")).strip("-") or "monorepo"

    starter = _get_template_files(name, chosen_tpl, description)
    for rel_path, content in starter.items():
        target = _resolve_safe_project_path(project_id, rel_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")

    now_utc = datetime.now(timezone.utc).isoformat()
    meta = {
        "id": project_id,
        "name": name,
        "repository": repo_clean,
        "template": chosen_tpl,
        "description": description,
        "createdAt": now_utc,
        "updatedAt": now_utc,
        "fileCount": len(starter),
    }
    (project_dir / ".bkcode-meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def _list_project_rel_files(project_dir: Path) -> list[str]:
    rels: list[str] = []
    if not project_dir.is_dir():
        return rels
    for item in sorted(project_dir.rglob("*")):
        if not item.is_file():
            continue
        if item.name == ".bkcode-meta.json" or "node_modules" in item.parts or ".git" in item.parts:
            continue
        rels.append(str(item.relative_to(project_dir)))
    return rels


def _run_safe_project_command(project_id: str, raw_command: str) -> dict[str, Any]:
    project_dir = _get_safe_project_dir(project_id)
    if not project_dir.is_dir():
        raise ValueError("Project directory not found.")
    trimmed = str(raw_command or "").strip()
    if not trimmed:
        raise ValueError("Command cannot be empty.")
    if re.search(r"[;&|`$<>\n\r]", trimmed):
        raise ValueError("Shell chaining operators are disabled for security. Run a single command.")
    tokens = shlex.split(trimmed)
    if not tokens:
        raise ValueError("Invalid command.")
    binary, args = tokens[0], tokens[1:]
    if binary not in ALLOWED_BINARIES:
        allowed_str = ", ".join(sorted(ALLOWED_BINARIES))
        raise ValueError(f"Command '{binary}' is not allowlisted. Allowed: {allowed_str}")
    started = time.time()
    proc = subprocess.run(
        [binary, *args],
        cwd=str(project_dir),
        shell=False,
        capture_output=True,
        text=True,
        timeout=15,
    )
    return {
        "command": trimmed,
        "exitCode": proc.returncode,
        "stdout": proc.stdout or "",
        "stderr": proc.stderr or "",
        "durationMs": int((time.time() - started) * 1000),
    }


def _build_project_zip_bytes(project_id: str) -> bytes:
    project_dir = _get_safe_project_dir(project_id)
    if not project_dir.is_dir():
        raise ValueError("Project not found.")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel in _list_project_rel_files(project_dir):
            full = project_dir / rel
            zf.write(full, arcname=f"{project_id}/{rel}")
    return buf.getvalue()


def _publish_workshop_post(title: str, blocks_html: str, excerpt: str, user_id: int) -> int:
    p = ws_config.WS_TABLE_PREFIX
    now = now_iso()
    base_slug = slugify(title) or "bkcode-entry"
    slug = base_slug
    idx = 2
    while wsdb.get_row(f"SELECT ID FROM {p}posts WHERE post_name = ?", (slug,)):
        slug = f"{base_slug}-{idx}"
        idx += 1
    return wsdb.execute(
        f"""
        INSERT INTO {p}posts (
            post_author, post_date, post_date_gmt, post_content, post_title,
            post_excerpt, post_status, comment_status, post_name,
            post_modified, post_modified_gmt, post_type
        ) VALUES (?, ?, ?, ?, ?, ?, 'publish', 'open', ?, ?, ?, 'post')
        """,
        (user_id, now, now, blocks_html, title, excerpt, slug, now, now),
    )


def _load_conversations() -> list[dict[str, Any]]:
    if not CONVERSATIONS_FILE.is_file():
        return []
    try:
        data = json.loads(CONVERSATIONS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_conversations(items: list[dict[str, Any]]) -> None:
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    CONVERSATIONS_FILE.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")


def _load_workspace_meta() -> dict[str, Any]:
    default_meta = {
        "workspaces": [{"id": "ws-bkcode", "name": "BKCode"}],
        "repositories": [{"id": "repo-monorepo", "name": "monorepo", "branch": "main"}],
    }
    if not WORKSPACE_META_FILE.is_file():
        return default_meta
    try:
        data = json.loads(WORKSPACE_META_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return {
                "workspaces": data.get("workspaces") or default_meta["workspaces"],
                "repositories": data.get("repositories") or default_meta["repositories"],
            }
    except Exception:
        pass
    return default_meta


def _save_workspace_meta(meta: dict[str, Any]) -> None:
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    WORKSPACE_META_FILE.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")


# ==============================================================================
# 1. BKCODE THEME MANAGER (`/ws-admin/bkcode-theme`)
# ==============================================================================

_THEME_FILE_PURPOSES: dict[str, str] = {
    "style.css": "Theme metadata header & complete dark IDE/editorial CSS stylesheet",
    "theme.json": "Block Theme v3 tokens, dark color palette, layout widths & fonts",
    "functions.py": "Theme hooks, bkcode_theme_options, dynamic blocks & backend config API",
    "template.py": "Workshop Native + FSE renderer & IDE context hydration",
    "parts/header.html": "Top navigation bar, brand badge & primary CTA button",
    "parts/footer.html": "Multi-column site footer, recent posts, tags & API links",
    "parts/sidebar.html": "Widgetized dark sidebar (search, recent articles, categories)",
    "patterns/hero-workspace.html": "Hero banner pattern with live CTA & Workshop Admin links",
    "patterns/project-showcase.html": "Active disk projects showcase block pattern",
    "patterns/developer-stack.html": "Autonomous Codex, Open-Weight Models & FSE feature cards",
    "templates/home.html": "Editorial blog home with patterns, query loop & sidebar",
    "templates/index.html": "Default fallback loop template with widget sidebar",
    "templates/archive.html": "Category & tag archive listing template",
    "templates/search.html": "Search results header, inline search & filtered query loop",
    "templates/single.html": "Single article view with featured image, tags, comments & sidebar",
    "templates/page.html": "Static CMS page template with widget sidebar",
    "templates/404.html": "Not-found template with search & active project showcase",
    "styles/dark-terminal.json": "Dark Terminal style variation (green accent)",
    "styles/midnight-amber.json": "Midnight Amber style variation (amber accent)",
    "styles/obsidian-amber.json": "Obsidian Amber style variation (gold accent)",
}


def handle_bkcode_theme_admin(
    method: str,
    current_user: dict[str, Any],
    query: dict[str, str],
    form: dict[str, Any],
    files: dict[str, dict[str, Any]],
) -> tuple[int, str, str, dict[str, str]]:
    if not current_user_can(current_user, "manage_options"):
        return _forbidden_response(current_user, "bkcode-theme", "BKCode Theme")

    fn_mod = _load_bkcode_functions()
    tab = query.get("tab", "overview")
    if tab not in ("overview", "options", "patterns"):
        tab = "overview"

    notice = ""
    error = ""

    if method == "POST":
        action = str(form.get("action", ""))
        if action == "toggle_root_mode":
            new_mode = "editorial" if form.get("root_mode") == "editorial" else "workspace"
            fn_mod.save_bkcode_theme_options({"root_mode": new_mode})
            notice = f"Switched Homepage Mode to '{new_mode}'."
        elif action == "save_theme_options":
            tab = "options"
            fn_mod.save_bkcode_theme_options(
                {
                    "root_mode": str(form.get("root_mode", "workspace")),
                    "hero_kicker": str(form.get("hero_kicker", "")).strip(),
                    "hero_title": str(form.get("hero_title", "")).strip(),
                    "hero_subtitle": str(form.get("hero_subtitle", "")).strip(),
                    "header_cta_label": str(form.get("header_cta_label", "Open BKCode IDE")).strip(),
                    "header_cta_url": str(form.get("header_cta_url", "/bkcode")).strip() or "/bkcode",
                    "footer_text": str(form.get("footer_text", "")).strip(),
                    "show_sidebar_projects": bool(form.get("show_sidebar_projects")),
                    "enable_codex_panel": bool(form.get("enable_codex_panel")),
                    "enable_workstation_panel": bool(form.get("enable_workstation_panel")),
                    "enable_terminal": bool(form.get("enable_terminal")),
                    "show_editorial_posts": bool(form.get("show_editorial_posts")),
                    "show_projects_showcase": bool(form.get("show_projects_showcase")),
                    "custom_css": str(form.get("custom_css", "")),
                }
            )
            accent = str(form.get("ws_custom_accent", "#3B82F6")).strip()
            if re.fullmatch(r"#[0-9a-fA-F]{3,8}", accent):
                update_option("ws_custom_accent", accent)
            variation = str(form.get("ws_theme_variation", "default")).strip() or "default"
            update_option("ws_theme_variation", variation)
            notice = "BKCode theme options & visual tokens saved."
        elif action == "insert_pattern_draft":
            tab = "patterns"
            slug = re.sub(r"[^a-zA-Z0-9_-]", "", str(form.get("pattern_slug", "")))
            pat_path = (BKCODE_THEME_DIR / "patterns" / f"{slug}.html").resolve()
            if str(pat_path).startswith(str((BKCODE_THEME_DIR / "patterns").resolve()) + os.sep) and pat_path.is_file():
                raw = pat_path.read_text(encoding="utf-8", errors="ignore")
                title = f"Pattern Showcase: {slug.replace('-', ' ').title()}"
                pid = _publish_workshop_post(title, raw, "Published from BKCode block pattern.", current_user["ID"])
                notice = f"Published pattern '{slug}' as Workshop Post #{pid}."
            else:
                error = "Selected pattern file not found."

    opts = fn_mod.get_bkcode_theme_options()
    accent = str(get_option("ws_custom_accent", "#3B82F6"))
    variation = str(get_option("ws_theme_variation", "default"))
    active_slug = str(get_option("stylesheet", ws_config.WS_DEFAULT_THEME))

    theme_files: list[tuple[str, int]] = []
    if BKCODE_THEME_DIR.is_dir():
        for ext in ("*.py", "*.css", "*.json", "*.html"):
            for pfile in sorted(BKCODE_THEME_DIR.rglob(ext)):
                if "__pycache__" in pfile.parts:
                    continue
                rel = str(pfile.relative_to(BKCODE_THEME_DIR))
                theme_files.append((rel, pfile.stat().st_size))
        theme_files.sort(key=lambda x: x[0])

    tabs_html = f"""
    <div class="ws-tabs">
      <a href="/ws-admin/bkcode-theme" class="ws-tab {'is-active' if tab == 'overview' else ''}">Theme Functions &amp; Files ({len(theme_files)})</a>
      <a href="/ws-admin/bkcode-theme?tab=options" class="ws-tab {'is-active' if tab == 'options' else ''}">Workspace &amp; Layout Options</a>
      <a href="/ws-admin/bkcode-theme?tab=patterns" class="ws-tab {'is-active' if tab == 'patterns' else ''}">Block Patterns</a>
    </div>
    """

    if tab == "options":
        styles_dir = BKCODE_THEME_DIR / "styles"
        variations = ["default"] + ([f.stem for f in sorted(styles_dir.glob("*.json"))] if styles_dir.is_dir() else [])
        var_opts = "".join(
            f'<option value="{esc_attr(v)}" {"selected" if v == variation else ""}>{esc_html(v.replace("-", " ").title())}</option>'
            for v in variations
        )

        def _chk(key: str, label: str) -> str:
            checked = "checked" if opts.get(key) else ""
            return f'<label style="display:flex;align-items:center;gap:8px;margin-bottom:8px;cursor:pointer;"><input type="checkbox" name="{esc_attr(key)}" value="1" {checked} /> <span>{esc_html(label)}</span></label>'

        content = f"""
        <div class="ws-page-header">
          <h1 class="ws-page-title">BKCode Workspace &amp; Layout Options</h1>
          <div style="display:flex;gap:8px;">
            <a href="/bkcode" target="_blank" class="ws-btn">Open IDE ↗</a>
            <a href="/?p=1" target="_blank" class="ws-btn">Preview Editorial ↗</a>
          </div>
        </div>
        {tabs_html}
        <form method="post" action="/ws-admin/bkcode-theme?tab=options" class="ws-grid-2">
          <input type="hidden" name="action" value="save_theme_options" />
          <div class="ws-card">
            <h3 class="ws-card-title">Display &amp; Routing Mode</h3>
            <div class="ws-field">
              <label class="ws-label">Homepage Mode (<code>/</code>)</label>
              <select name="root_mode" class="ws-select">
                <option value="workspace" {'selected' if opts['root_mode'] == 'workspace' else ''}>Workspace IDE SPA (BKCode Full IDE)</option>
                <option value="editorial" {'selected' if opts['root_mode'] == 'editorial' else ''}>Editorial CMS Home (home.html + Patterns)</option>
              </select>
              <div class="ws-muted" style="margin-top:4px;">Note: <code>/bkcode</code> always opens the BKCode IDE even in Editorial mode.</div>
            </div>
            <div class="ws-field">
              <label class="ws-label">Style Variation</label>
              <select name="ws_theme_variation" class="ws-select">{var_opts}</select>
            </div>
            <div class="ws-field">
              <label class="ws-label">Primary Accent Color</label>
              <input type="color" name="ws_custom_accent" value="{esc_attr(accent)}" class="ws-input" style="height:42px;padding:4px;" />
            </div>
            <div class="ws-field">
              <label class="ws-label">IDE &amp; Editorial Panel Controls</label>
              {_chk("show_sidebar_projects", "Show Disk Projects Section in BKCode IDE Sidebar")}
              {_chk("enable_codex_panel", "Enable Codex Autonomous Agent Mode Switcher")}
              {_chk("enable_workstation_panel", "Enable Local/WebGPU Workstation Panel")}
              {_chk("enable_terminal", "Enable Sandbox Project Terminal")}
              {_chk("show_projects_showcase", "Render [bkcode-projects] Showcase Block on Editorial Pages")}
              {_chk("show_editorial_posts", "Show Latest Publications Query Loop on Home")}
            </div>
          </div>
          <div class="ws-card">
            <h3 class="ws-card-title">Hero, Header CTA, Footer &amp; Custom CSS</h3>
            <div class="ws-field">
              <label class="ws-label">Hero Kicker</label>
              <input type="text" name="hero_kicker" value="{esc_attr(opts['hero_kicker'])}" class="ws-input" />
            </div>
            <div class="ws-field">
              <label class="ws-label">Hero Headline</label>
              <input type="text" name="hero_title" value="{esc_attr(opts['hero_title'])}" class="ws-input" />
            </div>
            <div class="ws-field">
              <label class="ws-label">Hero Subtitle</label>
              <textarea name="hero_subtitle" rows="2" class="ws-textarea">{esc_html(opts['hero_subtitle'])}</textarea>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div class="ws-field">
                <label class="ws-label">Header CTA Label</label>
                <input type="text" name="header_cta_label" value="{esc_attr(opts['header_cta_label'])}" class="ws-input" />
              </div>
              <div class="ws-field">
                <label class="ws-label">Header CTA URL</label>
                <input type="text" name="header_cta_url" value="{esc_attr(opts['header_cta_url'])}" class="ws-input mono" />
              </div>
            </div>
            <div class="ws-field">
              <label class="ws-label">Footer Attribution Text</label>
              <input type="text" name="footer_text" value="{esc_attr(opts['footer_text'])}" class="ws-input" />
            </div>
            <div class="ws-field">
              <label class="ws-label">Custom Theme CSS Override</label>
              <textarea name="custom_css" rows="4" class="ws-textarea mono" placeholder=".bk-hero {{ border-color: var(--bk-accent); }}">{esc_html(opts['custom_css'])}</textarea>
            </div>
            <button type="submit" class="ws-btn ws-btn-primary" style="width:100%;">Save BKCode Theme Options</button>
          </div>
        </form>
        """
    elif tab == "patterns":
        patterns_dir = BKCODE_THEME_DIR / "patterns"
        pat_cards = ""
        if patterns_dir.is_dir():
            for pfile in sorted(patterns_dir.glob("*.html")):
                slug = pfile.stem
                raw_html = pfile.read_text(encoding="utf-8", errors="ignore")
                pat_cards += f"""
                <div class="ws-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
                    <div>
                      <strong style="font-size:15px;">bkcode/{esc_html(slug)}</strong>
                      <div class="ws-muted mono">patterns/{esc_html(pfile.name)}</div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <a href="/ws-admin/theme-editor?theme=bkcode&file={esc_attr('patterns/' + pfile.name)}" class="ws-btn ws-btn-sm">Edit Markup</a>
                      <form method="post" action="/ws-admin/bkcode-theme?tab=patterns" style="margin:0;">
                        <input type="hidden" name="action" value="insert_pattern_draft" />
                        <input type="hidden" name="pattern_slug" value="{esc_attr(slug)}" />
                        <button type="submit" class="ws-btn ws-btn-sm ws-btn-primary">Publish as Post</button>
                      </form>
                    </div>
                  </div>
                  <pre class="mono" style="margin:0;background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;font-size:12px;overflow-x:auto;max-height:220px;">{esc_html(raw_html)}</pre>
                </div>
                """
        content = f"""
        <div class="ws-page-header">
          <h1 class="ws-page-title">BKCode Theme Block Patterns</h1>
          <a href="/ws-admin/site-editor" class="ws-btn">Open Site Editor</a>
        </div>
        {tabs_html}
        <div style="display:grid;gap:16px;">{pat_cards or '<div class="ws-card"><p class="ws-muted">No pattern files found.</p></div>'}</div>
        """
    else:
        rows = ""
        for rel, size_b in theme_files:
            purpose = _THEME_FILE_PURPOSES.get(rel, "BKCode theme asset / module")
            edit_fse = (
                f'<a href="/ws-admin/site-editor?file={esc_attr(rel)}" class="ws-btn ws-btn-sm">Site Editor</a>'
                if rel.endswith(".html") or rel.endswith(".json")
                else ""
            )
            rows += f"""
            <tr>
              <td class="mono"><strong>{esc_html(rel)}</strong></td>
              <td>{esc_html(purpose)}</td>
              <td class="tabular-nums">{size_b} B</td>
              <td style="white-space:nowrap;display:flex;gap:6px;">
                <a href="/ws-admin/theme-editor?theme=bkcode&file={esc_attr(rel)}" class="ws-btn ws-btn-sm ws-btn-primary">Edit File</a>
                {edit_fse}
              </td>
            </tr>
            """
        fn_cards = [
            ("Workspace & Layout Options", "Switch Workspace IDE vs Editorial home, toggles & hero CTA", "/ws-admin/bkcode-theme?tab=options"),
            ("Block Patterns Gallery", "Inspect & publish hero-workspace, project-showcase & developer-stack", "/ws-admin/bkcode-theme?tab=patterns"),
            ("Full Site Editor (FSE)", "Visual live preview & editor for templates, parts & patterns", "/ws-admin/site-editor"),
            ("Live Customizer & Variations", "Switch dark-terminal, midnight-amber & obsidian-amber presets", "/ws-admin/customize"),
            ("Header & Background", "Set custom banner & workspace background media", "/ws-admin/custom-header"),
            ("Navigation Menus", "Manage header links rendered in parts/header.html", "/ws-admin/nav-menus"),
            ("Theme Widgets (Sidebar)", "Control Search, Recent Posts, Categories & Custom HTML widget", "/ws-admin/widgets"),
            ("Font Library", "Plus Jakarta Sans, JetBrains Mono & custom .woff2 fonts", "/ws-admin/font-library"),
            ("Theme File Editor", "Edit functions.py, template.py, style.css, templates & parts", "/ws-admin/theme-editor?theme=bkcode"),
        ]
        cards_html = "".join(
            f'<div class="ws-card"><h3 class="ws-card-title" style="margin-bottom:8px;">{esc_html(t)}</h3>'
            f'<p class="ws-muted" style="margin:0 0 12px;min-height:36px;">{esc_html(d)}</p>'
            f'<a href="{esc_url(u)}" class="ws-btn ws-btn-sm ws-btn-primary">Open Function →</a></div>'
            for t, d, u in fn_cards
        )
        next_mode = "editorial" if opts["root_mode"] == "workspace" else "workspace"
        next_label = "Switch / to Editorial Home" if next_mode == "editorial" else "Switch / to BKCode IDE"
        content = f"""
        <div class="ws-page-header">
          <div>
            <h1 class="ws-page-title">BKCode Theme Control Center</h1>
            <div class="ws-muted">Active Theme: <strong class="mono">{esc_html(active_slug)}</strong> · Root Mode: <strong class="mono">{esc_html(opts['root_mode'])}</strong> · Variation: <strong class="mono">{esc_html(variation)}</strong></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <form method="post" action="/ws-admin/bkcode-theme" style="margin:0;">
              <input type="hidden" name="action" value="toggle_root_mode" />
              <input type="hidden" name="root_mode" value="{esc_attr(next_mode)}" />
              <button type="submit" class="ws-btn ws-btn-dark">{esc_html(next_label)}</button>
            </form>
            <a href="/bkcode" target="_blank" class="ws-btn ws-btn-primary">Launch BKCode IDE ↗</a>
          </div>
        </div>
        {tabs_html}
        <h2 style="font-size:16px;margin:0 0 12px;">All Theme Functions</h2>
        <div class="ws-grid-3" style="margin-bottom:24px;">{cards_html}</div>
        <div class="ws-table-wrap">
          <table class="ws-table">
            <thead><tr><th>Theme File</th><th>Function &amp; Role</th><th>Size</th><th>Actions</th></tr></thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
        """

    return (
        200,
        "text/html; charset=utf-8",
        render_admin_shell("BKCode Theme", "bkcode-theme", content, current_user, notice, error, active_submenu=tab),
        {},
    )


# ==============================================================================
# 2. BKCODE PROJECTS BACKEND MANAGER (`/ws-admin/bkcode-projects`)
# ==============================================================================

def handle_bkcode_projects_admin(
    method: str,
    current_user: dict[str, Any],
    query: dict[str, str],
    form: dict[str, Any],
    files: dict[str, dict[str, Any]],
) -> tuple[int, str, str, dict[str, str]]:
    if not current_user_can(current_user, "manage_options"):
        return _forbidden_response(current_user, "bkcode-projects", "BKCode Projects")

    fn_mod = _load_bkcode_functions()
    tab = query.get("tab", "all")
    selected_project_id = query.get("project", "").strip()
    selected_file_rel = query.get("file", "").strip()
    notice = ""
    error = ""
    cmd_output: dict[str, Any] | None = None

    # ZIP Archive Export
    export_id = query.get("export", "").strip()
    if export_id:
        try:
            safe_id = _sanitize_project_id(export_id)
            zip_bytes = _build_project_zip_bytes(safe_id)
            return (
                200,
                "application/zip",
                zip_bytes,
                {"Content-Disposition": f'attachment; filename="{safe_id}.zip"'},
            )
        except Exception as exc:
            error = str(exc)

    if method == "POST":
        act = str(form.get("action", ""))
        try:
            if act == "create_project":
                pname = str(form.get("name", "")).strip()
                if not pname:
                    raise ValueError("Project name is required.")
                meta = _create_project_on_disk(
                    pname,
                    str(form.get("repository", "monorepo")).strip(),
                    str(form.get("template", "fullstack-ts")).strip(),
                    str(form.get("description", "")).strip(),
                )
                selected_project_id = meta["id"]
                notice = f"Created project '{meta['name']}' ({meta['id']}) on disk."
            elif act == "delete_project":
                pid = _sanitize_project_id(str(form.get("project_id", "")))
                pdir = _get_safe_project_dir(pid)
                if pdir.is_dir():
                    shutil.rmtree(pdir)
                    notice = f"Deleted project '{pid}'."
                if selected_project_id == pid:
                    selected_project_id = ""
            elif act == "save_file":
                pid = _sanitize_project_id(str(form.get("project_id", selected_project_id)))
                rel = str(form.get("file_path", "")).strip()
                target = _resolve_safe_project_path(pid, rel)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(str(form.get("file_content", "")), encoding="utf-8")
                _touch_project_meta(pid)
                selected_project_id = pid
                selected_file_rel = rel
                notice = f"Saved '{rel}' inside project '{pid}'."
            elif act == "create_file":
                pid = _sanitize_project_id(str(form.get("project_id", selected_project_id)))
                rel = str(form.get("new_file_path", "")).strip()
                target = _resolve_safe_project_path(pid, rel)
                target.parent.mkdir(parents=True, exist_ok=True)
                if not target.exists():
                    target.write_text("", encoding="utf-8")
                _touch_project_meta(pid)
                selected_project_id = pid
                selected_file_rel = rel
                notice = f"Created file '{rel}'."
            elif act == "delete_file":
                pid = _sanitize_project_id(str(form.get("project_id", selected_project_id)))
                rel = str(form.get("del_file_path", "")).strip()
                target = _resolve_safe_project_path(pid, rel)
                if target.is_file():
                    target.unlink()
                elif target.is_dir():
                    shutil.rmtree(target)
                _touch_project_meta(pid)
                selected_project_id = pid
                if selected_file_rel == rel:
                    selected_file_rel = ""
                notice = f"Deleted '{rel}'."
            elif act == "run_command":
                pid = _sanitize_project_id(str(form.get("project_id", selected_project_id)))
                selected_project_id = pid
                cmd_output = _run_safe_project_command(pid, str(form.get("command", "")))
                notice = f"Executed '{cmd_output['command']}' (exit {cmd_output['exitCode']})."
            elif act == "publish_post":
                pid = _sanitize_project_id(str(form.get("project_id", "")))
                pdir = _get_safe_project_dir(pid)
                files_list = _list_project_rel_files(pdir)
                projects = fn_mod.list_bkcode_disk_projects()
                proj = next((x for x in projects if x["id"] == pid), None)
                if not proj:
                    raise ValueError("Project not found.")
                files_li = "".join(f"<li><code>{esc_html(fl)}</code></li>" for fl in files_list[:20])
                blocks_html = (
                    f"<!-- wp:paragraph --><p>{esc_html(proj['description'] or 'Real software project managed in BKCode.')}</p><!-- /wp:paragraph -->"
                    f"<!-- wp:paragraph --><p><strong>Template:</strong> {esc_html(proj['template'])} · <strong>Repository:</strong> {esc_html(proj['repository'])} · <strong>Files:</strong> {int(proj['fileCount'])}</p><!-- /wp:paragraph -->"
                    f"<!-- wp:html --><ul>{files_li}</ul><!-- /wp:html -->"
                )
                post_id = _publish_workshop_post(
                    f"Project Showcase: {proj['name']}",
                    blocks_html,
                    proj["description"] or f"{proj['template']} project in {proj['repository']}",
                    current_user["ID"],
                )
                notice = f"Published '{proj['name']}' as Workshop Post #{post_id}."
        except Exception as exc:
            error = str(exc)

    projects = fn_mod.list_bkcode_disk_projects()

    if selected_project_id:
        try:
            safe_id = _sanitize_project_id(selected_project_id)
            pdir = _get_safe_project_dir(safe_id)
            if pdir.is_dir():
                rel_files = _list_project_rel_files(pdir)
                if not selected_file_rel or selected_file_rel not in rel_files:
                    selected_file_rel = rel_files[0] if rel_files else ""
                file_content = ""
                if selected_file_rel:
                    fpath = _resolve_safe_project_path(safe_id, selected_file_rel)
                    if fpath.is_file():
                        file_content = fpath.read_text(encoding="utf-8", errors="ignore")

                file_links = ""
                for rf in rel_files:
                    is_curr = rf == selected_file_rel
                    file_links += f"""
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
                      <a href="/ws-admin/bkcode-projects?project={esc_attr(safe_id)}&file={esc_attr(rf)}" class="mono" style="flex:1;padding:5px 8px;border-radius:5px;text-decoration:none;font-size:12px;overflow:hidden;text-overflow:ellipsis;{'background:#fffbeb;color:#b45309;font-weight:600;' if is_curr else 'color:#334155;'}">{esc_html(rf)}</a>
                      <form method="post" action="/ws-admin/bkcode-projects?project={esc_attr(safe_id)}" style="margin:0;" onsubmit="return confirm('Delete file {esc_attr(rf)}?');">
                        <input type="hidden" name="action" value="delete_file" />
                        <input type="hidden" name="project_id" value="{esc_attr(safe_id)}" />
                        <input type="hidden" name="del_file_path" value="{esc_attr(rf)}" />
                        <button type="submit" class="ws-btn ws-btn-sm ws-btn-danger" style="padding:2px 6px;">×</button>
                      </form>
                    </div>
                    """

                cmd_block = ""
                if cmd_output is not None:
                    cmd_block = f"""
                    <div style="margin-top:12px;background:#0f172a;color:#e2e8f0;padding:12px;border-radius:8px;font-size:12px;" class="mono">
                      <div style="color:#94a3b8;margin-bottom:6px;">$ {esc_html(cmd_output['command'])} · exit {cmd_output['exitCode']} ({cmd_output['durationMs']}ms)</div>
                      {f'<pre style="margin:0;white-space:pre-wrap;color:#86efac;">{esc_html(cmd_output["stdout"])}</pre>' if cmd_output['stdout'] else ''}
                      {f'<pre style="margin:6px 0 0;white-space:pre-wrap;color:#fca5a5;">{esc_html(cmd_output["stderr"])}</pre>' if cmd_output['stderr'] else ''}
                    </div>
                    """

                content = f"""
                <div class="ws-page-header">
                  <div>
                    <h1 class="ws-page-title">Project Workbench: {esc_html(safe_id)}</h1>
                    <div class="ws-muted mono">.bkcode-projects/{esc_html(safe_id)}/ ({len(rel_files)} files)</div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <a href="/ws-admin/bkcode-projects" class="ws-btn">← All Projects</a>
                    <a href="/ws-admin/bkcode-projects?export={esc_attr(safe_id)}" class="ws-btn">Download ZIP</a>
                    <a href="/bkcode" target="_blank" class="ws-btn ws-btn-primary">Open in BKCode IDE ↗</a>
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:280px minmax(0,1fr);gap:20px;align-items:start;">
                  <div class="ws-card">
                    <h3 class="ws-card-title">Project Files</h3>
                    <form method="post" action="/ws-admin/bkcode-projects?project={esc_attr(safe_id)}" style="display:flex;gap:6px;margin-bottom:12px;">
                      <input type="hidden" name="action" value="create_file" />
                      <input type="hidden" name="project_id" value="{esc_attr(safe_id)}" />
                      <input type="text" name="new_file_path" class="ws-input mono" placeholder="src/new-file.ts" required style="font-size:12px;" />
                      <button type="submit" class="ws-btn ws-btn-sm ws-btn-primary">+</button>
                    </form>
                    <div style="max-height:420px;overflow-y:auto;">{file_links or '<p class="ws-muted">No files yet.</p>'}</div>
                  </div>
                  <div style="display:grid;gap:20px;">
                    <form method="post" action="/ws-admin/bkcode-projects?project={esc_attr(safe_id)}&file={esc_attr(selected_file_rel)}" class="ws-card">
                      <input type="hidden" name="action" value="save_file" />
                      <input type="hidden" name="project_id" value="{esc_attr(safe_id)}" />
                      <input type="hidden" name="file_path" value="{esc_attr(selected_file_rel)}" />
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                        <span class="mono" style="font-weight:600;">{esc_html(selected_file_rel or 'No file selected')}</span>
                        <button type="submit" class="ws-btn ws-btn-primary ws-btn-sm" {'disabled' if not selected_file_rel else ''}>Save File to Disk</button>
                      </div>
                      <textarea name="file_content" rows="16" class="ws-textarea mono" style="font-size:12.5px;">{esc_html(file_content)}</textarea>
                    </form>
                    <div class="ws-card">
                      <h3 class="ws-card-title">Safe Sandbox Command Runner</h3>
                      <form method="post" action="/ws-admin/bkcode-projects?project={esc_attr(safe_id)}&file={esc_attr(selected_file_rel)}" style="display:flex;gap:8px;flex-wrap:wrap;">
                        <input type="hidden" name="action" value="run_command" />
                        <input type="hidden" name="project_id" value="{esc_attr(safe_id)}" />
                        <input type="text" name="command" class="ws-input mono" style="flex:1;min-width:220px;" placeholder="e.g. node src/index.mjs, python3 main.py, ls -la" required />
                        <button type="submit" class="ws-btn ws-btn-dark">Run Command</button>
                      </form>
                      <div class="ws-muted" style="margin-top:6px;">Allowlisted binaries: node, python3, npm, npx, tsc, ls, find, grep, cat, head, tail, wc</div>
                      {cmd_block}
                    </div>
                  </div>
                </div>
                """
                return (
                    200,
                    "text/html; charset=utf-8",
                    render_admin_shell("BKCode Project Workbench", "bkcode-projects", content, current_user, notice, error, active_submenu="all-projects"),
                    {},
                )
        except Exception as exc:
            error = str(exc)

    tpl_opts = "".join(
        f'<option value="{esc_attr(k)}">{esc_html(lbl)}</option>' for k, lbl in VALID_TEMPLATES
    )
    proj_rows = ""
    for proj in projects:
        proj_rows += f"""
        <tr>
          <td>
            <a href="/ws-admin/bkcode-projects?project={esc_attr(proj['id'])}" style="font-weight:700;color:#0f172a;text-decoration:none;">{esc_html(proj['name'])}</a>
            <div class="ws-muted mono">{esc_html(proj['id'])}</div>
          </td>
          <td><span class="mono">{esc_html(proj['template'])}</span></td>
          <td class="mono">{esc_html(proj['repository'])}</td>
          <td class="tabular-nums">{int(proj['fileCount'])}</td>
          <td class="mono" style="font-size:12px;">{esc_html((proj.get('updatedAt') or '')[:19].replace('T', ' '))}</td>
          <td style="white-space:nowrap;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <a href="/ws-admin/bkcode-projects?project={esc_attr(proj['id'])}" class="ws-btn ws-btn-sm ws-btn-primary">Files &amp; Run</a>
              <a href="/ws-admin/bkcode-projects?export={esc_attr(proj['id'])}" class="ws-btn ws-btn-sm">ZIP</a>
              <form method="post" action="/ws-admin/bkcode-projects" style="margin:0;">
                <input type="hidden" name="action" value="publish_post" />
                <input type="hidden" name="project_id" value="{esc_attr(proj['id'])}" />
                <button type="submit" class="ws-btn ws-btn-sm">Publish Post</button>
              </form>
              <form method="post" action="/ws-admin/bkcode-projects" style="margin:0;" onsubmit="return confirm('Permanently delete project {esc_attr(proj['name'])} from disk?');">
                <input type="hidden" name="action" value="delete_project" />
                <input type="hidden" name="project_id" value="{esc_attr(proj['id'])}" />
                <button type="submit" class="ws-btn ws-btn-sm ws-btn-danger">Delete</button>
              </form>
            </div>
          </td>
        </tr>
        """
    if not proj_rows:
        proj_rows = '<tr><td colspan="6" class="ws-muted" style="text-align:center;padding:24px;">No disk projects inside <code>.bkcode-projects/</code> yet. Create one using the form.</td></tr>'

    content = f"""
    <div class="ws-page-header">
      <div>
        <h1 class="ws-page-title">BKCode Disk Projects Manager</h1>
        <div class="ws-muted">Directory: <code class="mono">.bkcode-projects/</code> · {len(projects)} active project(s)</div>
      </div>
      <a href="/bkcode" target="_blank" class="ws-btn ws-btn-primary">Launch BKCode IDE ↗</a>
    </div>
    <div style="display:grid;grid-template-columns:340px minmax(0,1fr);gap:20px;align-items:start;">
      <div class="ws-card">
        <h3 class="ws-card-title">Create New BKCode Project</h3>
        <form method="post" action="/ws-admin/bkcode-projects">
          <input type="hidden" name="action" value="create_project" />
          <div class="ws-field">
            <label class="ws-label">Project Name</label>
            <input type="text" name="name" class="ws-input" placeholder="e.g. Security Scanner API" required />
          </div>
          <div class="ws-field">
            <label class="ws-label">Stack Template</label>
            <select name="template" class="ws-select">{tpl_opts}</select>
          </div>
          <div class="ws-field">
            <label class="ws-label">Repository</label>
            <input type="text" name="repository" class="ws-input mono" value="monorepo" />
          </div>
          <div class="ws-field">
            <label class="ws-label">Description</label>
            <textarea name="description" rows="2" class="ws-textarea" placeholder="Brief software architecture summary..."></textarea>
          </div>
          <button type="submit" class="ws-btn ws-btn-primary" style="width:100%;">Create Project on Disk</button>
        </form>
      </div>
      <div class="ws-table-wrap">
        <table class="ws-table">
          <thead><tr><th>Project</th><th>Template</th><th>Repository</th><th>Files</th><th>Updated</th><th>Actions</th></tr></thead>
          <tbody>{proj_rows}</tbody>
        </table>
      </div>
    </div>
    """

    sub_key = "new-project" if tab == "new" else "all-projects"
    return (
        200,
        "text/html; charset=utf-8",
        render_admin_shell("BKCode Projects", "bkcode-projects", content, current_user, notice, error, active_submenu=sub_key),
        {},
    )


# ==============================================================================
# 3. AI & CODEX ENGINE, WORKSPACES & SESSIONS MANAGER (`/ws-admin/bkcode-ai`)
# ==============================================================================

def handle_bkcode_ai_admin(
    method: str,
    current_user: dict[str, Any],
    query: dict[str, str],
    form: dict[str, Any],
) -> tuple[int, str, str, dict[str, str]]:
    if not current_user_can(current_user, "manage_options"):
        return _forbidden_response(current_user, "bkcode-ai", "AI & Codex Engine")

    fn_mod = _load_bkcode_functions()
    tab = query.get("tab", "engine")
    if tab not in ("engine", "workspaces", "conversations"):
        tab = "engine"

    notice = ""
    error = ""

    if method == "POST":
        act = str(form.get("action", ""))
        if act == "save_ai_config":
            tab = "engine"
            titles = form.get("prompt_title", [])
            prompts = form.get("prompt_text", [])
            icons = form.get("prompt_icon", [])
            if isinstance(titles, str):
                titles = [titles]
            if isinstance(prompts, str):
                prompts = [prompts]
            if isinstance(icons, str):
                icons = [icons]
            suggested = []
            for idx, (pt, px, pi) in enumerate(zip(titles, prompts, icons), start=1):
                if str(pt).strip() and str(px).strip():
                    suggested.append(
                        {
                            "id": f"prompt-{idx}",
                            "title": str(pt).strip(),
                            "prompt": str(px).strip(),
                            "icon": str(pi) if pi in ("globe", "terminal", "layers") else "layers",
                        }
                    )
            mode = str(form.get("defaultCodexMode", "full-auto"))
            if mode not in ("suggest", "auto-edit", "full-auto"):
                mode = "full-auto"
            fn_mod.save_bkcode_backend_config(
                {
                    "defaultCodexMode": mode,
                    "defaultModelId": str(form.get("defaultModelId", "gpt-6")).strip() or "gpt-6",
                    "defaultProvider": str(form.get("defaultProvider", "auto")).strip() or "auto",
                    "systemPromptAddon": str(form.get("systemPromptAddon", "")).strip(),
                    "suggestedPrompts": suggested,
                }
            )
            notice = "AI & Codex Engine backend defaults saved."
        elif act == "add_workspace":
            tab = "workspaces"
            ws_name = str(form.get("workspace_name", "")).strip()
            if ws_name:
                meta = _load_workspace_meta()
                if not any(w.get("name") == ws_name for w in meta["workspaces"]):
                    meta["workspaces"].append({"id": f"ws-{slugify(ws_name) or int(time.time())}", "name": ws_name})
                    _save_workspace_meta(meta)
                    notice = f"Added workspace '{ws_name}'."
        elif act == "delete_workspace":
            tab = "workspaces"
            wid = str(form.get("workspace_id", "")).strip()
            meta = _load_workspace_meta()
            meta["workspaces"] = [w for w in meta["workspaces"] if w.get("id") != wid]
            _save_workspace_meta(meta)
            notice = "Removed workspace."
        elif act == "add_repo":
            tab = "workspaces"
            rname = str(form.get("repo_name", "")).strip()
            rbranch = str(form.get("repo_branch", "main")).strip() or "main"
            if rname:
                meta = _load_workspace_meta()
                if not any(r.get("name") == rname for r in meta["repositories"]):
                    meta["repositories"].append({"id": f"repo-{slugify(rname) or int(time.time())}", "name": rname, "branch": rbranch})
                    _save_workspace_meta(meta)
                    notice = f"Added repository '{rname}'."
        elif act == "delete_repo":
            tab = "workspaces"
            rid = str(form.get("repo_id", "")).strip()
            meta = _load_workspace_meta()
            meta["repositories"] = [r for r in meta["repositories"] if r.get("id") != rid]
            _save_workspace_meta(meta)
            notice = "Removed repository."
        elif act == "mark_all_read":
            tab = "conversations"
            convs = _load_conversations()
            for c in convs:
                c["unread"] = False
            _save_conversations(convs)
            notice = "Marked all coding sessions as read."
        elif act == "delete_conversation":
            tab = "conversations"
            cid = str(form.get("conv_id", "")).strip()
            convs = [c for c in _load_conversations() if c.get("id") != cid]
            _save_conversations(convs)
            notice = "Deleted coding session."
        elif act == "publish_conversation":
            tab = "conversations"
            cid = str(form.get("conv_id", "")).strip()
            convs = _load_conversations()
            conv = next((c for c in convs if c.get("id") == cid), None)
            if conv:
                msgs_html = ""
                for m in conv.get("messages", []):
                    role = "User" if m.get("role") == "user" else "BKCode Assistant"
                    msgs_html += (
                        f"<!-- wp:heading {{\"level\":4}} --><h4>{esc_html(role)}</h4><!-- /wp:heading -->"
                        f"<!-- wp:paragraph --><p>{esc_html(str(m.get('content', '')))}</p><!-- /wp:paragraph -->"
                    )
                post_id = _publish_workshop_post(
                    str(conv.get("title") or "BKCode Session"),
                    msgs_html or "<!-- wp:paragraph --><p>Empty session.</p><!-- /wp:paragraph -->",
                    f"Session inside {conv.get('workspace', 'BKCode')} / {conv.get('repository', 'monorepo')}",
                    current_user["ID"],
                )
                notice = f"Published coding session as Workshop Post #{post_id}."

    cfg = fn_mod.get_bkcode_backend_config()
    meta = _load_workspace_meta()
    convs = _load_conversations()

    tabs_html = f"""
    <div class="ws-tabs">
      <a href="/ws-admin/bkcode-ai" class="ws-tab {'is-active' if tab == 'engine' else ''}">Codex &amp; Model Defaults</a>
      <a href="/ws-admin/bkcode-ai?tab=workspaces" class="ws-tab {'is-active' if tab == 'workspaces' else ''}">Workspaces &amp; Repositories</a>
      <a href="/ws-admin/bkcode-ai?tab=conversations" class="ws-tab {'is-active' if tab == 'conversations' else ''}">Saved Sessions ({len(convs)})</a>
    </div>
    """

    if tab == "workspaces":
        ws_rows = "".join(
            f'<tr><td><strong>{esc_html(w.get("name", ""))}</strong></td><td class="mono">{esc_html(w.get("id", ""))}</td>'
            f'<td><form method="post" action="/ws-admin/bkcode-ai?tab=workspaces" style="margin:0;">'
            f'<input type="hidden" name="action" value="delete_workspace" /><input type="hidden" name="workspace_id" value="{esc_attr(w.get("id", ""))}" />'
            f'<button type="submit" class="ws-btn ws-btn-sm ws-btn-danger">Remove</button></form></td></tr>'
            for w in meta["workspaces"]
        )
        repo_rows = "".join(
            f'<tr><td><strong>{esc_html(r.get("name", ""))}</strong></td><td class="mono">{esc_html(r.get("branch", "main"))}</td>'
            f'<td><form method="post" action="/ws-admin/bkcode-ai?tab=workspaces" style="margin:0;">'
            f'<input type="hidden" name="action" value="delete_repo" /><input type="hidden" name="repo_id" value="{esc_attr(r.get("id", ""))}" />'
            f'<button type="submit" class="ws-btn ws-btn-sm ws-btn-danger">Remove</button></form></td></tr>'
            for r in meta["repositories"]
        )
        content = f"""
        <div class="ws-page-header"><h1 class="ws-page-title">Workspaces &amp; Repositories</h1></div>
        {tabs_html}
        <div class="ws-grid-2">
          <div class="ws-card">
            <h3 class="ws-card-title">Workspaces</h3>
            <form method="post" action="/ws-admin/bkcode-ai?tab=workspaces" style="display:flex;gap:8px;margin-bottom:14px;">
              <input type="hidden" name="action" value="add_workspace" />
              <input type="text" name="workspace_name" class="ws-input" placeholder="Workspace name" required />
              <button type="submit" class="ws-btn ws-btn-primary">Add</button>
            </form>
            <table class="ws-table"><thead><tr><th>Name</th><th>ID</th><th>Action</th></tr></thead><tbody>{ws_rows}</tbody></table>
          </div>
          <div class="ws-card">
            <h3 class="ws-card-title">Repositories</h3>
            <form method="post" action="/ws-admin/bkcode-ai?tab=workspaces" style="display:flex;gap:8px;margin-bottom:14px;">
              <input type="hidden" name="action" value="add_repo" />
              <input type="text" name="repo_name" class="ws-input mono" placeholder="repo-name" required />
              <input type="text" name="repo_branch" class="ws-input mono" value="main" style="max-width:100px;" />
              <button type="submit" class="ws-btn ws-btn-primary">Add</button>
            </form>
            <table class="ws-table"><thead><tr><th>Repository</th><th>Branch</th><th>Action</th></tr></thead><tbody>{repo_rows}</tbody></table>
          </div>
        </div>
        """
    elif tab == "conversations":
        conv_rows = "".join(
            f"""
            <tr>
              <td><strong>{esc_html(c.get('title', 'Untitled'))}</strong>{' <span style="color:#3b82f6;font-size:11px;">● Unread</span>' if c.get('unread') else ''}</td>
              <td class="mono">{esc_html(c.get('workspace', 'BKCode'))} / {esc_html(c.get('repository', 'monorepo'))}</td>
              <td>{esc_html(c.get('projectLabel', '—'))}</td>
              <td class="tabular-nums">{len(c.get('messages', []))}</td>
              <td style="white-space:nowrap;display:flex;gap:6px;">
                <form method="post" action="/ws-admin/bkcode-ai?tab=conversations" style="margin:0;">
                  <input type="hidden" name="action" value="publish_conversation" />
                  <input type="hidden" name="conv_id" value="{esc_attr(c.get('id', ''))}" />
                  <button type="submit" class="ws-btn ws-btn-sm">Publish Post</button>
                </form>
                <form method="post" action="/ws-admin/bkcode-ai?tab=conversations" style="margin:0;" onsubmit="return confirm('Delete this session?');">
                  <input type="hidden" name="action" value="delete_conversation" />
                  <input type="hidden" name="conv_id" value="{esc_attr(c.get('id', ''))}" />
                  <button type="submit" class="ws-btn ws-btn-sm ws-btn-danger">Delete</button>
                </form>
              </td>
            </tr>
            """
            for c in convs
        )
        if not conv_rows:
            conv_rows = '<tr><td colspan="5" class="ws-muted" style="text-align:center;padding:24px;">No conversations recorded in <code>.bkcode-data/conversations.json</code> yet.</td></tr>'
        content = f"""
        <div class="ws-page-header">
          <h1 class="ws-page-title">Saved BKCode Coding Sessions</h1>
          <form method="post" action="/ws-admin/bkcode-ai?tab=conversations" style="margin:0;">
            <input type="hidden" name="action" value="mark_all_read" />
            <button type="submit" class="ws-btn">Mark All Read</button>
          </form>
        </div>
        {tabs_html}
        <div class="ws-table-wrap">
          <table class="ws-table">
            <thead><tr><th>Session Title</th><th>Workspace / Repo</th><th>Project</th><th>Messages</th><th>Actions</th></tr></thead>
            <tbody>{conv_rows}</tbody>
          </table>
        </div>
        """
    else:
        models_choices = [
            ("gpt-6", "GPT-6 (Standard)"),
            ("gpt-6-medium", "GPT-6 Medium"),
            ("gpt-5-mini", "GPT-5 Mini"),
            ("qwen-2.5-coder-32b", "Qwen 2.5 Coder 32B (Open-Source)"),
            ("deepseek-r1-70b", "DeepSeek R1 70B (Open-Source)"),
            ("codellama-34b", "CodeLlama 34B (Open-Source)"),
        ]
        model_opts = "".join(
            f'<option value="{esc_attr(k)}" {"selected" if cfg.get("defaultModelId") == k else ""}>{esc_html(lbl)}</option>'
            for k, lbl in models_choices
        )
        providers_choices = ["auto", "ollama", "openrouter", "groq", "huggingface", "custom"]
        prov_opts = "".join(
            f'<option value="{esc_attr(p)}" {"selected" if cfg.get("defaultProvider") == p else ""}>{esc_html(p)}</option>'
            for p in providers_choices
        )
        prompts_list = cfg.get("suggestedPrompts") or []
        prompt_rows = ""
        for p_item in list(prompts_list) + [{"title": "", "prompt": "", "icon": "layers"}]:
            icon_val = p_item.get("icon", "layers")
            prompt_rows += f"""
            <div style="display:grid;grid-template-columns:180px minmax(0,1fr) 110px;gap:8px;margin-bottom:8px;">
              <input type="text" name="prompt_title" value="{esc_attr(p_item.get('title', ''))}" class="ws-input" placeholder="Card Title" />
              <input type="text" name="prompt_text" value="{esc_attr(p_item.get('prompt', ''))}" class="ws-input" placeholder="Prompt sent when card is clicked" />
              <select name="prompt_icon" class="ws-select">
                <option value="layers" {'selected' if icon_val == 'layers' else ''}>layers</option>
                <option value="terminal" {'selected' if icon_val == 'terminal' else ''}>terminal</option>
                <option value="globe" {'selected' if icon_val == 'globe' else ''}>globe</option>
              </select>
            </div>
            """
        content = f"""
        <div class="ws-page-header">
          <h1 class="ws-page-title">AI &amp; Codex Engine Configuration</h1>
          <a href="/bkcode" target="_blank" class="ws-btn ws-btn-primary">Test in BKCode IDE ↗</a>
        </div>
        {tabs_html}
        <form method="post" action="/ws-admin/bkcode-ai" class="ws-card">
          <input type="hidden" name="action" value="save_ai_config" />
          <div class="ws-grid-3" style="margin-bottom:16px;">
            <div class="ws-field">
              <label class="ws-label">Default Codex Autonomy Mode</label>
              <select name="defaultCodexMode" class="ws-select">
                <option value="suggest" {'selected' if cfg.get('defaultCodexMode') == 'suggest' else ''}>Suggest (Read-Only Diffs)</option>
                <option value="auto-edit" {'selected' if cfg.get('defaultCodexMode') == 'auto-edit' else ''}>Auto-Edit (Write Files to Disk)</option>
                <option value="full-auto" {'selected' if cfg.get('defaultCodexMode') == 'full-auto' else ''}>Full-Auto (Edit + Verify + Auto-Repair)</option>
              </select>
            </div>
            <div class="ws-field">
              <label class="ws-label">Default Model Preset</label>
              <select name="defaultModelId" class="ws-select">{model_opts}</select>
            </div>
            <div class="ws-field">
              <label class="ws-label">Default Open-Source Provider</label>
              <select name="defaultProvider" class="ws-select">{prov_opts}</select>
            </div>
          </div>
          <div class="ws-field">
            <label class="ws-label">Global Codex System Prompt Addon</label>
            <textarea name="systemPromptAddon" rows="4" class="ws-textarea mono" placeholder="Optional engineering standards or security instructions injected into every Codex agent run...">{esc_html(str(cfg.get('systemPromptAddon', '')))}</textarea>
          </div>
          <div class="ws-field">
            <label class="ws-label">Welcome Screen Quick Prompt Cards</label>
            {prompt_rows}
          </div>
          <button type="submit" class="ws-btn ws-btn-primary">Save AI &amp; Codex Configuration</button>
        </form>
        """

    return (
        200,
        "text/html; charset=utf-8",
        render_admin_shell("AI & Codex Engine", "bkcode-ai", content, current_user, notice, error, active_submenu=tab),
        {},
    )
