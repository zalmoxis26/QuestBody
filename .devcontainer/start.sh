#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/QuestBody
mkdir -p /tmp/questbody

if [[ ! -f artisan ]]; then
  echo "No encuentro Laravel en /workspaces/QuestBody."
  exit 1
fi

# Use the compiled Vite manifest over the same-origin Laravel port.
# A public/hot file makes Laravel send the browser to Vite's dev host,
# which is not needed for the mobile preview and can leave Inertia blank.
rm -f public/hot
if [[ ! -f public/build/manifest.json ]]; then
  npm run build
fi

if ! curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1; then
  nohup php artisan serve --host=0.0.0.0 --port=8000 >/tmp/questbody/laravel.log 2>&1 </dev/null &
  server_pid=$!
else
  server_pid=""
fi

for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1; then
    echo "QuestBody listo en el puerto 8000 con React compilado."
    exit 0
  fi
  if [[ -n "$server_pid" ]] && ! kill -0 "$server_pid" 2>/dev/null; then
    echo "Laravel terminó antes de estar listo."
    cat /tmp/questbody/laravel.log
    exit 1
  fi
  sleep 1
done

echo "Laravel no respondió en 60 segundos."
cat /tmp/questbody/laravel.log 2>/dev/null || true
exit 1
