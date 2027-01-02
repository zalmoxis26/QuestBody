#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
project_dir=$(pwd -P)
log_dir=/tmp/questbody
mkdir -p "$log_dir"

if [[ ! -f artisan || ! -f .env ]]; then
    echo 'Falta artisan o .env. Ejecuta este comando en un Codespace con QuestBody configurado.' >&2
    exit 1
fi

if [[ -n "${CODESPACE_NAME:-}" ]]; then
    app_url="https://${CODESPACE_NAME}-8000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
    if grep -q '^APP_URL=' .env; then
        sed -i "s#^APP_URL=.*#APP_URL=${app_url}#" .env
    else
        printf '\nAPP_URL=%s\n' "$app_url" >> .env
    fi
    XDEBUG_MODE=off php artisan config:clear
fi

# La vista móvil utiliza los archivos compilados por Laravel, no el servidor de Vite.
if [[ -f public/hot ]]; then
    echo 'Desactivando la conexión al servidor Vite para esta vista previa.'
    rm -f public/hot
fi
if [[ ! -f public/build/manifest.json ]]; then
    echo 'Compilando la interfaz por primera vez...'
    npm run build
fi

# Artisan puede dejar un proceso hijo de PHP escuchando en el puerto.
# Solo detenemos procesos PHP de este proyecto que sean Artisan o su servidor 8000.
while IFS= read -r pid; do
    [[ -n "$pid" ]] || continue
    process_dir=$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)
    [[ "$process_dir" == "$project_dir" ]] || continue
    args=()
    mapfile -d '' -t args < "/proc/$pid/cmdline" 2>/dev/null || continue
    [[ ${#args[@]} -gt 1 ]] || continue
    executable=${args[0]##*/}
    [[ "$executable" =~ ^php([0-9]+(\.[0-9]+)*)?$ ]] || continue
    stop=false
    if [[ "${args[1]##*/}" == artisan && "${args[2]:-}" == serve ]]; then
        stop=true
    else
        for ((i=1; i+1<${#args[@]}; i++)); do
            if [[ "${args[i]}" == -S && "${args[i+1]}" =~ ^(0\.0\.0\.0|127\.0\.0\.1|localhost|\[::\]):8000$ ]]; then
                stop=true
            fi
        done
    fi
    if [[ "$stop" == true ]]; then
        kill "$pid" 2>/dev/null || true
    fi
done < <(pgrep -u "$(id -u)" -f '[p]hp' || true)

# Dar tiempo a que el servidor anterior libere el puerto.
for _ in {1..20}; do
    if ! curl -fsS --max-time 1 http://127.0.0.1:8000/up >/dev/null 2>&1; then break; fi
    sleep 0.25
done
if curl -fsS --max-time 1 http://127.0.0.1:8000/up >/dev/null 2>&1; then
    echo 'El puerto 8000 ya está ocupado. Revisa el proceso que lo está usando.' >&2
    exit 1
fi

setsid env XDEBUG_MODE=off php artisan serve --no-reload --host=0.0.0.0 --port=8000 >"$log_dir/laravel.log" 2>&1 </dev/null &
server_pid=$!
for _ in {1..60}; do
    if curl -fsS --max-time 1 http://127.0.0.1:8000/up >/dev/null 2>&1; then
        echo 'QuestBody está listo. Abre Puertos → 8000 en tu Codespace.'
        [[ -z "${app_url:-}" ]] || echo "$app_url"
        exit 0
    fi
    if ! kill -0 "$server_pid" 2>/dev/null; then
        echo 'No se pudo iniciar Laravel. Últimos mensajes:' >&2
        tail -n 30 "$log_dir/laravel.log" >&2
        exit 1
    fi
    sleep 1
done
echo 'Laravel no respondió. Revisa /tmp/questbody/laravel.log.' >&2
exit 1
