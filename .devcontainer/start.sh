#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/QuestBody
mkdir -p /tmp/questbody

if [[ ! -f artisan ]]; then
  echo "No encuentro Laravel en /workspaces/QuestBody."
  exit 1
fi

# Vite must advertise the HTTPS forwarded hostname to the phone's browser.
if [[ -z "${CODESPACE_NAME:-}" ]]; then
  echo "CODESPACE_NAME no está definido; no puedo construir la URL HTTPS de Vite."
  exit 1
fi
export CODESPACE_NAME

if ! curl -fsS http://127.0.0.1:5173/@vite/client >/dev/null 2>&1; then
  nohup npm run dev -- --host 0.0.0.0 --port 5173 --strictPort >/tmp/questbody/vite.log 2>&1 </dev/null &
  vite_pid=$!
else
  vite_pid=""
fi

if ! curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1; then
  nohup php artisan serve --host=0.0.0.0 --port=8000 >/tmp/questbody/laravel.log 2>&1 </dev/null &
  laravel_pid=$!
else
  laravel_pid=""
fi

for _ in $(seq 1 60); do
  laravel_ready=0
  vite_ready=0
  curl -fsS http://127.0.0.1:8000/up >/dev/null 2>&1 && laravel_ready=1 || true
  curl -fsS http://127.0.0.1:5173/@vite/client >/dev/null 2>&1 && vite_ready=1 || true

  if [[ "$laravel_ready" -eq 1 && "$vite_ready" -eq 1 ]]; then
    echo "Laravel y Vite están listos. Abre el puerto 8000."
    exit 0
  fi

  if [[ -n "$vite_pid" ]] && ! kill -0 "$vite_pid" 2>/dev/null; then
    echo "Vite terminó antes de estar listo."
    cat /tmp/questbody/vite.log
    exit 1
  fi
  if [[ -n "$laravel_pid" ]] && ! kill -0 "$laravel_pid" 2>/dev/null; then
    echo "Laravel terminó antes de estar listo."
    cat /tmp/questbody/laravel.log
    exit 1
  fi
  sleep 1
done

echo "Los servidores no respondieron en 60 segundos."
cat /tmp/questbody/laravel.log /tmp/questbody/vite.log 2>/dev/null || true
exit 1
