# QuestBody — plan de producto

## Visión

QuestBody es una aplicación web de entrenamiento con formato de RPG. El jugador crea un avatar y gana experiencia, estadísticas y medallas al registrar actividad física real. El avatar representa su progreso y puede equipar recompensas cosméticas.

**Idea central:** tu entrenamiento hace evolucionar al avatar.

## Objetivo de la primera versión jugable (MVP)

Completar desde el celular este recorrido:

1. Registrarse e iniciar sesión.
2. Crear perfil y personalizar un avatar básico.
3. Iniciar una misión de pesas.
4. Registrar las series hasta completar la misión.
5. Recibir XP, subir estadísticas y desbloquear una medalla.
6. Equipar el premio y encontrar el progreso guardado al volver.

Si el modelo 3D no carga, mostrar un retrato del avatar y mantener disponibles las misiones y los registros.

## Visión del producto completo

Las secciones siguientes describen el producto a largo plazo. Para implementar la primera entrega, seguir el [desglose de la fase 1](#fase-1). Las funciones de fases posteriores quedan pendientes.

## Perfil y avatar

El perfil incluye alias, objetivo, días de actividad, equipo disponible, unidades y zona horaria. El peso corporal es opcional y privado.

El avatar podrá personalizarse con complexión, tono de piel, peinado, ropa y accesorios. Se podrá girar con el dedo y tendrá animaciones de reposo, ejercicio y celebración.

## Estadísticas

| Estadística | Actividad relacionada |
|---|---|
| Fuerza | Pesas |
| Resistencia | Actividad aeróbica |
| Agilidad | Velocidad y coordinación |
| Flexibilidad | Movilidad y estiramientos |
| Constancia | Cumplimiento de la rutina semanal |

La experiencia (XP) mide el progreso dentro del juego. Las marcas de entrenamiento se guardan por separado.

**Propuesta inicial de XP:** cada misión diaria completada otorga 60 XP (hasta 180 XP al completar las tres). El nivel 2 requiere 100 XP desde nivel 1. Cada nivel posterior pide 50 XP más. Completar la semana activa otorga un punto de Constancia. Las sesiones extra se guardan en el historial, sin repetir la recompensa diaria.

Los accesorios son cosméticos. Usar menos peso, descansar más o elegir una alternativa segura no reduce el premio.

## Misiones de ejemplo

| Misión | Meta | Recompensa |
|---|---|---:|
| Piernas de acero | 3 series de sentadilla en péndulo | 60 XP |
| Corazón de atleta | 20 minutos de bicicleta | 60 XP |
| Ruta de explorador | 20 minutos caminando | 60 XP |
| Poder superior | 3 series de press de banca | 60 XP |

El jugador configura sus días de actividad y recibe misiones según su rutina y equipo. Una misión puede completarse en varias tandas durante el día. Las misiones se renuevan a medianoche según la zona horaria del jugador. El historial se conserva.

## Medallas y objetos iniciales

- **Primer hierro:** primera misión de pesas; desbloquea vendas violetas.
- **En marcha:** primera misión aeróbica; desbloquea tenis nuevos.
- **Semana completa:** primera semana activa completada; añade una insignia al perfil.

Cada medalla se obtiene una vez. La vitrina permite girar la medalla y ver cómo se desbloqueó.

## Biblioteca de ejercicios

Cada ejercicio tendrá instrucciones, grupo muscular, equipo requerido, pasos, errores frecuentes y alternativas. Se pueden incluir fotos o un video corto con subtítulos y controles.

El catálogo inicial puede incluir seis ejercicios de pesas y tres actividades aeróbicas. El contenido multimedia debe tener autorización de uso.

## Interfaz

Navegación principal: **Hoy · Entrenar · Avatar · Progreso**.

- **Hoy:** misión recomendada, avance y recompensa.
- **Entrenar:** ejercicios y registro de actividad.
- **Avatar:** gimnasio 3D, personalización y vitrina.
- **Progreso:** niveles, estadísticas, historial y medallas.

La pantalla de entrenamiento debe funcionar con una mano. El usuario podrá guardar una serie rápidamente y reanudar una sesión interrumpida.

## Arquitectura propuesta

- Laravel 13 y PHP 8.4 para autenticación, reglas del juego, validación y persistencia.
- Kit oficial de Laravel para React 19, TypeScript, Inertia 3, Tailwind CSS y Vite.
- Three.js para el avatar y el escenario. La primera escena se integra directamente con React 19 mediante un componente lazy; se puede migrar a React Three Fiber al incorporar el GLB.
- MySQL para perfiles, rutinas, sesiones, misiones y progreso.
- S3 o almacenamiento compatible para fotos, videos y modelos 3D GLB.

Cargar primero la misión y después el modelo. Usar modelos y texturas optimizados, reducir sombras en celulares lentos y pausar el renderizado mientras se reproduce un video o la pestaña está inactiva.

## Datos principales

- **Player:** cuenta, perfil, objetivos, rutina, equipo y zona horaria.
- **Avatar:** configuración visual y accesorios equipados.
- **Exercise:** nombre, categoría, músculos, equipo, instrucciones y medios.
- **WorkoutSession:** fecha, duración y actividades registradas.
- **ExerciseSet:** ejercicio, repeticiones, peso y orden.
- **MissionTemplate:** descripción, categoría, meta y recompensa.
- **PlayerMission:** jugador, fecha local, progreso y estado.
- **XPTransaction:** motivo y cantidad de experiencia.
- **Achievement:** medalla, criterio y objeto asociado.
- **PlayerAchievement:** jugador y fecha de obtención.

## Reglas del sistema

Laravel valida cada registro y comprueba que pertenezca al jugador. El avance de la misión se calcula dentro de una transacción. Restricciones únicas impiden registrar dos veces la misma actividad o pagar dos veces una misión diaria.

Una corrección de sesión debe actualizar de forma trazable el historial y los premios afectados. Los datos personales son privados. El repositorio público solo debe contener datos de ejemplo ficticios.

<a id="fase-1"></a>

## Fase 1 — Primera partida desde el celular

**Actualización de alcance:** tres misiones diarias compactas: sentadilla en péndulo, press de pecho y remo sentado, con 3 series cada una. Son ejemplos iniciales y se pueden adaptar después a la rutina y equipo del jugador. No se muestran imágenes; la guía conserva espacio para agregar recursos en una entrega posterior. El acordeón permite registrar peso y repeticiones por misión; Laravel confirma cada serie y otorga XP, Fuerza y el primer desbloqueo al alcanzar la meta. Cambios implementados, pendientes de verificar con CI y celular.

**Estado:** en desarrollo (primera entrega, 31/12/2026). Se incorporaron Laravel 13 y el kit React, el esquema B03 y el alta de perfil. Pruebas locales: 54 casos y 228 aserciones (SQLite), migración/reversión y compilación Vite correctas. B01, B03 y B04 verificados también en MySQL 8.4 mediante [GitHub Actions #1](https://github.com/zalmoxis26/QuestBody/actions/runs/53043724573). El recorrido de registro, perfil, recarga y salida se comprobó con Chromium en viewport móvil 390 × 844. B02 tiene aislamiento de perfiles probado y queda pendiente completar las políticas de los recursos que se implementarán después. Segundo bloque: B05 incorpora el catálogo inicial repetible y un esquema PNG original provisional de la máquina; B06 incorpora el catálogo de apariencia, guardado autenticado y retrato estático editable (5 tonos y 5 camisetas), junto con la interfaz de alta y recuperación de F02. B07–B08 incorporan asignación diaria repetible, expiración y sesión recuperable, con una vista inicial de Hoy que muestra el ejercicio y permite iniciar la sesión. El registro de nuevas series y los premios siguen pendientes (B09–B13). La implementación de B05–B08 y la vista inicial de Hoy pasó compilación, TypeScript y 63 pruebas/372 aserciones tanto en SQLite como en MySQL 8.4 en [GitHub Actions](https://github.com/zalmoxis26/QuestBody/actions/runs/53056435567) (código `6a5ce94`). El GLB, la fotografía autorizada, el registro de series (B09) y la prueba de aceptación completa en celular siguen pendientes. Las casillas restantes no acreditan trabajo terminado.

**Tercer bloque (B09–B12, F03–F04 parcial):** registro persistente por misión, reintento con UUID, XP y Fuerza calculados en Laravel, primera medalla y objeto en transacción. Tres tarjetas en acordeón, sin imágenes reales, con campos de peso y repeticiones, resumen y barra de nivel. Validado en compilación, TypeScript, SQLite y MySQL mediante [GitHub Actions](https://github.com/zalmoxis26/QuestBody/actions/runs/53067211663). La prueba visual en celular queda pendiente.

**Cuarto bloque (B13–B14, F05):** se añaden inventario, equipamiento de muñecas, medallas, nivel y estadísticas, e historial de hasta 15 misiones con series. El retrato CSS refleja las vendas cuando están equipadas. Las pruebas de aislamiento y persistencia están incorporadas; verificado en compilación, TypeScript y las pruebas SQLite/MySQL mediante [GitHub Actions](https://github.com/zalmoxis26/QuestBody/actions/runs/53068426442). Queda pendiente la validación visual en celular.

**Quinto bloque (G01 provisional, G02–G03):** se integra Three.js 0.180.0 directamente en React mediante carga diferida. Atleta original procedural de bajo costo, gimnasio, cámara, giro táctil y con teclado, colores de piel/camiseta, vendas en las muñecas, reposo y celebración por recompensa recién confirmada. Incluye selector 2D/3D, reducción de movimiento, renderizado limitado y retorno al retrato ante errores. El GLB con esqueleto y animaciones dedicado sigue pendiente; no se ha dado por cerrada la aceptación visual en dispositivos reales. B15 tiene pruebas automatizadas de los recorridos de backend, pero resta la revisión integral de la matriz y la entrega.

**Resultado esperado:** una persona crea una cuenta, elige su avatar, registra tres series en una o varias visitas y ve su primera recompensa. Puede cerrar sesión y recuperar su personaje, sus series y sus premios al volver.

### Cómo dividir el trabajo

| Bloque | Entrega | Dependencia |
|---|---|---|
| B01–B04 | Proyecto Laravel, acceso, perfil y datos del jugador | Repositorio inicial |
| B05–B08 | Catálogo, avatar, misión del día y sesión reanudable | B01–B04 |
| B09–B12 | Registro de series, progreso, premios y recuperación | B05–B08 |
| B13–B15 | Equipamiento, consultas y cierre del backend | B09–B12 |
| F01–F05 | Flujo móvil en React con retrato estático | Contrato HTTP acordado. Integración real tras B15 |
| G01–G03 | Escena, personaje y recompensa en Three.js | Apariencia de B06 y datos de F01 |
| I01–I03 | Integración, revisión y entrega | B, F y G terminados |

**Para trabajar con una IA:** indicar el identificador del paso, leer sus dependencias y limitar el cambio a su alcance. Entregar archivos afectados, cambios de datos, revisión realizada y cualquier pendiente. Marcar la casilla solo cuando se compruebe su criterio de cierre. Si se cambia un contrato, actualizar el ejemplo y sus consumidores en el mismo cambio.

### Alcance y decisiones propuestas

- Una cuenta tiene un jugador y un avatar. La fase 1 admite un personaje base, opciones de piel y camiseta, y una ranura de muñecas.
- Se ofrecen tres misiones de fuerza por fecha local: “Piernas de acero”, “Poder de pecho” y “Espalda fuerte”. Cada misión tiene una meta independiente de tres series. Es un ejemplo de producto para validar el recorrido. La selección según calendario, descansos, equipo y alternativas corresponde a la fase 2.
- La misión se puede retomar durante ese día. La tercera serie la completa automáticamente. No hay botón adicional para reclamar XP. Las correcciones posteriores al envío se incorporan en fase 3.
- Cada misión completada otorga 60 XP y 1 punto de Fuerza. La primera misión de fuerza completada otorga también la medalla “Primer hierro” y las vendas violetas. Equiparlas es opcional. El resto de atributos y premios queda para las fases siguientes.
- El servidor conserva las series confirmadas. Si se pierde la red, la interfaz indica qué falta confirmar. La fase 1 requiere conexión para guardar.
- La dirección artística definitiva está pendiente. El primer modelo debe poder reemplazarse sin cambiar las reglas del juego.

### A. Backend — Laravel y MySQL

Laravel decide quién puede actuar, qué cuenta como serie, cuándo termina la misión y qué recibe el jugador. React solicita operaciones y presenta el resultado. El backend debe poder recorrerse completamente sin cargar Three.js.

#### B01. Preparar el proyecto

- [x] **Inicio del backend.**
- Crear la aplicación con Laravel 13, PHP 8.4 y el kit oficial de React con Inertia. Integrar los archivos iniciales conservando este plan y cualquier trabajo previo.
- Configurar MySQL, UTF-8, fechas de servidor en UTC, idioma español y autenticación por sesión. Separar configuración local y de prueba. Publicar solo variables de ejemplo sin secretos.
- Documentar en README los requisitos, instalación, generación de clave, migraciones, carga de datos y arranque. Compilar los recursos de Vite antes del despliegue para poder servirlos sin Node en producción.
- **Cierre:** otra persona puede partir de una copia limpia, preparar una base vacía y abrir el acceso a la aplicación siguiendo el README.

#### B02. Aislar cuentas y sesiones

- [ ] **Depende de:** B01.
- Reutilizar el registro, inicio y cierre de sesión del kit. Mantener la protección CSRF y la limitación de intentos. Comprobar que un correo ya registrado no genere otra cuenta.
- Agrupar las rutas del juego bajo autenticación. Resolver siempre al jugador a partir del usuario autenticado. Limitar consultas por propietario y aplicar políticas de acceso a misión, sesión y equipamiento.
- Tras iniciar sesión, enviar al primer paso pendiente entre perfil, avatar y Hoy. Si una petición JSON pierde la sesión, devolver 401. En navegación web, redirigir al acceso.
- **Cierre:** dos cuentas pueden entrar y salir de forma independiente. Conocer el identificador de otra persona no permite ver sus datos ni guardar en su nombre.

#### B03. Crear el esquema y las relaciones

- [x] **Depende de:** B01 y el modelo de usuario de B02.
- Crear las migraciones en el orden de la tabla. Usar claves foráneas, campos obligatorios salvo los opcionales indicados y marcas de tiempo UTC. Documentar las relaciones de Eloquent y la reversión en orden inverso.
- Los nombres de tablas y campos de este bloque son la referencia para la fase 1. Cada tabla tiene un identificador primario salvo que se use una clave compuesta.

| Tabla | Datos mínimos | Regla de integridad |
|---|---|---|
| users | Cuenta del kit, correo y hash de la contraseña | Correo único |
| players | user_id, alias, goal, timezone, unit | user_id único |
| items | code, name, slot, asset_key | code único |
| avatars | player_id, base_key, skin_key, shirt_key, wrist_item_id opcional | Un avatar por jugador. La prenda debe estar en su inventario |
| exercises | code, name, instructions, equipment, muscle_group, image_key, image_alt | code único |
| mission_templates | code, exercise_id, target_sets, xp_reward, strength_reward | code único. Meta positiva |
| player_missions | player_id, template_id, exercise_id, local_date, timezone, expires_at, target_sets, xp_reward, strength_reward, status, completed_at opcional | Única por jugador, fecha local y plantilla. Copiar meta y premios al asignar |
| workout_sessions | player_mission_id, started_at, ended_at opcional | Una sesión por misión |
| exercise_sets | workout_session_id, position, request_id, reps, load, unit, recorded_at | Únicas las parejas sesión/posición y sesión/request_id |
| xp_transactions | player_mission_id, xp_delta, strength_delta, awarded_at | Un movimiento de finalización por misión |
| achievements | code, name, item_id | code único |
| player_achievements | player_id, achievement_id, player_mission_id, earned_at | Única por jugador y medalla |
| player_items | player_id, item_id, acquired_at | Única por jugador y objeto |

- Guardar la carga en decimal con dos posiciones y su unidad original. La fecha civil de la misión se guarda aparte de los instantes UTC. Indexar las consultas de historial por jugador y fecha.
- **Cierre:** una base limpia admite el esquema completo. Las restricciones impiden crear dos perfiles para una cuenta, dos asignaciones de la misma plantilla para la misma fecha o dos premios por la misma misión.

#### B04. Guardar el perfil y determinar el día local

- [x] **Depende de:** B02–B03.
- Implementar un Form Request y una acción de guardado del perfil. Recortar el alias, exigir de 2 a 30 caracteres y validar objetivo entre fuerza, resistencia y bienestar. Aceptar kg o lb y una zona IANA válida, por ejemplo America/Tijuana.
- Proponer la zona del navegador y dejar que la persona la confirme. Calcular en Laravel la fecha local y la siguiente medianoche local convertida a UTC. Evitar sumar 24 horas fijas.
- En esta fase fijar la zona al crear la primera misión. Posponer los cambios de zona a una política de calendario posterior. Guardar el perfil de forma repetible sin crear otra fila.
- **Cierre:** al volver se recuperan alias, objetivo, unidad y zona. Una zona inválida produce un error de campo sin guardar cambios.

#### B05. Cargar el contenido inicial

- [ ] **Depende de:** B03. Datos y prueba de carga repetible completados; queda sustituir el esquema original por una fotografía autorizada.
- Crear datos iniciales repetibles por código estable. Primero el ejercicio pendulum_squat con guía, foto autorizada, texto alternativo y equipo. Después la plantilla iron_legs con meta 3, premio 60 XP y Fuerza +1.
- Añadir el objeto violet_wraps para muñecas y la medalla first_iron vinculada a ese objeto. Identificar los recursos por clave y mantener el origen y licencia junto a cada archivo.
- Separar los datos de demostración de los datos requeridos por el producto. Las cuentas ficticias solo se crean en entornos de desarrollo.
- **Cierre:** repetir la carga conserva una sola fila por código y las asignaciones existentes conservan los valores que recibieron.

#### B06. Crear y personalizar el avatar

- [x] **Depende de:** B04–B05. Apariencia estática guardada y recuperada; las pruebas verifican edición sin duplicados, rechazo de campos no permitidos y conservación del accesorio. El recurso GLB se resolverá en G01.
- Definir un catálogo de claves permitidas para el modelo base, tonos de piel y colores de camiseta. Asociar cada clave a su recurso 3D y a su representación estática.
- Implementar el guardado de la apariencia de la cuenta. Rechazar claves desconocidas, rutas arbitrarias y campos de inventario. Al editar colores conservar el accesorio equipado.
- **Cierre:** guardar dos veces actualiza el mismo avatar. Un jugador nuevo comienza sin vendas y no puede obtenerlas enviando un campo adicional.

#### B07. Resolver la misión diaria

- [x] **Depende de:** B04–B06. Asignación, consulta y vencimiento implementados. Pruebas de API con solicitudes repetidas y día local aprobadas; la verificación de dos pestañas reales queda en I02.
- Crear una acción de asignación que consulte la fecha del jugador. Bloquear la fila del jugador al asignar. Si ya existe una misión de ese día, devolverla con su progreso. Si falta, copiar los valores de la plantilla.
- Al vencer el plazo, cerrar la sesión pendiente y marcar la misión incompleta como vencida. Conservar sus series y excluirlas del día siguiente. Mantener las misiones completadas con su estado original. Aplicar esta regla incluso si la app estuvo cerrada al cambiar el día.
- El acceso a Hoy solo consulta el estado. Si falta la misión, la interfaz solicita su asignación mediante POST. No generar misiones retroactivas por días ausentes.

| Estado actual | Evento | Estado resultante | Consecuencia |
|---|---|---|---|
| Sin asignar | Solicitar la misión | available | 0 de 3 |
| available | Iniciar | in_progress | Crear sesión |
| in_progress | Registrar serie 1 o 2 | in_progress | Guardar y actualizar contador |
| in_progress | Registrar serie 3 | completed | Cerrar sesión y acreditar premios |
| available o in_progress | Vencer el plazo | expired | Conservar historial sin premio |
| completed | Volver a abrir | completed | Mostrar resumen existente |

- **Cierre:** abrir Hoy en dos pestañas genera una asignación por plantilla (tres en total). Una petición atrasada nunca agrega series a la misión del día nuevo.

#### B08. Iniciar y reanudar una sesión

- [x] **Depende de:** B07. Recuperación de la misma sesión y dos series preexistentes comprobada en API; el envío de nuevas series se incorpora en B09 y el recorrido móvil completo se verifica en I02.
- Resolver la misión dentro de la cuenta, comprobar vigencia y bloquear la fila durante la apertura. Si ya está en curso, devolver la misma sesión y sus series ordenadas. Si está cerrada, devolver su estado y la acción disponible.
- El progreso se obtiene de las series confirmadas. No mantener un contador independiente que pueda desincronizarse. Salir de la pantalla no finaliza la sesión.
- **Cierre:** después de guardar dos series, cerrar el navegador y volver a entrar muestra 2/3 y permite guardar únicamente la tercera.

#### B09. Validar y registrar cada serie

- [ ] **Depende de:** B08. La finalización usa B10–B12 dentro de la misma transacción.
- Crear un Form Request para request_id (UUID), position (entero de 1 a la meta), reps (entero positivo), load (decimal no negativo con hasta dos decimales) y unit (kg o lb). La carga 0 es válida.
- Obtener jugador, ejercicio, misión, hora, XP y premios desde Laravel. Rechazar campos de control enviados por el cliente. La posición debe ser la siguiente disponible.
- Un intento conserva su UUID hasta recibir respuesta. Si reaparece la misma clave con los mismos valores normalizados, responder con el registro guardado. Si cambian los valores, devolver 409. Una segunda clave para una posición ocupada también produce 409.
- **Cierre:** dos series con los mismos kilos y repeticiones en posiciones diferentes son válidas. Dos envíos de la misma posición cuentan una sola vez.

#### B10. Calcular XP, nivel y Fuerza

- [ ] **Depende de:** B03 y B05. Puede prepararse antes de B09.
- Aislar el cálculo en una clase de dominio sin dependencias de la interfaz. Sumar los movimientos del jugador mediante sus misiones. Empezar en nivel 1 con cero XP y cero puntos de Fuerza.
- Para subir desde el nivel N se requieren 100 + 50 × (N − 1) XP. Restar cada umbral cubierto sin perder el sobrante. Devolver XP total, nivel, XP dentro del nivel, costo del siguiente salto y Fuerza acumulada.
- **Cierre:** los valores de referencia coinciden en Hoy, Progreso y el resumen. Los kilos y las repeticiones no modifican el premio.

| XP total | Nivel | XP dentro del nivel | Costo del siguiente salto |
|---:|---:|---:|---:|
| 0 | 1 | 0 | 100 |
| 60 | 1 | 60 | 100 |
| 100 | 2 | 0 | 150 |
| 120 | 2 | 20 | 150 |
| 250 | 3 | 0 | 200 |

#### B11. Resolver medallas e inventario

- [ ] **Depende de:** B05 y B10.
- Al completar una misión de fuerza, buscar la medalla first_iron para el jugador. Si es la primera vez, registrar la misión de origen, otorgar violet_wraps y preparar ambos elementos para la celebración.
- Separar los objetos que ya posee de los recién obtenidos. Al día siguiente se vuelven a otorgar XP y Fuerza, conservando una sola medalla y un solo par de vendas.
- **Cierre:** tras dos días completados, el jugador tiene 120 XP, nivel 2, Fuerza 2, una medalla y un accesorio. Su elección de equipamiento se conserva.

#### B12. Unir la última serie y el pago en una sola operación

- [ ] **Depende de:** B09–B11. Implementar en una acción de aplicación, por ejemplo RecordExerciseSet.

1. Abrir una transacción de MySQL. Buscar la misión del propietario y bloquearla para escritura. Validar que la sesión corresponde a esa misión.
2. Buscar el UUID dentro de la sesión antes de rechazar una misión cerrada. Así se reconoce un reintento incluso si la respuesta de la tercera serie se perdió. No volver a emitir premios.
3. Para un intento nuevo comprobar plazo, estado y posición. Insertar la serie y contar las series válidas. Si faltan series, confirmar y devolver el avance.
4. Al llegar a la meta, cerrar la sesión, marcar la misión completada y registrar un solo movimiento con la XP y la Fuerza copiadas en B07.
5. Resolver B11 y confirmar todos los cambios juntos. Si falla cualquier escritura, revertir la operación completa, incluida la tercera serie. Conservar las dos anteriores.
6. Responder después de confirmar. Incluir el resumen persistido. Diferenciar una solicitud repetida de una recompensa recién otorgada para que la interfaz decida si reproduce la celebración.

- **Cierre:** ante un fallo al guardar la medalla se conserva 2/3 y cero premios de esa misión. Al reintentar se obtiene 3/3 y un solo pago. Dos pestañas compitiendo por la última serie no pueden duplicarlo.

#### B13. Equipar o retirar las vendas

- [ ] **Depende de:** B06 y B11–B12.
- Admitir una clave de accesorio o null para retirarlo. Buscar el objeto en el inventario del usuario, comprobar la ranura y persistir la selección. Repetir la selección debe conservar el mismo resultado.
- **Cierre:** una cuenta sin las vendas recibe 403 al intentar equiparlas. La cuenta que las ganó puede ponerlas, retirarlas y volver a equiparlas sin alterar XP ni medallas.

#### B14. Publicar las consultas de Hoy y Progreso

- [ ] **Depende de:** B07–B13.
- Construir una respuesta de Hoy con hora de servidor, fecha local, vencimiento, perfil mínimo, apariencia, misión, guía, series confirmadas y progreso. Al primer acceso aceptar misión nula.
- Para Progreso devolver el cálculo de B10, medallas, inventario y las últimas misiones con fecha y estado. Seleccionar solo los campos que necesita cada pantalla y precargar sus relaciones.
- **Cierre:** al abrir con otra cuenta, ningún identificador, registro ni premio pertenece al jugador previo. El resumen de una misión completada se puede reconstruir sin depender de la animación.

#### B15. Cerrar el backend de forma independiente

- [ ] **Depende de:** B01–B14.
- Documentar las rutas, ejemplos y errores del contrato siguiente. Verificar en una base de desarrollo el recorrido completo con dos cuentas, sin requerir la escena ni los componentes finales.
- Revisar cada caso de la matriz de aceptación que corresponda al servidor. Registrar resultado y evidencias, incluidos los movimientos de XP y los objetos creados.
- **Cierre:** el frontend puede trabajar a partir de respuestas estables y ningún cálculo de recompensas necesita ejecutarse en el navegador.

### B. Contrato entre Laravel y React

Las páginas de Inertia sirven la navegación y los datos iniciales. Las operaciones del juego usan JSON en el mismo dominio con sesión y CSRF. Reutilizar la autenticación del kit. Los parámetros entre llaves identifican recursos que el servidor debe comprobar contra la cuenta activa.

| Método y ruta propuesta | Solicitud | Respuesta esperada |
|---|---|---|
| GET /jugar | Sesión autenticada | Página Inertia con el paso pendiente y los datos disponibles |
| PUT /juego/perfil | alias, goal, timezone, unit | Perfil confirmado y siguiente paso |
| PUT /juego/avatar | base_key, skin_key, shirt_key | Apariencia guardada y accesorio actual |
| GET /juego/hoy | Sin parámetros | Resumen B14, con lista de misiones vacía si falta asignar |
| POST /juego/misiones/hoy | Sin datos de premio ni fecha | Misión del día nueva o existente |
| POST /juego/misiones/{mission}/sesion | Sin identificador de jugador | Sesión abierta o recuperada con sus series |
| POST /juego/sesiones/{session}/series | Datos de B09 | Serie, estado, avance, progreso y premios |
| PUT /juego/avatar/munecas | item_code o null | Apariencia confirmada |
| GET /juego/progreso | Sin parámetros | Totales, medallas, objetos e historial reciente |

**Ejemplo de la tercera serie** para POST /juego/sesiones/42/series. Las cantidades ilustran el formato del registro.

```json
{
  "request_id": "b255f68c-c756-4128-b7fa-b753225764de",
  "position": 3,
  "reps": 10,
  "load": "40.00",
  "unit": "kg"
}
```

**Respuesta al completar la primera misión** con HTTP 201 (extracto de la respuesta; `mission` contiene también el resumen completo con ejercicio y sesión). Los nombres de premio son textos de presentación; los códigos se conservan en el catálogo.

```json
{
  "replayed": false,
  "session_id": 42,
  "set": { "id": 83, "position": 3, "reps": 10, "load": "40.00", "unit": "kg" },
  "mission": { "id": 17, "status": "completed", "sets_done": 3, "target_sets": 3 },
  "progress": { "total_xp": 60, "level": 1, "level_xp": 60, "next_level_cost": 100, "strength": 1 },
  "reward": { "xp": 60, "strength": 1, "achievement": "Primer hierro", "item": "Vendas violetas" }
}
```

**Reintentos y fallos**

| Resultado | Qué hace Laravel | Qué hace React |
|---|---|---|
| 201, serie parcial | Devuelve avance y reward nulo | Habilita la siguiente posición |
| 200, repetición idéntica | Devuelve la serie existente, estado actual, replayed verdadero y reward nulo | Reconcilia la pantalla y permite ver el resumen sin sumar puntos |
| 401 o 419 | Indica sesión o CSRF vencidos | Recupera sesión, consulta estado y confirma la cuenta antes de reenviar |
| 403 | Deniega el uso de un objeto bloqueado | Actualiza el inventario y mantiene el equipo previo |
| 404 | El recurso falta o pertenece a otra cuenta | Regresa a Hoy sin mostrar datos ajenos |
| 409 | Informa de posición ocupada, clave en conflicto, sesión cerrada o fecha vencida | Recupera el estado. Nunca mueve una serie al día siguiente por su cuenta |
| 422 | Devuelve errores por campo | Conserva el formulario y muestra qué corregir |
| 5xx o pérdida de conexión | El cliente desconoce si se confirmó la operación | Consulta primero el avance. Si hace falta, reenvía el intento original con el mismo UUID |

### C. Frontend — React, TypeScript e Inertia

Cada paso debe funcionar con un retrato estático. La escena 3D recibe el mismo estado cuando esté disponible.

- [ ] **F01. Preparar los datos de la interfaz.** Depende del contrato HTTP de la sección B. Declarar los tipos de perfil, misión, serie, premio y progreso. Crear una sola función para enviar peticiones JSON con CSRF y traducir errores. Preparar ejemplos de datos para 0/3, 2/3 y 3/3. **Cierre:** los mismos componentes representan los tres estados sin calcular XP.
- [ ] **F02. Completar el alta.** Implementación inicial conectada al perfil y avatar; prueba móvil interactiva pendiente. Depende de F01, B02, B04 y B06. Conectar registro, perfil y opciones del avatar. Validar campos, mostrar vista previa y conservar la selección al regresar. **Cierre:** una recarga en mitad del alta vuelve al primer paso incompleto y evita perfiles duplicados.
- [ ] **F03. Construir Hoy.** Vista inicial de misión y sesión disponible; barra de XP y resumen de progreso implementados. Depende de F02, B07 y B14. Mostrar avatar, nivel, barra de XP, título, objetivo, recompensa y botón Iniciar, Continuar o Ver resumen. Solicitar asignación si falta. Consultar de nuevo al volver a la pestaña o al vencer el día. **Cierre:** salir en 2/3 y regresar muestra Continuar y dos series.
- [ ] **F04. Construir Entrenar.** Depende de F03 y B08–B12. Abrir la foto y los pasos en un panel sin perder el formulario. Mostrar las series guardadas, teclado numérico, unidad y botón accesible con el pulgar. Bloquear el botón mientras se guarda, conservar el UUID ante errores de red y permitir cambiar valores antes de enviar. **Cierre:** solo avanzar tras confirmación del servidor. Una desconexión deja visible el estado pendiente y ofrece reintentar.
- [ ] **F05. Mostrar el premio y Progreso.** Depende de F04 y B13–B14. Mostrar el avance de nivel, Fuerza, medalla y la opción de equipar las vendas. Diferenciar un primer desbloqueo de una misión posterior. Permitir retirar el objeto en Avatar. **Cierre:** tras volver a entrar, las cuatro pantallas coinciden con los datos de Laravel y no se repite la celebración.

### D. Avatar y escena — Three.js

- [ ] **G01. Preparar los recursos.** Prototipo procedural original y retrato alternativo disponibles; GLB con esqueleto pendiente. Depende de B06. Seleccionar un modelo GLB autorizado con esqueleto, materiales para piel y camiseta, anclajes de muñecas y animaciones de reposo y victoria. Preparar un retrato alternativo con las mismas opciones visibles. **Cierre:** un catálogo relaciona cada clave con sus recursos sin guardar rutas de archivos en el perfil.
- [ ] **G02. Implementar la escena.** Primera implementación con Three.js directo (sin React Three Fiber); falta confirmar en celular. Depende de G01 y F01. Crear el visor con React Three Fiber, cámara, iluminación y gimnasio sencillo. Permitir giro táctil limitado al visor. Aplicar la apariencia recibida y anclar las vendas a ambas muñecas. **Cierre:** al equipar o retirar las vendas, el cambio se ve tras la confirmación de Laravel y se conserva al recargar.
- [ ] **G03. Integrar animación y recuperación.** Primera implementación de reposo, celebración, pausa y fallback; falta confirmar en celular. Depende de G02 y F05. Cargar la escena después de los controles, limitar resolución y sombras en móvil y pausar en segundo plano. Reproducir la victoria al recibir un premio nuevo. Respetar movimiento reducido. Si WebGL o el GLB fallan, volver al retrato. **Cierre:** la guía, las series y el resumen siguen disponibles al fallar el visor.

### E. Integración y criterios de entrega

- [ ] **I01. Integrar los componentes.** Conectar F01–F05 al backend real, retirar datos simulados del recorrido normal y cargar G01–G03. Mantener todas las acciones funcionales con el visor desactivado.
- [ ] **I02. Revisar los escenarios siguientes.** Ejecutarlos al implementar esta fase. Registrar por caso el resultado observado, el dispositivo o entorno y el cambio que corrige cualquier fallo.
- [ ] **I03. Entregar la primera partida.** Documentar arranque, recursos y licencias, migraciones, datos iniciales y límites en README. Resumir en el PR las decisiones pendientes y los criterios cumplidos. Cerrar la fase cuando los escenarios estén comprobados.

| Caso | Acción | Resultado que se debe observar |
|---|---|---|
| A01 | Registrar una cuenta y abandonar el alta tras guardar el perfil | Al volver se abre el editor de avatar sin repetir el perfil |
| A02 | Abrir Hoy desde dos pestañas e iniciar en ambas | Una misión y una sesión compartidas para ese jugador y día |
| A03 | Guardar dos series, salir y regresar | 2/3, mismos valores, cero XP de esa misión |
| A04 | Enviar cero repeticiones, carga negativa o unidad desconocida | 422 sin cambios en el contador |
| A05 | Guardar la tercera serie válida | 3/3, 60 XP, Fuerza 1, una medalla y unas vendas sin equipar |
| A06 | Perder la respuesta de la tercera serie y repetir el UUID | Mismo registro, un movimiento de XP, sin pago duplicado |
| A07 | Enviar dos UUID distintos a la vez para la tercera posición | Una serie nueva y un conflicto recuperable |
| A08 | Simular un fallo de inventario dentro de la transacción | La sesión vuelve a 2/3. Reintentar completa el pago íntegro |
| A09 | Intentar equipar sin premio y luego hacerlo tras obtenerlo | Primero 403. Después el accesorio persiste al iniciar sesión de nuevo |
| A10 | Usar otra cuenta para abrir o modificar la sesión original | 404 sin datos ajenos ni cambios en la cuenta original |
| A11 | Llegar a medianoche con 2/3 y enviar una serie atrasada | La anterior queda vencida con 2/3. La nueva comienza en 0/3 |
| A12 | Completar otra misión en una fecha posterior | 120 XP totales, nivel 2 con 20/150, Fuerza 2 y una sola medalla |
| A13 | Bloquear la carga del modelo y completar el recorrido móvil | Retrato visible, registro operativo y premio persistido |

## Fases posteriores

### Fase 2 — rutina y cardio

**Bloque 2C — registro libre, XP inmediato y correcciones:** catálogo de 33 ejercicios, selector visual por grupo muscular y buscador en biblioteca, calendario y lista de Hoy. Los ejercicios se añaden a una lista diaria independiente de las tres misiones. Cada misión diaria paga 60 XP al completarse, las series adicionales 10 XP y las actividades por tiempo 1 XP/minuto hasta 60 XP por registro. Las series parciales no otorgan XP y se reconocen las actividades anteriores. Las eliminaciones revierten XP, estadísticas y recompensas dependientes; los identificadores de intento eliminados no pueden duplicar premios. La barra compartida anima XP y nivel hasta el máximo 50, con sonidos originales de interacción y control de silencio. Planificar o seleccionar no otorga XP. El bloque 2B conecta la rutina con las misiones.

**Bloque 2A — rutina y biblioteca (31/12/2026):** calendario semanal de ejemplo personalizable y persistente (incluye días libres), 19 ejercicios de fuerza, cardio, movilidad y coordinación, búsqueda y filtros, instrucciones, alternativas donde están disponibles, registro de actividades por minutos con UUID y fecha local. Se amplían estadísticas RPG: un punto por cada 10 minutos acumulados de su categoría; Constancia muestra días distintos de actividad, sin castigar descansos. El rango evoluciona con el nivel. Se añaden 11 medallas de hitos, incluida la creación del avatar, también para personajes existentes. Las tres misiones de Hoy, sus acordeones, premios y asignación siguen intactos. La rutina es independiente: todavía no seleccionaba las misiones por fecha; el bloque 2C añade XP por minutos.

**Bloque 2B — misiones del calendario y recompensas**

- El calendario de lunes a domingo fija hasta tres misiones según la fecha local. El selector rápido completa cada grupo muscular con 4 o 6 ejercicios, reutilizando primero los del último día registrado del grupo antes de la fecha elegida, o un día anterior del calendario personalizado si no hay historial, sin repetir ni quitar los anteriores (máximo 10 por día). El orden se modifica con ↑. Los demás ejercicios se pueden importar como extras. Un día vacío es descanso.
- Al guardar, se actualizan las misiones disponibles. Las que tienen sesión iniciada conservan sus registros y ocupan un lugar entre las tres, aunque cambie la rutina.
- Las metas son 3 series de fuerza, 20 minutos de cardio o 10 minutos de movilidad o agilidad. Los minutos se acumulan en tandas. Cada misión paga 60 XP una sola vez al cumplir la meta. Los minutos cuentan para los atributos y quedan fuera de la XP de actividades extra.
- Progreso incluye una vitrina desplazable con 86 medallas, filtros por colección y requisitos individuales. La barra de nivel, las tarjetas y los efectos de sonido responden a las acciones. El silencio se guarda por dispositivo y se respeta la preferencia de movimiento reducido.

**Ampliación del entrenamiento** (1 de enero de 2027)

- [x] Sesiones con cronómetro y resumen, descanso ajustable con aviso sonoro, última carga y repeticiones, edición de series y registro de esfuerzo.
- [x] Calentamientos en extras, superseries A/B y series descendentes. Biblioteca con 206 ejercicios y variantes, ejercicios privados y plantillas por objetivo para dos a cinco días.
- [x] Arrastre táctil y con ratón, flechas accesibles para ordenar el día de la rutina, las misiones de Hoy y los extras. El orden de Hoy conserva los registros. Filtros de equipo combinados con los grupos musculares.
- [x] Ejercicio actual persistente, descanso automático y manual con botones rápidos y acumulación del tiempo descansado en la sesión.

Quedan pendientes las recomendaciones automáticas por equipo, la comparación histórica de cumplimiento frente al plan y los recursos multimedia autorizados.

### Fase 3 — identidad y progreso

- [x] Editor de avatar, galería por colecciones y tres logros secretos.
- [x] Volumen, frecuencia por grupo muscular, comparación semanal y mensual, récords, estimación de 1RM y resumen de sesión.
- [x] Evolución por fecha de peso y medidas, gráfica y fotos privadas cifradas.
- [x] Retos especiales, semanales y mensuales, jefe semanal, cofre de temporada trimestral y racha según días programados.
- [x] Monedas, tienda, marcos y títulos por rareza y rango. Las correcciones recalculan los premios sin duplicarlos.
- [x] Campana con avisos por cuenta, filtro de pendientes, acceso a las secciones y recordatorio de misiones dentro del juego según la hora local.
- [x] Bienvenida única de 20 monedas y título Pionero. Marco Aurora al guardar el primer ejercicio. Felicitaciones, efectos de sonido y animaciones con opción de silencio y movimiento reducido.
- [x] XP por compras, recibo animado y medallas Coleccionista y Tesoro invertido. La XP de compra no genera monedas y el historial conserva una sola recompensa por artículo.
- [x] 86 medallas en 11 colecciones con siete rangos por medalla, búsqueda, filtros y metas visibles. Celebración en grande con sonido por material, animación del ascenso y acceso desde cada aviso. El historial cuenta y las correcciones actualizan el rango sin repetir la celebración.

- [x] Portada animada con mensajes y pausa, selector manual bajo el encabezado del día y 20 accesorios de muñecas por nivel para retratos y avatar 3D.
- [x] Calendario mensual con excepciones por fecha, descansos y estados de cumplimiento en ambas vistas. El gimnasio muestra únicamente el plan del día y registra sus series por separado.
- [x] Modo gimnasio compacto sin renderizado 3D, selector de rutina, última visita completa por ejercicio, copia de series con conversión de unidades, registro rápido, descanso y resumen de sesión. Correcciones y reintentos idempotentes conservan la integridad de los registros. Las medallas se celebran al salir del modo.

- [x] Seis rangos con cinco grados cada uno, medallas de ascenso y marcos al llegar al grado V. Catálogo de 30 marcos y 17 títulos con filtros y vista previa.

### Fase 4 — piloto móvil

Evaluar notificaciones push opcionales con la aplicación cerrada. Revisar carga 3D en Android y iOS, guardado tras interrupciones, doble toque, separación de cuentas y modo sin 3D.

### Después del piloto

Explorar retos con amigos, clasificaciones e integración con dispositivos deportivos según lo que pidan los primeros usuarios.

## Referencias oficiales

- Laravel 13: https://laravel.com/php/docs/releases
- Starter kit de React: https://laravel.com/php/docs/13.x/starter-kits
- React Three Fiber: https://r3f.docs.pmnd.rs/getting-started/installation
- Repositorio: https://github.com/zalmoxis26/QuestBody
