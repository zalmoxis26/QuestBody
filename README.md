# QuestBody

Entrenamiento RPG: convierte tus registros de actividad física en el progreso de un avatar.

**Estado:** fase 2, bloque de rutina y biblioteca en desarrollo. Registro, acceso, perfil y editor de avatar estático implementados. El catálogo inicial y la asignación de tres misiones diarias, el inicio y la recuperación de sesión están implementados. El registro de series en tarjetas desplegables y el motor inicial de premios están implementados, validados en CI. Inventario, equipamiento, medallas e historial reciente están implementados, validados en CI. El visor Three.js original provisional está integrado, con retrato 2D de respaldo. Ver [PLAN.md](PLAN.md).

## Stack

- PHP 8.4+, Composer 2 y Laravel 13.
- Starter kit oficial de Laravel para React 19, TypeScript, Inertia 3, Tailwind CSS 4 y Vite (Vite Plus).
- Three.js 0.180.0, cargado de forma diferida con React. No requiere modelos externos ni CDN.
- MySQL 8.4 (InnoDB, utf8mb4); SQLite para pruebas y desarrollo rápido.
- Fortify para acceso por sesión y registro; Wayfinder para las rutas tipadas.
- Node.js 24 y npm 11 solo en desarrollo o compilación del frontend.

## Instalación local

1. Clona el repositorio y entra en él. Habilita PHP con las extensiones de Laravel, incluyendo PDO MySQL, PDO SQLite, mbstring, XML, OpenSSL, curl, ZIP y fileinfo.
2. Crea una base vacía `questbody` en MySQL con un usuario dedicado y permisos sobre esa base (no uses root para la aplicación).
3. Ejecuta:

```bash
composer install
cp .env.example .env
php artisan key:generate
```

4. Edita `.env` con tu conexión MySQL; no subas el archivo a Git. El ejemplo configura español y UTF-8. PHP y la conexión MySQL trabajan en UTC.
5. Instala los recursos y migra:

```bash
php artisan migrate --seed
npm ci
npm run build
php artisan serve
```

Abre http://127.0.0.1:8000. Para trabajar con recarga automática ejecuta `npm run dev` en otra terminal, con el servidor Laravel en ejecución.

### SQLite (alternativa local)

En `.env` cambia `DB_CONNECTION=sqlite` y `DB_DATABASE` por la ruta absoluta a `database/database.sqlite`. Crea ese archivo vacío (p. ej. `touch database/database.sqlite`), luego migra. No reutilices datos de producción.

### Producción sin Node

Construye el frontend en local o en CI:

```bash
npm ci
npm run build
```

Publica `public/build` junto a la aplicación; en el servidor usa `composer install --no-dev --optimize-autoloader`, configura un `.env` privado con `APP_ENV=production`, `APP_DEBUG=false`, HTTPS, correo y credenciales reales, y ejecuta `php artisan migrate --force`. El document root es `public/`. No hace falta ejecutar Node en producción. No se activa SSR en esta fase.

## Primer recorrido y rutas

- `GET /` inicio de QuestBody.
- `/register`, `/login`, `POST /logout`: funcionalidades del starter kit.
- `GET /jugar` (alias compatible `/dashboard`): Inertia selecciona el paso pendiente. Después del perfil, se abre el editor del avatar; una vez guardado, se llega a la pantalla del personaje.
- `PUT /juego/perfil`: petición JSON autenticada, con cookie de sesión y CSRF. Recibe `alias`, `goal` (fuerza/resistencia/bienestar), `timezone` IANA y `unit` (kg/lb). Devuelve `profile`, `next_step`, `local_date` y `expires_at` en UTC. No acepta identificadores de propietario para seleccionar la cuenta. Devuelve 401 sin sesión o 422 para campos inválidos.

- `PUT /juego/avatar`: JSON autenticado con `base_key`, `skin_key` y `shirt_key` del catálogo servido por Laravel. Devuelve `avatar` (incluido `wrist_item_code`) y `next_step`. Requiere un perfil; campos adicionales o claves desconocidas reciben 422. La edición no otorga ni cambia accesorios.

- `GET /juego/hoy`: devuelve las misiones del día local sin crearlas. `POST /juego/misiones/hoy` asigna tres misiones de forma repetible. `POST /juego/misiones/{id}/sesion` abre o recupera la sesión, sin duplicarla. No reciben campos de jugador, fecha ni recompensa. Al cambiar de día se cierra la misión incompleta y se preservan sus series. La interfaz permite registrar series en cada acordeón. `POST /juego/sesiones/{id}/series` recibe request_id (UUID), position, reps, load y unit; devuelve la misión actualizada, progreso y recompensa si se completó. El UUID evita duplicados. La tercera serie otorga 60 XP, Fuerza +1 y, una sola vez, la medalla Primer hierro y las vendas violetas.

- `GET /juego/progreso`: devuelve experiencia, nivel, Fuerza, catálogo de accesorios y medallas con sus desbloqueos, apariencia y las 15 misiones más recientes con series y XP acreditada. Los datos de progreso e inventario se limitan a la cuenta autenticada.
- `PUT /juego/avatar/munecas`: recibe exclusivamente `item_code` (clave de objeto propio de la ranura wrist o null para retirar). Devuelve la apariencia actualizada; 403 si no posee el objeto, 422 si la petición es inválida y 409 si falta completar el alta. Equipar o retirar no cambia XP ni premios.

La zona se confirma en la interfaz y deja de ser editable cuando existe una misión. La fecha civil y la siguiente medianoche se calculan en el servidor, respetando los cambios de horario. Para el MVP no se exige verificar el correo antes de crear el perfil; se preservan las funciones de verificación y recuperación de Fortify. Configura un servicio de correo antes del despliegue.

## Rutina semanal y biblioteca

La lista de ejercicios de Hoy es independiente de las tres misiones y se puede editar por grupo muscular con búsqueda. Cada misión diaria completada acredita 60 XP; cada serie extra 10 XP y cada minuto de cardio, movilidad o coordinación 1 XP (máximo 60 por registro). Se puede eliminar una serie o actividad y se recalculan XP y recompensas. Los sonidos se pueden silenciar desde la barra de experiencia. El nivel máximo es 50; el XP total sigue acumulándose.

En Entrenar se puede editar y guardar un calendario de lunes a domingo, dejando días libres. El ejemplo se puede restaurar; la rutina no modifica las tres misiones de Hoy. La biblioteca permite buscar y filtrar 33 ejercicios por categoría y consultar instrucciones y alternativas. Las actividades de cardio, movilidad y coordinación se registran por minutos; cada 10 minutos acumulados suma un punto RPG de su tipo, con XP adicional según la duración. Constancia cuenta días distintos de actividad. Progreso muestra rangos y nuevas medallas, incluyendo creación de avatar.

- `GET /juego/rutina`: catálogo, semana guardada y predeterminada, día local, últimos 20 registros de minutos.
- `PUT /juego/rutina`: `week`, lista de siete listas de códigos de ejercicios (lunes a domingo), hasta diez por día, sin duplicados en el mismo día.
- `POST /juego/actividades`: `exercise_code`, `minutes` (1–240), `request_id` UUID. También admite series de fuerza con `reps`, `load` y `unit`; reintentos idénticos no duplican registros. `DELETE /juego/actividades/{id}` elimina un registro. `DELETE /juego/sesiones/{session}/series/{set}` corrige una serie de misión. `PUT /juego/entrenamiento/hoy` guarda los códigos seleccionados para hoy.
- Las estadísticas y medallas se calculan en servidor; no representan mediciones clínicas. La rotación dinámica, metas aeróbicas con XP, cumplimiento semanal histórico y la evolución visual avanzada quedan pendientes.

Actualizar Codespace existente sin borrar progreso:

```bash
php artisan migrate
php artisan db:seed --class=GameContentSeeder
npm run build
```

## Persistencia

La migración `2026_12_31_000000_create_questbody_tables.php` contiene las 12 tablas del juego definidas en el plan. Las relaciones Eloquent son:

- Usuario → jugador (1:1), jugador → avatar (1:1), misiones, inventario y medallas (1:N).
- Plantilla → ejercicio (N:1); misión → plantilla, ejercicio y jugador (N:1).
- Misión → sesión y transacción XP (1:1); sesión → series ordenables por posición.
- Medalla → objeto; jugador → registros de medallas e inventario con unicidad por objeto.

Las metas positivas, asignaciones únicas por jugador, fecha y plantilla, pago único y UUID/posición por sesión están protegidos por restricciones SQL. Los recursos no se exponen por identificadores hasta que existan sus políticas y operaciones. La finalización transaccional forma parte del registro de series; la comprobación de inventario al equipar se ejecuta en el servidor.

La reversión elimina las tablas en orden inverso de dependencia. `migrate:rollback` puede borrar datos; úsalo solamente en una base desechable. El seeder incorpora el ejercicio `pendulum_squat`, la plantilla `iron_legs`, el objeto `violet_wraps` y la medalla `first_iron` sin crear cuentas. En una base ya existente, ejecuta `php artisan db:seed --force` para añadirlos sin borrar el progreso.

## Avatar 3D

La primera escena usa geometría original procedural con jerarquía de brazos y muñecas, materiales, gimnasio e iluminación. La apariencia y el equipamiento se toman de Laravel, y la celebración se activa solamente después de una recompensa nueva confirmada. El usuario puede girar el personaje arrastrando o con las flechas del teclado, centrarlo o elegir el retrato 2D. Si WebGL no está disponible, se conserva el retrato y las misiones siguen operativas. No hay cambios de esquema. Tras actualizar una copia existente ejecuta `npm ci` y `npm run build`. El modelo GLB definitivo y la verificación móvil física quedan pendientes.

## Pruebas

```bash
npm run build
npm run types:check
php artisan test
```

PHPUnit usa SQLite en memoria de forma predeterminada; el workflow de GitHub verifica además MySQL en una base exclusivamente de pruebas. Para ejecutarlo manualmente sobre MySQL, define las variables `DB_CONNECTION=mysql`, `DB_DATABASE=questbody_test` y las credenciales de una **base desechable**, ya que las pruebas reinician su esquema.

## Origen de la base

Starter kit oficial [laravel/react-starter-kit](https://github.com/laravel/react-starter-kit), árbol `84a528fc23936ad091a42c5b3a6b6edb43b1f9bb` (licencia MIT declarada en su composer.json), adaptado a QuestBody. El retrato estático CSS y el esquema PNG de la máquina son recursos originales de QuestBody. El esquema es una referencia visual provisional; una fotografía autorizada y los modelos 3D quedan pendientes. Ver `public/game/ASSETS.md`.

## Vista previa desde celular con GitHub Codespaces

Si no tienes computadora, abre el navegador del teléfono e inicia un Codespace para esta rama:

https://github.com/codespaces/new?repo=zalmoxis26%2FQuestBody&ref=feat%2Fphase-1-foundation

Toca **Create codespace**. El primer arranque instala PHP 8.4, Node 24 y dependencias, configura SQLite, carga el catálogo inicial y compila React. Laravel sirve ambos en un solo origen por el puerto privado 8000, que GitHub abre en el navegador. Los pasos completos están en [.devcontainer/README.md](.devcontainer/README.md). El contenedor necesita Codespaces habilitado para tu cuenta; el uso está sujeto a la cuota de GitHub.
