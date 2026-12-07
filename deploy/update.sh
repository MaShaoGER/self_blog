#!/usr/bin/env sh
# BLOG_DEPLOY_CONFIG=/etc/self_blog/deploy.env sh deploy/update.sh [--rollback|--no-pull|--auto|--image IMAGE]
set -eu
umask 077
fail() { echo "$*" >&2; exit 1; }
action=${1:-update}
case "$action" in
  update|--rollback|--no-pull|--auto) [ "$#" -le 1 ] || fail '参数过多。' ;;
  --image) [ "$#" -eq 2 ] || fail '--image 需要完整的镜像摘要。' ;;
  *) fail '用法：update.sh [--rollback|--no-pull|--auto|--image IMAGE]' ;;
esac
[ -n "${BLOG_DEPLOY_CONFIG:-}" ] && [ -f "$BLOG_DEPLOY_CONFIG" ] || fail '请设置外部 BLOG_DEPLOY_CONFIG。'
# Administrator-owned shell configuration, never user-uploaded content.
set -a
. "$BLOG_DEPLOY_CONFIG"
set +a
: "${BLOG_REPO_DIR:?}" "${BLOG_ENV_FILE:?}" "${BLOG_HOST_DATA_DIR:?}"
cd "$BLOG_REPO_DIR"
BLOG_REPO_DIR=$(pwd -P)
BLOG_STATE_DIR=${BLOG_STATE_DIR:-../self_blog-state}
BLOG_DEPLOY_MODE=${BLOG_DEPLOY_MODE:-gateway}
BLOG_COMPOSE_PROJECT_NAME=${BLOG_COMPOSE_PROJECT_NAME:-self-blog}
BLOG_GIT_REMOTE=${BLOG_GIT_REMOTE:-origin}
BLOG_GIT_BRANCH=${BLOG_GIT_BRANCH:-main}
registry_image=ghcr.io/mashaoger/self_blog
case "$BLOG_DEPLOY_MODE" in
  gateway) mode_file=docker-compose.gateway.yml ;;
  preview) mode_file=docker-compose.preview.yml ;;
  https) mode_file=docker-compose.yml ;;
  *) fail 'BLOG_DEPLOY_MODE 必须为 gateway、preview 或 https。' ;;
esac
case "${BLOG_DEPLOY_HEALTH_URL:-}" in
  '') [ -z "${BLOG_DEPLOY_HEALTH_CA_FILE:-}" ] || fail '设置 CA 文件时需要同时设置 HTTPS 探活地址。' ;;
  https://*/healthz) command -v curl >/dev/null 2>&1 || fail 'HTTPS 探活需要 curl。' ;;
  *) fail 'BLOG_DEPLOY_HEALTH_URL 必须是 HTTPS 站点的 /healthz 地址。' ;;
esac
[ -z "${BLOG_DEPLOY_HEALTH_CA_FILE:-}" ] || [ -r "$BLOG_DEPLOY_HEALTH_CA_FILE" ] || fail '无法读取 HTTPS 探活 CA 文件。'
[ -f "$BLOG_ENV_FILE" ] || fail '运行环境文件不存在。'
[ -d "$BLOG_HOST_DATA_DIR/posts" ] && [ -d "$BLOG_HOST_DATA_DIR/uploads" ] || fail '外部数据需要 posts 和 uploads 目录。'
BLOG_HOST_DATA_DIR=$(cd "$BLOG_HOST_DATA_DIR" && pwd -P)
BLOG_ENV_FILE=$(cd "$(dirname "$BLOG_ENV_FILE")" && pwd -P)/$(basename "$BLOG_ENV_FILE")
case "$BLOG_HOST_DATA_DIR/" in "$BLOG_REPO_DIR/"*) fail '数据必须位于仓库外。' ;; esac
case "$BLOG_ENV_FILE" in "$BLOG_REPO_DIR/"*) fail '运行环境必须位于仓库外。' ;; esac
mkdir -p "$BLOG_STATE_DIR"
BLOG_STATE_DIR=$(cd "$BLOG_STATE_DIR" && pwd -P)
case "$BLOG_STATE_DIR/" in "$BLOG_REPO_DIR/"*) fail '部署状态必须位于仓库外。' ;; esac
export BLOG_HOST_DATA_DIR BLOG_ENV_FILE BLOG_STATE_DIR
lock="$BLOG_STATE_DIR/.update-lock"
mkdir "$lock" 2>/dev/null || fail '已有部署运行；确认无进程后才可删除 .update-lock。'
cleanup() { rmdir "$lock" 2>/dev/null || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git rev-parse --verify HEAD >/dev/null
[ -z "$(git status --porcelain)" ] || fail '仓库存在未提交修改，请先处理。'
compose() { docker compose --project-name "$BLOG_COMPOSE_PROJECT_NAME" --env-file "$BLOG_ENV_FILE" -f "$mode_file" "$@"; }
start_image() {
  compose up --wait --wait-timeout 180 --no-build && compose exec -T blog node scripts/healthcheck.mjs
}
check_entry() {
  [ -n "${BLOG_DEPLOY_HEALTH_URL:-}" ] || return 0
  if [ -n "${BLOG_DEPLOY_HEALTH_CA_FILE:-}" ]; then
    set -- --cacert "$BLOG_DEPLOY_HEALTH_CA_FILE"
  fi
  if result=$(curl -q --fail --silent --show-error --globoff --proto '=https' \
    --connect-timeout 3 --max-time 6 --retry 2 --retry-connrefused --max-filesize 1024 \
    --write-out '\n%{http_code}' "$@" --url "$BLOG_DEPLOY_HEALTH_URL") &&
    [ "$result" = "$(printf '%s\n200' '{"status":"healthy"}')" ]; then
    return 0
  fi
  echo 'HTTPS 入口未返回预期的健康响应。' >&2
  return 1
}
is_registry_image() {
  case "$1" in "$registry_image"@sha256:*) ;; *) return 1 ;; esac
  digest_value=${1##*:}
  [ "${#digest_value}" -eq 64 ] || return 1
  case "$digest_value" in *[!0123456789abcdef]*) return 1 ;; esac
}
record_image() {
  printf '%s\n' "$2" > "$BLOG_STATE_DIR/$1.tmp"
  mv "$BLOG_STATE_DIR/$1.tmp" "$BLOG_STATE_DIR/$1"
}
block_image() {
  is_registry_image "$1" || return 0
  mkdir -p "$BLOG_STATE_DIR/blocked-images"
  printf '%s\n' "$2" > "$BLOG_STATE_DIR/blocked-images/${1##*:}"
}

old_image=
[ ! -f "$BLOG_STATE_DIR/current-image" ] || old_image=$(cat "$BLOG_STATE_DIR/current-image")
pending="$BLOG_STATE_DIR/pending-image"
if [ -s "$pending" ]; then
  interrupted=$(cat "$pending")
  if [ "$interrupted" != "$old_image" ]; then
    [ -n "$old_image" ] || fail '无法恢复中断的更新，缺少此前镜像。'
    block_image "$interrupted" interrupted
    BLOG_IMAGE=$old_image
    export BLOG_IMAGE
    start_image && check_entry || fail '中断后的恢复失败，请检查运行容器。'
    echo "已从中断的更新恢复：$old_image"
  fi
  rm "$pending"
fi

case "$action" in
  --rollback)
    [ -s "$BLOG_STATE_DIR/previous-image" ] || fail '没有可回退镜像。'
    new_image=$(cat "$BLOG_STATE_DIR/previous-image")
    ;;
  --auto|--image)
    [ -n "$old_image" ] || fail '请先登记已运行镜像，确保可回退。'
    if [ "$action" = --auto ]; then
      digest=$(docker buildx imagetools inspect "$registry_image:main" --format '{{.Manifest.Digest}}')
      new_image="$registry_image@$digest"
    else
      new_image=$2
    fi
    is_registry_image "$new_image" || fail '镜像必须是该博客 GHCR 仓库的完整 SHA-256 摘要。'
    [ "$new_image" != "$old_image" ] || exit 0
    if [ "$action" = --auto ] && [ -f "$BLOG_STATE_DIR/blocked-images/${new_image##*:}" ]; then
      exit 0
    fi
    docker image inspect "$old_image" >/dev/null || fail '此前镜像需要保留在本机。'
    docker pull "$new_image"
    local_config=$(sh deploy/compatibility.sh)
    image_config=$(docker image inspect "$new_image" --format '{{ index .Config.Labels "io.github.mashaoger.self-blog.deploy-config" }}')
    if [ "$local_config" != "$image_config" ]; then
      if [ "$action" = --auto ]; then block_image "$new_image" host-config; fi
      fail "镜像与宿主机部署文件不匹配，请核对该版本的部署文件后手动更新：$new_image"
    fi
    ;;
  *) new_image= ;;
esac

BACKUP_REQUIRE_NEW=1 BACKUP_DIR="$BLOG_STATE_DIR/backups" sh deploy/backup.sh
if [ -z "$new_image" ]; then
  if [ "$action" != --no-pull ]; then
    git fetch "$BLOG_GIT_REMOTE" "$BLOG_GIT_BRANCH"
    git merge --ff-only FETCH_HEAD
  fi
  commit=$(git rev-parse --verify HEAD)
  # A rebuild of the same commit must preserve its previously running image.
  new_image="self-blog:$commit-$(date +%Y%m%d%H%M%S)-$$"
  docker build --build-arg "NPM_REGISTRY=${NPM_REGISTRY:-https://registry.npmjs.org}" -t "$new_image" .
fi
BLOG_IMAGE=$new_image
export BLOG_IMAGE
docker image inspect "$BLOG_IMAGE" >/dev/null
case "$action" in
  --auto|--image|--rollback) record_image pending-image "$new_image" ;;
esac
if ! start_image || ! check_entry; then
  block_image "$new_image" unhealthy
  if [ -n "$old_image" ]; then
    BLOG_IMAGE=$old_image
    export BLOG_IMAGE
    if start_image && check_entry; then
      rm -f "$pending"
      echo '部署失败，已恢复此前镜像。' >&2
    else
      echo '部署失败，恢复也失败；请检查容器日志和外部备份。' >&2
    fi
  else
    echo '首次部署失败，没有已记录镜像可恢复。' >&2
  fi
  exit 1
fi
if [ -n "$old_image" ] && [ "$old_image" != "$new_image" ]; then
  record_image previous-image "$old_image"
fi
if [ "$action" = --rollback ]; then
  block_image "$old_image" manual-rollback
fi
record_image current-image "$new_image"
rm -f "$pending"
if is_registry_image "$new_image"; then
  rm -f "$BLOG_STATE_DIR/blocked-images/${new_image##*:}"
fi
echo "部署完成：$new_image（$BLOG_COMPOSE_PROJECT_NAME）"
