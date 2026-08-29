#!/usr/bin/env python3
"""Gunicorn entrypoint: `gunicorn -c deploy/gunicorn_conf.py wsgi:app`.

Import-only module (no app.run()) -- app.py itself stays runnable directly
for local smoke testing, this just exposes the same `app` object to a WSGI
server for production.
"""
from app import app  # noqa: F401
