#!/usr/bin/env python3
"""CLI to provision the whitelist in users.json for the web-deployed GUI.

There is no in-app signup by design -- run this on the server (or anywhere,
then copy users.json over) to add each person by hand. Admin accounts can
also manage the whitelist from the browser at /admin (see app.py) -- this
CLI is what bootstraps the very first admin.

Usage:
  python manage_users.py add <username> [--admin]
  python manage_users.py remove <username>
  python manage_users.py list
  python manage_users.py set-admin <username> <on|off>
  python manage_users.py reset-totp <username>
  python manage_users.py reset-password <username>
  python manage_users.py set-timeout <username> <minutes|default>
"""
import getpass
import sys
from pathlib import Path

import pyotp

import users_store as store

BASE_DIR = Path(__file__).resolve().parent


def _print_totp(username, secret):
    uri = pyotp.TOTP(secret).provisioning_uri(name=username, issuer_name="PFM Web GUI")
    print(f"TOTP secret (manual entry): {secret}")
    print(f"Provisioning URI: {uri}")
    try:
        import qrcode
    except ImportError:
        print("(install the 'qrcode' package to also print/save a scannable QR code)")
        return

    qr = qrcode.QRCode()
    qr.add_data(uri)
    qr.make()
    # Terminal character cells aren't square, so this ASCII rendering can come
    # out visibly non-square (and unscannable) depending on the terminal/font.
    qr.print_ascii(invert=True)
    print("Scan the QR code above with an authenticator app (Google Authenticator, Authy, etc),")
    print("or enter the manual-entry secret printed above if the ASCII QR won't scan.")

    try:
        out_dir = BASE_DIR / "_uploads"
        out_dir.mkdir(exist_ok=True)
        png_path = out_dir / f"totp-qr-{username}.png"
        qr.make_image().save(png_path)
        print(f"Also saved a proper (square) PNG QR code to: {png_path}")
        print("Delete that file once it's scanned -- it encodes the same TOTP secret as above.")
    except Exception as e:
        print(f"(could not save PNG QR code: {e})", file=sys.stderr)


def _read_new_password():
    password = getpass.getpass("Password: ")
    confirm = getpass.getpass("Confirm password: ")
    if password != confirm:
        print("Passwords do not match.", file=sys.stderr)
        sys.exit(1)
    return password


def cmd_add(username, is_admin):
    password = _read_new_password()
    try:
        secret = store.add_user(username, password, is_admin=is_admin)
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    print(f"\nAdded '{username}'{' (admin)' if is_admin else ''}.")
    _print_totp(username, secret)


def cmd_remove(username):
    try:
        store.remove_user(username)
    except KeyError:
        print(f"No such user: {username}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    print(f"Removed '{username}'.")


def cmd_list():
    users = store.load_users()
    if not users:
        print("(no users provisioned yet)")
        return
    for username in sorted(users):
        tag = " (admin)" if users[username].get("is_admin") else ""
        print(f"{username}{tag}")


def cmd_set_admin(username, flag):
    if flag not in ("on", "off"):
        print("Expected 'on' or 'off'.", file=sys.stderr)
        sys.exit(1)
    try:
        store.set_admin(username, flag == "on")
    except KeyError:
        print(f"No such user: {username}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    print(f"'{username}' admin status set to {flag}.")


def cmd_reset_totp(username):
    try:
        secret = store.reset_totp(username)
    except KeyError:
        print(f"No such user: {username}", file=sys.stderr)
        sys.exit(1)
    print(f"\nReset TOTP for '{username}'.")
    _print_totp(username, secret)


def cmd_reset_password(username):
    if username not in store.load_users():
        print(f"No such user: {username}", file=sys.stderr)
        sys.exit(1)
    password = _read_new_password()
    try:
        store.reset_password(username, password)
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    print(f"Password reset for '{username}'.")


def cmd_set_timeout(username, value):
    minutes = None if value == "default" else value
    try:
        store.set_session_timeout(username, minutes)
    except KeyError:
        print(f"No such user: {username}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    print(f"Session idle timeout for '{username}' set to {value}"
          + ("" if value == "default" else " minutes") + ".")


def main():
    argv = sys.argv[1:]
    if not argv:
        print(__doc__)
        sys.exit(1)
    action, rest = argv[0], argv[1:]
    if action == "add" and len(rest) in (1, 2):
        is_admin = rest[1:] == ["--admin"] if len(rest) == 2 else False
        if len(rest) == 2 and not is_admin:
            print(__doc__)
            sys.exit(1)
        cmd_add(rest[0], is_admin)
    elif action == "remove" and len(rest) == 1:
        cmd_remove(rest[0])
    elif action == "list" and len(rest) == 0:
        cmd_list()
    elif action == "set-admin" and len(rest) == 2:
        cmd_set_admin(rest[0], rest[1])
    elif action == "reset-totp" and len(rest) == 1:
        cmd_reset_totp(rest[0])
    elif action == "reset-password" and len(rest) == 1:
        cmd_reset_password(rest[0])
    elif action == "set-timeout" and len(rest) == 2:
        cmd_set_timeout(rest[0], rest[1])
    else:
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main()
