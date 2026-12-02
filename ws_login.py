"""
Workshop User Login, First-Run Admin Setup & Password Management (`ws_login.py`).
Python equivalent of WordPress `wp-login.php`.
"""

from typing import Any, Optional

import ws_config
from ws_admin.templates import render_login_page
from ws_includes.auth import (
    authenticate_user,
    claim_first_admin_credentials,
    create_session,
    destroy_session,
    is_admin_password_configured,
)
from ws_includes.db import get_option
from ws_includes.hooks import do_action
from ws_signup import handle_signup


def _sanitize_redirect(target: str) -> str:
    raw = str(target or "").strip()
    if not raw or not raw.startswith("/") or raw.startswith("//") or "\\" in raw:
        return "/ws-admin/"
    return raw


def handle_login(
    method: str,
    query: dict[str, str],
    form: dict[str, Any],
    session_id: Optional[str],
    cookie_flags: str,
    clear_cookie_flags: str,
) -> tuple[int, str, str, dict[str, str]]:
    site_title = str(get_option("blogname", "BKCode · Workshop"))
    action = query.get("action") or "login"
    redirect_to = _sanitize_redirect(
        str(query.get("redirect_to") or form.get("redirect_to") or "/ws-admin/")
    )

    do_action("login_init")

    if action == "logout":
        destroy_session(session_id)
        do_action("ws_logout")
        return (
            302,
            "text/html",
            "",
            {
                "Location": "/ws-login?loggedout=true",
                "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}=; {clear_cookie_flags}",
            },
        )

    if action == "register":
        return handle_signup(method, query, form)

    if action == "lostpassword":
        if method == "POST":
            return (
                200,
                "text/html; charset=utf-8",
                render_login_page(
                    site_title,
                    message="Password resets require administrator assistance or configuring WS_ADMIN_PASSWORD in server environment secrets.",
                    mode="lostpassword",
                ),
                {},
            )
        return 200, "text/html; charset=utf-8", render_login_page(site_title, mode="lostpassword"), {}

    # One-time first-run admin credential claim/setup (locked once claimed or env secret set)
    admin_configured = is_admin_password_configured()
    if action == "claim_admin":
        if admin_configured:
            from ws_includes.auth import get_user_by_session

            existing_user = get_user_by_session(session_id)
            if existing_user and existing_user.get("user_role") == "administrator":
                return 302, "text/html", "", {"Location": redirect_to}
            if method == "GET":
                return (
                    302,
                    "text/html",
                    "",
                    {"Location": f"/ws-login?redirect_to={redirect_to}"},
                )
            return (
                200,
                "text/html; charset=utf-8",
                render_login_page(
                    site_title,
                    message="Admin credentials are already configured. Please sign in below.",
                    redirect_to=redirect_to,
                    mode="login",
                ),
                {},
            )
        if method == "POST":
            username = str(form.get("admin_user", "")).strip()
            email = str(form.get("admin_email", "")).strip()
            pwd = str(form.get("admin_pass", ""))
            confirm = str(form.get("admin_pass_confirm", ""))
            if pwd != confirm:
                return (
                    400,
                    "text/html; charset=utf-8",
                    render_login_page(
                        site_title,
                        error="Passwords do not match. Please enter matching passwords.",
                        redirect_to=redirect_to,
                        mode="claim_admin",
                    ),
                    {},
                )
            ok, err_msg, admin_user = claim_first_admin_credentials(username, email, pwd)
            if not ok or not admin_user:
                return (
                    400,
                    "text/html; charset=utf-8",
                    render_login_page(
                        site_title,
                        error=err_msg or "Unable to save admin credentials.",
                        redirect_to=redirect_to,
                        mode="claim_admin",
                    ),
                    {},
                )
            sid = create_session(admin_user["ID"], remember=True)
            do_action("ws_login", admin_user["user_login"], admin_user)
            return (
                302,
                "text/html",
                "",
                {
                    "Location": redirect_to,
                    "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}={sid}; {cookie_flags}",
                },
            )
        return (
            200,
            "text/html; charset=utf-8",
            render_login_page(site_title, redirect_to=redirect_to, mode="claim_admin"),
            {},
        )

    if not admin_configured and method == "GET":
        return (
            200,
            "text/html; charset=utf-8",
            render_login_page(
                site_title,
                message="Set your administrator username and password below to protect Workshop Admin.",
                redirect_to=redirect_to,
                mode="claim_admin",
            ),
            {},
        )

    if method == "POST":
        login_name = str(form.get("log", "")).strip()
        pwd = str(form.get("pwd", ""))
        user = authenticate_user(login_name, pwd)
        if user:
            remember = bool(form.get("rememberme") == "forever")
            sid = create_session(user["ID"], remember=remember)
            do_action("ws_login", user["user_login"], user)
            return (
                302,
                "text/html",
                "",
                {
                    "Location": redirect_to,
                    "Set-Cookie": f"{ws_config.WS_AUTH_COOKIE}={sid}; {cookie_flags}",
                },
            )
        return (
            401,
            "text/html; charset=utf-8",
            render_login_page(
                site_title,
                error="Invalid username or password.",
                redirect_to=redirect_to,
            ),
            {},
        )

    msg = "You are now logged out." if query.get("loggedout") == "true" else ""
    return (
        200,
        "text/html; charset=utf-8",
        render_login_page(site_title, message=msg, redirect_to=redirect_to),
        {},
    )
