# Plataforma de tarjetas en Vercel

1. Sube esta carpeta (`vercel/`) a un repositorio de GitHub.
2. Vercel → Add New → Project → importa ese repositorio → Deploy.
3. Proyecto → Storage (o Marketplace) → Upstash → Redis (plan gratis) → Connect. Vercel crea solo las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
4. Proyecto → Settings → Environment Variables → añade `ADMIN_PASSWORD` = tu contraseña.
5. Deployments → Redeploy, para que el proyecto cargue las variables.
6. Settings → Domains → añade `opina.tudominio.es` y crea en tu proveedor de dominio el registro DNS que te indique Vercel.
7. Abre `https://opina.tudominio.es/admin`, entra con el usuario `admin` y asigna los destinos.

Prueba: `https://TU-PROYECTO.vercel.app/T0001` tiene que mostrar "sin activar" y, después de asignarle un destino, llevarte a Google.

Importante: imprime las tarjetas con **tu dominio**, no con el `.vercel.app`. Así puedes cambiar de hosting más adelante sin reimprimir.
