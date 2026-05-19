/* ==========================================================
   NOIR — public/config.js
   ÚNICO archivo que editas para conectar con Google Sheets.
   ========================================================== */
const APP_CONFIG = {

  // URL de la Apps Script Web App esta es la que voy a ocupara ccuando tenga que migarar a otro tipo de despliege 
  
  SHEETS_API_URL:'https://script.google.com/macros/s/AKfycbwX9-eVEZcCNiSeEkn-3jHwA8LcFrZwXuoElWb03_WCBsS4Su-Rg79whCu7FzdGZvB-/exec',
 

  //  Cambia a 'sheets' cuando tengas la URL arriba
  //   'json'   → usa /data/products.json (sin backend)
  //   'sheets' → usa Google Sheets como base de datos
   DATA_SOURCE:'sheets',

  // Números de WhatsApp — código de país incluido (Nicaragua = 505)
  WHATSAPP: [
    { label: 'Tienda Principal',    number: '50577085337' },
    { label: 'Atención al Cliente', number: '50576148668' }
  ],

  // Datos de la tienda Julian pele (usados en modo DATA_SOURCE='json')
  STORE: {
    name:     'NOIR',
    tagline:  'Moda que habla por ti',
    currency: 'C$'
  },

  // Cuánto tiempo guardar datos en memoria (ms) — 5 minutos
  CACHE_TTL_MS: 5 * 60 * 1000
};

window.APP_CONFIG = APP_CONFIG;
