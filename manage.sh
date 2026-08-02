#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

rcli() {
  docker compose exec -T redis redis-cli "$@"
}

usage() {
  cat <<EOF
usage: ./manage.sh <command>

  up               build and start api + redis
  down             stop everything
  logs [service]   tail logs (api, redis, or all)
  rooms            list known rooms with message counts
  purge <room>     delete one room's messages
  purge-all        delete ALL chat data (asks for confirmation)
  redis-cli        open an interactive redis-cli in the container
EOF
  exit 1
}

cmd="${1:-}"
case "$cmd" in
  up)
    docker compose up --build -d
    ;;
  down)
    docker compose down
    ;;
  logs)
    docker compose logs -f "${2:-}"
    ;;
  rooms)
    rooms=$(rcli SMEMBERS chat:rooms)
    if [ -z "$rooms" ]; then
      echo "no rooms"
      exit 0
    fi
    while IFS= read -r room; do
      # </dev/null so docker exec doesn't eat the loop's stdin
      count=$(rcli LLEN "chat:room:$room" < /dev/null)
      printf '%-32s %s messages\n' "$room" "$count"
    done <<< "$rooms"
    ;;
  purge)
    room="${2:?usage: ./manage.sh purge <room>}"
    rcli DEL "chat:room:$room" > /dev/null
    rcli SREM chat:rooms "$room" > /dev/null
    echo "purged room '$room'"
    ;;
  purge-all)
    read -r -p "This deletes ALL chat data. Type yes to continue: " confirm
    if [ "$confirm" != "yes" ]; then
      echo "aborted"
      exit 1
    fi
    keys=$(rcli --scan --pattern 'chat:*')
    while IFS= read -r key; do
      [ -n "$key" ] && rcli DEL "$key" < /dev/null > /dev/null
    done <<< "$keys"
    echo "all chat data purged"
    ;;
  redis-cli)
    docker compose exec redis redis-cli
    ;;
  *)
    usage
    ;;
esac
