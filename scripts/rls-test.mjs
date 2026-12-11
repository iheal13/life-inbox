// RLS isolation test against the real Supabase REST API, using two anonymous users.
// Requires "Allow anonymous sign-ins" enabled. Creates two anonymous users and cleans up its rows.
// Usage: node --env-file=.env.local scripts/rls-test.mjs
const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
const K = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!U || !K) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  process.exit(1);
}
const results = [];
const check = (name, ok, detail = "") => results.push({ ok, name, detail });
async function api(path, { token, method = "GET", body, prefer } = {}) {
  const h = { apikey: K, "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  if (prefer) h.Prefer = prefer;
  const r = await fetch(U + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, json };
}
async function anonUser() {
  const r = await api("/auth/v1/signup", { method: "POST", body: {} });
  if (!r.json.access_token) throw new Error("anonymous signup failed: " + JSON.stringify(r.json));
  return { token: r.json.access_token, id: r.json.user.id, anon: r.json.user.is_anonymous };
}
const uuid = () => crypto.randomUUID();
const rep = "return=representation";

// 0. No session
let r = await api("/rest/v1/thoughts?select=id");
check("Sin sesión no puede leer thoughts", r.status === 401 || r.status === 403 || r.json?.code === "42501", `HTTP ${r.status}`);
r = await api("/rest/v1/categories", { method: "POST", body: { key: "x", name: "x", color: "#fff" } });
check("Sin sesión no puede insertar", r.status >= 400, `HTTP ${r.status}`);

const A = await anonUser(); const B = await anonUser();
check("Invitados anónimos con uid distinto", A.id !== B.id && A.anon && B.anon);

// A creates data
const catA = uuid(), thA = uuid();
r = await api("/rest/v1/categories", { token: A.token, method: "POST", body: { id: catA, key: "idea", name: "Idea", color: "#338ced" }, prefer: rep });
check("A crea su categoría", r.status === 201 && r.json[0]?.user_id === A.id, `HTTP ${r.status}`);
r = await api("/rest/v1/thoughts", { token: A.token, method: "POST", body: { id: thA, content: "secreto de A", category_id: catA, topics: ["Personal"] }, prefer: rep });
check("A crea su pensamiento (user_id asignado por defecto)", r.status === 201 && r.json[0]?.user_id === A.id, `HTTP ${r.status}`);

// B attacks
r = await api("/rest/v1/thoughts?select=*", { token: B.token });
check("B no ve los pensamientos de A", Array.isArray(r.json) && r.json.length === 0, JSON.stringify(r.json).slice(0, 80));
r = await api(`/rest/v1/categories?id=eq.${catA}`, { token: B.token });
check("B no ve las categorías de A", Array.isArray(r.json) && r.json.length === 0);
r = await api(`/rest/v1/thoughts?id=eq.${thA}`, { token: B.token, method: "PATCH", body: { content: "hackeado" }, prefer: rep });
check("B no puede editar el pensamiento de A", Array.isArray(r.json) && r.json.length === 0, `HTTP ${r.status}`);
r = await api(`/rest/v1/thoughts?id=eq.${thA}`, { token: B.token, method: "DELETE", prefer: rep });
check("B no puede borrar el pensamiento de A", Array.isArray(r.json) && r.json.length === 0, `HTTP ${r.status}`);
r = await api("/rest/v1/thoughts", { token: B.token, method: "POST", body: { content: "suplantación", category_id: catA, user_id: A.id } });
check("B no puede insertar a nombre de A", r.status >= 400, `HTTP ${r.status} ${r.json?.code ?? ""}`);
r = await api("/rest/v1/thoughts", { token: B.token, method: "POST", body: { content: "colado", category_id: catA } });
check("B no puede colgar pensamientos en una categoría de A", r.status >= 400, `HTTP ${r.status} ${r.json?.code ?? ""}`);
r = await api("/rest/v1/categories", { token: B.token, method: "POST", body: { key: "z", name: "z", color: "#fff", user_id: A.id } });
check("B no puede crear categorías a nombre de A", r.status >= 400, `HTTP ${r.status}`);
r = await api(`/rest/v1/thoughts?id=eq.${thA}`, { token: B.token, method: "PATCH", body: { user_id: B.id }, prefer: rep });
check("B no puede apropiarse del pensamiento de A", Array.isArray(r.json) && r.json.length === 0, `HTTP ${r.status}`);

// A intact
r = await api(`/rest/v1/thoughts?id=eq.${thA}&select=content`, { token: A.token });
check("Los datos de A siguen intactos", r.json?.[0]?.content === "secreto de A");
r = await api(`/rest/v1/thoughts?id=eq.${thA}`, { token: A.token, method: "PATCH", body: { user_id: B.id }, prefer: rep });
check("A no puede regalar filas a otro usuario", r.status >= 400, `HTTP ${r.status}`);

// cleanup
await api(`/rest/v1/thoughts?id=eq.${thA}`, { token: A.token, method: "DELETE" });
await api(`/rest/v1/categories?id=eq.${catA}`, { token: A.token, method: "DELETE" });
r = await api(`/rest/v1/thoughts?select=id`, { token: A.token });
check("Limpieza: A borra sus datos de prueba", Array.isArray(r.json) && r.json.length === 0);

for (const x of results) console.log(x.ok ? "PASS" : "FAIL", "-", x.name, x.detail ? `(${x.detail})` : "");
const allOk = results.every((x) => x.ok);
console.log(allOk ? "\nALL PASS" : "\nSOME FAILED");
process.exit(allOk ? 0 : 1);
