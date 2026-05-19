// ==========================================================
//  NOIR — backend/appscript.gs
//  Google Apps Script — API REST completa
//
//  INSTRUCCIONES DE DEPLOY:
//  1. Ve a script.google.com → Nuevo proyecto
//  2. Pega todo este código (reemplaza el código por defecto)
//  3. Configura las propiedades del script:
//     Menú → Proyecto → Propiedades del proyecto
//     → Propiedades de secuencia de comandos → Agregar:
//       SPREADSHEET_ID = (el ID de tu Google Sheet)
//       ADMIN_SECRET   = (tu contraseña segura)
//  4. Implementar → Nueva implementación:
//       Tipo: Aplicación web
//       Ejecutar como: Yo
//       Acceso: Cualquier persona (incluye anónimos)
//  5. Copia la URL del Web App → ponla en public/config.js
// ==========================================================

// Nombres de las hojas de cálculo
const SH = {
  ORDERS:     'Pedidos',
  PRODUCTS:   'Productos',
  CATEGORIES: 'Categorías',
  CONFIG:     'Config'
};

// Lee credenciales desde PropertiesService (más seguro que hardcodear)
function getSpreadsheetId() {
  return PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')
      || 'TU_SPREADSHEET_ID_AQUI';
}
function getAdminSecret() {
  return PropertiesService.getScriptProperties().getProperty('ADMIN_SECRET')
      || 'noir-admin-2025';
}

// ══════════════════════════════════════════════════════════
//  ROUTER GET
// ══════════════════════════════════════════════════════════
function doGet(e) {
  try {
    ensureSheets();
    const p = e && e.parameter ? e.parameter : {};
    switch (p.action) {
      case 'ping':          return ok({ status: 'online', time: new Date().toISOString() });
      case 'products':      return ok(getProducts(false));
      case 'productsAdmin': return auth(p.key) ? ok(getProducts(true)) : forbidden();
      case 'categories':    return ok(getCategories());
      case 'orders':        return auth(p.key) ? ok(getOrders()) : forbidden();
      case 'stats':         return auth(p.key) ? ok(getStats()) : forbidden();
      case 'config':        return auth(p.key) ? ok(getAllConfig()) : forbidden();
      default:              return err('Acción no reconocida', 404);
    }
  } catch (ex) {
    return err('Error GET: ' + ex.message, 500);
  }
}

// ══════════════════════════════════════════════════════════
//  ROUTER POST
// ══════════════════════════════════════════════════════════
function doPost(e) {
  try {
    ensureSheets();
    var body;
    try { body = JSON.parse(e.postData.contents); }
    catch (x) { return err('JSON inválido', 400); }

    var action = body.action || '';
    var key    = body.key    || '';

    switch (action) {
      // Público
      case 'login':             return ok(login(body.password));
      case 'order':             return ok(saveOrder(sanitize(body.data)));
      // Admin — productos
      case 'createProduct':     return auth(key) ? ok(createProduct(sanitize(body.data))) : forbidden();
      case 'updateProduct':     return auth(key) ? ok(updateProduct(sanitize(body.data))) : forbidden();
      case 'deleteProduct':     return auth(key) ? ok(deleteProduct(body.id)) : forbidden();
      case 'toggleProduct':     return auth(key) ? ok(toggleProduct(body.id, body.active)) : forbidden();
      // Admin — categorías
      case 'createCategory':    return auth(key) ? ok(createCategory(sanitize(body.data))) : forbidden();
      case 'deleteCategory':    return auth(key) ? ok(deleteCategory(body.id)) : forbidden();
      // Admin — pedidos
      case 'updateOrderStatus': return auth(key) ? ok(updateOrderStatus(body.id, body.status)) : forbidden();
      // Admin — config
      case 'saveConfig':        return auth(key) ? ok(saveConfig(sanitize(body.data))) : forbidden();
      default:                  return err('Acción no reconocida', 404);
    }
  } catch (ex) {
    return err('Error POST: ' + ex.message, 500);
  }
}

// ══════════════════════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════════════════════
function login(password) {
  if (!password) return { success: false, message: 'Contraseña requerida' };
  var secret = getAdminSecret();
  if (password === secret) return { success: true, key: secret };
  return { success: false, message: 'Contraseña incorrecta' };
}
function auth(key) { return key && key === getAdminSecret(); }

// ══════════════════════════════════════════════════════════
//  PEDIDOS
// ══════════════════════════════════════════════════════════
function saveOrder(data) {
  if (!data.cliente)   throw new Error('Cliente requerido');
  if (!data.telefono)  throw new Error('Teléfono requerido');
  if (!data.direccion) throw new Error('Dirección requerida');
  if (!data.productos) throw new Error('Productos requeridos');

  var sheet = getSheet(SH.ORDERS);
  var id    = genId('ORD');
  var fecha = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');

  sheet.appendRow([
    id, fecha,
    data.cliente, data.telefono, data.direccion,
    data.productos, Number(data.total) || 0,
    data.notas || '', 'Pendiente', data.whatsapp || ''
  ]);

  var lr = sheet.getLastRow();
  sheet.getRange(lr, 1, 1, 10).setBackground('#1f1f25');
  sheet.getRange(lr, 1).setFontWeight('bold');
  sheet.getRange(lr, 7).setFontWeight('bold').setFontColor('#c8a96e');

  return { id: id, message: 'Pedido guardado' };
}

function getOrders() {
  var rows = sheetToObjs(getSheet(SH.ORDERS), [
    'id','fecha','cliente','telefono','direccion',
    'productos','total','notas','estado','whatsapp'
  ]);
  return rows.reverse(); // más recientes primero
}

function updateOrderStatus(id, status) {
  var allowed = ['Pendiente','Confirmado','En camino','Entregado','Cancelado'];
  if (allowed.indexOf(status) === -1) throw new Error('Estado inválido: ' + status);

  var sheet = getSheet(SH.ORDERS);
  var rows  = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === id) {
      sheet.getRange(i + 1, 9).setValue(status);
      var colors = {
        'Pendiente':'#1f1f25','Confirmado':'#0d1f18','En camino':'#1a1a0a',
        'Entregado':'#0d2010','Cancelado':'#2d0d0d'
      };
      sheet.getRange(i + 1, 1, 1, 10).setBackground(colors[status] || '#1f1f25');
      return { success: true, id: id, status: status };
    }
  }
  return { success: false, message: 'Pedido no encontrado' };
}

// ══════════════════════════════════════════════════════════
//  PRODUCTOS
// ══════════════════════════════════════════════════════════
function getProducts(includeInactive) {
  var sheet = getSheet(SH.PRODUCTS);
  var rows  = sheet.getDataRange().getValues().slice(1);
  return rows
    .filter(function(r) { return r[0]; })
    .filter(function(r) { return includeInactive || r[10] === true || r[10] === 'TRUE'; })
    .map(function(r) {
      return {
        id:            String(r[0]),
        name:          String(r[1]),
        category:      String(r[2]),
        price:         Number(r[3]) || 0,
        originalPrice: r[4] ? Number(r[4]) : null,
        description:   String(r[5] || ''),
        sizes:         csvToArr(r[6]),
        colors:        csvToArr(r[7]),
        image:         String(r[8] || ''),
        badge:         String(r[9] || ''),
        active:        r[10] === true || r[10] === 'TRUE',
        stock:         Number(r[11]) || 0,
        createdAt:     String(r[12] || '')
      };
    });
}

function createProduct(data) {
  validateProduct(data);
  var sheet = getSheet(SH.PRODUCTS);
  var id    = genId('PRD');
  var fecha = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
  sheet.appendRow([
    id, data.name, data.category,
    Number(data.price),
    data.originalPrice ? Number(data.originalPrice) : '',
    data.description || '',
    arrToCsv(data.sizes),
    arrToCsv(data.colors),
    data.image || '',
    data.badge || '',
    true,
    Number(data.stock) || 0,
    fecha
  ]);
  return { id: id, message: 'Producto creado' };
}

function updateProduct(data) {
  if (!data.id) throw new Error('ID requerido');
  validateProduct(data);
  var sheet = getSheet(SH.PRODUCTS);
  var rows  = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === data.id) {
      var r = i + 1;
      sheet.getRange(r, 2).setValue(data.name);
      sheet.getRange(r, 3).setValue(data.category);
      sheet.getRange(r, 4).setValue(Number(data.price));
      sheet.getRange(r, 5).setValue(data.originalPrice ? Number(data.originalPrice) : '');
      sheet.getRange(r, 6).setValue(data.description || '');
      sheet.getRange(r, 7).setValue(arrToCsv(data.sizes));
      sheet.getRange(r, 8).setValue(arrToCsv(data.colors));
      sheet.getRange(r, 9).setValue(data.image || '');
      sheet.getRange(r,10).setValue(data.badge  || '');
      sheet.getRange(r,12).setValue(Number(data.stock) || 0);
      return { success: true, id: data.id };
    }
  }
  return { success: false, message: 'Producto no encontrado' };
}

function deleteProduct(id) {
  if (!id) throw new Error('ID requerido');
  var sheet = getSheet(SH.PRODUCTS);
  var rows  = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === id) { sheet.deleteRow(i + 1); return { success: true }; }
  }
  return { success: false, message: 'No encontrado' };
}

function toggleProduct(id, active) {
  if (!id) throw new Error('ID requerido');
  var sheet = getSheet(SH.PRODUCTS);
  var rows  = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === id) {
      var val = (active === true || active === 'true' || active === 1);
      sheet.getRange(i + 1, 11).setValue(val);
      return { success: true, id: id, active: val };
    }
  }
  return { success: false };
}

function validateProduct(d) {
  if (!d.name     || !String(d.name).trim())     throw new Error('Nombre requerido');
  if (!d.category || !String(d.category).trim()) throw new Error('Categoría requerida');
  if (!d.price)                                  throw new Error('Precio requerido');
  if (!d.image    || !String(d.image).trim())    throw new Error('Imagen requerida');
}

// ══════════════════════════════════════════════════════════
//  CATEGORÍAS
// ══════════════════════════════════════════════════════════
function getCategories() {
  return sheetToObjs(getSheet(SH.CATEGORIES), ['id','label','order'])
    .sort(function(a, b) { return Number(a.order) - Number(b.order); });
}

function createCategory(data) {
  if (!data.label || !String(data.label).trim()) throw new Error('Nombre requerido');
  var id = data.id || String(data.label).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
  getSheet(SH.CATEGORIES).appendRow([id, String(data.label).trim(), Number(data.order) || 99]);
  return { id: id, message: 'Categoría creada' };
}

function deleteCategory(id) {
  var PROTECTED = ['all', 'ofertas'];
  if (PROTECTED.indexOf(id) !== -1) throw new Error('Categoría protegida');
  var sheet = getSheet(SH.CATEGORIES);
  var rows  = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === id) { sheet.deleteRow(i + 1); return { success: true }; }
  }
  return { success: false };
}

// ══════════════════════════════════════════════════════════
//  CONFIGURACIÓN
// ══════════════════════════════════════════════════════════
function getAllConfig() {
  var rows = getSheet(SH.CONFIG).getDataRange().getValues().slice(1);
  var cfg  = {};
  rows.forEach(function(r) { if (r[0]) cfg[String(r[0])] = r[1]; });
  return cfg;
}

function saveConfig(data) {
  var sheet = getSheet(SH.CONFIG);
  Object.keys(data).forEach(function(key) {
    var rows  = sheet.getDataRange().getValues();
    var found = false;
    for (var i = 1; i < rows.length; i++) {
      if (rows[i][0] === key) {
        sheet.getRange(i + 1, 2).setValue(data[key]);
        found = true; break;
      }
    }
    if (!found) sheet.appendRow([key, data[key]]);
  });
  return { success: true };
}

// ══════════════════════════════════════════════════════════
//  ESTADÍSTICAS
// ══════════════════════════════════════════════════════════
function getStats() {
  var orders   = getOrders();
  var products = getProducts(true);

  var totalRevenue = 0;
  var byStatus     = {};
  orders.forEach(function(o) {
    if (o.estado !== 'Cancelado') totalRevenue += Number(o.total) || 0;
    byStatus[o.estado] = (byStatus[o.estado] || 0) + 1;
  });

  var freq = {};
  orders.forEach(function(o) {
    String(o.productos || '').split(',').forEach(function(p) {
      var name = p.trim().split(' x')[0].trim();
      if (name) freq[name] = (freq[name] || 0) + 1;
    });
  });
  var topProducts = Object.keys(freq)
    .map(function(k) { return { name: k, count: freq[k] }; })
    .sort(function(a, b) { return b.count - a.count; })
    .slice(0, 5);

  return {
    totalOrders:    orders.length,
    totalRevenue:   totalRevenue,
    activeProducts: products.filter(function(p) { return p.active; }).length,
    totalProducts:  products.length,
    byStatus:       byStatus,
    topProducts:    topProducts
  };
}

// ══════════════════════════════════════════════════════════
//  INICIALIZACIÓN DE HOJAS
// ══════════════════════════════════════════════════════════
function ensureSheets() {
  var ss = SpreadsheetApp.openById(getSpreadsheetId());

  function mkSheet(name, headers, defaultRows) {
    if (ss.getSheetByName(name)) return;
    var s = ss.insertSheet(name);
    s.appendRow(headers);
    s.getRange(1, 1, 1, headers.length)
      .setBackground('#0a0a0b').setFontColor('#c8a96e')
      .setFontWeight('bold').setFontSize(11);
    s.setFrozenRows(1);
    if (defaultRows) defaultRows.forEach(function(r) { s.appendRow(r); });
  }

  mkSheet(SH.ORDERS,
    ['ID','Fecha','Cliente','Teléfono','Dirección','Productos','Total','Notas','Estado','WhatsApp']
  );
  mkSheet(SH.PRODUCTS,
    ['ID','Nombre','Categoría','Precio','Precio Original','Descripción','Tallas','Colores','Imagen','Badge','Activo','Stock','Fecha Creación']
  );
  mkSheet(SH.CATEGORIES,
    ['ID','Label','Orden'],
    [['all','Todo',0],['mujer','Mujer',1],['hombre','Hombre',2],['accesorios','Accesorios',3],['ofertas','Ofertas',4]]
  );
  mkSheet(SH.CONFIG,
    ['Clave','Valor'],
    [
      ['storeName','NOIR'],['tagline','Moda que habla por ti'],['currency','C$'],
      ['wa1Number','50577085337'],['wa1Label','Tienda Principal'],
      ['wa2Number','50576148668'],['wa2Label','Atención al Cliente']
    ]
  );
}

// ══════════════════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════════════════
function getSheet(name) {
  var s = SpreadsheetApp.openById(getSpreadsheetId()).getSheetByName(name);
  if (!s) throw new Error('Hoja "' + name + '" no existe. Ejecuta ensureSheets() primero.');
  return s;
}

function sheetToObjs(sheet, keys) {
  return sheet.getDataRange().getValues().slice(1)
    .filter(function(r) { return r[0] !== '' && r[0] !== null && r[0] !== undefined; })
    .map(function(r) {
      var obj = {};
      keys.forEach(function(k, i) { obj[k] = r[i] !== undefined ? r[i] : ''; });
      return obj;
    });
}

function genId(prefix) {
  var ts   = Date.now().toString(36).toUpperCase();
  var rand = Math.random().toString(36).substr(2, 4).toUpperCase();
  return prefix + '-' + ts + '-' + rand;
}

function csvToArr(val) {
  if (!val) return [];
  return String(val).split(',').map(function(s) { return s.trim(); }).filter(Boolean);
}

function arrToCsv(val) {
  if (!val) return '';
  return Array.isArray(val) ? val.join(', ') : String(val);
}

function sanitize(obj) {
  if (!obj || typeof obj !== 'object') return {};
  var clean = {};
  Object.keys(obj).forEach(function(k) {
    var v = obj[k];
    clean[k] = typeof v === 'string' ? v.replace(/<[^>]*>/g, '').trim() : v;
  });
  return clean;
}

function ok(data) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, data: data }))
    .setMimeType(ContentService.MimeType.JSON);
}

function err(message, code) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, error: message, code: code || 400 }))
    .setMimeType(ContentService.MimeType.JSON);
}

function forbidden() { return err('No autorizado', 403); }
