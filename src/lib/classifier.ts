import type { Classification, Priority } from "./types";

/**
 * Rule-based classifier (no AI yet). Works on accent-stripped lowercase text,
 * Spanish first with some English. Designed so it can be swapped later for an
 * LLM call that returns the same `Classification` shape.
 */

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

interface KindRule {
  key: string;
  name: string;
  patterns: [RegExp, number][];
  basePriority: Priority;
}

const w = (re: RegExp, weight = 1): [RegExp, number] => [re, weight];

export const KINDS: KindRule[] = [
  {
    key: "pendiente",
    name: "Pendiente",
    basePriority: "media",
    patterns: [
      w(/\b(tengo que|hay que|debo|tendria que|toca)\b/, 2),
      w(/\b(pendiente|to ?do|tarea)\b/, 2),
      w(/^(comprar|llamar|enviar|mandar|pagar|terminar|revisar|agendar|hacer|escribir|preparar|contestar|responder|arreglar|limpiar|reservar|buscar|actualizar|entregar|organizar)\b/, 2),
      w(/\b(comprar|llamar a|enviar|mandar|pagar|entregar|contestar|reservar)\b/),
    ],
  },
  {
    key: "recordatorio",
    name: "Recordatorio",
    basePriority: "media",
    patterns: [
      w(/\b(recordar|recuerdame|recordarme|no olvidar|no olvides|que no se me olvide|remind)\b/, 3),
      w(/\b(cita|cumpleanos|aniversario|vence|vencimiento|reunion|junta)\b/, 1.5),
      w(/\ba las \d/, 1),
    ],
  },
  {
    key: "promesa",
    name: "Promesa",
    basePriority: "alta",
    patterns: [
      w(/\b(prometi|le prometi|me comprometi|compromiso|promesa|quede en|quede con|le dije que (le|lo|la)|di mi palabra)\b/, 3),
    ],
  },
  {
    key: "idea",
    name: "Idea",
    basePriority: "baja",
    patterns: [
      w(/\b(idea|que tal si|y si |se me ocurre|se me ocurrio|podriamos|podria crear|concepto)\b/, 2.5),
      w(/\b(app|startup|negocio|producto|emprendimiento|marca|proyecto|plataforma|inventar|disenar)\b/, 1),
    ],
  },
  {
    key: "aprendizaje",
    name: "Aprendizaje",
    basePriority: "baja",
    patterns: [
      w(/\b(aprendi|leccion|descubri que|me di cuenta|entendi que|insight|til|learned)\b/, 3),
      w(/\b(lei|libro|curso|podcast|articulo|cita de|frase)\b/, 1),
    ],
  },
  {
    key: "recuerdo",
    name: "Recuerdo",
    basePriority: "baja",
    patterns: [
      w(/\b(recuerdo cuando|me acorde|hoy fue|ayer fue|fue increible|fue hermoso|que bonito|momento|vivimos|pasamos el dia|nunca olvidare)\b/, 2.5),
      w(/\b(ayer|el fin de semana|las vacaciones)\b.*\b(fuimos|estuve|estuvimos|vi|conoci)\b/, 2),
    ],
  },
  {
    key: "oportunidad",
    name: "Oportunidad",
    basePriority: "media",
    patterns: [
      w(/\b(oportunidad|convocatoria|vacante|beca|podria aplicar|aplicar a|cliente potencial|alianza|socio|inversion|inversionista|networking|hackathon|concurso)\b/, 2.5),
    ],
  },
  {
    key: "necesidad",
    name: "Necesidad",
    basePriority: "media",
    patterns: [
      w(/\b(necesito|me hace falta|me falta|hace falta|quiero comprar|me gustaria tener|urge tener|ocupo)\b/, 2),
    ],
  },
  {
    key: "avance",
    name: "Avance",
    basePriority: "baja",
    patterns: [
      w(/\b(logre|termine|complete|lance|consegui|por fin|avance|avanzamos|cerramos|gane|ganamos|aprobaron|publique|entregue)\b/, 3),
    ],
  },
];

export const NOTE_KIND = { key: "nota", name: "Nota", basePriority: "baja" as Priority };

const TOPICS: [string, RegExp][] = [
  ["Trabajo", /\b(trabajo|jefe|oficina|equipo|junta|reunion|cliente|proyecto|presentacion|entrega|deadline|correo|email|chamba)\b/],
  ["Negocio", /\b(negocio|startup|emprend\w*|venta|ventas|marca|producto|mercado|inversion\w*|socio|monetiz\w*|app|plataforma|saas)\b/],
  ["Salud", /\b(salud|doctor|medico|dentista|ejercicio|gym|gimnasio|correr|dieta|dormir|sueno|terapia|pastilla|cita medica|yoga)\b/],
  ["Familia", /\b(mama|papa|hermano|hermana|hijo|hija|familia|abuela|abuelo|tia|tio|primo|prima)\b/],
  ["Relaciones", /\b(amigo|amiga|amigos|pareja|novio|novia|esposa|esposo|relacion)\b/],
  ["Dinero", /\b(dinero|pagar|pago|ahorro|ahorrar|banco|tarjeta|deuda|presupuesto|impuestos|sat|factura|renta|sueldo|gasto)\b/],
  ["Estudio", /\b(estudiar|curso|clase|examen|universidad|maestria|tesis|libro|leer|aprender|idioma|ingles)\b/],
  ["Hogar", /\b(casa|depa|departamento|hogar|limpiar|super|supermercado|comida|cocinar|mueble|plantas|mascota|perro|gato)\b/],
  ["Viajes", /\b(viaje|viajar|vuelo|hotel|vacaciones|pasaporte|visa|playa|maleta|aeropuerto)\b/],
  ["Creatividad", /\b(escribir|musica|dibujar|pintar|foto|fotografia|diseno|disenar|video|arte|cancion|poema|crear)\b/],
  ["Bienestar", /\b(meditar|meditacion|ansiedad|estres|feliz|triste|agradecido|gratitud|calma|mente|emocion\w*|paz)\b/],
  ["Tecnología", /\b(codigo|programar|software|ia|ai|computadora|laptop|servidor|supabase|react|web|api|datos)\b/],
];

const HIGH = /\b(urgente|asap|cuanto antes|ya mismo|hoy|importante|critico|deadline|sin falta|prioridad)\b|!!/;
const LOW = /\b(algun dia|eventualmente|cuando pueda|tal vez|quiza|quizas|sin prisa|someday|maybe)\b/;

const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

/** Extracts a due date from natural Spanish phrases. `now` is injectable for tests/seeding. */
export function parseDue(text: string, now: Date = new Date()): string | null {
  const t = normalize(text);
  let d: Date | null = null;
  const base = new Date(now);
  base.setSeconds(0, 0);

  if (/\bpasado manana\b/.test(t)) {
    d = new Date(base); d.setDate(d.getDate() + 2); d.setHours(9, 0);
  } else if (/\bmanana\b/.test(t) && !/\b(en|por|de) la manana\b/.test(t)) {
    d = new Date(base); d.setDate(d.getDate() + 1); d.setHours(9, 0);
  } else if (/\b(hoy|esta noche|esta tarde)\b/.test(t)) {
    d = new Date(base); d.setHours(/noche/.test(t) ? 20 : 18, 0);
  } else {
    const inN = t.match(/\ben (\d+|un|una|dos|tres) (dia|dias|semana|semanas|mes|meses)\b/);
    if (inN) {
      const words: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3 };
      const n = words[inN[1]] ?? parseInt(inN[1], 10);
      d = new Date(base); d.setHours(9, 0);
      if (inN[2].startsWith("dia")) d.setDate(d.getDate() + n);
      else if (inN[2].startsWith("semana")) d.setDate(d.getDate() + 7 * n);
      else d.setMonth(d.getMonth() + n);
    } else {
      const wd = WEEKDAYS.findIndex((name) => new RegExp(`\\b(el |este |proximo |el proximo )?${name}\\b`).test(t));
      if (wd >= 0) {
        d = new Date(base); d.setHours(9, 0);
        let diff = (wd - d.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        d.setDate(d.getDate() + diff);
      } else {
        const dayOf = t.match(/\bel (\d{1,2})\b(?! de la)/);
        if (dayOf) {
          const day = parseInt(dayOf[1], 10);
          if (day >= 1 && day <= 31) {
            d = new Date(base); d.setHours(9, 0); d.setDate(day);
            if (d < base) d.setMonth(d.getMonth() + 1);
          }
        }
      }
    }
  }

  const time = t.match(/\ba las (\d{1,2})(?::(\d{2}))?\s*(am|pm|de la tarde|de la noche|de la manana)?/) ??
    t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (time) {
    if (!d) {
      d = new Date(base);
    }
    let h = parseInt(time[1], 10);
    const m = time[2] ? parseInt(time[2], 10) : 0;
    const suf = time[3] ?? "";
    if ((suf === "pm" || suf.includes("tarde") || suf.includes("noche")) && h < 12) h += 12;
    if (!suf && h >= 1 && h <= 7) h += 12; // "a las 5" usually means 17:00
    d.setHours(h, m);
    if (d < base && !/\b(hoy|manana)\b/.test(t)) d.setDate(d.getDate() + 1);
  }
  return d ? d.toISOString() : null;
}

/** Kinds that represent something to act on (show a checkbox). */
export const ACTIONABLE = new Set(["pendiente", "recordatorio", "promesa", "oportunidad", "necesidad"]);

export function classify(text: string, now: Date = new Date()): Classification {
  const t = normalize(text.trim());

  let best: { key: string; name: string; basePriority: Priority; score: number } = { ...NOTE_KIND, score: 0 };
  for (const k of KINDS) {
    let score = 0;
    for (const [re, weight] of k.patterns) if (re.test(t)) score += weight;
    if (score > best.score) best = { key: k.key, name: k.name, basePriority: k.basePriority, score };
  }

  const topics = TOPICS.filter(([, re]) => re.test(t)).map(([name]) => name).slice(0, 3);
  if (topics.length === 0) topics.push("Personal");

  let due = parseDue(text, now);
  // A date but no clear kind → it's a reminder.
  if (due && best.key === "nota") best = { key: "recordatorio", name: "Recordatorio", basePriority: "media", score: 1 };
  const actionable = ACTIONABLE.has(best.key);
  if (!actionable) due = null; // memories/learnings/ideas mentioning "hoy" or "el lunes" aren't deadlines

  let priority: Priority = best.basePriority;
  if (actionable && HIGH.test(t)) priority = "alta";
  else if (!actionable && /\b(urgente|importante|critico|prioridad)\b|!!/.test(t)) priority = "alta";
  else if (LOW.test(t)) priority = "baja";
  else if (due) {
    const hours = (new Date(due).getTime() - now.getTime()) / 36e5;
    if (hours < 36) priority = "alta";
  }

  return { categoryKey: best.key, categoryName: best.name, topics, priority, due_at: due };
}

