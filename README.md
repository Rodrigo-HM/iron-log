# Iron Log

App para registrar entrenamientos de fuerza en la web, en Android y en el reloj, con un entrenador de IA que analiza los datos y propone cambios.

Es un proyecto personal en uso diario. Las cuentas nuevas necesitan invitación.

## Qué hace

- **Entreno:** propone el peso y las repeticiones de cada serie según lo que hiciste y lo que te costó, avisa en directo tras cada serie y controla el descanso.
- **Rutinas:** catálogo con recomendación según un cuestionario, editor propio y rutinas que se comparten por enlace.
- **Progreso:** tendencia de cada ejercicio, series por músculo, récords, 1RM estimado e informe semanal.
- **Sin conexión:** el entreno se guarda en el móvil y se sube solo cuando vuelve la red.
- **Reloj (Wear OS):** permite seguir el entreno desde la muñeca, también con la app cerrada.
- **Importación:** historial de JEFIT desde su CSV, y copias de seguridad que se exportan y se importan.

## El entrenador de IA

Lo previsible lo resuelven reglas con pruebas; la IA se reserva para lo que necesita criterio.

| Parte | Cómo funciona |
| --- | --- |
| Objetivo del día, avisos y comentario del entreno | Reglas en `src/domain`, sin IA |
| Informe semanal y chat | Claude, lanzado desde GitHub Actions y Supabase |
| Decisiones importantes | Subagentes con funciones separadas |

Los subagentes investigan la evidencia, buscan casos similares, analizan el historial, critican la propuesta y vigilan los estudios nuevos. **Ningún cambio se aplica sin que el usuario lo acepte en la app.**

El entrenador vive en un repositorio privado, porque guarda datos personales de entrenamiento. Parte del plugin open source claude-gym-coach (MIT). Sin él, la app genera su propio comentario y su propio informe con reglas.

## Arquitectura

Hexagonal y sencilla: las reglas van en el centro y no saben nada de fuera.

```
src/
  domain/       reglas puras: sin React, red ni navegador
  adapters/     lo de fuera: Supabase, Android, reloj, Spotify, almacenamiento
  hooks/        gestos y comportamiento de pantalla
  components/   piezas de interfaz
  views/        pantallas
android/        app del móvil (app), del reloj (wear) y código común (shared)
supabase/       tablas, permisos y funciones SQL
tests/          domain, adapters, app y fakes
```

`tests/arquitectura.test.js` comprueba que las capas se respetan.

## Stack

- **Frontend:** React y Vite, como PWA
- **Datos y cuentas:** Supabase (PostgreSQL y autenticación), con seguridad por filas: cada usuario solo ve lo suyo
- **Android:** Capacitor, con código nativo en Java para el descanso y el reloj
- **Pruebas:** Vitest en la web y pruebas unitarias en Android
- **Despliegue:** Vercel para la web y GitHub Actions para el APK

Si falla una prueba, no se publica ni la web ni el APK.

## Desarrollo

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # pruebas de la web
npm run build        # pasa las pruebas y genera la versión de producción
```

Pruebas de Android:

```bash
cd android && ./gradlew :app:testDebugUnitTest :wear:testDebugUnitTest
```

Las normas del proyecto están en [CLAUDE.md](CLAUDE.md). Se desarrolla con Claude Code y con las pruebas por delante (TDD).

## Créditos

Los dibujos de las fichas (`public/exercises/`) que empiezan por `own-` son propios (`scripts/dibujos-propios.mjs`). Los demás son de RepDB: Exercise data by RepDB (repdb.co), con su licencia gratuita: se pueden usar dentro de la app, no redistribuir como base de datos ni usar con IA generativa. Los textos son propios.
