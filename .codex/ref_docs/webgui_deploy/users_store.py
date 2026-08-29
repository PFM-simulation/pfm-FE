#!/usr/bin/env python3
"""Shared users.json read/write logic.

Both manage_users.py (CLI, run once per person) and the /api/admin/* routes
in app.py (the in-browser admin page) go through this module so the file
format, password hashing, and TOTP generation only live in one place.
"""
import json
from pathlib import Path

import pyotp
from werkzeug.security import generate_password_hash

USERS_FILE = Path(__file__).resolve().parent / "users.json"


def load_users():
    if not USERS_FILE.exists():
        return {}
    with USERS_FILE.open("r", encoding="utf-8") as f:
        return json.load(f)


def save_users(users):
    with USERS_FILE.open("w", encoding="utf-8") as f:
        json.dump(users, f, indent=2)
    USERS_FILE.chmod(0o600)


def count_admins(users=None):
    users = load_users() if users is None else users
    return sum(1 for u in users.values() if u.get("is_admin"))


def add_user(username, password, is_admin=False):
    if not username:
        raise ValueError("Username is required")
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters")
    users = load_users()
    if username in users:
        raise ValueError(f"User '{username}' already exists")
    secret = pyotp.random_base32()
    users[username] = {
        "password_hash": generate_password_hash(password),
        "totp_secret": secret,
        "is_admin": bool(is_admin),
    }
    save_users(users)
    return secret


def remove_user(username):
    users = load_users()
    if username not in users:
        raise KeyError(username)
    if users[username].get("is_admin") and count_admins(users) <= 1:
        raise ValueError("Cannot remove the last remaining admin account")
    del users[username]
    save_users(users)


def set_admin(username, is_admin):
    users = load_users()
    if username not in users:
        raise KeyError(username)
    if users[username].get("is_admin") and not is_admin and count_admins(users) <= 1:
        raise ValueError("Cannot remove admin rights from the last remaining admin")
    users[username]["is_admin"] = bool(is_admin)
    save_users(users)


def reset_totp(username):
    users = load_users()
    if username not in users:
        raise KeyError(username)
    secret = pyotp.random_base32()
    users[username]["totp_secret"] = secret
    save_users(users)
    return secret


def reset_password(username, password):
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters")
    users = load_users()
    if username not in users:
        raise KeyError(username)
    users[username]["password_hash"] = generate_password_hash(password)
    save_users(users)


def set_session_timeout(username, minutes):
    """minutes=None resets the user to the server's default idle timeout
    (see DEFAULT_SESSION_TIMEOUT_MINUTES in app.py)."""
    users = load_users()
    if username not in users:
        raise KeyError(username)
    if minutes is not None:
        minutes = int(minutes)
        if minutes < 1:
            raise ValueError("Session timeout must be at least 1 minute")
        users[username]["session_timeout_minutes"] = minutes
    else:
        users[username].pop("session_timeout_minutes", None)
    save_users(users)
