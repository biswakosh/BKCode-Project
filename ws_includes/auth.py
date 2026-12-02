"""
Workshop Authentication, Sessions, Application Passwords, Nonces & Role Capabilities (`ws_includes/auth.py`).
"""

import base64
import hashlib
import hmac
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import ws_config
from ws_includes.db import get_option, update_option, wsdb

ROLE_CAPABILITIES: dict[str, set[str]] = {
    "administrator": {
        "manage_options",
        "edit_themes",
        "switch_themes",
        "install_themes",
        "activate_plugins",
        "install_plugins",
        "edit_plugins",
        "edit_users",
        "create_users",
        "delete_users",
        "edit_posts",
        "edit_others_posts",
        "publish_posts",
        "delete_posts",
        "edit_pages",
        "publish_pages",
        "moderate_comments",
        "upload_files",
        "manage_categories",
        "manage_links",
        "import",
        "export",
    },
    "editor": {
        "edit_posts",
        "edit_others_posts",
        "publish_posts",
        "delete_posts",
        "edit_pages",
        "publish_pages",
        "moderate_comments",
        "upload_files",
        "manage_categories",
        "manage_links",
    },
    "author": {"edit_posts", "publish_posts", "delete_posts", "upload_files"},
    "contributor": {"edit_posts"},
    "subscriber": {"read"},
}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    n, r, p = 16384, 8, 1
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=32)
    return f"scrypt${n}${r}${p}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not password or not stored_hash or "$" not in stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) == 6 and parts[0] == "scrypt":
        try:
            n = int(parts[1])
            r = int(parts[2])
            p = int(parts[3])
            salt = bytes.fromhex(parts[4])
            expected_hex = parts[5]
            dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=32)
            return hmac.compare_digest(dk.hex(), expected_hex)
        except Exception:
            return False
    if len(parts) == 4 and parts[0] == "pbkdf2_sha256":
        try:
            _, iters_s, salt_s, expected_hex = parts
            dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_s.encode("utf-8"), int(iters_s))
            return hmac.compare_digest(dk.hex(), expected_hex)
        except Exception:
            return False
    return False


def is_admin_password_configured() -> bool:
    if bool(ws_config.WS_ADMIN_PASSWORD):
        return True
    p = ws_config.WS_TABLE_PREFIX
    claimed = str(get_option("ws_admin_password_claimed", "0")) == "1"
    if not claimed:
        return False
    admin_u = wsdb.get_row(
        f"SELECT user_pass FROM {p}users WHERE user_role = 'administrator' ORDER BY ID ASC LIMIT 1"
    )
    return bool(admin_u and admin_u.get("user_pass"))


def claim_first_admin_credentials(
    username: str,
    email: str,
    password: str,
) -> tuple[bool, str, Optional[dict[str, Any]]]:
    if is_admin_password_configured():
        return False, "Admin credentials are already configured. Please sign in.", None

    clean_user = str(username or "").strip()
    clean_email = str(email or "").strip() or "admin@workshop-cms.org"
    clean_pw = str(password or "")

    if not re.fullmatch(r"[a-zA-Z0-9_.-]{3,60}", clean_user):
        return False, "Username must be 3–60 characters (letters, numbers, _, ., -).", None
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", clean_email):
        return False, "Please enter a valid email address.", None
    if len(clean_pw) < 8 or len(clean_pw) > 256:
        return False, "Password must be between 8 and 256 characters.", None

    p = ws_config.WS_TABLE_PREFIX
    pw_hash = hash_password(clean_pw)
    nicename = clean_user.lower()

    admin_u = wsdb.get_row(
        f"SELECT * FROM {p}users WHERE user_role = 'administrator' ORDER BY ID ASC LIMIT 1"
    )
    if admin_u:
        conflict = wsdb.get_row(
            f"SELECT ID FROM {p}users WHERE LOWER(user_login) = LOWER(?) AND ID != ? LIMIT 1",
            (clean_user, admin_u["ID"]),
        )
        if conflict:
            return False, "That username is already in use by another account.", None
        wsdb.execute(
            f"""
            UPDATE {p}users
            SET user_login = ?, user_pass = ?, user_nicename = ?, user_email = ?,
                user_activation_key = '', display_name = ?
            WHERE ID = ?
            """,
            (clean_user, pw_hash, nicename, clean_email, clean_user, admin_u["ID"]),
        )
        admin_id = admin_u["ID"]
    else:
        now = datetime.now(timezone.utc).isoformat()
        admin_id = wsdb.execute(
            f"""
            INSERT INTO {p}users (
                user_login, user_pass, user_nicename, user_email, user_url,
                user_registered, display_name, user_role, avatar_url
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'administrator', '')
            """,
            (clean_user, pw_hash, nicename, clean_email, "", now, clean_user),
        )

    update_option("ws_admin_password_claimed", "1")
    updated_user = wsdb.get_row(f"SELECT * FROM {p}users WHERE ID = ?", (admin_id,))
    return True, "", updated_user


def authenticate_user(username_or_email: str, password: str) -> Optional[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    ident = str(username_or_email or "").strip()
    pwd = str(password or "")
    if not ident or not pwd:
        return None

    user = wsdb.get_row(
        f"SELECT * FROM {p}users WHERE LOWER(user_login) = LOWER(?) OR LOWER(user_email) = LOWER(?) LIMIT 1",
        (ident, ident),
    )

    # Configured environment secret always overrides the claimed fallback hash for the administrator
    env_pw = ws_config.WS_ADMIN_PASSWORD
    env_user = ws_config.WS_ADMIN_USERNAME
    if env_pw:
        admin_u = wsdb.get_row(
            f"SELECT * FROM {p}users WHERE user_role = 'administrator' ORDER BY ID ASC LIMIT 1"
        )
        if admin_u:
            allowed_idents = {admin_u["user_login"].lower(), admin_u["user_email"].lower()}
            if env_user:
                allowed_idents.add(env_user.lower())
            if ident.lower() in allowed_idents and hmac.compare_digest(pwd, env_pw):
                return admin_u

    if not user or not user.get("user_pass"):
        return None

    if verify_password(pwd, user["user_pass"]):
        return user

    return None


def create_session(user_id: int, remember: bool = True) -> str:
    p = ws_config.WS_TABLE_PREFIX
    sid = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(days=14 if remember else 1)
    wsdb.execute(
        f"INSERT INTO {p}sessions (session_id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (sid, user_id, now.isoformat(), expires.isoformat()),
    )
    return sid


def get_user_by_session(session_id: Optional[str]) -> Optional[dict[str, Any]]:
    if not session_id:
        return None
    p = ws_config.WS_TABLE_PREFIX
    now_iso = datetime.now(timezone.utc).isoformat()
    row = wsdb.get_row(
        f"""
        SELECT u.* FROM {p}sessions s
        JOIN {p}users u ON s.user_id = u.ID
        WHERE s.session_id = ? AND s.expires_at > ?
        LIMIT 1
        """,
        (session_id, now_iso),
    )
    return row


def destroy_session(session_id: Optional[str]) -> None:
    if not session_id:
        return
    p = ws_config.WS_TABLE_PREFIX
    wsdb.execute(f"DELETE FROM {p}sessions WHERE session_id = ?", (session_id,))


def current_user_can(user: Optional[dict[str, Any]], capability: str) -> bool:
    if not user:
        return False
    role = user.get("user_role", "subscriber")
    caps = ROLE_CAPABILITIES.get(role, {"read"})
    return capability in caps


def ws_create_nonce(action: str = "workshop-nonce", user_id: int = 0) -> str:
    msg = f"{action}:{user_id}:{datetime.now(timezone.utc).strftime('%Y-%m-%d')}".encode("utf-8")
    return hmac.new(ws_config.WS_SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()[:24]


def ws_verify_nonce(nonce: str, action: str = "workshop-nonce", user_id: int = 0) -> bool:
    if not nonce:
        return False
    expected = ws_create_nonce(action, user_id)
    return hmac.compare_digest(nonce, expected)


# --- Application Passwords (REST API Auth) ---

def create_application_password(user_id: int, app_name: str) -> tuple[str, str]:
    p = ws_config.WS_TABLE_PREFIX
    uid = str(uuid.uuid4())
    raw = " ".join(secrets.token_hex(2) for _ in range(6))
    pw_hash = hash_password(raw.replace(" ", ""))
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    wsdb.execute(
        f"INSERT INTO {p}app_passwords (uuid, user_id, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
        (uid, user_id, app_name.strip() or "API Client", pw_hash, now),
    )
    return uid, raw


def list_application_passwords(user_id: int) -> list[dict[str, Any]]:
    p = ws_config.WS_TABLE_PREFIX
    return wsdb.query(
        f"SELECT uuid, name, created_at, last_used FROM {p}app_passwords WHERE user_id = ? ORDER BY created_at DESC",
        (user_id,),
    )


def revoke_application_password(user_id: int, app_uuid: str) -> None:
    p = ws_config.WS_TABLE_PREFIX
    wsdb.execute(f"DELETE FROM {p}app_passwords WHERE uuid = ? AND user_id = ?", (app_uuid, user_id))


def authenticate_rest_header(auth_header: str) -> Optional[dict[str, Any]]:
    """Verify HTTP Basic (user:app_password) or Bearer token for REST API requests."""
    if not auth_header:
        return None
    p = ws_config.WS_TABLE_PREFIX
    if auth_header.lower().startswith("basic "):
        try:
            decoded = base64.b64decode(auth_header[6:].strip()).decode("utf-8")
            username, secret = decoded.split(":", 1)
        except Exception:
            return None
        authed_user = authenticate_user(username.strip(), secret)
        if authed_user:
            return authed_user
        user = wsdb.get_row(f"SELECT * FROM {p}users WHERE user_login = ? LIMIT 1", (username.strip(),))
        if not user:
            return None
        clean_secret = secret.replace(" ", "").strip()
        rows = wsdb.query(f"SELECT uuid, password_hash FROM {p}app_passwords WHERE user_id = ?", (user["ID"],))
        for r in rows:
            if verify_password(clean_secret, r["password_hash"]):
                now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
                wsdb.execute(f"UPDATE {p}app_passwords SET last_used = ? WHERE uuid = ?", (now, r["uuid"]))
                return user
    return None
