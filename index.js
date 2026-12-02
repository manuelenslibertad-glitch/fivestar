// Plataforma de redirección para tarjetas de reseña - versión VERCEL + Upstash Redis
// - https://TU-DOMINIO/T0001  -> redirige al destino guardado para T0001
// - https://TU-DOMINIO/admin  -> panel (usuario: admin, contraseña: ADMIN_PASSWORD)
// Variables de entorno: ADMIN_PASSWORD y las de Upstash (KV_REST_API_URL + KV_REST_API_TOKEN
// o UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN), que Vercel crea al conectar Upstash.

const ID_RE = /^[A-Za-z0-9_-]{2,32}$/;
const SET_IDS = "tarjetas:ids";

async function redis(...cmd) {
  const base = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(base, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const leer = async (id) => { const v = await redis("GET", "tarjeta:" + id); return v ? JSON.parse(v) : null; };
const guardar = async (id, d) => { await redis("SET", "tarjeta:" + id, JSON.stringify(d)); await redis("SADD", SET_IDS, id); };

export async function GET(req) { return manejar(req); }
export async function POST(req) { return manejar(req); }

async function manejar(req) {
  const url = new URL(req.url);
  const path = (url.searchParams.get("p") || "").replace(/^\/+|\/+$/g, "");

  if (path === "") return html("<h2>Tarjetas de reseña</h2>", 200);
  if (path === "admin" || path.startsWith("admin/")) {
    if (!autorizado(req)) {
      return new Response("Acceso restringido", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="admin"' } });
    }
    return admin(req, path);
  }

  if (!ID_RE.test(path)) return html("<h2>Enlace no válido</h2>", 404);
  const id = path.toUpperCase();
  const dato = await leer(id);
  if (!dato || !dato.destino || dato.activa === false) {
    return html(`<h2>Tarjeta ${esc(id)} sin activar</h2><p>Esta tarjeta todavía no tiene destino asignado.</p>`, 404);
  }
  dato.lecturas = (dato.lecturas || 0) + 1;
  dato.ultima = new Date().toISOString();
  await redis("SET", "tarjeta:" + id, JSON.stringify(dato));
  return new Response(null, { status: 302, headers: { Location: dato.destino, "Cache-Control": "no-store" } });
}

function autorizado(req) {
  const h = req.headers.get("authorization") || "";
  if (!h.startsWith("Basic ") || !process.env.ADMIN_PASSWORD) return false;
  const [u, p] = atob(h.slice(6)).split(":");
  return u === "admin" && p === process.env.ADMIN_PASSWORD;
}

async function admin(req, path) {
  if (path === "admin/api/list") {
    const ids = ((await redis("SMEMBERS", SET_IDS)) || []).sort();
    const out = [];
    for (const id of ids) out.push({ id, ...(await leer(id)) });
    return json(out);
  }
  if (path === "admin/api/set" && req.method === "POST") {
    const b = await req.json();
    const desde = parseInt(b.desde, 10), hasta = parseInt(b.hasta || b.desde, 10);
    const prefijo = (b.prefijo || "T").toUpperCase();
    if (!/^https:\/\//.test(b.destino || "")) return json({ error: "El destino debe empezar por https://" }, 400);
    if (!(desde >= 1 && hasta >= desde && hasta - desde < 1000)) return json({ error: "Rango no válido" }, 400);
    for (let n = desde; n <= hasta; n++) {
      const id = prefijo + String(n).padStart(4, "0");
      const prev = (await leer(id)) || {};
      await guardar(id, { ...prev, destino: b.destino, cliente: b.cliente || prev.cliente || "", activa: b.activa !== false });
    }
    return json({ ok: true, cambiadas: hasta - desde + 1 });
  }
  return html(PANEL, 200);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const html = (b, s) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;max-width:720px;margin:40px auto;padding:0 16px">${b}`, { status: s, headers: { "Content-Type": "text/html; charset=utf-8" } });

const PANEL = `<h2>Panel de tarjetas</h2>
<form id="f" style="display:grid;gap:8px;grid-template-columns:1fr 1fr">
  <label>Prefijo <input name="prefijo" value="T"></label>
  <label>Cliente / negocio <input name="cliente"></label>
  <label>Desde nº <input name="desde" type="number" min="1" value="1" required></label>
  <label>Hasta nº <input name="hasta" type="number" min="1" value="1" required></label>
  <label style="grid-column:1/3">Destino (enlace de reseñas de Google)
    <input name="destino" style="width:100%" placeholder="https://g.page/r/XXXXXXXX/review" required></label>
  <label><input type="checkbox" name="activa" checked> Activa</label>
  <button>Guardar</button>
</form>
<p id="msg"></p>
<table border="1" cellpadding="4" style="border-collapse:collapse;width:100%;font-size:14px">
<thead><tr><th>ID</th><th>Cliente</th><th>Destino</th><th>Lecturas</th><th>Activa</th></tr></thead><tbody id="t"></tbody></table>
<script>
const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function cargar(){const r=await fetch('/admin/api/list');const d=await r.json();
 document.getElementById('t').innerHTML=d.map(x=>'<tr><td>'+e(x.id)+'</td><td>'+e(x.cliente)+'</td><td style="word-break:break-all">'+e(x.destino)+'</td><td>'+(x.lecturas||0)+'</td><td>'+(x.activa===false?'no':'sí')+'</td></tr>').join('');}
document.getElementById('f').onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.target);
 const b=Object.fromEntries(f);b.activa=f.get('activa')==='on';
 const r=await fetch('/admin/api/set',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
 const j=await r.json();document.getElementById('msg').textContent=j.ok?('Guardado: '+j.cambiadas+' tarjeta(s)'):j.error;cargar();};
cargar();
</script>`;
