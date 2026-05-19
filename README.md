# NOIR — Tienda de Ropa Online

Plataforma de ecommerce + delivery con WhatsApp y Google Sheets.
Stack: HTML + CSS + JavaScript Vanilla · Google Apps Script · Netlify

---

## Estructura del proyecto

```
noir/
├── index.html              ← Redirige a /public/index.html
├── favicon.svg             ← Ícono de la app
├── manifest.json           ← PWA manifest
├── netlify.toml            ← Configuración de deploy
├── robots.txt              ← SEO robots
├── sitemap.xml             ← Sitemap (actualiza TU_DOMINIO.com)
│
├── public/                 ← Tienda visible para clientes
│   ├── index.html          ← Página principal de la tienda
│   ├── style.css           ← Diseño completo (dark mode)
│   ├── config.js           ← ★ EDITA ESTE ARCHIVO para conectar Sheets
│   ├── api.js              ← Capa de datos (JSON o Sheets)
│   └── app.js              ← Lógica: catálogo, carrito, checkout, WhatsApp
│
├── admin/                  ← Panel privado del dueño
│   ├── admin.html          ← Interfaz del panel
│   ├── admin.css           ← Estilos del panel
│   └── admin.js            ← Lógica: CRUD, pedidos, estadísticas
│
├── backend/
│   └── appscript.gs        ← ★ Copia esto a Google Apps Script
│
└── data/
    └── products.json       ← Catálogo local (12 prendas de ejemplo)
```

---

## Cómo poner en producción (25 minutos)

### Paso 1 — Crear Google Spreadsheet (2 min)

1. Ve a [sheets.google.com](https://sheets.google.com)
2. Crea una hoja en blanco
3. Copia el **ID** de la URL:
   `https://docs.google.com/spreadsheets/d/`**`ESTE_ES_EL_ID`**`/edit`

---

### Paso 2 — Configurar Google Apps Script (10 min)

1. Ve a [script.google.com](https://script.google.com) → **Nuevo proyecto**
2. Borra el código por defecto
3. Pega el contenido completo de `/backend/appscript.gs`
4. Menú **Proyecto → Propiedades del proyecto → Propiedades de secuencia de comandos**
   Agrega estas dos propiedades:

   | Clave            | Valor                    |
   |------------------|--------------------------|
   | SPREADSHEET_ID   | (el ID del paso anterior) |
   | ADMIN_SECRET     | (tu contraseña segura)    |

5. Guarda con `Ctrl+S`
6. **Implementar → Nueva implementación**:
   - Tipo: **Aplicación web**
   - Ejecutar como: **Yo**
   - Acceso: **Cualquier persona (incluye anónimos)**
7. Haz clic en **Implementar** → copia la **URL** larga que aparece

---

### Paso 3 — Conectar el frontend (2 min)

Abre `/public/config.js` y edita las líneas marcadas:

```javascript
SHEETS_API_URL: 'https://script.google.com/macros/s/TU_URL/exec',
DATA_SOURCE: 'sheets',   // cambia 'json' por 'sheets'
```

---

### Paso 4 — Publicar en Netlify (5 min)

1. Sube esta carpeta a GitHub:
   - Crea cuenta en [github.com](https://github.com)
   - **New repository** → sube todos los archivos

2. Publica en Netlify:
   - Crea cuenta en [netlify.com](https://netlify.com)
   - **Add new site → Import an existing project**
   - Conecta tu repositorio de GitHub
   - Build command: **(vacío)**
   - Publish directory: **`.`** (un solo punto)
   - **Deploy site**

3. En 2 minutos tendrás una URL tipo `tu-tienda.netlify.app`

---

### Paso 5 — Verificar (5 min)

| Prueba | Resultado esperado |
|--------|-------------------|
| Abrir `tu-tienda.netlify.app` | Carga la tienda con productos |
| Agregar producto al carrito | Contador sube |
| Hacer pedido de prueba | Abre WhatsApp con mensaje formateado |
| Revisar Google Sheet | Aparece fila con los datos del pedido |
| Abrir `tu-tienda.netlify.app/admin` | Pide contraseña |
| Ingresar al admin | Muestra dashboard con estadísticas |

---

## Panel Admin

**URL:** `tu-tienda.netlify.app/admin`

**Contraseña:** la que pusiste en `ADMIN_SECRET` en Apps Script

**Funciones disponibles:**
- **Dashboard** — estadísticas de ventas y top productos
- **Pedidos** — ver todos los pedidos, cambiar estados
- **Productos** — agregar, editar, eliminar, activar/desactivar
- **Categorías** — agregar y eliminar categorías
- **Configuración** — cambiar nombre, eslogan, números de WhatsApp

---

## Personalizar sin tocar código

### Cambiar productos
- **Sin backend:** edita `/data/products.json`
- **Con backend:** usa el panel admin → Productos

### Cambiar colores
Edita las variables CSS al inicio de `/public/style.css`:
```css
--accent: #c8a96e;     /* Color dorado principal */
--bg:     #0a0a0b;     /* Fondo oscuro */
```

### Cambiar nombre de la tienda
En `/public/config.js`:
```javascript
STORE: {
  name:    'MI TIENDA',
  tagline: 'Mi eslogan aquí'
}
```

### Cambiar números de WhatsApp
En `/public/config.js`:
```javascript
WHATSAPP: [
  { label: 'Ventas',   number: '50588880000' },
  { label: 'Soporte',  number: '50588880001' }
]
```
Formato: código de país + número sin guiones ni espacios.
Nicaragua = 505, por eso el número empieza con 505.

---

## Estados de pedidos

| Estado | Significado |
|--------|-------------|
| Pendiente | Recién llegado |
| Confirmado | Verificado por el equipo |
| En camino | En proceso de entrega |
| Entregado | Entregado al cliente |
| Cancelado | Cancelado |

Cambia el estado desde Admin → Pedidos.

---

## Archivos que NO debes modificar

- `public/api.js` — lógica de conexión con backend
- `public/app.js` — lógica de la tienda
- `admin/admin.js` — lógica del panel
- `netlify.toml` — configuración de deploy

## Archivos que SÍ puedes modificar

- `public/config.js` — configuración de la tienda ← **principal**
- `public/style.css` — colores y diseño
- `data/products.json` — catálogo (si usas DATA_SOURCE='json')
- `robots.txt` — cambia TU_DOMINIO.com por tu dominio real
- `sitemap.xml` — cambia TU_DOMINIO.com por tu dominio real
