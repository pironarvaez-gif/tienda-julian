/* ══════════════════════════════════════════════════════════
   NOIR — admin.js · Panel de Administración Completo
   Depende de: ../public/config.js → ../public/api.js
   ══════════════════════════════════════════════════════════ */
'use strict';

/* ── Estado admin ── */
const Admin = {
  page: 'dashboard',
  products: [], categories: [], orders: [], stats: {},
  searchTerm: '', filterStatus: 'all', filterCat: 'all',
  editingProduct: null,
};

/* ════════════════════════════════════════════════
   BOOT
   ════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  if (API.isLoggedIn()) {
    showApp();
  } else {
    document.getElementById('loginScreen').style.display = '';
    setupLogin();
  }
});

function setupLogin() {
  document.getElementById('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const pass = document.getElementById('loginPass').value.trim();
    const btn  = document.getElementById('loginBtn');
    const errEl= document.getElementById('loginError');
    if (!pass) { errEl.textContent = 'Ingresa tu contraseña'; return; }
    btn.disabled = true; btn.textContent = 'Verificando...';
    try {
      const r = await API.login(pass);
      if (r.success) {
        showApp();
      } else {
        errEl.textContent = r.message || 'Contraseña incorrecta';
        document.getElementById('loginPass').value = '';
      }
    } catch(e) {
      errEl.textContent = 'Error de conexión. Verifica tu API URL en config.js';
    } finally {
      btn.disabled = false; btn.textContent = 'Ingresar';
    }
  });
}

function showApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('adminApp').hidden = false;
  setupLayout();
  navigate('dashboard');
}

/* ════════════════════════════════════════════════
   LAYOUT
   ════════════════════════════════════════════════ */
function setupLayout() {
  /* Nav items */
  document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
    btn.addEventListener('click', () => { navigate(btn.dataset.page); closeSidebar(); });
  });
  /* Sidebar mobile */
  document.getElementById('sidebarToggle').addEventListener('click', openSidebar);
  document.getElementById('sidebarClose').addEventListener('click', closeSidebar);
  /* Backdrop */
  const bd = document.createElement('div');
  bd.className = 'sidebar-backdrop'; bd.id = 'sidebarBackdrop';
  document.body.appendChild(bd);
  bd.addEventListener('click', closeSidebar);
  /* Logout */
  document.getElementById('logoutBtn').addEventListener('click', () => {
    API.logout(); location.reload();
  });
}

function openSidebar()  { document.getElementById('sidebar').classList.add('open'); document.getElementById('sidebarBackdrop').classList.add('show'); }
function closeSidebar() { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebarBackdrop').classList.remove('show'); }

function navigate(page) {
  Admin.page = page;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const titles = {dashboard:'Dashboard', orders:'Pedidos', products:'Productos', categories:'Categorías', config:'Configuración'};
  document.getElementById('pageTitle').textContent = titles[page] || page;
  document.getElementById('topbarActions').innerHTML = '';
  document.getElementById('pageContent').innerHTML = '<div style="padding:40px;color:var(--text-muted);text-align:center;"><div class="skeleton" style="height:200px;border-radius:12px;"></div></div>';
  const pages = {dashboard:renderDashboard, orders:renderOrders, products:renderProducts, categories:renderCategories, config:renderConfig};
  (pages[page] || renderDashboard)();
}

/* ════════════════════════════════════════════════
   DASHBOARD
   ════════════════════════════════════════════════ */
async function renderDashboard() {
  let stats = {totalOrders:0,totalRevenue:0,activeProducts:0,byStatus:{},topProducts:[],salesByDay:{}};
  try { stats = await API.getStats(); Admin.stats = stats; } catch(e) { toast('Error cargando estadísticas','error'); }

  const cur = window.APP_CONFIG?.STORE?.currency || 'C$';
  const pending = stats.byStatus?.['Pendiente'] || 0;
  updatePendingBadge(pending);

  document.getElementById('pageContent').innerHTML = `
    <div class="stats-grid">
      <div class="stat-card stat-card--accent">
        <p class="stat-card__label">Ingresos Totales</p>
        <p class="stat-card__value"><span>${cur}</span>${Number(stats.totalRevenue||0).toLocaleString()}</p>
      </div>
      <div class="stat-card">
        <p class="stat-card__label">Total Pedidos</p>
        <p class="stat-card__value">${stats.totalOrders||0}</p>
      </div>
      <div class="stat-card">
        <p class="stat-card__label">Pendientes</p>
        <p class="stat-card__value" style="color:var(--amber)">${pending}</p>
      </div>
      <div class="stat-card">
        <p class="stat-card__label">Productos Activos</p>
        <p class="stat-card__value">${stats.activeProducts||0}</p>
      </div>
    </div>
    <div class="dash-grid">
      <div class="dash-section">
        <h3>Top Productos</h3>
        <div id="topProdsEl">${renderTopProds(stats.topProducts||[])}</div>
      </div>
      <div class="dash-section">
        <h3>Estado de Pedidos</h3>
        <div id="statusBreakdown">${renderStatusBreakdown(stats.byStatus||{},stats.totalOrders||0)}</div>
      </div>
    </div>`;
}

function renderTopProds(list) {
  if (!list.length) return '<p style="color:var(--text-muted);font-size:.85rem">Sin datos aún</p>';
  const max = list[0]?.count || 1;
  return list.map(p => `
    <div class="top-prod">
      <span style="color:var(--text-primary);font-size:.85rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${p.name}</span>
      <div class="top-prod__bar-wrap"><div class="top-prod__bar" style="width:${Math.round(p.count/max*100)}%"></div></div>
      <span style="color:var(--text-muted);font-size:.75rem;white-space:nowrap">${p.count}x</span>
    </div>`).join('');
}

function renderStatusBreakdown(byStatus, total) {
  const map = [
    {key:'Pendiente',   cls:'pending',   label:'Pendiente'},
    {key:'Confirmado',  cls:'confirmed', label:'Confirmado'},
    {key:'En camino',   cls:'shipping',  label:'En camino'},
    {key:'Entregado',   cls:'delivered', label:'Entregado'},
    {key:'Cancelado',   cls:'cancelled', label:'Cancelado'},
  ];
  return map.map(s => {
    const n = byStatus[s.key] || 0;
    const pct = total ? Math.round(n/total*100) : 0;
    return `<div class="recent-order"><span class="td-name">${s.label}</span><span class="status status--${s.cls}">${n} (${pct}%)</span></div>`;
  }).join('');
}

/* ════════════════════════════════════════════════
   PEDIDOS
   ════════════════════════════════════════════════ */
async function renderOrders() {
  try { Admin.orders = await API.getOrders(); } catch(e) { toast('Error cargando pedidos','error'); Admin.orders=[]; }
  const pending = Admin.orders.filter(o=>o.estado==='Pendiente').length;
  updatePendingBadge(pending);
  drawOrders();
}

function drawOrders() {
  const cur = window.APP_CONFIG?.STORE?.currency || 'C$';
  const tb = document.getElementById('topbarActions');
  tb.innerHTML = `
    <div class="table-toolbar" style="margin:0">
      <input class="search-input" id="orderSearch" placeholder="Buscar pedido..." value="${Admin.searchTerm}" style="min-width:150px;width:180px">
      <select class="filter-select" id="orderStatus">
        <option value="all">Todos</option>
        <option value="Pendiente">Pendiente</option>
        <option value="Confirmado">Confirmado</option>
        <option value="En camino">En camino</option>
        <option value="Entregado">Entregado</option>
        <option value="Cancelado">Cancelado</option>
      </select>
    </div>`;
  document.getElementById('orderSearch').addEventListener('input', debounce(e=>{Admin.searchTerm=e.target.value;drawOrdersTable();},200));
  document.getElementById('orderStatus').value = Admin.filterStatus;
  document.getElementById('orderStatus').addEventListener('change', e=>{Admin.filterStatus=e.target.value;drawOrdersTable();});
  drawOrdersTable();
}

function drawOrdersTable() {
  let list = Admin.orders;
  if (Admin.searchTerm) {
    const q = Admin.searchTerm.toLowerCase();
    list = list.filter(o=>[o.cliente,o.telefono,o.direccion,o.id].join(' ').toLowerCase().includes(q));
  }
  if (Admin.filterStatus !== 'all') list = list.filter(o=>o.estado===Admin.filterStatus);

  const cur = window.APP_CONFIG?.STORE?.currency || 'C$';
  const statusMap = {
    'Pendiente':'pending','Confirmado':'confirmed','En camino':'shipping','Entregado':'delivered','Cancelado':'cancelled'
  };

  document.getElementById('pageContent').innerHTML = !list.length
    ? `<div class="empty-state"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><path d="M6 2 3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/></svg><p>No se encontraron pedidos</p></div>`
    : `<div class="data-table-wrap"><table>
        <thead><tr><th>ID</th><th>Cliente</th><th>Productos</th><th>Total</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>${list.map(o=>`
          <tr>
            <td><span class="td-name" style="font-size:.75rem;color:var(--text-muted)">${o.id||'—'}</span><br><span class="td-meta">${o.fecha||''}</span></td>
            <td><span class="td-name">${o.cliente||'—'}</span><br><span class="td-meta">${o.telefono||''}</span></td>
            <td style="max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span class="td-meta">${o.productos||'—'}</span></td>
            <td><span style="color:var(--accent);font-weight:500">${cur}${Number(o.total||0).toLocaleString()}</span></td>
            <td><span class="status status--${statusMap[o.estado]||'pending'}">${o.estado||'Pendiente'}</span></td>
            <td>
              <div class="td-actions">
                <select class="filter-select" data-id="${o.id}" onchange="changeOrderStatus(this)" style="font-size:.75rem;padding:5px 8px">
                  ${['Pendiente','Confirmado','En camino','Entregado','Cancelado'].map(s=>`<option${s===o.estado?' selected':''}>${s}</option>`).join('')}
                </select>
              </div>
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`;
}

async function changeOrderStatus(sel) {
  const id = sel.dataset.id, status = sel.value;
  try {
    await API.updateOrderStatus(id, status);
    const o = Admin.orders.find(o=>o.id===id);
    if (o) o.estado = status;
    updatePendingBadge(Admin.orders.filter(o=>o.estado==='Pendiente').length);
    toast(`Pedido actualizado: ${status}`, 'success');
    drawOrdersTable();
  } catch(e) { toast('Error actualizando pedido','error'); }
}

/* ════════════════════════════════════════════════
   PRODUCTOS
   ════════════════════════════════════════════════ */
async function renderProducts() {
  try { Admin.products = await API.adminGetProducts(); } catch(e) { toast('Error cargando productos','error'); Admin.products=[]; }
  try { Admin.categories = await API.getCategories(); } catch{}
  setupProdModal();
  const tb = document.getElementById('topbarActions');
  tb.innerHTML = `<button class="btn btn--primary" id="newProdBtn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo Producto</button>`;
  document.getElementById('newProdBtn').addEventListener('click', () => openProdModal(null));
  drawProductsTable();
}

function drawProductsTable() {
  const q = Admin.searchTerm.toLowerCase();
  let list = Admin.products;
  if (q) list = list.filter(p=>[p.name,p.category,p.id].join(' ').toLowerCase().includes(q));
  if (Admin.filterCat !== 'all') list = list.filter(p=>p.category===Admin.filterCat);

  const cur = window.APP_CONFIG?.STORE?.currency || 'C$';

  document.getElementById('pageContent').innerHTML = `
    <div class="table-toolbar">
      <input class="search-input" id="prodSearch" placeholder="Buscar producto..." value="${Admin.searchTerm}">
      <select class="filter-select" id="prodCatFilter">
        <option value="all">Todas las categorías</option>
        ${Admin.categories.filter(c=>c.id!=='all'&&c.id!=='ofertas').map(c=>`<option value="${c.id}"${Admin.filterCat===c.id?' selected':''}>${c.label}</option>`).join('')}
      </select>
    </div>
    ${!list.length
      ? `<div class="empty-state"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg><p>Sin productos. Agrega el primero.</p></div>`
      : `<div class="data-table-wrap"><table>
          <thead><tr><th>Img</th><th>Producto</th><th>Categoría</th><th>Precio</th><th>Stock</th><th>Activo</th><th>Acciones</th></tr></thead>
          <tbody>${list.map(p=>`
            <tr>
              <td><img class="td-img" src="${p.image}" alt="${p.name}" onerror="this.src='https://placehold.co/44x56/1f1f25/9b9890?text=IMG'"/></td>
              <td><span class="td-name">${p.name}</span>${p.badge?`<br><span class="status status--${p.badge.toLowerCase()==='oferta'?'confirmed':'pending'}" style="font-size:.65rem">${p.badge}</span>`:''}</td>
              <td><span class="td-meta">${p.category}</span></td>
              <td>
                <span style="color:var(--accent);font-weight:500">${cur}${Number(p.price).toLocaleString()}</span>
                ${p.originalPrice?`<br><span class="td-meta" style="text-decoration:line-through">${cur}${Number(p.originalPrice).toLocaleString()}</span>`:''}
              </td>
              <td><span class="td-meta">${p.stock??'—'}</span></td>
              <td>
                <label class="toggle" title="${p.active?'Activo':'Inactivo'}">
                  <input type="checkbox" ${p.active?'checked':''} onchange="toggleProd('${p.id}',this.checked)"/>
                  <span class="toggle__slider"></span>
                </label>
              </td>
              <td>
                <div class="td-actions">
                  <button class="icon-btn" onclick="openProdModal('${p.id}')" title="Editar">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </button>
                  <button class="icon-btn" onclick="deleteProd('${p.id}','${p.name.replace(/'/g,"\\'")}');" title="Eliminar" style="color:var(--text-muted)">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6M9 6V4h6v2"/></svg>
                  </button>
                </div>
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>`}`;

  document.getElementById('prodSearch')?.addEventListener('input', debounce(e=>{Admin.searchTerm=e.target.value;drawProductsTable();},200));
  document.getElementById('prodCatFilter')?.addEventListener('change', e=>{Admin.filterCat=e.target.value;drawProductsTable();});
}

/* Product modal */
function setupProdModal() {
  const overlay = document.getElementById('prodOverlay');
  const modal   = document.getElementById('prodModal');
  const closeBtn= document.getElementById('prodModalClose');
  const cancelBtn=document.getElementById('prodFormCancel');
  const form    = document.getElementById('prodForm');
  const imgInput= form.querySelector('[name="image"]');

  const close = () => { overlay.classList.remove('open'); modal.classList.remove('open'); document.body.style.overflow=''; Admin.editingProduct=null; form.reset(); document.getElementById('imgPreview').innerHTML=''; };
  overlay.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);

  /* Image preview */
  imgInput.addEventListener('input', debounce(e=>{
    const url=e.target.value.trim();
    const prev=document.getElementById('imgPreview');
    if(url) { prev.innerHTML=`<img src="${url}" onerror="this.parentElement.innerHTML='<span style=font-size:.75rem;color:var(--red)>URL inválida</span>'">`; }
    else prev.innerHTML='';
  },400));

  /* Submit */
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    /* Validate */
    let valid=true;
    ['name','category','price','image'].forEach(k=>{
      const el=form.querySelector(`[name="${k}"]`);
      if(!data[k]?.trim()&&!(k==='image'&&data[k])){ el?.classList.add('error'); valid=false; } else el?.classList.remove('error');
    });
    if(!valid){ toast('Completa los campos requeridos','error'); return; }

    const btn=document.getElementById('prodFormSubmit');
    btn.disabled=true; btn.textContent='Guardando...';
    try {
      const payload = {
        id:            data.id||undefined,
        name:          data.name.trim(),
        category:      data.category,
        price:         Number(data.price),
        originalPrice: data.originalPrice ? Number(data.originalPrice) : null,
        description:   data.description?.trim()||'',
        sizes:         data.sizes?.split(',').map(s=>s.trim()).filter(Boolean)||[],
        colors:        data.colors?.split(',').map(s=>s.trim()).filter(Boolean)||[],
        image:         data.image.trim(),
        badge:         data.badge||'',
        stock:         Number(data.stock)||0,
        active:        true,
      };
      if (Admin.editingProduct) {
        await API.updateProduct(payload);
        toast('Producto actualizado','success');
      } else {
        await API.createProduct(payload);
        toast('Producto creado','success');
      }
      close();
      await renderProducts();
    } catch(err) { toast('Error guardando producto: '+err.message,'error'); }
    finally { btn.disabled=false; btn.textContent='Guardar producto'; }
  });
}

function openProdModal(idOrNull) {
  const form    = document.getElementById('prodForm');
  const overlay = document.getElementById('prodOverlay');
  const modal   = document.getElementById('prodModal');
  const title   = document.getElementById('prodModalTitle');

  /* Populate category select */
  const sel = form.querySelector('[name="category"]');
  sel.innerHTML = '<option value="">Selecciona categoría</option>' +
    Admin.categories.filter(c=>c.id!=='all'&&c.id!=='ofertas').map(c=>`<option value="${c.id}">${c.label}</option>`).join('');

  if (idOrNull) {
    const p = Admin.products.find(x=>x.id===idOrNull);
    if (!p) return;
    Admin.editingProduct = p;
    title.textContent = 'Editar Producto';
    form.querySelector('[name="id"]').value        = p.id;
    form.querySelector('[name="name"]').value       = p.name;
    form.querySelector('[name="category"]').value   = p.category;
    form.querySelector('[name="price"]').value      = p.price;
    form.querySelector('[name="originalPrice"]').value = p.originalPrice||'';
    form.querySelector('[name="stock"]').value      = p.stock||0;
    form.querySelector('[name="badge"]').value      = p.badge||'';
    form.querySelector('[name="image"]').value      = p.image||'';
    form.querySelector('[name="description"]').value= p.description||'';
    form.querySelector('[name="sizes"]').value      = (p.sizes||[]).join(', ');
    form.querySelector('[name="colors"]').value     = (p.colors||[]).join(', ');
    if(p.image) document.getElementById('imgPreview').innerHTML=`<img src="${p.image}" style="width:80px;height:100px;object-fit:cover;border-radius:8px;border:1px solid var(--border)">`;
  } else {
    Admin.editingProduct = null;
    title.textContent = 'Nuevo Producto';
    form.reset();
    document.getElementById('imgPreview').innerHTML='';
  }

  overlay.classList.add('open'); modal.classList.add('open'); document.body.style.overflow='hidden';
}

async function toggleProd(id, active) {
  try {
    await API.toggleProduct(id, active);
    const p = Admin.products.find(p=>p.id===id);
    if(p) p.active=active;
    toast(active?'Producto activado':'Producto desactivado','success');
  } catch(e) { toast('Error','error'); }
}

async function deleteProd(id, name) {
  confirm2(`¿Eliminar "${name}"?`, 'Esta acción no se puede deshacer.', async () => {
    try {
      await API.deleteProduct(id);
      Admin.products = Admin.products.filter(p=>p.id!==id);
      toast('Producto eliminado','success');
      drawProductsTable();
    } catch(e) { toast('Error eliminando producto','error'); }
  });
}

/* ════════════════════════════════════════════════
   CATEGORÍAS
   ════════════════════════════════════════════════ */
async function renderCategories() {
  try { Admin.categories = await API.getCategories(); } catch(e) { toast('Error','error'); Admin.categories=[]; }

  const tb = document.getElementById('topbarActions');
  tb.innerHTML = `<button class="btn btn--primary" id="newCatBtn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nueva Categoría</button>`;
  document.getElementById('newCatBtn').addEventListener('click', () => {
    const label = prompt('Nombre de la categoría:');
    if (!label?.trim()) return;
    createCat(label.trim());
  });

  document.getElementById('pageContent').innerHTML = `
    <div class="data-table-wrap"><table>
      <thead><tr><th>ID</th><th>Nombre</th><th>Orden</th><th>Acciones</th></tr></thead>
      <tbody id="catsBody"></tbody>
    </table></div>`;
  drawCatsTable();
}

function drawCatsTable() {
  const protected_ids = ['all','ofertas'];
  document.getElementById('catsBody').innerHTML = Admin.categories.map(c=>`
    <tr>
      <td><span class="td-meta">${c.id}</span></td>
      <td><span class="td-name">${c.label}</span></td>
      <td><span class="td-meta">${c.order??'—'}</span></td>
      <td>
        ${protected_ids.includes(c.id)?'<span class="td-meta" style="font-size:.72rem">Protegida</span>':`
        <button class="icon-btn" onclick="deleteCat('${c.id}','${c.label.replace(/'/g,"\\'")}')">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6M9 6V4h6v2"/></svg>
        </button>`}
      </td>
    </tr>`).join('');
}

async function createCat(label) {
  try {
    await API.createCategory({label, id: label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'-'), order: Admin.categories.length});
    toast('Categoría creada','success');
    await renderCategories();
  } catch(e) { toast('Error creando categoría','error'); }
}

async function deleteCat(id, name) {
  confirm2(`¿Eliminar categoría "${name}"?`, 'Los productos de esta categoría quedarán sin categoría.', async () => {
    try {
      await API.deleteCategory(id);
      Admin.categories = Admin.categories.filter(c=>c.id!==id);
      toast('Categoría eliminada','success');
      drawCatsTable();
    } catch(e) { toast('Error','error'); }
  });
}

/* ════════════════════════════════════════════════
   CONFIGURACIÓN
   ════════════════════════════════════════════════ */
async function renderConfig() {
  let cfg = {};
  try { cfg = await API.getConfig(); } catch(e) { /* fallback to APP_CONFIG */ }

  document.getElementById('pageContent').innerHTML = `
    <form id="configForm">
      <div class="config-section">
        <h3>Información de la Tienda</h3>
        <div class="config-grid">
          <div class="form-group"><label>Nombre de la tienda</label><input name="storeName" value="${window.APP_CONFIG?.STORE?.name||'NOIR'}" placeholder="NOIR"/></div>
          <div class="form-group"><label>Eslogan</label><input name="tagline" value="${window.APP_CONFIG?.STORE?.tagline||''}" placeholder="Moda que habla por ti"/></div>
          <div class="form-group"><label>Moneda</label><input name="currency" value="${window.APP_CONFIG?.STORE?.currency||'C$'}" placeholder="C$"/></div>
        </div>
      </div>
      <div class="config-section">
        <h3>WhatsApp</h3>
        <div class="config-grid">
          <div class="form-group"><label>Número 1 (con código de país)</label><input name="wa1Number" value="${window.APP_CONFIG?.WHATSAPP?.[0]?.number||''}" placeholder="50577085337"/></div>
          <div class="form-group"><label>Etiqueta 1</label><input name="wa1Label" value="${window.APP_CONFIG?.WHATSAPP?.[0]?.label||'Tienda Principal'}" placeholder="Tienda Principal"/></div>
          <div class="form-group"><label>Número 2</label><input name="wa2Number" value="${window.APP_CONFIG?.WHATSAPP?.[1]?.number||''}" placeholder="50576148668"/></div>
          <div class="form-group"><label>Etiqueta 2</label><input name="wa2Label" value="${window.APP_CONFIG?.WHATSAPP?.[1]?.label||'Atención al Cliente'}" placeholder="Atención al Cliente"/></div>
        </div>
      </div>
      <div class="config-section">
        <h3>API Backend</h3>
        <div class="form-group"><label>URL de Google Apps Script</label><input name="apiUrl" value="${window.APP_CONFIG?.SHEETS_API_URL||''}" placeholder="https://script.google.com/macros/s/…/exec" style="font-family:monospace;font-size:.8rem"/></div>
        <p style="font-size:.8rem;color:var(--text-muted);margin-top:4px">Cambia DATA_SOURCE a 'sheets' en config.js para activar el backend.</p>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">
        <button type="submit" class="btn btn--primary" id="saveConfigBtn">Guardar configuración</button>
      </div>
    </form>`;

  document.getElementById('configForm').addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const btn  = document.getElementById('saveConfigBtn');
    btn.disabled=true; btn.textContent='Guardando...';
    try {
      await API.saveConfig(data);
      toast('Configuración guardada','success');
    } catch(err) { toast('Error: '+err.message,'error'); }
    finally { btn.disabled=false; btn.textContent='Guardar configuración'; }
  });
}

/* ════════════════════════════════════════════════
   UTILS
   ════════════════════════════════════════════════ */
function updatePendingBadge(n) {
  const el = document.getElementById('pendingBadge');
  if(el){ el.textContent=n>0?n:''; el.dataset.count=n; }
}

let _tt=null;
function toast(msg,type='') {
  const el=document.getElementById('adminToast');
  el.textContent=msg; el.className=`toast show ${type}`;
  clearTimeout(_tt); _tt=setTimeout(()=>el.classList.remove('show'),3200);
}

function confirm2(title, msg, onOk) {
  document.getElementById('confirmTitle').textContent=title;
  document.getElementById('confirmMsg').textContent=msg;
  document.getElementById('confirmOverlay').classList.add('open');
  document.getElementById('confirmModal').classList.add('open');
  const ok  =document.getElementById('confirmOk');
  const cancel=document.getElementById('confirmCancel');
  const close=()=>{ document.getElementById('confirmOverlay').classList.remove('open'); document.getElementById('confirmModal').classList.remove('open'); };
  const okClone  = ok.cloneNode(true); ok.parentNode.replaceChild(okClone,ok);
  const caClone  = cancel.cloneNode(true); cancel.parentNode.replaceChild(caClone,cancel);
  okClone.addEventListener('click',()=>{ close(); onOk(); });
  caClone.addEventListener('click', close);
}

function debounce(fn,d){ let t; return (...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),d);}; }

/* Expose for inline handlers */
window.changeOrderStatus=changeOrderStatus;
window.toggleProd=toggleProd;
window.deleteProd=deleteProd;
window.openProdModal=openProdModal;
window.deleteCat=deleteCat;
