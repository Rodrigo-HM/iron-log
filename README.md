# Iron Log

App PWA para registrar entrenos de gimnasio con progresión inteligente. Construida con React + Vite, persistencia en IndexedDB, instalable como app nativa en Android.

## Características

- **5 entrenos en secuencia** (Push, Pull, Piernas, Hombro/Brazos, Máquinas) — no atados a días concretos.
- **Sugerencias automáticas de progresión** según RPE, reps completadas y fase (volumen/definición).
- **Persistencia robusta** en IndexedDB (no se pierden los datos al limpiar caché).
- **Importación de Jefit** desde el CSV de backup nativo.
- **Exportación a Claude** con un botón que copia al portapapeles un resumen estructurado de las últimas sesiones.
- **Funciona offline** una vez instalada.

## Setup local

```bash
# Instalar dependencias
npm install

# Lanzar en modo desarrollo
npm run dev

# Build de producción
npm run build

# Previsualizar build
npm run preview
```

El servidor de desarrollo se levanta en `http://localhost:5173`. Si lo ejecutas en una red local, también podrás acceder desde el móvil con la IP del PC (Vite muestra ambas URLs al arrancar).

## Estructura, reglas y pruebas

Está todo en [CLAUDE.md](CLAUDE.md): las reglas de los pesos van en `src/domain/`, lo de fuera (Supabase, Android, Spotify) en `src/adapters/` y las pruebas en `tests/`.

```bash
npm test
```

## Créditos

Los dibujos de las fichas (`public/exercises/`) que empiezan por `own-` son propios (`scripts/dibujos-propios.mjs`); los demás son de RepDB: [Exercise data by RepDB (repdb.co)](https://repdb.co), con su [licencia gratuita](https://github.com/sergei-argutin/exercise-dataset/blob/main/LICENSE-DATA.md): se pueden usar dentro de la app, no redistribuir como base de datos ni usar con IA generativa. Los textos son propios.

## Despliegue en Vercel

1. Crea cuenta en https://vercel.com (gratis).
2. Sube este proyecto a un repo de GitHub.
3. En Vercel: "New Project" → conecta tu repo → deploy.
4. Vercel detecta Vite automáticamente, no hace falta configurar nada.

Alternativa sin Git: desde la CLI de Vercel
```bash
npm install -g vercel
vercel
```

## Instalación como app en Android

1. Abre la URL de tu deploy en Chrome Android.
2. Menú (3 puntos) → "Instalar app" o "Añadir a pantalla de inicio".
3. Tendrás un icono en tu pantalla. Se abre en pantalla completa, sin barra del navegador.

## Importar histórico de Jefit

1. En Jefit: Settings → Backup/Restore → Backup → Email me the backup.
2. Recibes un CSV en tu correo.
3. En Iron Log: tab **Más → Importar histórico Jefit (CSV)** → seleccionas el archivo.

La app:
- Convierte automáticamente libras a kg.
- Traduce los nombres de ejercicios al español.
- Detecta el tipo de entreno (1-5) según los ejercicios presentes.
- Marca el primer set de los básicos como `top set`.

## Workflow con Claude

1. Terminas un entreno y lo registras en Iron Log.
2. Vas a **Más → Copiar resumen para Claude**.
3. Abres Claude (web o app), pegas el resumen.
4. Claude tiene contexto completo (últimas 3 sesiones + progresión de los 4 básicos) para sugerirte ajustes, responder dudas técnicas, o evaluar si toca cambiar algo del programa.

## Notas técnicas

- IndexedDB en Chrome Android tiene límite teórico altísimo (% del disco), en la práctica nunca llegarás.
- Los datos NO se sincronizan entre dispositivos. Si quieres pasar datos del móvil al ordenador (o viceversa), usa **Más → Exportar todos los datos (JSON)** y luego **Importar datos (JSON)** en el otro dispositivo.
- Si limpias datos de navegación específicamente para esta web, perderás los datos. Por eso es recomendable exportar JSON periódicamente como backup.
