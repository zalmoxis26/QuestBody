#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/QuestBody
mkdir -p /tmp/questbody

if ! test -f artisan; then
  echo "Laravel no está en /workspaces/QuestBody."
  pwd
  exit 1
fi

if curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1; then
  exit 0
fi

nohup php artisan serve --host=0.0.0.0 --port=8000 >/tmp/questbody/laravel.log 2>&1 </dev/null &
server_pid=$!

for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1; then
    echo "QuestBody Laravel listo en el puerto 8000."
    exit 0
  fi
  if ! kill -0 "$server_pid" 2>/dev/null; then
    echo "Laravel terminó antes de estar listo."
    cat /tmp/questbody/laravel.log
    exit 1
  fi
  sleep 1
done

echo "Laravel no respondió en 60 segundos."
cat /tmp/questbody/laravel.log
exit 1
