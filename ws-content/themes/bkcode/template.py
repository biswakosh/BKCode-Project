"""
BKCode Workshop Native Theme (`ws-content/themes/bkcode/template.py`).

Fully functional Workshop Native + FSE theme renderer powered by `functions.py`:
- Serves the compiled BKCode IDE Workspace SPA on `/` when `root_mode == "workspace"`,
  hydrated with live `window.__WORKSHOP_CMS__` context & dynamic accent/variation CSS.
- Renders dark BKCode FSE templates (`home.html`, `index.html`, `archive.html`,
  `search.html`, `single.html`, `page.html`, `404.html`), template parts (`header.html`,
  `footer.html`, `sidebar.html`), and patterns (`patterns/*.html`) across all CMS views.
"""

import importlib.util
import json
import re
from pathlib import Path
from typing import Any, Optional

import ws_config
from ws_compat.theme_engine import (
    _compile_theme_json_css,
    _render_block_template,
    render_enqueued_footer_assets,
    render_enqueued_head_assets,
)
from ws_includes.db import get_option
from ws_includes.formatting import esc_attr, esc_html, esc_url
from ws_includes.hooks import do_action
from ws_includes.query import WS_Query


def _load_theme_functions(theme_dir: Path):
    fn_file = (theme_dir / "functions.py").resolve()
    spec = importlib.util.spec_from_file_location("bkcode_theme_functions", str(fn_file))
    if not spec or not spec.loader:
        raise RuntimeError("Missing bkcode/functions.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _build_workshop_context(
    site_ctx: dict[str, Any],
    current_user: Optional[dict[str, Any]],
    theme_slug: str,
    fn_mod: Any,
) -> dict[str, Any]:
    nav_items = get_option("ws_nav_menu", [])
    if not isinstance(nav_items, list):
        nav_items = []

    theme_options = fn_mod.get_bkcode_theme_options()
    backend_config = fn_mod.get_bkcode_backend_config()
    projects = fn_mod.list_bkcode_disk_projects()

    recent_q = WS_Query(post_type="post", posts_per_page=5)
    recent_posts = [
        {
            "id": po["ID"],
            "title": po["post_title"],
            "slug": po["post_name"],
            "permalink": po["permalink"],
            "date": po["post_date"],
        }
        for po in recent_q.posts
    ]

    return {
        "backend": "Workshop CMS",
        "version": ws_config.WS_VERSION,
        "siteTitle": site_ctx.get("site_title", "BKCode · Workshop"),
        "tagline": site_ctx.get("tagline", ""),
        "activeTheme": theme_slug,
        "themeVariation": str(get_option("ws_theme_variation", "default")),
        "accentColor": str(get_option("ws_custom_accent", "#3B82F6")),
        "themeOptions": theme_options,
        "backendConfig": backend_config,
        "projectsCount": len(projects),
        "adminUrl": "/ws-admin/",
        "bkcodeThemeAdminUrl": "/ws-admin/bkcode-theme",
        "bkcodeProjectsAdminUrl": "/ws-admin/bkcode-projects",
        "bkcodeAiAdminUrl": "/ws-admin/bkcode-ai",
        "themesUrl": "/ws-admin/themes",
        "loginUrl": "/ws-login",
        "restBase": "/ws-json/ws/v2",
        "isLoggedIn": bool(current_user),
        "user": (
            {
                "name": current_user.get("display_name", "Admin"),
                "role": current_user.get("user_role", "subscriber"),
            }
            if current_user
            else None
        ),
        "navigation": nav_items,
        "recentPosts": recent_posts,
    }


def _find_spa_entry(theme_dir: Path) -> Optional[Path]:
    candidates = [
        (theme_dir / "dist" / "index.html").resolve(),
        (ws_config.BASE_DIR / "dist" / "index.html").resolve(),
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def _process_bkcode_blocks(
    html_chunk: str,
    view_type: str,
    fn_mod: Any,
    query: WS_Query,
    theme_options: dict[str, Any],
) -> str:
    out = html_chunk
    out = re.sub(
        r"<!--\s*wp:bkcode-projects(?:\s+\{.*?\})?\s*/-->",
        lambda _m: fn_mod.render_bkcode_projects_block(),
        out,
    )
    out = re.sub(
        r"<!--\s*wp:bkcode-widgets(?:\s+\{.*?\})?\s*/-->",
        lambda _m: fn_mod.render_bkcode_widgets_block(),
        out,
    )
    search_val = str(getattr(query, "search", "") or "")
    out = re.sub(
        r"<!--\s*wp:search(?:\s+\{.*?\})?\s*/-->",
        lambda _m: fn_mod.render_bkcode_search_form(search_val),
        out,
    )
    out = out.replace("{{BKCODE_KICKER}}", esc_html(str(theme_options.get("hero_kicker", ""))))
    out = out.replace("{{BKCODE_HERO_TITLE}}", esc_html(str(theme_options.get("hero_title", ""))))
    out = out.replace("{{BKCODE_HERO_SUBTITLE}}", esc_html(str(theme_options.get("hero_subtitle", ""))))
    out = out.replace("{{BKCODE_CTA_LABEL}}", esc_html(str(theme_options.get("header_cta_label", "Open BKCode IDE"))))
    out = out.replace("{{BKCODE_CTA_URL}}", esc_url(str(theme_options.get("header_cta_url", "/bkcode"))))
    out = out.replace("{{BKCODE_FOOTER_TEXT}}", esc_html(str(theme_options.get("footer_text", "Theme: BKCode · Powered by Workshop CMS"))))
    return out


def render_page(
    view_type: str,
    query: WS_Query,
    site_ctx: dict[str, Any],
    current_user: Optional[dict[str, Any]] = None,
    single_post: Optional[dict[str, Any]] = None,
    archive_title: str = "",
    admin_bar: str = "",
    theme_dir: Optional[Path] = None,
    theme_slug: str = "bkcode",
) -> str:
    resolved_dir = theme_dir or (ws_config.WS_THEMES_DIR / theme_slug)
    fn_mod = _load_theme_functions(resolved_dir)
    fn_mod.register_bkcode_hooks()
    theme_options = fn_mod.get_bkcode_theme_options()
    dynamic_css = fn_mod.get_dynamic_css_override(resolved_dir)

    if view_type == "home" and theme_options.get("root_mode", "workspace") == "workspace":
        spa_index = _find_spa_entry(resolved_dir)
        if spa_index is not None:
            html_out = spa_index.read_text(encoding="utf-8", errors="ignore")
            ctx = _build_workshop_context(site_ctx, current_user, theme_slug, fn_mod)
            safe_json = json.dumps(ctx, ensure_ascii=False).replace("</", "<\\/")
            boot_script = (
                f"<style id=\"bkcode-theme-vars\">{dynamic_css}</style>\n"
                f"  <script>window.__WORKSHOP_CMS__ = {safe_json};</script>"
            )
            if "</head>" in html_out:
                html_out = html_out.replace("</head>", f"  {boot_script}\n  </head>", 1)
            else:
                html_out = boot_script + html_out
            return html_out

    tpl_candidates = {
        "home": ["home.html", "index.html"],
        "single": ["single.html", "index.html"],
        "page": ["page.html", "single.html", "index.html"],
        "archive": ["archive.html", "index.html"],
        "search": ["search.html", "archive.html", "index.html"],
        "404": ["404.html", "index.html"],
    }.get(view_type, ["index.html"])

    tpl_path = next(
        (
            resolved_dir / "templates" / c
            for c in tpl_candidates
            if (resolved_dir / "templates" / c).exists()
        ),
        None,
    )

    if tpl_path:
        raw_tpl = tpl_path.read_text(encoding="utf-8", errors="ignore")
        pre_processed = _process_bkcode_blocks(raw_tpl, view_type, fn_mod, query, theme_options)
        body_html = _render_block_template(
            pre_processed, resolved_dir, theme_slug, site_ctx, query, single_post
        )
        body_html = _process_bkcode_blocks(body_html, view_type, fn_mod, query, theme_options)
        if archive_title and view_type in ("archive", "search"):
            body_html = body_html.replace(
                "<main",
                f'<div class="bk-archive-banner"><p class="bk-hero-kicker">{esc_html(view_type.upper())}</p><h1>{esc_html(archive_title)}</h1></div><main',
                1,
            )
    else:
        body_html = f"<main class='wp-block-group'><h1>{esc_html(site_ctx.get('site_title', 'BKCode'))}</h1></main>"

    theme_css = _compile_theme_json_css(resolved_dir, theme_slug)
    style_link = (
        f'<link rel="stylesheet" href="/ws-content/themes/{esc_attr(theme_slug)}/style.css" />'
        if (resolved_dir / "style.css").exists()
        else ""
    )
    extra_head = (
        "\n".join(str(x) for x in do_action("ws_head"))
        + "\n"
        + render_enqueued_head_assets()
    )
    extra_footer = (
        "\n".join(str(x) for x in do_action("ws_footer"))
        + "\n"
        + render_enqueued_footer_assets()
    )
    page_title = str(site_ctx.get("page_title", "BKCode"))
    tagline = str(site_ctx.get("tagline", ""))

    return f"""<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{esc_html(page_title)}</title>
  <meta name="description" content="{esc_attr(tagline)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>{theme_css}</style>
  {style_link}
  <style id="bkcode-theme-vars">{dynamic_css}</style>
  {extra_head}
</head>
<body class="workshop-site theme-{esc_attr(theme_slug)}">
  {admin_bar}
  <div class="wp-site-blocks">
    {body_html}
  </div>
  {extra_footer}
</body>
</html>"""
