"""
BKCode Theme Functions & Hook Registry (`ws-content/themes/bkcode/functions.py`).
WordPress `functions.php` equivalent for the BKCode Workshop Native theme:
- Theme Options & Customizer integration (`bkcode_theme_options`)
- Dynamic BKCode Projects Showcase block (`<!-- wp:bkcode-projects /-->`)
- Dynamic Sidebar Widgets block (`<!-- wp:bkcode-widgets /-->`)
- Shared Backend Config reader/writer (`.bkcode-data/bkcode-backend-config.json`)
- Dark search bar, style variation CSS variables, and Workshop hook callbacks
"""

import json
import re
from pathlib import Path
from typing import Any

import ws_config
from ws_includes.db import get_option, update_option
from ws_includes.formatting import esc_attr, esc_html, esc_url
from ws_includes.hooks import add_action
from ws_includes.query import WS_Query, get_terms

PROJECTS_DIR = ws_config.BASE_DIR / ".bkcode-projects"
DATA_DIR = ws_config.BASE_DIR / ".bkcode-data"
BACKEND_CFG_FILE = DATA_DIR / "bkcode-backend-config.json"

DEFAULT_THEME_OPTIONS: dict[str, Any] = {
    "root_mode": "workspace",  # "workspace" (BKCode IDE SPA) | "editorial" (CMS Blog/Docs Home)
    "hero_kicker": "BKCode Theme · Workshop CMS",
    "hero_title": "AI Coding Assistant & Full-Stack Workspace",
    "hero_subtitle": "Build real software projects with autonomous Codex agent tools, open-weight models, and Workshop CMS publishing.",
    "header_cta_label": "Open BKCode IDE",
    "header_cta_url": "/bkcode",
    "footer_text": "Theme: BKCode · Powered by Workshop CMS",
    "show_sidebar_projects": True,
    "enable_codex_panel": True,
    "enable_workstation_panel": True,
    "enable_terminal": True,
    "show_editorial_posts": True,
    "show_projects_showcase": True,
    "custom_css": "",
}

DEFAULT_BACKEND_CONFIG: dict[str, Any] = {
    "defaultCodexMode": "full-auto",
    "defaultModelId": "gpt-6",
    "defaultProvider": "auto",
    "systemPromptAddon": "",
    "suggestedPrompts": [
        {
            "id": "prompt-1",
            "title": "Build a full-stack TypeScript app",
            "prompt": "Scaffold a production-ready Express + React TypeScript module with validation and tests.",
            "icon": "layers",
        },
        {
            "id": "prompt-2",
            "title": "Audit security & API routes",
            "prompt": "Review server routes for input validation, path confinement, and authentication safeguards.",
            "icon": "terminal",
        },
        {
            "id": "prompt-3",
            "title": "Connect Workshop CMS REST API",
            "prompt": "Create a client service consuming /ws-json/ws/v2/posts and /ws-json/ws/v2/themes with TypeScript types.",
            "icon": "globe",
        },
    ],
}

_HOOKS_REGISTERED = False


def get_bkcode_theme_options() -> dict[str, Any]:
    stored = get_option("bkcode_theme_options", {})
    merged = dict(DEFAULT_THEME_OPTIONS)
    if isinstance(stored, dict):
        for k, v in stored.items():
            if k in merged:
                merged[k] = v
    if merged["root_mode"] not in ("workspace", "editorial"):
        merged["root_mode"] = "workspace"
    return merged


def save_bkcode_theme_options(updates: dict[str, Any]) -> dict[str, Any]:
    current = get_bkcode_theme_options()
    for k in DEFAULT_THEME_OPTIONS:
        if k in updates:
            val = updates[k]
            if isinstance(DEFAULT_THEME_OPTIONS[k], bool):
                current[k] = bool(val)
            else:
                current[k] = str(val)
    if current["root_mode"] not in ("workspace", "editorial"):
        current["root_mode"] = "workspace"
    # Prevent style-tag breakout inside custom CSS
    current["custom_css"] = re.sub(r"</\s*style", "", str(current.get("custom_css", "")), flags=re.IGNORECASE)
    update_option("bkcode_theme_options", current)
    return current


def get_bkcode_backend_config() -> dict[str, Any]:
    cfg = dict(DEFAULT_BACKEND_CONFIG)
    if BACKEND_CFG_FILE.is_file():
        try:
            raw = json.loads(BACKEND_CFG_FILE.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                for k, v in raw.items():
                    cfg[k] = v
        except Exception:
            pass
    return cfg


def save_bkcode_backend_config(updates: dict[str, Any]) -> dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    cfg = get_bkcode_backend_config()
    for k, v in updates.items():
        cfg[k] = v
    BACKEND_CFG_FILE.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    return cfg


def list_bkcode_disk_projects() -> list[dict[str, Any]]:
    projects: list[dict[str, Any]] = []
    if not PROJECTS_DIR.is_dir():
        return projects
    for entry in sorted(PROJECTS_DIR.iterdir()):
        if not entry.is_dir():
            continue
        meta_path = entry / ".bkcode-meta.json"
        meta: dict[str, Any] = {}
        if meta_path.is_file():
            try:
                parsed = json.loads(meta_path.read_text(encoding="utf-8"))
                if isinstance(parsed, dict):
                    meta = parsed
            except Exception:
                meta = {}
        file_count = meta.get("fileCount")
        if not isinstance(file_count, int):
            file_count = sum(
                1
                for f in entry.rglob("*")
                if f.is_file()
                and ".bkcode-meta.json" not in f.name
                and "node_modules" not in f.parts
                and ".git" not in f.parts
            )
        projects.append(
            {
                "id": str(meta.get("id") or entry.name),
                "name": str(meta.get("name") or entry.name),
                "repository": str(meta.get("repository") or "monorepo"),
                "template": str(meta.get("template") or "blank"),
                "description": str(meta.get("description") or ""),
                "fileCount": file_count,
                "updatedAt": str(meta.get("updatedAt") or ""),
                "createdAt": str(meta.get("createdAt") or ""),
            }
        )
    projects.sort(key=lambda item: item.get("updatedAt") or "", reverse=True)
    return projects


def render_bkcode_projects_block() -> str:
    opts = get_bkcode_theme_options()
    if not opts.get("show_projects_showcase", True):
        return ""
    projects = list_bkcode_disk_projects()
    if not projects:
        return (
            '<div class="bk-panel-card" style="margin:1.5rem 0;">'
            '<p style="margin:0;color:var(--bk-muted);">No BKCode projects created yet. '
            '<a href="/bkcode">Open BKCode IDE</a> or <a href="/ws-admin/bkcode-projects">Create one in Admin</a>.</p>'
            "</div>"
        )

    cards = []
    for proj in projects[:6]:
        cards.append(
            f"""
            <div class="bk-project-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                <span class="bk-badge-mono">{esc_html(proj["template"])}</span>
                <span style="font-size:12px;color:var(--bk-muted);">{int(proj["fileCount"])} files</span>
              </div>
              <h3 style="margin:0 0 6px;font-size:1rem;color:var(--bk-text);">{esc_html(proj["name"])}</h3>
              <p style="margin:0 0 12px;font-size:0.86rem;color:var(--bk-muted);min-height:2.4em;">{esc_html(proj["description"] or f"Repository: {proj['repository']}")}</p>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;">
                <span class="mono" style="color:var(--bk-muted);">{esc_html(proj["repository"])}</span>
                <a href="/bkcode" class="bk-link-arrow">Open IDE →</a>
              </div>
            </div>
            """
        )

    return f"""
    <section class="bk-projects-showcase" style="margin:1.75rem 0;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
        <div>
          <p class="bk-hero-kicker" style="margin:0 0 4px;">Active Workspace Projects</p>
          <h2 style="margin:0;font-size:1.35rem;color:var(--bk-text);">BKCode Software Projects ({len(projects)})</h2>
        </div>
        <div style="display:flex;gap:10px;">
          <a href="/ws-admin/bkcode-projects" class="bk-btn-ghost">Manage in Admin</a>
          <a href="/bkcode" class="bk-btn-primary">Launch IDE</a>
        </div>
      </div>
      <div class="bk-projects-grid">{''.join(cards)}</div>
    </section>
    """


def render_bkcode_widgets_block() -> str:
    cfg = get_option("ws_widgets", {})
    if not isinstance(cfg, dict):
        cfg = {"show_search": True, "show_recent_posts": True, "show_categories": True, "custom_html": ""}

    blocks: list[str] = []
    if cfg.get("show_search", True):
        blocks.append(
            '<div class="bk-widget-card">'
            '<h3 class="bk-widget-title">Search</h3>'
            + render_bkcode_search_form()
            + "</div>"
        )
    if cfg.get("show_recent_posts", True):
        recent = WS_Query(post_type="post", posts_per_page=5).posts
        items = "".join(
            f'<li><a href="{esc_url(po["permalink"])}">{esc_html(po["post_title"])}</a></li>'
            for po in recent
        ) or '<li style="color:var(--bk-muted);">No published posts yet.</li>'
        blocks.append(
            f'<div class="bk-widget-card"><h3 class="bk-widget-title">Recent Posts</h3><ul class="bk-widget-list">{items}</ul></div>'
        )
    if cfg.get("show_categories", True):
        cats = get_terms("category")
        c_items = "".join(
            f'<li><a href="/category/{esc_url(c["slug"])}/">{esc_html(c["name"])}</a> <span style="color:var(--bk-muted);">({int(c["count"])})</span></li>'
            for c in cats
        ) or '<li style="color:var(--bk-muted);">No categories yet.</li>'
        blocks.append(
            f'<div class="bk-widget-card"><h3 class="bk-widget-title">Categories</h3><ul class="bk-widget-list">{c_items}</ul></div>'
        )
    custom_html = str(cfg.get("custom_html", "")).strip()
    if custom_html:
        # Render custom widget text safely escaped or stripped of script tags
        sanitized_html = re.sub(r"<\s*script[^>]*>.*?<\s*/\s*script\s*>", "", custom_html, flags=re.IGNORECASE | re.DOTALL)
        blocks.append(
            f'<div class="bk-widget-card"><h3 class="bk-widget-title">Workspace Note</h3><div>{sanitized_html}</div></div>'
        )
    return "".join(blocks)


def render_bkcode_search_form(current_query: str = "") -> str:
    return (
        '<form role="search" method="get" action="/" class="bk-search-form">'
        f'<input type="search" name="s" value="{esc_attr(current_query)}" placeholder="Search posts, docs, or guides…" aria-label="Search site" />'
        '<button type="submit" class="bk-btn-primary">Search</button>'
        "</form>"
    )


def get_dynamic_css_override(theme_dir: Path) -> str:
    opts = get_bkcode_theme_options()
    accent = str(get_option("ws_custom_accent", "#3B82F6")).strip() or "#3B82F6"
    if not re.fullmatch(r"#[0-9a-fA-F]{3,8}", accent):
        accent = "#3B82F6"

    variation = str(get_option("ws_theme_variation", "default")).strip() or "default"
    var_bg = ""
    var_text = ""
    var_accent = accent

    if variation != "default":
        vpath = (theme_dir / "styles" / f"{variation}.json").resolve()
        if str(vpath).startswith(str((theme_dir / "styles").resolve())) and vpath.is_file():
            try:
                vdata = json.loads(vpath.read_text(encoding="utf-8"))
                styles_color = vdata.get("styles", {}).get("color", {})
                if isinstance(styles_color.get("background"), str):
                    var_bg = styles_color["background"]
                if isinstance(styles_color.get("text"), str):
                    var_text = styles_color["text"]
                for c in vdata.get("settings", {}).get("color", {}).get("palette", []):
                    if c.get("slug") == "accent-1" and isinstance(c.get("color"), str) and accent == "#3B82F6":
                        var_accent = c["color"]
            except Exception:
                pass

    css_lines = [
        f":root {{ --bk-accent: {var_accent}; --ws-accent: {var_accent};"
        + (f" --bk-bg: {var_bg};" if var_bg else "")
        + (f" --bk-text: {var_text};" if var_text else "")
        + " }"
    ]
    custom_css = str(opts.get("custom_css", "")).strip()
    if custom_css:
        css_lines.append(custom_css)
    return "\n".join(css_lines)


def register_bkcode_hooks() -> None:
    global _HOOKS_REGISTERED
    if _HOOKS_REGISTERED:
        return
    _HOOKS_REGISTERED = True

    def _head_meta() -> str:
        return '<meta name="theme-color" content="#1C1C1C" />'

    add_action("ws_head", _head_meta)
