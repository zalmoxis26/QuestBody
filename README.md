# QuestBody

Entrenamiento RPG: convierte tus registros de actividad física en el progreso de un avatar.

QuestBody conecta el calendario semanal con las misiones diarias. Incluye avatar 3D con respaldo 2D, registro de fuerza y actividades por tiempo, inventario, estadísticas, medallas e historial. Ver [PLAN.md](PLAN.md).

## Equipo de nivel

Ejecuta `php artisan db:seed --class=GameContentSeeder` para actualizar el catálogo. En Inventario → Equipo hay 20 accesorios de nivel además de las vendas violetas. Al consultar el inventario o equipar una pieza se registran los desbloqueos alcanzados, que se conservan en la cuenta. Se usa un accesorio de muñecas a la vez. La portada permite pausar la animación y avanzar los mensajes manualmente.

## Calendario

En Entrenar → Calendario puedes recorrer los meses, elegir una fecha y guardar su propia lista o un descanso. «Usar semana base» elimina la excepción. La plantilla semanal se mantiene para los demás días. Se respeta la zona horaria del perfil. Las fechas pasadas son de consulta. El indicador verde requiere al menos un registro de trabajo por ejercicio programado. Un círculo discontinuo indica avance parcial. Los calentamientos y registros eliminados no cuentan. Para fechas anteriores a la incorporación del calendario, la plantilla disponible sirve de referencia.

## Modo gimnasio

Desde Entrenar, abre **Modo gimnasio** para seguir exclusivamente la rutina programada para hoy y registrar series con una interfaz compacta, sin el avatar 3D. Las series se guardan como rutina, sin crear adicionales ni completar misiones. Antes de empezar se muestra la última visita completa de cada ejercicio (incluidas las series extra y de misión, con sus unidades originales); los registros sin sesión se agrupan por día. Puedes copiar cualquier serie, editar peso y repeticiones, o registrar minutos. Se proponen valores anteriores, nunca un aumento de carga automático. El descanso configurable, los registros, XP y recompensas son los mismos del resto del juego. Salir de la vista no termina la sesión; usa Finalizar para ver su resumen y luego celebrar las medallas.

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

- `GET /juego/hoy` consulta sin crear misiones. `POST /juego/misiones/hoy` sincroniza hasta tres según la fecha local y devuelve el vencimiento incluso en descanso. `POST /juego/misiones/{id}/sesion` abre o recupera la sesión. El servidor determina jugador, fecha y recompensa.
- `POST /juego/sesiones/{id}/series` recibe `request_id` (UUID), `position` y los datos del registro. Envía `reps`, `load` y `unit` para fuerza o únicamente `minutes` para actividades por tiempo. Repetir la misma solicitud no duplica XP. La primera misión de fuerza completada desbloquea Primer hierro y las vendas violetas.
- `GET /juego/progreso`: devuelve experiencia, nivel, Fuerza, catálogo de accesorios y medallas con sus desbloqueos, apariencia y las 15 misiones más recientes con series y XP acreditada. Los datos de progreso e inventario se limitan a la cuenta autenticada.
- `PUT /juego/avatar/munecas`: recibe exclusivamente `item_code` (clave de objeto propio de la ranura wrist o null para retirar). Devuelve la apariencia actualizada; 403 si no posee el objeto, 422 si la petición es inválida y 409 si falta completar el alta. Equipar o retirar no cambia XP ni premios.

La zona se confirma en la interfaz y deja de ser editable cuando existe una misión. La fecha civil y la siguiente medianoche se calculan en el servidor, respetando los cambios de horario. Para el MVP no se exige verificar el correo antes de crear el perfil; se preservan las funciones de verificación y recuperación de Fortify. Configura un servicio de correo antes del despliegue.

## Entrenamiento y rutina semanal

En **Entrenar → Rutina semanal**, elige una plantilla de fuerza, resistencia o bienestar para dos a cinco días. Ajusta el borrador y guarda la semana. El calendario respeta los días vacíos. En cada día, Completar por grupo propone 4 o 6 ejercicios del músculo elegido, priorizando el último día anterior registrado para ese grupo (misiones y extras); si no existe, usa el día previo del plan personalizado o las sugerencias iniciales. Conserva los ya seleccionados y respeta el límite de 10 por día. Puedes combinar grupos, editar manualmente y guardar la semana. Los tres primeros ejercicios del día se convierten en misiones. Arrastra el asa de cada ejercicio o usa las flechas y guarda la semana. En Hoy también puedes ordenar las misiones y los extras directamente; el orden se guarda sin cambiar las series ni la XP. El buscador combina filtros por músculo y equipo. Las misiones que ya iniciaste conservan su lugar. Los demás ejercicios se pueden importar como extras. La biblioteca incluye 206 ejercicios y variantes, además de los que crees en tu cuenta.

En **Hoy** o **Entrenar**, pulsa **Iniciar** para agrupar registros y medir la duración. Si recargas, se recupera la sesión abierta. Abre un ejercicio para seleccionarlo y consultar su nombre en la sesión. Tras cada serie de fuerza, el descanso predeterminado es de 90 segundos. Selecciona una duración entre los botones rápidos, inicia un descanso manual, amplíalo 15 segundos o termínalo con Continuar. El servidor conserva el ejercicio actual, el temporizador y el tiempo efectivo de descanso para el resumen. El aviso sonoro depende de que el navegador mantenga activa la página y respeta el botón de silencio. Pulsa **Finalizar** para ver el resumen. También puedes registrar ejercicios sueltos.

- **Repetir** recupera la última carga y repeticiones o la duración anterior fuera de la sesión actual. El lápiz permite corregir registros. Los cambios recalculan volumen, récords y premios.
- **Tipo de serie y esfuerzo** permite registrar esfuerzo percibido (RPE) y repeticiones en reserva (RIR). Marca las superseries como A y B para descansar al terminar B. En una descendente, guarda cada bajada como una serie. Registra los calentamientos en extras. Suman volumen y XP pero quedan fuera de los récords.
- Cada misión paga 60 XP una vez al alcanzar 3 series de fuerza, 20 minutos de cardio o 10 minutos de movilidad o agilidad. Las series extra dan 10 XP y las actividades extra dan 1 XP por minuto hasta 60 XP por registro. El nivel máximo es 50 y la XP se sigue acumulando.
- La barra cuenta cada recompensa confirmada en el juego y en Modo gimnasio. El tramo verde indica la XP nueva. Al llenar la barra, los puntos restantes pasan al siguiente nivel. El botón de sonido silencia los pulsos y el aviso de ascenso. Con movimiento reducido se muestra directamente el resultado.

## Progreso y aventura

- **Rendimiento** compara semanas y meses. El periodo actual se compara con los días equivalentes del anterior. El volumen suma carga en kg por repeticiones, convirtiendo las libras. El mapa cuenta días por grupo muscular principal. Los récords muestran su historial y una estimación de 1RM cuando corresponde. Puedes consultar los resúmenes de las últimas 30 sesiones.
- **Cuerpo** registra peso en kg, medidas en cm y una foto opcional por fecha local. La aplicación prepara un JPEG y el servidor lo cifra en la base de datos. Solo la cuenta propietaria puede consultarlo. Conserva la clave de Laravel en un respaldo seguro. Regenerar `APP_KEY` sin conservar la clave anterior puede dejar las fotos ilegibles.
- **Retos** incluye un especial de movilidad, objetivos semanales y mensuales, un jefe de 6 misiones por semana y una temporada de 12 por trimestre. Reclama cada premio dentro de su periodo. La racha permite descansar los días libres de la rutina. **Medallas** reúne 86 medallas en 11 grupos, incluidas 3 secretas.
- **Inventario** separa Rangos, Marcos, Títulos y Equipo. Cada rango avanza de I a V según la XP total. El grado V entrega un marco y completa una medalla de ascenso. Los títulos de rango se actualizan automáticamente dentro de su rango. Leyenda V llega con 100 000 XP sin superar el nivel 50. Toca un marco o título para probarlo con tu retrato. Cada 10 XP de entrenamiento dan una moneda. Los retos aportan monedas adicionales. Si una corrección deja el saldo por debajo del gasto, se suspenden los artículos que ya no se pueden cubrir y se recuperan al reunir el saldo.

- **Compras:** cada artículo pagado concede de 5 a 25 XP (un punto por cada 5 monedas, con mínimo 5 y máximo 25). Las compras previas cuentan desde el historial. Las bonificaciones de tienda no generan monedas y se conceden una sola vez por artículo. Coleccionista y Tesoro invertido tienen siete grados cada una. Los regalos gratuitos y equipar o retirar cosméticos no cuentan como compras. Si una corrección suspende un artículo ya comprado, el historial de compras y su XP se conservan.

### Campana y regalos

- Al entrar por primera vez con un avatar, tu cuenta recibe 20 monedas y el título **Pionero**. También se aplica a cuentas existentes. Al guardar tu primer ejercicio nuevo en Hoy, la semana o la biblioteca, desbloqueas el marco **Aurora**. Equipa ambos en **Inventario → Tienda y títulos → Tus regalos**.
- Abre la campana para consultar misiones, retos por cobrar, nivel, medallas recientes y regalos. Tocar un aviso lo marca como leído y abre su sección. La lectura y el horario se guardan por cuenta. El contador se actualiza al entrar, volver a la pestaña y guardar cambios.
- En **Recordatorio** elige al entrar, 7 a. m., 5 p. m., 8 p. m. o desactivar. El horario se basa en la zona del perfil. Si hay misiones pendientes, el aviso llega dentro del juego a partir de esa hora. Con la aplicación cerrada se consulta al volver el mismo día. El envío de avisos push al teléfono sigue pendiente.
- Los efectos se silencian en la barra de XP. El navegador puede requerir un toque para iniciar el audio. Las animaciones respetan el ajuste de movimiento reducido. Planificar ejercicios conserva tu XP actual.

### Medallas que evolucionan

En **Progreso → Medallas** busca por nombre, objetivo o material. Filtra por grupo y por estado. Toca una medalla para explorar sus siete metas y escuchar cada sonido. El orden es **piedra → hierro → bronce → cobre → plata → oro → diamante**. El primer rango de El comienzo se gana con el avatar. Los siguientes se obtienen entrenando en días distintos.

El historial válido cuenta desde la primera visita. Una mejora muestra la medalla anterior y la nueva. Si superas varios rangos de golpe, se celebra el mayor. Si ganas varias medallas juntas, puedes avanzar o saltar las animaciones. Los avisos recientes abren el detalle. Al corregir o eliminar un registro, el rango se recalcula y se conserva el máximo ya celebrado por cuenta para evitar repeticiones. Las medallas conservan las reglas de XP y el nivel máximo 50.

### Operaciones autenticadas

- `GET /juego/rutina` devuelve catálogo, semanas guardada y predeterminada, día local, extras y últimos 100 registros. `PUT /juego/rutina` guarda siete listas de lunes a domingo, hasta diez códigos distintos por día. `PUT /juego/entrenamiento/hoy` actualiza los extras. `POST /juego/ejercicios` añade un ejercicio privado.
- `POST /juego/actividades` recibe código, UUID y datos de fuerza o minutos. Usa `PUT` o `DELETE` en `/juego/actividades/{id}` o `/juego/sesiones/{session}/series/{set}` para editar o eliminar.
- `PUT /juego/misiones/hoy/orden` guarda los identificadores ordenados de las misiones de la fecha local.
- `PUT /juego/entrenamientos/{id}/control` selecciona el ejercicio y ajusta o controla el descanso.
- `POST /juego/entrenamientos` inicia o recupera la sesión y `POST /juego/entrenamientos/{id}/fin` la cierra. `GET /juego/panel` reúne los resúmenes, las estadísticas, las medidas y los retos.
- `PUT /juego/medidas` guarda los campos enviados por fecha. El envío de `photo: null` retira la foto si se conservan medidas. `GET /juego/medidas/{id}/foto` devuelve la imagen privada y `DELETE /juego/medidas/{id}` borra el registro completo.
- `GET /juego/panel` incluye los avisos de la cuenta en `inbox`. `POST /juego/avisos/bienvenida` entrega el regalo una vez. `PUT /juego/avisos` acepta una lista de identificadores en `read` o un horario en `slot` (`open`, `morning`, `afternoon`, `night`, `off`).
- `GET /juego/panel` devuelve la vitrina en `medals`. `POST /juego/medallas/celebrar` calcula y registra los rangos pendientes bajo bloqueo del jugador. El servidor determina los objetivos y nunca acepta rangos del cliente.
- `POST /juego/aventura` recibe una acción (`claim`, `buy`, `equip` o `unequip`) y el código. El servidor comprueba la propiedad, las metas, el saldo y los precios.

Para actualizar un Codespace existente sin perder progreso, sigue [Actualizar el mismo Codespace](.devcontainer/README.md#actualizar-el-mismo-codespace). Incluye la migración y la recarga del catálogo antes de compilar.

## Persistencia

La migración `2026_12_31_000000_create_questbody_tables.php` contiene las 12 tablas iniciales. Las migraciones posteriores incorporan las actividades, la rutina, las sesiones de entrenamiento, las medidas y los premios. Las relaciones Eloquent son:

- Usuario → jugador (1:1), jugador → avatar (1:1), misiones, inventario y medallas (1:N).
- Plantilla → ejercicio (N:1); misión → plantilla, ejercicio y jugador (N:1).
- Misión → sesión y transacción XP (1:1); sesión → series ordenables por posición.
- Medalla → objeto; jugador → registros de medallas e inventario con unicidad por objeto.

Las metas positivas, asignaciones únicas por jugador, fecha y plantilla, pago único y UUID/posición por sesión están protegidos por restricciones SQL. Los recursos no se exponen por identificadores hasta que existan sus políticas y operaciones. La finalización transaccional forma parte del registro de series; la comprobación de inventario al equipar se ejecuta en el servidor.

La reversión elimina las tablas en orden inverso de dependencia. `migrate:rollback` puede borrar datos; úsalo solamente en una base desechable. El seeder incorpora el ejercicio `pendulum_squat`, la plantilla `iron_legs`, el objeto `violet_wraps` y la medalla `first_iron` sin crear cuentas. En una base ya existente, ejecuta `php artisan db:seed --force` para añadirlos sin borrar el progreso.

## Avatar 3D

La primera escena usa geometría original procedural con jerarquía de brazos y muñecas, materiales, gimnasio e iluminación. La apariencia y el equipamiento se toman de Laravel, y la celebración se activa solamente después de una recompensa nueva confirmada. El usuario puede girar el personaje arrastrando o con las flechas del teclado, centrarlo o elegir el retrato 2D. Si WebGL no está disponible, se conserva el retrato y las misiones siguen operativas. El modelo GLB definitivo y la verificación móvil física quedan pendientes.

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
