/* =====================================================
   NOIR — api.js
   Capa centralizada de acceso a datos.
   Depende de: config.js  (debe cargarse antes)

   Fuentes de datos:
     · JSON local  → /data/products.json
     · Google Sheets → Apps Script Web App

   Características:
     · Cache en memoria con TTL configurable
     · Retries automáticos (hasta 2 reintentos)
     · Timeout de 10 segundos por request
     · Fallback automático Sheets → JSON
     · Auth admin via localStorage
   ===================================================== */
'use strict';

const API = (() => {

  /* ── Helpers de configuración ── */
  const CFG     = () => window.APP_CONFIG || {};
  const API_URL = () => CFG().SHEETS_API_URL || '';
  const USE_SH  = () => CFG().DATA_SOURCE === 'sheets' && !!API_URL();

  const TIMEOUT_MS  = 10000;
  const MAX_RETRIES = 2;

  /* ── Cache en memoria ── */
  const _cache = new Map();
  const cache = {
    get (k)   { const e = _cache.get(k); if (!e) return null; const ttl = CFG().CACHE_TTL_MS ?? 300000; return (Date.now() - e.ts < ttl) ? e.data : null; },
    set (k,d) { _cache.set(k, { data: d, ts: Date.now() }); },
    del (k)   { if (k) _cache.delete(k); else _cache.clear(); }
  };

  /* ── Error personalizado ── */
  class APIError extends Error {
    constructor(msg, code = 0) { super(msg); this.name = 'APIError'; this.code = code; }
  }

  /* ── HTTP con timeout + retries ── */
  async function _request(url, opts = {}, attempt = 0) {
    const ctrl  = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res  = await fetch(url, { ...opts, signal: ctrl.signal });
      clearTimeout(timer);
      const text = await res.text();
      let json;
      try   { json = JSON.parse(text); }
      catch { throw new APIError('Respuesta no es JSON: ' + text.slice(0, 80), 0); }
      if (json.ok === false) throw new APIError(json.error || 'Error del servidor', json.code || 400);
      return json.data !== undefined ? json.data : json;
    } catch (e) {
      clearTimeout(timer);
      /* Reintentar solo en errores de red, no en 4xx */
      if (attempt < MAX_RETRIES && !(e instanceof APIError && e.code >= 400 && e.code < 500)) {
        await _sleep(600 * 2 ** attempt);
        return _request(url, opts, attempt + 1);
      }
      throw e;
    }
  }

  async function _get(action, params = {}) {
    const url = new URL(API_URL());
    url.searchParams.set('action', action);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
    return _request(url.toString());
  }

  async function _post(action, body = {}) {
    return _request(API_URL(), {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ action, ...body })
    });
  }

  /* ── Utilidades ── */
  const _sleep   = ms => new Promise(r => setTimeout(r, ms));
  const _toArr   = v  => !v ? [] : Array.isArray(v) ? v.map(String).filter(Boolean) : String(v).split(',').map(s => s.trim()).filter(Boolean);
  const _adminKey  = () => { try { return localStorage.getItem('noir_admin_key') || ''; } catch { return ''; } };
  const _storeKey  = k  => { try { localStorage.setItem('noir_admin_key', k); } catch {} };

  /* ── Normalizar productos (aplana booleanos, arrays, números) ── */
  function _normProds(raw = []) {
    return raw.filter(p => p.id).map(p => ({
      ...p,
      price:         Number(p.price)         || 0,
      originalPrice: p.originalPrice ? Number(p.originalPrice) : null,
      stock:         Number(p.stock)          || 0,
      active:        p.active === true || p.active === 'TRUE' || p.active === 1,
      sizes:         _toArr(p.sizes),
      colors:        _toArr(p.colors)
    }));
  }

  /* ════════════════════════════════════════════════
     PÚBLICO — Tienda
     ════════════════════════════════════════════════ */

  async function getProducts() {
    const K = 'products', hit = cache.get(K);
    if (hit) return hit;
    let data;
    if (USE_SH()) {
      try   { data = await _get('products'); }
      catch (e) { console.warn('[API] Sheets sin respuesta, usando JSON local:', e.message); data = await _jsonProducts(); }
    } else {
      data = await _jsonProducts();
    }
    const clean = _normProds(data);
    cache.set(K, clean);
    return clean;
  }

  async function _jsonProducts() {
    const r = await _request('../data/products.json');
    return r.products ?? r ?? [];
  }

  async function getCategories() {
    const K = 'cats', hit = cache.get(K);
    if (hit) return hit;
    let data;
    if (USE_SH()) {
      try   { data = await _get('categories'); }
      catch { data = await _jsonCats(); }
    } else {
      data = await _jsonCats();
    }
    cache.set(K, data);
    return data;
  }

  async function _jsonCats() {
    try { const r = await _request('../data/products.json'); return r.categories ?? []; }
    catch { return [{ id: 'all', label: 'Todo' }]; }
  }

  async function getStoreInfo() {
    const K = 'store', hit = cache.get(K);
    if (hit) return hit;
    let info;
    if (USE_SH()) {
      try {
        const cfg = await _get('config', { key: _adminKey() });
        info = {
          name:     cfg.storeName || 'NOIR',
          tagline:  cfg.tagline   || '',
          currency: cfg.currency  || 'C$',
          whatsapp: [
            { label: cfg.wa1Label || 'Tienda Principal',    number: cfg.wa1Number || '' },
            { label: cfg.wa2Label || 'Atención al Cliente', number: cfg.wa2Number || '' }
          ].filter(w => w.number)
        };
      } catch { info = _localInfo(); }
    } else {
      try { const r = await _request('../data/products.json'); info = r.store ?? _localInfo(); }
      catch { info = _localInfo(); }
    }
    cache.set(K, info);
    return info;
  }

  function _localInfo() {
    const s = CFG().STORE || {};
    return { name: s.name || 'NOIR', tagline: s.tagline || '', currency: s.currency || 'C$', whatsapp: CFG().WHATSAPP || [] };
  }

  async function saveOrder(data) {
    if (!USE_SH()) return { id: 'LOCAL-' + Date.now(), message: 'Solo WhatsApp (Sheets no configurado)' };
    const r = await _post('order', { data });
    cache.del('stats');
    return r;
  }

  /* ════════════════════════════════════════════════
     ADMIN — Auth
     ════════════════════════════════════════════════ */

  async function login(password) {
    if (!API_URL()) return { success: false, message: 'Configura SHEETS_API_URL en config.js primero' };
    const r = await _post('login', { password });
    if (r.success) _storeKey(r.key);
    return r;
  }

  function logout()     { try { localStorage.removeItem('noir_admin_key'); } catch {} }
  function isLoggedIn() { return !!_adminKey(); }

  /* ════════════════════════════════════════════════
     ADMIN — Pedidos
     ════════════════════════════════════════════════ */

  async function getOrders() {
    return _get('orders', { key: _adminKey() });
  }

  async function updateOrderStatus(id, status) {
    const r = await _post('updateOrderStatus', { id, status, key: _adminKey() });
    cache.del('stats');
    return r;
  }

  /* ════════════════════════════════════════════════
     ADMIN — Productos CRUD
     ════════════════════════════════════════════════ */

  async function adminGetProducts() {
    return _normProds(await _get('productsAdmin', { key: _adminKey() }));
  }

  async function createProduct(data) {
    const r = await _post('createProduct', { data, key: _adminKey() });
    cache.del('products');
    return r;
  }

  async function updateProduct(data) {
    const r = await _post('updateProduct', { data, key: _adminKey() });
    cache.del('products');
    return r;
  }

  async function deleteProduct(id) {
    const r = await _post('deleteProduct', { id, key: _adminKey() });
    cache.del('products');
    return r;
  }

  async function toggleProduct(id, active) {
    const r = await _post('toggleProduct', { id, active, key: _adminKey() });
    cache.del('products');
    return r;
  }

  /* ════════════════════════════════════════════════
     ADMIN — Categorías CRUD
     ════════════════════════════════════════════════ */

  async function createCategory(data) {
    const r = await _post('createCategory', { data, key: _adminKey() });
    cache.del('cats');
    return r;
  }

  async function deleteCategory(id) {
    const r = await _post('deleteCategory', { id, key: _adminKey() });
    cache.del('cats');
    return r;
  }

  /* ════════════════════════════════════════════════
     ADMIN — Estadísticas y Configuración
     ════════════════════════════════════════════════ */

  async function getStats() {
    return _get('stats', { key: _adminKey() });
  }

  async function getConfig() {
    return _get('config', { key: _adminKey() });
  }

  async function saveConfig(data) {
    const r = await _post('saveConfig', { data, key: _adminKey() });
    cache.del('store');
    return r;
  }

  /* ── API pública ── */
  return {
    /* Tienda */
    getProducts, getCategories, getStoreInfo, saveOrder,
    /* Auth */
    login, logout, isLoggedIn,
    /* Pedidos */
    getOrders, updateOrderStatus,
    /* Productos */
    adminGetProducts, createProduct, updateProduct, deleteProduct, toggleProduct,
    /* Categorías */
    createCategory, deleteCategory,
    /* Config / Stats */
    getStats, getConfig, saveConfig,
    /* Utils */
    clearCache: cache.del,
    APIError
  };

})();

window.API = API;
