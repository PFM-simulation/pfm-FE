#!/usr/bin/env python3
"""Whitelist + TOTP authentication for the web-deployed GUI.

Accounts are provisioned out-of-band via manage_users.py into users.json
(gitignored) -- there is no self-service signup, matching the "whitelist of
known people" access model this deployment is meant to enforce.
"""
import pyotp
from flask import jsonify, redirect, request, url_for
from flask_login import LoginManager, UserMixin
from werkzeug.security import check_password_hash

from users_store import load_users

login_manager = LoginManager()
login_manager.login_view = "login"


class User(UserMixin):
    def __init__(self, username):
        self.id = username


def get_user_record(username):
    return load_users().get(username)


def is_admin(username):
    record = get_user_record(username)
    return bool(record and record.get("is_admin"))


@login_manager.user_loader
def load_user(username):
    return User(username) if get_user_record(username) else None


@login_manager.unauthorized_handler
def _unauthorized():
    # API calls get a plain 401 (the frontend's apiPost() surfaces the error
    # text directly); page loads get redirected to the login form.
    if request.path.startswith("/api/"):
        return jsonify(error="Authentication required"), 401
    return redirect(url_for("login"))


def verify_password(username, password):
    record = get_user_record(username)
    if not record or not password:
        return False
    return check_password_hash(record["password_hash"], password)


def verify_totp(username, code):
    record = get_user_record(username)
    if not record or not code:
        return False
    return pyotp.TOTP(record["totp_secret"]).verify(code, valid_window=1)
