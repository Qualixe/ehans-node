#!/usr/bin/env bash
# Deploy entry point for GitHub Actions (.github/workflows/deploy.yml).
#
# Installed once on the VPS as /usr/local/bin/ehans-deploy (root-owned) and used as the
# forced command of the GitHub Actions key in /home/deploy/.ssh/authorized_keys:
#   restrict,command="/usr/local/bin/ehans-deploy" ssh-ed25519 AAAA... github-actions
# so that key can only run this script: fast-forward /opt/ehans to origin/main, stamp
# APP_VERSION with the commit, then run deploy.sh (backup -> build -> migrate -> restart).
# One deploy at a time (flock); a second push waits for the first to finish.

set -Eeuo pipefail

REPO="${EHANS_DIR:-/opt/ehans}"
exec 9>"${REPO}/.deploy.lock"
flock 9

cd "${REPO}"
git fetch --quiet origin main
# never discards server changes: refuses if the checkout has diverged from main
git merge --ff-only --quiet origin/main
sha="$(git rev-parse --short HEAD)"
sed -i "s/^APP_VERSION=.*/APP_VERSION=${sha}/" .env
printf 'Deploying %s: %s\n' "${sha}" "$(git log -1 --format=%s)"

exec bash ./infrastructure/scripts/deploy.sh
