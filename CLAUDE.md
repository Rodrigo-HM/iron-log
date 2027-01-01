# iron-log — Contexto del proyecto

## Qué es
App PWA de tracking de gimnasio. Diseñada para usarse desde el móvil añadida a la pantalla de inicio. Dark theme, orientada a uso personal.

## Stack
- **React + Vite** — frontend
- **Supabase** — base de datos (PostgreSQL) y autenticación (email/contraseña)
- **Vercel** — hosting y despliegue automático

## Repositorio y despliegue
- **GitHub:** https://github.com/Rodrigo-HM/iron-log
- **Rama principal:** `master`
- **Despliegue:** automático — cada `git push` a `master` actualiza Vercel

## Supabase
- **Project URL:** `https://gjyfttaymjefvzulrbia.supabase.co`
- **Región:** EU West (Ireland)
- **Tablas:** `sessions`, `settings`, `routines`, `coach_messages`, `coach_chat`, `shared_routines`, `club_profiles`, `club_friends`, `club_blocks`, `club_posts`, `club_likes`, `club_reports`
- **Auth:** email/contraseña con RLS activado — cada usuario solo ve sus propios datos
- **Keys:** en `src/adapters/supabase.js` (publishable key, segura para el frontend con RLS)

### Schema relevante
```sql
-- sessions: workoutId = dayIndex (0-based) dentro de la rutina activa
-- routines: days es un array JSONB de { name, focus, exercises: [...] }
-- settings: body_weight, height, phase, weekly_goal, profile (jsonb: { weights: [{ date, kg }], weightGoal, marks: [{ name, goal }], answers: [respuestas al informe semanal] };
--   supabase/profile.sql). cut_start y active_routine_id ya no los usa la app
```

## Arquitectura (hexagonal, sin pasarse)
Las reglas van en el centro y no saben nada de fuera. Lo de fuera (Supabase, Android, reloj, Spotify, el almacenamiento del móvil) se toca solo desde `adapters`.

```
src/
  domain/      reglas puras: datos que entran, datos que salen. Sin React, red ni navegador
    target.js        objetivo del día (cuándo subir, repetir o volver) y aviso si llevas 4 sesiones parado con el mismo peso
    live.js          avisos en directo tras cada serie; effort.js, la escala de esfuerzo
    warmup.js · recovery.js · deload.js   aproximación, poco descanso, semana de descarga
    progress.js · week.js                 pantalla de Progreso, la semana en curso (Inicio) e informe semanal
    record.js                             récords: una sola regla para la franja del descanso, el resumen al terminar y el comentario
    volume.js                             series por músculo en Progreso, con la cuenta de Rutinas (`muscleShares`); el informe semanal solo cuenta las directas
    coach.js         leer los mensajes del entrenador: series, semáforo, apartados y resumen de Inicio
    comment.js       comentario del entreno sin entrenador (mismas reglas que scripts/comentario_auto.py del repo entrenador)
    monday.js        informe semanal sin entrenador (sale al acabar los entrenos de la semana o, si no, el lunes): texto, 0-2 propuestas y el cambio de la rutina al aceptarlas (reglas-entrenador.md del repo entrenador)
    fatigue.js       semáforo de descarga de ese informe (mismas reglas que scripts/descarga.py del repo entrenador)
    chat.js          chat con el entrenador: cómo va cada pregunta y el orden de la conversación
    session.js       cambios del entreno en curso, descanso, resumen y textos
    swap.js          con el entreno en marcha: hacer otro ejercicio, dejarlo para luego, saltarlo o añadir uno
    correct.js       corregir un entreno ya guardado: borrador, qué ha cambiado, cómo cambia el próximo objetivo y qué se pierde al borrarlo
    routine.js       editar la rutina: tipos, reps, series, qué se puede guardar, series por músculo y lo que dura un día
    own.js           ejercicios propios: qué se puede guardar, cambiarles el nombre sin perder el historial y leer lo guardado con los datos de ahora
    share.js         compartir una rutina: qué campos viajan y qué se acepta de lo que llega
    club.js          el Club: nombre que vale, círculo con la inicial, amigos por grupos y qué se publica (`packPost`)
    plans.js         catálogo de rutinas y cuál recomendar según el cuestionario (`advise`)
    watchBrain.js · watchSteps.js         entreno del reloj (también con la app cerrada: dist/watch-brain.js)
    backup.js        copias: qué archivo vale, qué se pregunta y qué se añade, cambia o borra
    marks.js · plates.js · profile.js     Perfil: tus marcas (1RM estimado, Epley), los discos de la barra, el año y el peso
    disc.js          el disco de la barra: nombre grabado y cómo va el entreno visto desde otra pantalla
    checkin.js       preguntas del diario y ejercicio principal
    machine.js · workouts.js · exercise-library.js · exercise-guide.js · fun.js · jefit-import.js
    themes.js        colores de la app (fondo, apoyo y acento de cada uno): el único sitio donde se definen
  adapters/    lo de fuera, un archivo por cada cosa
    supabase.js (cliente) · auth.js (cuenta; al abrir entra quien ya había entrado, sin esperar a la red) · storage.js (entrenos, rutinas, ajustes, diario, mensajes)
    account.js (de quién es lo guardado en este móvil: al cambiar de cuenta se borran las copias y lo que falte por subir espera a su dueño)
    links.js (enlaces que se mandan y se abren) · invites.js (invitaciones) · share.js (rutinas por enlace) · club.js (perfil, amigos y publicaciones del Club)
    voice.js (dictar con el reconocimiento de voz del móvil, VoicePlugin.java) ·
    backup.js (exportar e importar) · saveFile.js (guardar un archivo en Descargas)
    preferences.js (interruptores, color y última pantalla, solo en este móvil) · theme.js (pinta el color)
    watch.js · restTimer.js · restNotification.js · webPush.js · spotify.js · updater.js · nativeAuth.js
    backButton.js (el atrás de Android: lo atiende lo último que se abrió)
  hooks/       gestos para los campos de peso y reps, y useBack (qué hace el atrás del móvil en cada pantalla o panel)
  components/ · views/ · App.jsx     pantallas: piden a domain y adapters, no deciden reglas
    components/TabBar.jsx · WorkoutDisc.jsx   barra de abajo con el disco en el centro: abre el entreno que toca o vuelve al que está en marcha. Mantenerlo pulsado saca los demás días (DayList.jsx, la misma lista que el nombre del entreno). Entrenando no hay barra
    components/home/      piezas de Inicio (semana, cómo vas, peso); la del entrenador, en Coach.jsx
    components/CoachChat.jsx   pantalla «Tu entrenador»: sus mensajes y el chat, en una sola conversación. Tabla coach_chat (supabase/coach_chat.sql); contesta el repo entrenador. Sin esa tabla no sale dónde escribir
    components/Trends.jsx   cómo va cada ejercicio (avanzan, igual, bajan): lo usan Inicio y Progreso
    components/session/   piezas de la pantalla del entreno (tarjeta, serie, descanso, notas, avisos)
    components/progress/  piezas de Progreso: el mes (la raya de cada día sale de sessionChanges y verdict, en progress.js; la comparación es la del informe semanal), las filas, el detalle de un ejercicio y corregir o borrar un entreno (CorrectSession.jsx)
    components/club/      el Club (views/ClubView.jsx): novedades, amigos, perfil y el enlace de amistad; Publish.jsx, al terminar un entreno; useClub.js, si está encendido
    components/profile/   piezas de Perfil (año, marcas, dibujo de la barra, peso y su gráfica, que se arrastra)
    components/settings/  piezas de Ajustes (Perfil → engranaje) y el panel del engranaje del entreno (workout.jsx es común)
    components/OptionsSheet.jsx · ConfirmModal.jsx   panel con opciones explicadas y pregunta antes de borrar
    components/Sheet.jsx · Wheel.jsx   panel que sube desde abajo (hooks/useSheet.js: se cierra arrastrando y el fondo no se mueve) y rueda para elegir números
    components/FullPage.jsx   pantalla que tapa cabecera y barra: cuestionario, detalle y editor de rutinas
    components/routine/   piezas de Rutinas: Quiz (cuestionario), RoutineDetail, RoutineEditor, ExerciseSheet (un ejercicio), ShareRoutine y ReceivedRoutine (mandar y recibir por enlace), biblioteca y campos
android/       app del móvil (app) y del reloj (wear); lo que comparten, en shared
tests/         domain · adapters · app (la app entera) · fakes (Supabase y Android de mentira)
```

Normas (las comprueba `tests/arquitectura.test.js`):
- `domain` solo importa de `domain`. Si una regla necesita un dato de fuera, se le pasa como parámetro.
- `adapters` no importa pantallas.
- Las preguntas se hacen con `ask` (`components/ask.jsx`), nunca con `confirm()`: en el móvil saca la ventana de Android.
- El atrás del móvil lleva siempre a Inicio, y antes cierra lo que haya abierto: toda pantalla de dentro, panel o aviso nuevo lleva su `useBack`.
- Las pantallas no usan Supabase, Capacitor ni `localStorage`: se lo piden a `adapters`.
- Al sustituir datos, primero se guarda lo nuevo y al final se borra lo que sobra: si la red falla a medias, no se pierde nada.
- Lo que se guarde en el móvil y sea de una cuenta va en `UNSENT` o `LOCAL_COPIES` (`storage.js`): si no, pasaría a la siguiente persona que entre.
- El inicio de sesión va con PKCE (`supabase.js`): nunca se acepta una sesión que venga hecha en un enlace.
- La web solo habla con las direcciones de `vercel.json` (Content-Security-Policy). Si la app usa un servicio nuevo, añádelo ahí o el navegador lo bloqueará.
- Las cuentas nuevas necesitan invitación: lo impone la base de datos (`supabase/invitaciones.sql`, trigger en `auth.users`), no la app. El administrador está en la tabla `admins`. De cada invitado solo ve cuántos días entrena por semana (`supabase/prueba.sql`), nunca sus pesos ni su diario.
- **Borrar la cuenta** (`supabase/cuenta.sql`, Ajustes → Borrar mi cuenta): vacía toda tabla de `public` con una columna `user_id`. Una tabla nueva con cosas de alguien lleva ese nombre de columna o `on delete cascade`. La cuenta que administra no se borra desde la app.
- Si la app guarda, enseña o manda algo nuevo, se dice en `components/PrivacyPage.jsx`.
- En GitHub Actions, las acciones van fijadas a un commit, no a una etiqueta. `npm audit` debe salir a cero.
- Un valor se define en un solo sitio (los colores, en `themes.js`).
- **Movimiento (Rodrigo, 25/12/2026):** en `src/styles/motion.css`, solo CSS y sin librerías. Lo frecuente (series, pestañas, botones) dura 100-200 ms; lo que pasa poco (entrar, crear algo, terminar) se puede lucir. Nunca se espera a una animación para seguir: al cerrar, `hooks/useExit.js` quita el panel al momento y lo que se va es una copia (`.ghost`). Lo que se despliega va en `Fold`; el fondo del elegido en un selector, en `SlidePill`. Lo recién creado lleva `.fresh`; los números que corren, `CountUp`; los discos que saltan (`Burst`), solo con récord. Con las animaciones quitadas en el móvil no se mueve nada (`adapters/motion.js`). Solo `transform` y `opacity` siempre que se pueda, y `backwards` en vez de `both`: un `transform` que se queda descoloca lo que lleva `position: fixed` dentro.
- **Entreno (Rodrigo, 26/12/2026):** el descanso es una barra fija abajo (`RestTimer`, en `document.body`); mide su alto en `--rest-h`, y Spotify y los avisos se ponen justo encima. Una serie marcada se corrige con un toque y los avisos se rehacen (`retip`). Lo que se quita se ofrece con «Deshacer» (`showToast(texto, { label, onClick })`).
- **Sin conexión:** el entreno se guarda en el móvil y se sube solo; `hooks/useWaiting.js` decide cuándo decirlo.
- **Ordenador:** desde 760 px todo va en una columna centrada de 720 (bloque ORDENADOR, al final de `styles.css`). Una pantalla nueva usa `.page` o `.full-*` y ya sale bien. Con la letra del móvil al 130 % no se puede cortar nada.
- **Tres papeles de color (60-30-10, Rodrigo, 25/12/2026):** fondo y tarjetas; `--second`, el de apoyo, para lo ya hecho y dónde estás (enlaces, pestaña, elegido, interruptores); `--accent`, solo para lo que toca ahora (disco, hoy, el ✓ de la serie y el botón principal), siempre con letra negra encima. `tests/domain/themes.test.js` cuenta las reglas con `--accent` y comprueba el contraste. En pantallas de datos, el número importante va en `--second` y el último punto de una gráfica, en `--accent`. Los grises de texto son `--text-dim` y `--text-faint`. Al reloj le llegan los tres (`watchColors`), sobre negro. La notificación usa `watch`, porque puede ir sobre blanco.
- Sin sobreingeniería: nada de clases, interfaces, inyectores ni capas nuevas para algo que tiene una sola versión. Una función con un nombre claro basta.
- Al tocar un archivo muy grande (`SessionView.jsx`, `HistoryView.jsx`), saca a `domain` la regla que estés cambiando. No hagas grandes reescrituras sin que se pidan.

## Cómo se programa aquí: primero la prueba (TDD)
1. Escribe la prueba de lo que se quiere y mira cómo **falla** por el motivo esperado.
2. Escribe lo mínimo para que pase.
3. Limpia, con todo en verde.

- **Un fallo que cuenta Rodrigo empieza por una prueba que lo reproduce**; se queda para siempre.
- Lo esperado se saca de la regla escrita (repo entrenador, `conocimiento/reglas-entrenador.md`), no de copiar lo que devuelve el código.
- Si una prueba falla, no se borra, se salta ni se afloja para que pase: o hay un fallo, o la regla ha cambiado a propósito y se dice.
- Cada archivo de `domain` tiene su prueba. Lo que cruza varias piezas (reloj → móvil → guardado) se prueba en `tests/app` con los de `tests/fakes`.
- **Datos inventados siempre**: el repo es público, nunca entrenos ni datos reales.
- Solo cambios de textos o de aspecto pueden ir sin prueba, pero se miran en pantalla.

```bash
npm test             # web: segundos
npm run test:watch   # mientras se programa
cd android && ./gradlew :app:testDebugUnitTest :wear:testDebugUnitTest   # móvil y reloj (capturas en wear/build/capturas y app/build/capturas)
# Como en GitHub, donde la versión no es la 1: IRONLOG_VERSION_CODE=999 ./gradlew …
```

`npm run build` pasa antes las pruebas: si una falla, ni Vercel ni el APK se publican. Los `[skip ci]` en ramas `claude/**` evitan que la app ofrezca versiones a medias.

## Sistema de rutinas
- Las rutinas se guardan en Supabase (tabla `routines`)
- Una rutina tiene: `name` + array de `days` (cada día = nombre, focus, lista de ejercicios)
- Solo una rutina puede estar activa (`is_active = true`)
- La secuencia de días es automática: el día siguiente al último registrado (circular)
- `workoutId` en sessions = índice del día dentro de la rutina (0-based), o `FREE_DAY` (99) en un entreno libre
- **Notificación del entreno** (Rodrigo, 27/12/2026): descansando, la cuenta atrás; si no, la serie que toca, y un toque en el esfuerzo la apunta (`NextSet.java`). Va por el camino del reloj: la misma instantánea (`buildWatchSnapshot`), la misma acción (`shared/SetAction.java`) y la misma cola. En el diseño de una notificación solo valen las vistas que Android permite (un `<View>` suelto la rompe entera)
- **Fin del descanso** (Rodrigo, 28/12/2026): el reloj vibra a la vez que los tres pitidos del móvil (a 2 s, a 1 s y al acabar, el último largo). Su alarma salta 2 s antes (`RestAlarm.java`); si cambian los pitidos (`BEEP_OFFSETS_MS`), cambia también allí. En el móvil los tres van en una sola grabación con sus silencios (`RestBeeps.java`, 31/12/2026): sueltos, el primero salía tarde y se juntaba con el segundo.
- **Un ejercicio en dos días de la rutina** (Rodrigo, 31/12/2026): el objetivo, la «última vez» y las series en gris salen todas de la última vez de ese mismo día (`sameDay`, `target.js`), nunca de `history[0]`. Si después lo hizo en otro día, el recuadro lo nombra: «Última vez en Pierna B».
- **Música en el reloj** (`MusicWatch.java`, 31/12/2026): se vuelve a mirar qué suena en cada serie, y lo que no llega se repite. En Ajustes → Música en el reloj sale lo último que se mandó: empezar por ahí si no se ve.
- **No pedir más reps que el tope del rango** (Rodrigo, 28/12/2026): si sobra, quedarse en el tope; solo en la última se sigue hasta Justo aunque se pase (`liveAdvice` D5 y `liveGoal`).
- **Cómo fue un entreno** (Rodrigo, 29/12/2026): cada ejercicio, frente a las 3 últimas veces de ese día (`sessionChanges`, `progress.js`). 1 rep más en total o más kilos ya es mejor, pero solo si supera a las tres: recuperar lo perdido es «parecido». Peor, con 2 reps menos que la mayoría. La tendencia de un ejercicio es otra cuenta (`exerciseTrend`, 3 sesiones frente a 3) y no cambia con esto.
- **«Cómo decide la app los pesos»** (Rodrigo, 29/12/2026: con dibujos, casi sin texto): los números de cada dibujo salen de pasar un caso inventado por las reglas (`rules-examples.js`). Si cambia una regla y falla `rules-examples.test.js`, repasar también el texto de su dibujo en `ProgressRules.jsx`.
- **Pilas en libras, en kilos enteros** (Rodrigo, 28/12/2026): lo que propone la app se redondea al kilo y al mover el peso va de 1 en 1, en el móvil (`moveStep` y `kgMover`, `machine.js`) y en el reloj (`moveKg`). Cada máquina enseña sus decimales y algunas llevan discos pequeños: él redondea. Barras, mancuernas y máquinas de discos siguen con su salto.
- **Entreno libre** (Rodrigo, 27/12/2026): sale al final de la lista de días, empieza vacío y el cronómetro arranca al elegir el primer ejercicio. Suma series al músculo y cuenta como entreno de la semana, pero no mueve el día que toca, ni los próximos pesos, ni los récords (en otro gimnasio el peso no es el mismo). El día se pide siempre con `dayOf` y el historial con `getExerciseHistory`, que deja fuera los libres si hay otros (`domain/workouts.js`). Tiene que ser un entero positivo: el reloj parte el `sid` por el primer guion
- Cambiar ejercicios entrenando (`domain/swap.js`) solo toca el entreno de hoy; la rutina cambia si al terminar elige «Siempre» (`keepInRoutine`). El ejercicio lleva su definición (`def`): la de un ejercicio del entreno se pide siempre con `defOf` (`watchSteps.js`), nunca por posición. Un ejercicio dejado con menos de la mitad se guarda con `cut`: suma al músculo, pero no a su historial
- **Compartir por enlace** (`#rutina=…`, `supabase/compartir.sql`): la base de datos guarda una copia de la rutina al crear el enlace y solo la huella del código. Viajan solo los campos de `domain/share.js`, y lo que llega pasa por el mismo filtro: un campo nuevo de la rutina no se comparte hasta que se añada ahí. La copia llega sin activar y con `received` en sus días
- Corregir un entreno pasado (Progreso → un día → «Corregir este entreno») nunca toca la rutina. Se cambia por su `id` (`saveSession`) y sin red espera en el móvil; borrarlo pide red. En `HistoryView` se corrige el entreno guardado, no el de nombres unidos (`joinRenamed`)
- `WORKOUTS` en `domain/workouts.js` es la rutina de ejemplo del catálogo
- **Catálogo** (`domain/plans.js`): cada rutina son días con 'Ejercicio series'; las reps salen de la biblioteca. Al usar una se guarda una copia en `routines`; de cuál salió se sabe por el nombre (`planOf`). Las pruebas recorren todas las respuestas del cuestionario: ningún músculo sin trabajar y ningún día de más de 75 min. Los motivos, en el repo entrenador (`investigacion/2026-12-25-rutinas-y-cuestionario.md`)
- **Editor:** en el panel del ejercicio, series, reps y descanso; lo demás, en «Más opciones» (superserie, serie principal, esfuerzo, salto y libras). `tests/app/routines.test.jsx` tiene una prueba por opción: no quitar ninguna sin que lo pida Rodrigo. La serie principal (top set y back offs) nunca viene puesta al añadir un ejercicio o cambiarle el tipo: la enciende quien la quiere

## El Club (parte social)
- Dos lados: IRON/LOG y IRON/CLUB, arriba. **Apagado de serie: apagado no sale en ningún sitio** salvo su interruptor en Ajustes. La app abre siempre en entrenar y durante el entreno no hay Club.
- Quién ve a quién lo impone `supabase/club.sql`: la app no lee sus tablas, solo llama a sus funciones, que miran quién llama. Un amigo solo ve tu nombre y lo que publicas, y los dos tienen que aceptar. **No leer nunca desde ahí `sessions`, `settings`, `routines` ni el diario**: lo publicado es una copia aparte.
- Nada se publica solo. Qué sale lo eligen `packPost` (campo a campo, así que una nota no puede colarse) y otra vez `club_publish`. Los kilos vienen apagados. Sin red espera en `PENDING_POSTS_KEY` (en `UNSENT`), una semana como mucho.
- Corregir o borrar un entreno no toca lo publicado: se ofrece borrarlo. Las denuncias le salen en Novedades a quien está en `admins`.
- Al cambiar `club.sql`, cambiar también `tests/fakes/club.js` y probarlo con dos cuentas que no sean amigas. Una función nueva se añade a la lista de `seguridad.sql`.
- Colores: `CLUB_VARS` en `themes.js`; los pinta `paintSide` en la raíz para que valgan también en los paneles. Lo que en el Club siga con el color elegido usa `var(--disc, var(--accent))`.
- Decisiones, reglas y fases: repo entrenador, `investigacion/2026-12-25-club.md`.

## Ejercicios — tipos y lógica de progresión
Cada ejercicio tiene:
- **type:** `basic` | `compound` | `iso`
- **loadType:** `bar` | `dumbbell` | `machine` → determina el incremento por defecto
- **scheme:** `topback` (solo básicos) → top set + back offs calculados automáticamente

Incrementos por defecto: barra +2.5kg · mancuernas +2kg · máquina +5kg

Escala de esfuerzo, en todas las series (`domain/effort.js`; reglas aprobadas por Rodrigo el 27/12/2026, repo entrenador, `investigacion/2026-12-27-esfuerzo/0-reglas.md`): 💪 Fácil (`easy`, quedan 3 o más) · 😐 Regular (`good`, 2) · 😤 Justo (`hard`, 1 o ninguna) · 💀 Fallo (`fail`, intentó otra y no salió). `limit` («Al límite», 0 en reserva) es de antes de esa fecha: no se marca, se sigue enseñando con su nombre y las reglas lo leen como Justo. No le cambies el significado: hay entrenos guardados y relojes sin actualizar que lo usan. La app no pide nunca fallar.

Apuntar es un toque (Rodrigo, 27/12/2026): marcar el esfuerzo da por buenos el peso y las reps que salen en gris (`acceptProposed`, `domain/session.js`) y deja la serie hecha. Si no hay nada propuesto, no se inventa: señala lo que falta y sale el ✓. El ✓ queda también para las back off y para corregir. Un segundo toque antes de 0,6 s no cuenta, y «Aún no la he hecho» (al abrir la última hecha) deshace uno sin querer.

En los botones va marcado con «Toca» el esfuerzo que se busca en esa serie (`aimEffort`, `domain/effort.js`), no el de la última vez.

En el reloj el esfuerzo se ve **antes** de la serie (Rodrigo, 30/12/2026): sale uno puesto con las reps que quedan («Justo · 1 o 0»), «Hecha» lo guarda y pasa al descanso, y tocándolo se elige otro. Si valen dos, `pickEffort` pone el más duro cuando se pide más que la última vez de ese día y, si no, el que salió entonces. En descarga o con el móvil sin actualizar no hay `pick` y se pregunta después. Tras apuntar, otro toque antes de 0,6 s no se salta el descanso.

Los back offs se calculan automáticamente como % de reducción del top set según esfuerzo.

## Biblioteca y fichas de ejercicios
- **Los de la biblioteca son fijos** (Rodrigo, 25/12/2026): nombre, material, tipo y músculos no se cambian desde la app. Lo que diga la rutina guardada se respeta y no se corrige solo.
- **Propios** (`domain/own.js`, `components/routine/OwnExercise.jsx`): se crean desde el buscador y viven en `settings.profile.exercises`, sin tabla propia. Los pone `App.jsx` con el contexto `OwnExercises`.
  - No hay ID: el nombre es la clave del historial. Al cambiarlo se apunta el de antes en `was`, y `ownSessions` / `ownRoutines` lo traducen al leer. **Los entrenos guardados no se reescriben**: quien lea la tabla `sessions` por su cuenta (el repo entrenador) sigue viendo el nombre viejo.
  - Al guardar en la caché del móvil va lo leído de la base de datos (`storedSessions`), no lo traducido.
  - Los músculos van en el ejercicio de la rutina (`main`, los principales, y `muscles`, los que ayudan; varios de cada) solo si es propio, y viajan al compartirla.
- `domain/exercise-library.js`: los ejercicios que salen al buscar (escritos a mano, con músculo, carga, series y reps). El buscador no mira tildes ni orden, busca también por músculo y lleva debajo un filtro por músculo; no abre el teclado solo, para que se vea la lista.
- `domain/exercise-guide.js`: la ficha de cada uno («Cómo se hace» en el entreno, ⓘ en el buscador). Textos propios; un ejercicio que no está en la biblioteca no tiene ficha.
- Dibujos de RepDB en `public/exercises` (`node scripts/dibujos.mjs` baja los que falten). Hay que citarlos (README y ficha) y mirarlos antes: si uno enseña mal el recorrido, se hace uno propio (`own-…`, SVG en `scripts/dibujos-propios.mjs`) o la ficha va sin dibujo.
- **Los músculos se dicen solo en la biblioteca** (`muscle`, `muscles` y, si hace falta afinar, `group`: hombro frontal, lateral o posterior). De ahí salen el filtro, las series, el informe, el aviso de poco descanso y los parecidos al cambiar. `muscleGroups` (`domain/week.js`) es quien pregunta: lista, propio o, si no está en ningún sitio, por el nombre (`GROUPS`). Ojo: `main` es una lista en los propios, pero `main: true` en algunas rutinas solo marca el principal del día.
- **Al añadir un ejercicio:** biblioteca (con `group` si es de hombro) y ficha. Las pruebas avisan de lo que falte.

## Convenciones
- Español en la UI
- Sin comentarios innecesarios en el código
- CSS con variables en `:root`, sin CSS-in-JS
- Actualizar este fichero cuando se añadan features relevantes, cambios de arquitectura o decisiones importantes
