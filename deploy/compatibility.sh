#!/usr/bin/env sh
# File modes and object IDs for host-side files and explicit data migrations.
set -eu
files=$(git ls-tree -r HEAD -- compose.app.yml docker-compose.yml docker-compose.gateway.yml docker-compose.preview.yml deploy scripts/data.mjs)
printf '%s\n' "$files" | git hash-object --stdin
