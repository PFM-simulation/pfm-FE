# pycalphad's own install guidance is conda-forge (its numpy/symengine
# dependency chain is painful via pip alone), so this uses micromamba rather
# than a plain python:slim base. Works unmodified on amd64 and arm64 (Apple
# Silicon, DGX Spark) -- `docker build` picks up the host's own architecture
# automatically, no cross-compilation needed. On arm64 hosts docker-compose.yml
# pins `platform: linux/amd64` (conda-forge has no linux-aarch64 pycalphad
# build), so the build/run there happens under QEMU emulation.
FROM mambaorg/micromamba:1.5-bookworm-slim

WORKDIR /app

COPY --chown=$MAMBA_USER:$MAMBA_USER environment.yml /tmp/environment.yml
RUN micromamba install -y -n base -f /tmp/environment.yml && micromamba clean --all --yes
ARG MAMBA_DOCKERFILE_ACTIVATE=1

COPY --chown=$MAMBA_USER:$MAMBA_USER . /app

# users.json and _uploads/ are runtime state, not image content -- mount
# them as volumes (see docker-compose.yml) rather than baking them in.

ENV PYTHONUNBUFFERED=1
EXPOSE 5056

# Single worker process, multiple threads -- required, not just a default:
# per-user session state (SESSIONS in app.py) lives in this one process's
# memory, so this constraint doesn't go away just because it's in a
# container. Running more replicas of this image behind a load balancer
# breaks the same way running it on two separate physical machines would.
CMD ["gunicorn", "--workers", "1", "--worker-class", "gthread", "--threads", "8", \
     "--bind", "0.0.0.0:5056", "wsgi:app"]
