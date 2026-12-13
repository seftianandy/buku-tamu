#!/bin/sh
#
# Host-side updater for the production compose stack.
#
# The admin panel ("Pembaruan aplikasi") cannot update itself: the production
# image contains no .git and no Node, and runs as www-data. Instead it writes
# .updater/request.json, and this script (run on the host from the repository
# root, typically every minute by a systemd timer) installs the requested
# release tag:
#
#   1. git fetch --tags, verify the tag and a clean working tree
#   2. php artisan backup:create --prefix=pre-update (inside the running app)
#   3. git checkout tags/<tag>, write VERSION
#   4. compose build: composer install --no-dev, wayfinder, npm ci and
#      npm run build (React admin + Vue kiosk) happen inside the Dockerfile
#   5. compose up -d, then php artisan migrate --force and optimize
#
# Usage (from the repository root):
#   sh docker/update.sh --if-requested   # timer mode: only acts on a request
#   sh docker/update.sh v1.2.0           # install a tag manually
#   sh docker/update.sh --dry-run v1.2.0 # print the steps without running them
#
# Install the timer (adjust WorkingDirectory in the unit first):
#   sudo cp docker/updater/buku-tamu-updater.service docker/updater/buku-tamu-updater.timer /etc/systemd/system/
#   sudo systemctl daemon-reload
#   sudo systemctl enable --now buku-tamu-updater.timer
#
# Override the compose command with COMPOSE_CMD, e.g. COMPOSE_CMD="docker compose".

set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
STATE_DIR="$ROOT_DIR/.updater"
LOG_FILE="$STATE_DIR/update.log"
LOCK_DIR="$STATE_DIR/lock"
SEMVER_REGEX='^v?[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'

DRY_RUN=false
IF_REQUESTED=false
TAG=""

for argument in "$@"; do
    case "$argument" in
        --dry-run) DRY_RUN=true ;;
        --if-requested) IF_REQUESTED=true ;;
        -h | --help)
            sed -n '2,30p' "$0"
            exit 0
            ;;
        *) TAG="$argument" ;;
    esac
done

cd "$ROOT_DIR"

mkdir -p "$STATE_DIR"
chmod 0777 "$STATE_DIR" 2>/dev/null || true
date > "$STATE_DIR/heartbeat"
chmod 0666 "$STATE_DIR/heartbeat" 2>/dev/null || true

now() {
    date -u +%Y-%m-%dT%H:%M:%SZ
}

json_escape() {
    printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | tr '\n\r\t' '   '
}

json_value() {
    if [ -z "$1" ]; then
        printf 'null'
    else
        printf '"%s"' "$(json_escape "$1")"
    fi
}

STARTED_AT=""

write_status() {
    [ "$DRY_RUN" = true ] && return 0

    state=$1
    step=$2
    message=${3:-}
    finished_at=""

    case "$state" in
        success | failed) finished_at=$(now) ;;
    esac

    {
        printf '{\n'
        printf '    "state": %s,\n' "$(json_value "$state")"
        printf '    "step": %s,\n' "$(json_value "$step")"
        printf '    "tag": %s,\n' "$(json_value "$TAG")"
        printf '    "started_at": %s,\n' "$(json_value "$STARTED_AT")"
        printf '    "finished_at": %s,\n' "$(json_value "$finished_at")"
        printf '    "message": %s,\n' "$(json_value "$message")"
        printf '    "updated_at": %s\n' "$(json_value "$(now)")"
        printf '}\n'
    } > "$STATE_DIR/status.json.tmp"
    mv "$STATE_DIR/status.json.tmp" "$STATE_DIR/status.json"
    chmod 0666 "$STATE_DIR/status.json" 2>/dev/null || true
}

log() {
    if [ "$DRY_RUN" = true ]; then
        printf '[dry-run] %s\n' "$*"
    else
        printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"
    fi
}

run() {
    log "\$ $*"

    if [ "$DRY_RUN" = true ]; then
        return 0
    fi

    "$@" >> "$LOG_FILE" 2>&1
}

detect_compose() {
    if [ -n "${COMPOSE_CMD:-}" ]; then
        printf '%s' "$COMPOSE_CMD"
    elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
        printf 'podman compose'
    elif command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
        printf 'docker compose'
    else
        printf ''
    fi
}

if [ "$IF_REQUESTED" = true ]; then
    [ -f "$STATE_DIR/request.json" ] || exit 0

    TAG=$(sed -n 's/.*"tag"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$STATE_DIR/request.json" | head -n 1)
fi

if [ -z "$TAG" ]; then
    echo "Usage: sh docker/update.sh [--dry-run] <tag> | --if-requested" >&2
    exit 2
fi

if ! mkdir "$LOCK_DIR" 2>/dev/null; then
    echo "Another update is already running." >&2
    exit 0
fi

PREVIOUS_REF=""
PREVIOUS_VERSION=""
CHECKED_OUT=false

finish() {
    exit_code=$?

    if [ "$exit_code" -ne 0 ]; then
        if [ "$CHECKED_OUT" = true ] && [ -n "$PREVIOUS_REF" ]; then
            log "Rolling back source to $PREVIOUS_REF"
            git -c advice.detachedHead=false checkout --quiet "$PREVIOUS_REF" >> "$LOG_FILE" 2>&1 || true

            if [ -n "$PREVIOUS_VERSION" ]; then
                printf '%s\n' "$PREVIOUS_VERSION" > VERSION
            else
                rm -f VERSION
            fi
        fi

        write_status failed "${CURRENT_STEP:-Pembaruan}" "Pembaruan gagal. Lihat log untuk detail."
        [ "$DRY_RUN" = true ] || rm -f "$STATE_DIR/request.json"
        log "Update to $TAG failed (exit $exit_code)"
    fi

    rmdir "$LOCK_DIR" 2>/dev/null || true
}

trap finish EXIT
trap 'exit 130' INT TERM

STARTED_AT=$(now)

if [ "$DRY_RUN" = false ]; then
    : > "$LOG_FILE"
    chmod 0666 "$LOG_FILE" 2>/dev/null || true
fi

step() {
    CURRENT_STEP=$1
    write_status running "$1"
    log "== $1"
}

if ! printf '%s' "$TAG" | grep -Eq "$SEMVER_REGEX"; then
    CURRENT_STEP="Validasi versi"
    log "Invalid tag: $TAG"
    exit 1
fi

COMPOSE=$(detect_compose)

if [ -z "$COMPOSE" ]; then
    CURRENT_STEP="Deteksi compose"
    log "Neither 'podman compose' nor 'docker compose' is available. Set COMPOSE_CMD."
    exit 1
fi

step "Mengambil tag dari GitHub"
run git fetch --tags --force origin
run git rev-parse --verify --quiet "refs/tags/$TAG^{commit}"

step "Memeriksa working tree"
if [ "$DRY_RUN" = false ] && [ -n "$(git status --porcelain --untracked-files=no -- . ':(exclude)VERSION')" ]; then
    log "Working tree has local changes; refusing to update. Commit or stash them first."
    git status --short >> "$LOG_FILE" 2>&1 || true
    exit 1
fi

step "Membuat backup data (pre-update)"
# shellcheck disable=SC2086
run $COMPOSE --profile prod exec -T app php artisan backup:create --prefix=pre-update

step "Checkout $TAG"
PREVIOUS_REF=$(git symbolic-ref --quiet --short HEAD 2>/dev/null || git rev-parse HEAD)
PREVIOUS_VERSION=$(cat VERSION 2>/dev/null || true)
CHECKED_OUT=true
run git -c advice.detachedHead=false checkout --quiet "tags/$TAG"

if [ "$DRY_RUN" = false ]; then
    printf '%s\n' "$TAG" > VERSION
fi

step "Build image (composer, React & Vue)"
# shellcheck disable=SC2086
run $COMPOSE --profile prod build

# From here on the new code is live; a failure must not roll the source back
# underneath running containers.
CHECKED_OUT=false

step "Menjalankan ulang container"
# shellcheck disable=SC2086
run $COMPOSE --profile prod up -d

step "Migrasi database"
# shellcheck disable=SC2086
run $COMPOSE --profile prod exec -T app php artisan migrate --force --no-interaction
# shellcheck disable=SC2086
run $COMPOSE --profile prod exec -T app php artisan optimize --no-interaction
# shellcheck disable=SC2086
run $COMPOSE --profile prod exec -T app php artisan faces:warm --no-interaction

[ "$DRY_RUN" = true ] || rm -f "$STATE_DIR/request.json"
write_status success "Selesai" "Aplikasi diperbarui ke $TAG."
log "Update to $TAG finished"
