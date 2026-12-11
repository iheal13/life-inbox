# Life Inbox

**Empty your mind. Find clarity.**

Un espacio personal de captura, organización y comprensión mental. Primero captura; el orden viene después.

## Qué hace

| Vista | Para qué sirve |
|---|---|
| **Capturar** | Un globo de texto en el centro de un espacio vacío. Escribes, pulsas Enter y el pensamiento sale disparado con luz y se convierte en una burbuja del color de su categoría. |
| **Mind Space** | Tu universo mental: cada pensamiento es una estrella conectada a su categoría y a ideas parecidas. Puedes arrastrar, hacer zoom, buscar, enfocar una categoría y reproducir cómo creció tu mente con el tiempo. |
| **Claridad** | Todo organizado de forma automática: próximos recordatorios, grupos por categoría, tema o prioridad, y pendientes que puedes marcar como hechos. Cambias el color de una categoría con un clic en su punto y la renombras con doble clic. |
| **Life Recap** | Retrospectiva por semana, mes, trimestre, año o toda la vida: estadísticas, patrones generados automáticamente, temas dominantes, ritmo diario, evolución mensual y momentos clave. |

Atajos: `Alt + 1…4` para cambiar de vista y `Esc` para cerrar el panel de detalle.

### Clasificación automática

`src/lib/classifier.ts` clasifica cada pensamiento con reglas en español (sin IA por ahora). Asigna:
- **Categoría:** Pendiente, Recordatorio, Promesa, Idea, Aprendizaje, Recuerdo, Oportunidad, Necesidad, Avance o Nota. Las categorías aparecen a medida que se usan, cada una con un color aleatorio que luego puedes cambiar.
- **Temas:** Trabajo, Negocio, Salud, Familia, Dinero, Estudio, Hogar, Viajes, Creatividad, Bienestar, Tecnología…
- **Prioridad:** alta, media o baja, según palabras como "urgente" o "algún día" y la cercanía de la fecha.
- **Fecha:** extraída de frases como "mañana a las 5", "el viernes", "el 15" o "en 2 semanas".

Las conexiones entre pensamientos (`src/lib/connections.ts`) se calculan por temas compartidos, misma categoría y palabras clave en común. Más adelante el clasificador se puede sustituir por un LLM que devuelva la misma estructura `Classification`.

## Ejecutar

```bash
npm install
npm run dev        # http://localhost:3000
```

Sin configurar nada, la app funciona en **modo local**: los datos se guardan en el navegador. Usa "Cargar mente de ejemplo" para ver el Mind Space y el Recap con datos.

## Conectar Supabase

1. Crea una cuenta y un proyecto nuevo en <https://supabase.com>.
2. En el proyecto, abre **SQL Editor → New query**, pega el contenido de `supabase/schema.sql` y pulsa **Run**. Esto crea las tablas `categories` y `thoughts` con Row Level Security, de modo que cada usuario solo ve lo suyo.
3. En **Authentication → URL Configuration**, pon `http://localhost:3000` como *Site URL*. Añade también la URL de producción cuando despliegues.
4. En **Project Settings → API**, copia la *Project URL* y la *anon / publishable key*.
5. Copia `.env.local.example` como `.env.local`, pega esos valores y reinicia `npm run dev`.

A partir de ese momento la app pide tu correo, te envía un enlace mágico para entrar sin contraseña y guarda todo en Supabase.

## Stack

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Motion · d3-force (canvas) · Supabase (Auth + Postgres + RLS)
