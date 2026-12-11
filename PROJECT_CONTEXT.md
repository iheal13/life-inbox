# Life Inbox — Project Context

> Documento de traspaso para cualquier persona o agente que continúe el proyecto.
> Léelo completo antes de cambiar código. Última actualización: 2026-12-11.

## 1. Visión del producto

**Life Inbox: _Empty your mind. Find clarity._**

Es un espacio personal de captura, organización y comprensión mental: el único lugar donde guardar cualquier cosa que tengas en mente (ideas, pendientes, promesas, recuerdos, aprendizajes, oportunidades, necesidades, avances…) sin decidir antes dónde va.

- **Filosofía:** primero captura, el orden viene después. El usuario nunca clasifica; el sistema organiza y el usuario solo corrige si quiere.
- **Hipótesis:** la gente reparte sus pensamientos entre notas, apps de tareas, calendarios y recordatorios. Un lugar final y gratificante para "soltar" ideas, que se organicen solas y luego ayuden a recordarlas, reemplaza esa dispersión.
- **Competencia:** Notion, Todoist, Apple Notes, Calendar. La diferenciación está en combinar utilidad práctica, libertad de captura y exploración visual (Mind Space y Life Recap).
- **Experiencia clave:** un espacio vacío con un globo de texto en el centro (como un buscador). Al enviar, una animación de luz y movimiento convierte el mensaje en una burbuja del color de su categoría.
- **Idioma:** la interfaz y el clasificador están en español. El eslogan está en inglés.

## 2. Estado y entornos

| Elemento | Valor |
|---|---|
| Producción | https://life-inbox-bay.vercel.app (proyecto Vercel `life-inbox`, cuenta `iheal13`) |
| Repositorio | https://github.com/iheal13/life-inbox (público) |
| Ramas | `main` = versión pública estable · `develop` = iteraciones en curso |
| Tag | `v0.1.0-builder-day`, la versión entregada en Builder Day (commit `8aa05ee`) |
| Supabase | proyecto `kyopxbrgitswwgrbkwts` (URL `https://kyopxbrgitswwgrbkwts.supabase.co`) |
| Origen | Hackathon Builder Day, diciembre de 2026 |

**Flujo de trabajo:** las ramas de trabajo salen de `develop`. Para publicar, se fusiona `develop` en `main`, se crea un tag `vX.Y.Z` y se despliega. No hagas commits directos en `main`.

**Despliegue:** Vercel **no** está conectado a Git todavía, así que un push no despliega. Se despliega desde la CLI (ver §8).

## 3. Arquitectura

```
Navegador (Next.js App Router, todo client-side)
  └─ App.tsx  ── decide el modo de datos ──┐
       │                                    ├─ localStore    → localStorage (sin Supabase o modo demo)
       │                                    └─ supabaseStore → Supabase REST (Postgres + RLS)
       └─ useLifeInbox(store)  estado + acciones; UI optimista; cola de escrituras ordenada
            ├─ classifier.ts   texto → {categoría, temas, prioridad, fecha} (reglas, sin IA)
            └─ connections.ts  similitud entre pensamientos → aristas del Mind Space
```

- **Sin backend propio:** no hay rutas API ni Server Actions. El navegador habla directamente con Supabase usando la *publishable key*, y la seguridad la garantizan RLS y los GRANT en Postgres.
- **Interfaz `Store`** (`src/lib/store.ts`): `load`, `upsertCategory`, `updateCategory`, `addThoughts`, `updateThought`, `deleteThought` y `clearAll`. Tiene dos implementaciones intercambiables.
- **UI optimista:** el estado de React se actualiza al instante y la escritura remota va después, en una cola serializada (`enqueue` en `useLifeInbox.ts`). Si una escritura falla, aparece un aviso "No se pudo guardar" y el estado local **no** se revierte (ver limitaciones).
- **Ids:** los genera el cliente con `crypto.randomUUID()`. Las tablas aceptan esos ids.
- **Modos de datos** (`App.tsx`):
  1. **Sin variables de Supabase:** `localStore`, sin login. Sirve para desarrollo rápido.
  2. **Con Supabase y sin sesión:** se muestra la landing (`Auth.tsx`).
  3. **Sesión por correo** (enlace mágico) o **invitado anónimo** (`signInAnonymously`): `supabaseStore`.
  4. **Demo local de respaldo:** si `signInAnonymously` falla (por ejemplo, porque está desactivado en Supabase), "Probar sin cuenta" activa `localStore`. Se recuerda con la clave `life-inbox:local-guest` en localStorage y se sale desde el menú ⋯ con "Salir del modo demo".

## 4. Funcionalidades actuales

| Vista | Archivo | Qué hace |
|---|---|---|
| Landing | `components/Auth.tsx` | Hero con explicación, botón principal "Probar sin cuenta", login por enlace mágico y sección con scroll de las 4 vistas (imágenes en `public/shots/`). Está pensada para la captura automática de los jueces (título, descripción, screenshot, video de scroll). |
| Capturar | `components/Capture.tsx` | Textarea central con placeholders rotativos. Enter suelta el pensamiento y se lanza la animación: anillos de luz, partículas y una burbuja que vuela del blanco al color de su categoría hasta una de 10 órbitas fijas (4 en móvil). Un chip muestra la clasificación con el botón "Ajustar". Si no hay datos, sugerencias y "Cargar mente de ejemplo". |
| Mind Space | `components/MindSpace.tsx` | Grafo de fuerzas (d3-force) dibujado en canvas: categorías como nodos grandes y pensamientos como estrellas, unidos a su categoría y por similitud. Permite arrastrar, hacer zoom y desplazar, buscar, mostrar u ocultar categorías, enfocar una (clic en el nodo o doble clic en la leyenda), ver tooltips y reproducir la evolución en el tiempo con la barra inferior. |
| Claridad | `components/Clarity.tsx` | Sección "Próximo" (fechas pendientes, vencidas en rojo), grupos por categoría, tema o prioridad, filtros, búsqueda, completar pendientes, cambiar el color de una categoría (clic en su punto) y renombrarla (doble clic). |
| Life Recap | `components/Recap.tsx` | Periodos: semana, mes, trimestre, año o toda la vida. Incluye estadísticas, insights generados por reglas, barras por categoría y tema, calendario de actividad, evolución mensual (SVG) y timeline de momentos. |
| Detalle | `components/ThoughtPanel.tsx` | Panel lateral para editar texto, categoría (o crear una nueva), prioridad, fecha y temas; completar; ver pensamientos conectados; borrar. |
| Menú ⋯ | `components/App.tsx` | Cargar mente de ejemplo, vaciar todo, cerrar sesión (pide confirmación a los invitados anónimos) o salir del modo demo. |

Atajos de teclado: `1`–`4` cambian de vista fuera de un campo de texto y `Alt+1…4` en cualquier sitio. `Esc` cierra el panel.

### Clasificador (`src/lib/classifier.ts`)
- Trabaja sobre texto normalizado (minúsculas, sin acentos). Cada tipo (`KINDS`) tiene expresiones regulares con peso y gana la puntuación más alta. Por defecto el tipo es `nota`.
- **Categorías:** pendiente, recordatorio, promesa, idea, aprendizaje, recuerdo, oportunidad, necesidad, avance, nota. Cada una se crea la primera vez que se usa, con un color aleatorio de la paleta (`palette.ts`).
- **Temas:** hasta 3 por pensamiento, a partir de diccionarios (Trabajo, Negocio, Salud, Familia, Relaciones, Dinero, Estudio, Hogar, Viajes, Creatividad, Bienestar, Tecnología). Si no detecta ninguno, asigna "Personal".
- **Fechas** (`parseDue`): hoy, mañana, pasado mañana, días de la semana, "el 15", "en N días/semanas/meses", "a las 5" (se interpreta como 17:00) y "5pm".
- **Prioridad y fecha:** solo los tipos accionables (`ACTIONABLE`) conservan fecha y suben a prioridad alta por "hoy" o "urgente". Los recuerdos o aprendizajes que dicen "hoy" no.
- **Para sustituirlo por un LLM:** basta con devolver la misma forma `Classification` (`types.ts`).

### Conexiones (`src/lib/connections.ts`)
La puntuación es: temas compartidos ×0,9 + misma categoría 0,4 + Jaccard de palabras clave ×4. Se queda con las 3 mejores aristas por nodo que superen el umbral 1,1. El cálculo es O(n²): aceptable hasta unos cientos de pensamientos.

## 5. Datos y seguridad (Supabase)

El esquema está en `supabase/schema.sql`. Se puede ejecutar varias veces (los `drop policy if exists` provocan la advertencia de "operaciones destructivas", pero no borran datos).

- `categories(id, user_id, key, name, color, created_at)`, con `unique(user_id, key)`.
- `thoughts(id, user_id, content, category_id → categories, topics text[], priority alta|media|baja, due_at, done, created_at)`.
- `user_id` toma por defecto `auth.uid()`, así que el cliente nunca lo envía.
- El proyecto tiene **desactivado el acceso automático de la API a tablas nuevas**. Por eso el esquema concede permisos de forma explícita: `select/insert/update/delete` a `authenticated` y ninguno a `anon`. **Toda tabla nueva necesita sus GRANT y su RLS.**
- **RLS:** cada fila solo es accesible si `auth.uid() = user_id`. Además, un pensamiento solo puede referenciar categorías del mismo usuario.
- **Invitados anónimos:** son usuarios `authenticated` con su propio uid (`is_anonymous = true`), aislados por las mismas políticas. Si cierran sesión pierden el acceso a sus datos para siempre.
- **Prueba de aislamiento:** `node --env-file=.env.local scripts/rls-test.mjs` crea dos invitados anónimos que intentan leer, editar, borrar, suplantar y apropiarse de los datos del otro por REST. Debe terminar en `ALL PASS`. Requiere el acceso anónimo activado.
- **Claves:** el cliente solo usa la *publishable key*, que es pública por diseño. La *secret* o *service_role key* **nunca** debe ir al repositorio ni al cliente.

### Configuración manual del dashboard de Supabase (no está en el repositorio)
- Authentication → Sign In / Providers: **Email** activado y **Allow anonymous sign-ins** activado.
- Authentication → URL Configuration:
  - Site URL: `https://life-inbox-bay.vercel.app`
  - Redirect URLs: `https://life-inbox-bay.vercel.app/**` y `http://localhost:3000/**`
- Data API activada; acceso automático a tablas nuevas desactivado; RLS automático activado.

## 6. Estructura de archivos

```
life-inbox/
├─ PROJECT_CONTEXT.md        ← este documento
├─ README.md                 resumen y puesta en marcha
├─ AGENTS.md                 reglas de Next.js para agentes (lo regenera `next dev`)
├─ supabase/schema.sql       tablas, GRANT y RLS
├─ scripts/rls-test.mjs      prueba de aislamiento entre usuarios (RLS)
├─ .env.local.example        plantilla de variables (.env.local está ignorado por git)
├─ public/shots/*.jpg        capturas usadas en la landing
└─ src/
   ├─ app/
   │  ├─ layout.tsx          metadatos (título, descripción, OpenGraph), fuentes Geist
   │  ├─ page.tsx            <Suspense><App/></Suspense>
   │  └─ globals.css         tokens de color, aurora, estrellas, .glass
   ├─ components/
   │  ├─ App.tsx             auth/modos de datos, navegación, menú, panel, avisos de error
   │  ├─ Auth.tsx            landing + login + invitado
   │  ├─ Capture.tsx, MindSpace.tsx, Clarity.tsx, Recap.tsx, ThoughtPanel.tsx
   │  └─ format.ts           fechas relativas y etiquetas de prioridad
   └─ lib/
      ├─ types.ts            Thought, Category, Classification, View
      ├─ store.ts            interfaz Store + localStore + supabaseStore + cliente Supabase
      ├─ useLifeInbox.ts     estado, acciones, cola de escrituras, datos de ejemplo
      ├─ classifier.ts       clasificación por reglas y fechas
      ├─ connections.ts      similitud y aristas
      ├─ palette.ts          colores de categoría (8 validados para daltonismo y contraste + 4 extra)
      └─ seed.ts             unos 45 pensamientos de ejemplo repartidos en 10 meses
```

## 7. Decisiones técnicas

- **Next.js 16.5 (App Router, Turbopack, `cacheComponents: true`):** las API difieren de versiones anteriores. Consulta `node_modules/next/dist/docs/` antes de usar funciones de Next. No uses `Math.random()`, `Date.now()` ni `localStorage` durante el render; usa efectos, handlers o `useSyncExternalStore`.
- **Linter de React 19 estricto:** no permite `setState` síncrono dentro de efectos ni acceder a refs durante el render.
- **Toda la app es un componente cliente:** el producto es interactivo y privado, así que no hay SSR de datos y la página se sirve como estática.
- **Clasificación por reglas en lugar de IA:** fue una decisión del hackathon por coste, latencia y simplicidad. La interfaz `Classification` deja preparado el cambio a un LLM.
- **Mind Space en canvas 2D con d3-force:** rinde bien con cientos de nodos y permite efectos de brillo. Evitamos librerías de grafos para no perder control visual.
- **Motion** (`motion/react`) para todas las animaciones.
- **Paleta:** las 8 categorías principales están validadas contra el fondo `#0c0c14` (separación para daltonismo ≥ 10 y contraste ≥ 3:1). El color nunca es la única señal: siempre va acompañado del nombre.
- **Autenticación sin contraseñas:** enlace mágico más invitado anónimo, para reducir la fricción de prueba.
- **Escrituras serializadas:** garantizan el orden entre la categoría y el pensamiento, y entre la inserción y las ediciones posteriores.

## 8. Ejecución y despliegue

En esta máquina, Node está instalado en `~/.local/node/bin` (sin Homebrew) y la GitHub CLI en `~/.local/bin/gh`.

```bash
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$PATH"
cd life-inbox
npm install
cp .env.local.example .env.local      # rellenar URL + publishable key (o dejar sin crear → modo local)
npm run dev                           # http://localhost:3000
npx tsc --noEmit && npx eslint src    # tipos + lint (deben quedar limpios)
npm run build                         # build de producción
```

Variables de entorno (las lee `store.ts`): `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (también acepta `NEXT_PUBLIC_SUPABASE_ANON_KEY`).

**Desplegar a producción** (desde `main`, con la CLI de Vercel ya autenticada):
```bash
git switch main && git merge --no-ff develop && git tag vX.Y.Z && git push --follow-tags
npx vercel --prod --yes
```
Las variables ya están guardadas en el entorno *Production* del proyecto de Vercel. Si algún día se conecta Git (`vercel git connect`), hay que añadirlas también al entorno *Preview* para que `develop` genere previsualizaciones.

## 9. Limitaciones conocidas

- **Clasificador:** se basa en reglas en español. No entiende ironía, contexto ni otros idiomas (solo algo de inglés). Falla con frases sin palabras clave, que acaban como "Nota".
- **Fallos de guardado:** la UI optimista no revierte el cambio. Se muestra un aviso, pero al recargar desaparece lo que no se guardó. Tampoco hay reintentos ni cola offline.
- **Invitados anónimos:**
  - Si cierran sesión o borran los datos del navegador, pierden su espacio.
  - Aún no hay forma de convertir un invitado en una cuenta con correo.
  - Los usuarios anónimos se acumulan en `auth.users` sin limpieza automática.
- **Demo local de respaldo:** los datos viven solo en ese navegador.
- **Enlace mágico:** usa el SMTP integrado de Supabase, que tiene un límite muy bajo de correos por hora. Para producción real se necesita un SMTP propio.
- **Rendimiento:** `connections.ts` es O(n²) y el grafo se recalcula en cada cambio. Habrá que optimizarlo a partir de unos 1.000 pensamientos.
- **Calidad de datos y convivencia:**
  - Las categorías creadas a la vez en dos pestañas pueden chocar con `unique(user_id, key)`.
  - No hay sincronización en tiempo real entre pestañas o dispositivos; hay que recargar.
- **Pruebas:** no hay tests automatizados en el repositorio. Solo existe `scripts/rls-test.mjs`; la verificación de la UI se hizo con Playwright desde fuera del repositorio.
- **Capturas de la landing:** son imágenes estáticas tomadas con los datos de ejemplo. Hay que actualizarlas si cambia la UI.

## 10. Pendientes (priorizados)

**Estabilidad y producción**
1. Conectar Vercel con Git (`main` para producción, `develop` para previsualizaciones) y añadir las variables al entorno *Preview*.
2. Configurar un SMTP propio en Supabase (por ejemplo, Resend) y personalizar la plantilla del enlace mágico.
3. Activar CAPTCHA (Turnstile) para los registros anónimos y revisar los límites de frecuencia.
4. Subir al repositorio tests automatizados: unitarios del clasificador y `parseDue`, y e2e con Playwright, incluida la prueba de RLS.
5. Reintentos o revertir cambios cuando falla una escritura; aviso de sin conexión.

**Producto** (no empezar sin aprobación)
- Convertir un invitado en cuenta (`updateUser({ email })` o `linkIdentity`) para no perder datos.
- Migrar el modo demo local a Supabase al iniciar sesión.
- Clasificación con LLM detrás de la interfaz `Classification`; embeddings (pgvector) para las conexiones.
- Recordatorios reales (notificaciones o correo) para `due_at`.
- Sincronización en tiempo real (Supabase Realtime).
- Exportar e importar datos.
