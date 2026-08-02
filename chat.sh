#!/usr/bin/env bash
# Tiny terminal chat client. Type a message and hit enter to send it.
# Commands:
#   /room <name>     switch room
#   /create <name>   create a room (needs ADMIN_PASSWORD below)
#   /fetch [n]       reload the last n messages (default 20)
#   /quit            exit
# Pressing enter on an empty line refreshes the room.
set -uo pipefail

# ---- edit these (or set them as env vars before running) ----
API="${API:-http://localhost:3001}"
ROOM="${ROOM:-helloworld}"
NAME="${NAME:-}"                        # optional display name, empty = anonymous
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"    # only needed for /create
# --------------------------------------------------------------

fetch() {
  echo "── $ROOM (last ${1:-20}) ──"
  curl -s "$API/fetch-chat?room=$ROOM&limit=${1:-20}" | node -e '
    let d = "";
    process.stdin.on("data", (c) => (d += c)).on("end", () => {
      let j;
      try { j = JSON.parse(d); } catch { console.log("bad response from server:", d); return; }
      if (j.error) { console.log("error:", typeof j.error === "string" ? j.error : JSON.stringify(j.error)); return; }
      if (j.messages.length === 0) { console.log("(no messages)"); return; }
      for (const m of j.messages.slice().reverse()) {
        const t = new Date(m.timestamp).toLocaleTimeString();
        const who = m.name ?? "anon";
        const imgs = m.imageLinks.length ? "  [" + m.imageLinks.join(" ") + "]" : "";
        console.log(`[${t}] ${who}: ${m.message}${imgs}`);
      }
    });'
}

send() {
  local body resp code
  body=$(node -e '
    const [room, name, msg] = process.argv.slice(1);
    const b = { room, message: msg };
    if (name) b.name = name;
    console.log(JSON.stringify(b));' "$ROOM" "$NAME" "$1")
  resp=$(curl -s -w $'\n%{http_code}' -X POST "$API/new-message" \
    -H 'Content-Type: application/json' -d "$body")
  code="${resp##*$'\n'}"
  if [ "$code" != "201" ]; then
    echo "send failed ($code): ${resp%$'\n'*}"
  fi
}

create_room() {
  if [ -z "$ADMIN_PASSWORD" ]; then
    echo "set ADMIN_PASSWORD at the top of this script (or as an env var) to create rooms"
    return
  fi
  curl -s -X POST "$API/admin/room" \
    -H "X-Admin-Password: $ADMIN_PASSWORD" \
    -H 'Content-Type: application/json' -d "{\"room\":\"$1\"}"
  echo
}

echo "connected to $API | room: $ROOM | name: ${NAME:-anon}"
echo "type /quit to exit, enter on an empty line to refresh"
echo "---"
fetch

while IFS= read -r -e -p "[$ROOM]> " line; do
  case "$line" in
    "")          fetch ;;
    /quit|/q)    break ;;
    /fetch)      fetch ;;
    /fetch\ *)   fetch "${line#/fetch }" ;;
    /room\ *)    ROOM="${line#/room }"; echo "--- switched to '$ROOM' ---"; fetch ;;
    /create\ *)  create_room "${line#/create }" ;;
    /*)          echo "unknown command: $line" ;;
    *)           send "$line"; fetch ;;
  esac
done
echo "bye"
