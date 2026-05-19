/* =====================================================
   NOIR — app.js
   Lógica completa de la tienda pública.
   Depende de: config.js → api.js  (en ese orden)

   Módulos:
     · Init + carga de datos
     · Navbar con scroll + menú mobile
     · Búsqueda en tiempo real
     · Filtros por categoría
     · Catálogo con skeleton loaders
     · Modal de producto (tallas, colores, cantidad)
     · Carrito (drawer lateral, localStorage)
     · Checkout (formulario + resumen)
     · Integración WhatsApp
     · Success modal
     · Toast notifications
   ===================================================== */
'use strict';

/* ── Estado global ── */
const State = {
  products:     [],
  categories:   [],
  store:        {},
  cart:         [],
  filter:       'all',
  search:       '',
  modalProduct: null,
  modalQty:     1,
  modalSize:    null,
  modalColor:   null,
  selectedWA:   null
};

/* ════════════════════════════════════════════════
   INIT
   ════════════════════════════════════════════════ */
async function init() {
  showSkeletons();
  try {
    const [store, cats, prods] = await Promise.all([
      API.getStoreInfo(),
      API.getCategories(),
      API.getProducts()
    ]);
    State.store      = store;
    State.categories = cats;
    State.products   = prods;
    document.title   = store.name + ' — ' + store.tagline;
  } catch (e) {
    console.error('[NOIR] Error cargando datos:', e);
    showToast('Error al cargar el catálogo', 'error');
  }

  renderFilters();
  renderProducts();
  loadCart();
  renderCartCount();
  setupNavbar();
  setupSearch();
  setupCartDrawer();
  setupModals();
  setupCheckout();

  /* Hero: botón "Ver Ofertas" */
  document.querySelector('[data-filter="ofertas"]')?.addEventListener('click', e => {
    e.preventDefault();
    setFilter('ofertas');
    document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
  });
}

/* ── Skeletons mientras cargan datos ── */
function showSkeletons() {
  document.getElementById('productGrid').innerHTML =
    Array.from({ length: 8 }, () => `
      <div class="skeleton-card">
        <div class="skeleton skeleton--img"></div>
        <div class="skeleton-body">
          <div class="skeleton skeleton--line" style="width:70%"></div>
          <div class="skeleton skeleton--line" style="width:45%"></div>
          <div class="skeleton skeleton--line" style="width:55%"></div>
        </div>
      </div>`).join('');
}

/* ════════════════════════════════════════════════
   NAVBAR
   ════════════════════════════════════════════════ */
function setupNavbar() {
  const nav = document.getElementById('navbar');
  const ham = document.getElementById('hamburger');
  const lnk = document.getElementById('navLinks');

  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', scrollY > 40);
  }, { passive: true });

  ham.addEventListener('click', () => {
    const open = lnk.classList.toggle('mobile-open');
    ham.setAttribute('aria-expanded', open);
  });

  lnk.querySelectorAll('a').forEach(a =>
    a.addEventListener('click', () => lnk.classList.remove('mobile-open'))
  );
}

/* ════════════════════════════════════════════════
   BÚSQUEDA
   ════════════════════════════════════════════════ */
function setupSearch() {
  const bar = document.getElementById('searchBar');
  const inp = document.getElementById('searchInput');

  document.getElementById('searchToggle').addEventListener('click', () => {
    bar.classList.add('open');
    setTimeout(() => inp.focus(), 100);
  });

  document.getElementById('searchClose').addEventListener('click', () => {
    bar.classList.remove('open');
    inp.value    = '';
    State.search = '';
    renderProducts();
  });

  inp.addEventListener('input', debounce(e => {
    State.search = e.target.value.toLowerCase().trim();
    renderProducts();
  }, 200));

  document.getElementById('clearSearch')?.addEventListener('click', () => {
    inp.value    = '';
    State.search = '';
    bar.classList.remove('open');
    renderProducts();
  });
}

/* ════════════════════════════════════════════════
   FILTROS
   ════════════════════════════════════════════════ */
function renderFilters() {
  const c = document.getElementById('filters');
  c.innerHTML = State.categories.map(cat =>
    `<button class="filter-btn${cat.id === State.filter ? ' active' : ''}"
             data-filter="${cat.id}" role="tab"
             aria-selected="${cat.id === State.filter}">${cat.label}</button>`
  ).join('');
  c.addEventListener('click', e => {
    const b = e.target.closest('.filter-btn');
    if (b) setFilter(b.dataset.filter);
  });
}

function setFilter(id) {
  State.filter = id;
  document.querySelectorAll('.filter-btn').forEach(b => {
    const active = b.dataset.filter === id;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active);
  });
  renderProducts();
}

/* ════════════════════════════════════════════════
   CATÁLOGO
   ════════════════════════════════════════════════ */
function getFiltered() {
  return State.products.filter(p => {
    const mCat = State.filter === 'all'
      || (State.filter === 'ofertas'
          ? p.originalPrice && p.originalPrice > p.price
          : p.category === State.filter);
    const mSrc = !State.search
      || [p.name, p.description, p.category, ...(p.colors || [])].join(' ')
           .toLowerCase().includes(State.search);
    return mCat && mSrc;
  });
}

function renderProducts() {
  const grid  = document.getElementById('productGrid');
  const empty = document.getElementById('emptyState');
  const cnt   = document.getElementById('productCount');
  const list  = getFiltered();

  cnt.textContent = list.length + ' producto' + (list.length !== 1 ? 's' : '');

  if (!list.length) { grid.innerHTML = ''; empty.hidden = false; return; }
  empty.hidden    = true;
  grid.innerHTML  = list.map((p, i) => cardHTML(p, i)).join('');

  grid.querySelectorAll('.product-card').forEach((c, i) => {
    c.style.animationDelay = (i * 0.05) + 's';
    c.addEventListener('click', e => {
      if (!e.target.closest('.product-card__quick-add'))
        openModal(State.products.find(p => p.id === c.dataset.id));
    });
  });

  grid.querySelectorAll('.product-card__quick-add').forEach(b =>
    b.addEventListener('click', e => {
      e.stopPropagation();
      openModal(State.products.find(p => p.id === b.dataset.id));
    })
  );
}

function cardHTML(p, i) {
  const cur  = State.store.currency || 'C$';
  const badge = p.badge
    ? `<span class="product-card__badge badge--${p.badge.toLowerCase()}">${p.badge}</span>` : '';
  const orig = p.originalPrice
    ? `<span class="product-card__price--original">${cur}${Number(p.originalPrice).toLocaleString()}</span>` : '';
  const colors = (p.colors || []).slice(0, 3)
    .map(c => `<span class="color-dot">${c}</span>`).join('');
  const more = p.colors?.length > 3
    ? `<span class="color-dot">+${p.colors.length - 3}</span>` : '';
  const sizes = (p.sizes || []).slice(0, 4).join(' · ');

  return `
  <article class="product-card" data-id="${p.id}" tabindex="0" role="button" aria-label="Ver ${p.name}">
    <div class="product-card__img-wrap">
      <img class="product-card__img" src="${p.image}" alt="${p.name}"
           loading="${i < 4 ? 'eager' : 'lazy'}"
           onerror="this.src='https://placehold.co/400x533/1f1f25/9b9890?text=Sin+imagen'"/>
      ${badge}
      <button class="product-card__quick-add" data-id="${p.id}">Ver opciones</button>
    </div>
    <div class="product-card__body">
      <p class="product-card__name">${p.name}</p>
      <div class="product-card__colors">${colors}${more}</div>
      <div class="product-card__footer">
        <div>
          <span class="product-card__price">${cur}${Number(p.price).toLocaleString()}</span>
          ${orig}
        </div>
        <span class="product-card__sizes">${sizes}</span>
      </div>
    </div>
  </article>`;
}

/* ════════════════════════════════════════════════
   MODAL DE PRODUCTO
   ════════════════════════════════════════════════ */
function setupModals() {
  document.getElementById('modalOverlay').addEventListener('click', closeModal);
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeModal(); closeCheckout(); closeSuccess(); }
  });
}

function openModal(p) {
  if (!p) return;
  State.modalProduct = p;
  State.modalQty     = 1;
  State.modalSize    = p.sizes?.[0]  || null;
  State.modalColor   = p.colors?.[0] || null;
  renderModal();
  document.getElementById('modalOverlay').classList.add('open');
  document.getElementById('productModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  document.getElementById('productModal').classList.remove('open');
  document.body.style.overflow = '';
}

function renderModal() {
  const p   = State.modalProduct;
  const cur = State.store.currency || 'C$';
  const disc = p.originalPrice ? Math.round((1 - p.price / p.originalPrice) * 100) : null;

  const badgeHTML = p.badge
    ? `<span class="modal-badge badge--${p.badge.toLowerCase()}">${p.badge}</span>` : '';
  const priceHTML = p.originalPrice
    ? `<span class="modal-price__current">${cur}${Number(p.price).toLocaleString()}</span>
       <span class="modal-price__original">${cur}${Number(p.originalPrice).toLocaleString()}</span>
       <span class="modal-price__save">-${disc}%</span>`
    : `<span class="modal-price__current">${cur}${Number(p.price).toLocaleString()}</span>`;

  const sizesHTML  = (p.sizes  || []).map(s =>
    `<button class="size-chip${s === State.modalSize ? ' selected' : ''}" data-size="${s}">${s}</button>`
  ).join('');
  const colorsHTML = (p.colors || []).map(c =>
    `<button class="color-chip${c === State.modalColor ? ' selected' : ''}" data-color="${c}">${c}</button>`
  ).join('');

  document.getElementById('modalContent').innerHTML = `
    <div class="modal-img-wrap">
      <img src="${p.image}" alt="${p.name}"
           onerror="this.src='https://placehold.co/400x533/1f1f25/9b9890?text=Sin+imagen'"/>
    </div>
    <div class="modal-body">
      ${badgeHTML}
      <h2 class="modal-name">${p.name}</h2>
      <div class="modal-price">${priceHTML}</div>
      <p class="modal-desc">${p.description || ''}</p>
      ${sizesHTML ? `<div><p class="modal-section-label">Talla</p>
        <div class="modal-sizes">${sizesHTML}</div></div>` : ''}
      ${colorsHTML ? `<div><p class="modal-section-label">Color</p>
        <div class="modal-colors-list">${colorsHTML}</div></div>` : ''}
      <div>
        <p class="modal-section-label">Cantidad</p>
        <div class="modal-qty">
          <button class="modal-qty-btn" id="mqDec">−</button>
          <span class="modal-qty-num" id="mqNum">${State.modalQty}</span>
          <button class="modal-qty-btn" id="mqInc">+</button>
        </div>
      </div>
      <button class="btn btn--primary btn--full" id="mAddBtn">
        Agregar al carrito — ${cur}${(p.price * State.modalQty).toLocaleString()}
      </button>
    </div>`;

  document.querySelectorAll('.size-chip').forEach(b =>
    b.addEventListener('click', () => {
      State.modalSize = b.dataset.size;
      document.querySelectorAll('.size-chip').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected');
    })
  );
  document.querySelectorAll('.color-chip').forEach(b =>
    b.addEventListener('click', () => {
      State.modalColor = b.dataset.color;
      document.querySelectorAll('.color-chip').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected');
    })
  );
  document.getElementById('mqDec').addEventListener('click', () => {
    if (State.modalQty > 1) { State.modalQty--; updMQ(); }
  });
  document.getElementById('mqInc').addEventListener('click', () => {
    State.modalQty++; updMQ();
  });
  document.getElementById('mAddBtn').addEventListener('click', () => {
    addToCart(State.modalProduct, State.modalSize, State.modalColor, State.modalQty);
    closeModal();
  });
}

function updMQ() {
  const cur = State.store.currency || 'C$';
  document.getElementById('mqNum').textContent  = State.modalQty;
  document.getElementById('mAddBtn').textContent =
    'Agregar al carrito — ' + cur + (State.modalProduct.price * State.modalQty).toLocaleString();
}

/* ════════════════════════════════════════════════
   CARRITO
   ════════════════════════════════════════════════ */
function setupCartDrawer() {
  document.getElementById('cartToggle').addEventListener('click', openCart);
  document.getElementById('cartOverlay').addEventListener('click', closeCart);
  document.getElementById('cartClose').addEventListener('click', closeCart);
}

function openCart() {
  document.getElementById('cartOverlay').classList.add('open');
  document.getElementById('cartDrawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderCart();
}

function closeCart() {
  document.getElementById('cartOverlay').classList.remove('open');
  document.getElementById('cartDrawer').classList.remove('open');
  document.body.style.overflow = '';
}

function addToCart(product, size, color, qty = 1) {
  const key = product.id + '__' + size + '__' + color;
  const ex  = State.cart.find(i => i.key === key);
  ex ? ex.qty += qty : State.cart.push({ key, product, size, color, qty });
  saveCart();
  renderCartCount();
  showToast('✓ ' + product.name + ' agregado', 'success');
  openCart();
}

function removeFromCart(key) {
  State.cart = State.cart.filter(i => i.key !== key);
  saveCart(); renderCartCount(); renderCart();
}

function updQty(key, d) {
  const item = State.cart.find(i => i.key === key);
  if (!item) return;
  item.qty += d;
  if (item.qty <= 0) { removeFromCart(key); return; }
  saveCart(); renderCartCount(); renderCart();
}

const cartTotal = () => State.cart.reduce((s, i) => s + i.product.price * i.qty, 0);
const itemCount = () => State.cart.reduce((s, i) => s + i.qty, 0);

function renderCartCount() {
  const el = document.getElementById('cartCount');
  const n  = itemCount();
  el.textContent = n;
  el.classList.toggle('visible', n > 0);
}

function renderCart() {
  const IE  = document.getElementById('cartItems');
  const FE  = document.getElementById('cartFooter');
  const cur = State.store.currency || 'C$';

  if (!State.cart.length) {
    IE.innerHTML = `
      <div class="cart-empty">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"
             stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 2 3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/>
          <line x1="3" y1="6" x2="21" y2="6"/>
          <path d="M16 10a4 4 0 01-8 0"/>
        </svg>
        <p>Tu carrito está vacío</p>
        <button class="btn btn--ghost btn--sm"
          onclick="closeCart();document.getElementById('catalog').scrollIntoView({behavior:'smooth'})">
          Ver catálogo
        </button>
      </div>`;
    FE.innerHTML = '';
    return;
  }

  IE.innerHTML = State.cart.map(it => `
    <div class="cart-item" data-key="${it.key}">
      <img class="cart-item__img" src="${it.product.image}" alt="${it.product.name}" loading="lazy"
           onerror="this.src='https://placehold.co/72x90/1f1f25/9b9890?text=IMG'"/>
      <div class="cart-item__info">
        <p class="cart-item__name">${it.product.name}</p>
        <p class="cart-item__meta">${[it.size, it.color].filter(Boolean).join(' · ')}</p>
        <div class="cart-item__controls">
          <button class="qty-btn" data-action="dec" data-key="${it.key}">−</button>
          <span class="qty-num">${it.qty}</span>
          <button class="qty-btn" data-action="inc" data-key="${it.key}">+</button>
          <button class="cart-item__remove icon-btn" data-action="remove" data-key="${it.key}" aria-label="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
      </div>
      <span class="cart-item__price">${cur}${(it.product.price * it.qty).toLocaleString()}</span>
    </div>`).join('');

  IE.querySelectorAll('[data-action]').forEach(b =>
    b.addEventListener('click', () => {
      const { key, action } = b.dataset;
      if (action === 'inc')    updQty(key,  1);
      if (action === 'dec')    updQty(key, -1);
      if (action === 'remove') removeFromCart(key);
    })
  );

  FE.innerHTML = `
    <div class="cart-total">
      <span class="cart-total__label">Total</span>
      <span class="cart-total__amount"><span>${cur}</span>${cartTotal().toLocaleString()}</span>
    </div>
    <button class="btn btn--primary btn--full" id="checkoutBtn">Proceder al pedido →</button>
    <button class="btn btn--ghost btn--full btn--sm" onclick="closeCart()">Seguir comprando</button>`;

  document.getElementById('checkoutBtn').addEventListener('click', () => {
    closeCart(); openCheckout();
  });
}

function saveCart() {
  try { localStorage.setItem('noir_cart', JSON.stringify(State.cart)); } catch {}
}

function loadCart() {
  try {
    const s = localStorage.getItem('noir_cart');
    if (!s) return;
    State.cart = JSON.parse(s).filter(i => {
      const p = State.products.find(p => p.id === i.product?.id);
      if (p) i.product = p;   /* refrescar datos/precio */
      return !!p;
    });
  } catch { State.cart = []; }
}

/* ════════════════════════════════════════════════
   CHECKOUT
   ════════════════════════════════════════════════ */
function setupCheckout() {
  document.getElementById('checkoutOverlay').addEventListener('click', closeCheckout);
  document.getElementById('checkoutClose').addEventListener('click', closeCheckout);
  document.getElementById('checkoutForm').addEventListener('submit', submitOrder);
}

function openCheckout() {
  if (!State.cart.length) { showToast('Tu carrito está vacío', 'error'); return; }
  renderCheckoutSummary();
  renderWASelector();
  document.getElementById('checkoutOverlay').classList.add('open');
  document.getElementById('checkoutModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeCheckout() {
  document.getElementById('checkoutOverlay').classList.remove('open');
  document.getElementById('checkoutModal').classList.remove('open');
  document.body.style.overflow = '';
}

function renderCheckoutSummary() {
  const cur = State.store.currency || 'C$';
  document.getElementById('checkoutSummary').innerHTML = `
    <p class="checkout-summary__title">Resumen del pedido</p>
    ${State.cart.map(i => `
      <div class="checkout-summary__item">
        <span>${i.product.name} × ${i.qty}${i.size ? ' (' + i.size + ')' : ''}</span>
        <span>${cur}${(i.product.price * i.qty).toLocaleString()}</span>
      </div>`).join('')}
    <div class="checkout-summary__total">
      <span class="checkout-summary__total-label">Total</span>
      <span class="checkout-summary__total-amount">${cur}${cartTotal().toLocaleString()}</span>
    </div>`;
}

function renderWASelector() {
  const nums = State.store.whatsapp || window.APP_CONFIG?.WHATSAPP || [];
  if (!State.selectedWA && nums.length) State.selectedWA = nums[0].number;
  const c = document.getElementById('waSelector');
  c.innerHTML = nums.map(wa => `
    <button type="button"
      class="wa-option${State.selectedWA === wa.number ? ' selected' : ''}"
      data-number="${wa.number}">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
      </svg>
      ${wa.label}
    </button>`).join('');

  c.querySelectorAll('.wa-option').forEach(b =>
    b.addEventListener('click', () => {
      State.selectedWA = b.dataset.number;
      c.querySelectorAll('.wa-option').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected');
    })
  );
}

async function submitOrder(e) {
  e.preventDefault();
  const f       = e.target;
  const name    = f.name.value.trim();
  const phone   = f.phone.value.trim();
  const address = f.address.value.trim();
  const notes   = f.notes.value.trim();

  /* Validación */
  let valid = true;
  [f.name, f.phone, f.address].forEach(inp => {
    const empty = !inp.value.trim();
    inp.classList.toggle('error', empty);
    if (empty) valid = false;
  });
  if (!valid)              { showToast('Completa los campos requeridos', 'error'); return; }
  if (!State.selectedWA)  { showToast('Selecciona un número de WhatsApp', 'error'); return; }

  const btn = f.querySelector('[type="submit"]');
  btn.disabled    = true;
  btn.textContent = 'Procesando...';

  try {
    /* 1 — Guardar pedido en Google Sheets */
    const result = await API.saveOrder({
      cliente:   name,
      telefono:  phone,
      direccion: address,
      productos: State.cart.map(i =>
        i.product.name + ' x' + i.qty + (i.size ? ' (' + i.size + ')' : '')
      ).join(', '),
      total:     cartTotal(),
      notas:     notes,
      whatsapp:  State.selectedWA
    });

    /* 2 — Construir mensaje WhatsApp */
    const msg = buildWAMsg({ name, phone, address, notes, orderId: result.id });

    /* 3 — Abrir WhatsApp */
    window.open('https://wa.me/' + State.selectedWA + '?text=' + encodeURIComponent(msg),
      '_blank', 'noopener,noreferrer');

    /* 4 — Cerrar checkout y mostrar éxito */
    closeCheckout();
    showSuccess(result.id, name);

    /* 5 — Limpiar carrito */
    State.cart = [];
    saveCart();
    renderCartCount();
    f.reset();

  } catch (err) {
    console.error('[NOIR] Error en checkout:', err);
    showToast('Error al procesar el pedido. Intenta de nuevo.', 'error');
  } finally {
    btn.disabled  = false;
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> Enviar Pedido por WhatsApp';
  }
}

function buildWAMsg({ name, phone, address, notes, orderId }) {
  const cur  = State.store.currency || 'C$';
  const date = new Date().toLocaleString('es-NI', { dateStyle: 'medium', timeStyle: 'short' });
  let m = '🛍️ *NUEVO PEDIDO — ' + (State.store.name || 'NOIR') + '*\n';
  m += '━━━━━━━━━━━━━━━━━━━━\n\n';
  if (orderId) m += '🔖 *ID:* ' + orderId + '\n';
  m += '📅 *Fecha:* ' + date + '\n';
  m += '👤 *Cliente:* ' + name + '\n';
  m += '📱 *Teléfono:* ' + phone + '\n';
  m += '📍 *Dirección:* ' + address + '\n';
  if (notes) m += '📝 *Notas:* ' + notes + '\n';
  m += '\n*PRODUCTOS:*\n─────────────────────\n';
  State.cart.forEach(i => {
    m += '• ' + i.product.name;
    if (i.size)  m += ' (Talla: ' + i.size + ')';
    if (i.color) m += ' (Color: ' + i.color + ')';
    m += '  × ' + i.qty + ' = ' + cur + (i.product.price * i.qty).toLocaleString() + '\n';
  });
  m += '─────────────────────\n';
  m += '💰 *TOTAL: ' + cur + cartTotal().toLocaleString() + '*\n\n';
  m += '_Pedido desde la tienda online_';
  return m;
}

/* ════════════════════════════════════════════════
   SUCCESS MODAL
   ════════════════════════════════════════════════ */
function showSuccess(orderId, name) {
  document.getElementById('successOrderId').textContent = orderId || '—';
  document.getElementById('successName').textContent    = name;
  document.getElementById('successOverlay').classList.add('open');
  document.getElementById('successModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeSuccess() {
  document.getElementById('successOverlay').classList.remove('open');
  document.getElementById('successModal').classList.remove('open');
  document.body.style.overflow = '';
}

/* ════════════════════════════════════════════════
   TOAST
   ════════════════════════════════════════════════ */
let _toastTimer = null;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className   = 'toast show ' + type;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ════════════════════════════════════════════════
   UTILS
   ════════════════════════════════════════════════ */
function debounce(fn, delay) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

/* Exponer para handlers inline en HTML */
window.closeCart    = closeCart;
window.closeSuccess = closeSuccess;

/* ── Arrancar ── */
document.addEventListener('DOMContentLoaded', init);
