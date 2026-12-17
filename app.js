// State
let products = [];
let cart = [];
const DEFAULT_CATEGORIES = ['Home Appliances', 'Electronics', 'Beddings', 'Household Items'];
let categories = [];
let customCategories = [];
try {
    customCategories = JSON.parse(localStorage.getItem('pos_custom_categories') || '[]');
    if (!Array.isArray(customCategories)) customCategories = [];
} catch (e) { customCategories = []; }
let authToken = localStorage.getItem('pos_token');
let API_BASE = (localStorage.getItem('pos_api_base') || '').replace(/\/$/, '');
const apiIndicator = document.getElementById('api-base-indicator');

// On local/LAN networks, ALWAYS use relative URLs so both PC and phone
// connect to the same backend (the one serving the page). This prevents
// the common mistake of API_BASE pointing to 127.0.0.1 / localhost,
// which breaks every phone/tablet on the network.
try {
    const hostname = typeof location !== 'undefined' ? location.hostname : '';
    const isVercel = hostname.includes('vercel.app');
    const isLocalOrLAN = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+)$/.test(hostname);

    if (isVercel || isLocalOrLAN) {
        // Relative paths only — no absolute API_BASE for local/LAN/vercel
        if (API_BASE) {
            API_BASE = '';
            localStorage.removeItem('pos_api_base');
        }
    }
} catch (e) { /* ignore */ }

if (apiIndicator) {
    apiIndicator.textContent = API_BASE ? ('API: ' + API_BASE) : 'API: same origin';
}
const loginApiIndicator = document.getElementById('login-api-indicator');
if (loginApiIndicator) {
    loginApiIndicator.textContent = API_BASE ? ('API: ' + API_BASE) : 'API: same origin';
}
let userRole = localStorage.getItem('pos_role');
let userName = localStorage.getItem('pos_username');
const VAT_RATE = 0;

// DOM Elements
const productsListEl = document.getElementById('products-list');
const cartItemsEl = document.getElementById('cart-items');
const cartTotalEl = document.getElementById('cart-total');
const cartSubtotalEl = document.getElementById('cart-subtotal');
const checkoutBtn = document.getElementById('checkout-btn');
const receiptModal = document.getElementById('receipt-modal');
const receiptDetailsEl = document.getElementById('receipt-details');
const productSearchInput = document.getElementById('product-search');
const loginModal = document.getElementById('login-modal');
const barcodeInput = document.getElementById('barcode-input');
const paymentMethodEl = document.getElementById('payment-method');
const paymentRefEl = document.getElementById('payment-ref');
const paymentRefRow = document.getElementById('payment-ref-row');
const bankSelectRow = document.getElementById('bank-select-row');
const bankSelectEl = document.getElementById('bank-select');
const mpesaPhoneRow = document.getElementById('mpesa-phone-row');
const mpesaPhoneEl = document.getElementById('mpesa-phone');
const mpesaStatusRow = document.getElementById('mpesa-status-row');
const mpesaStatusEl = document.getElementById('mpesa-status');
const loginBtnEl = document.getElementById('login-btn');
const logoutBtnEl = document.getElementById('logout-btn');
const holdsModal = document.getElementById('holds-modal');
const holdsBody = document.getElementById('holds-body');
const holdsStatus = document.getElementById('holds-status');

// --- Auth Functions ---
window.logout = function() {
    if (confirm('Are you sure you want to logout?')) {
        authToken = null;
        userRole = null;
        userName = null;
        localStorage.removeItem('pos_token');
        localStorage.removeItem('pos_role');
        localStorage.removeItem('pos_username');
        window.location.reload();
    }
};

window.showLoginModal = function() {
    if (loginModal) {
        loginModal.style.display = 'block';
        const u = document.getElementById('login-username');
        if (u) setTimeout(() => u.focus(), 50);
    }
};

window.resetApp = function() {
    if (confirm('Troubleshoot: This will clear all local data and reload. Continue?')) {
        localStorage.clear();
        window.location.reload();
    }
};

async function login() {
    const usernameInput = document.getElementById('login-username');
    const passwordInput = document.getElementById('login-password');
    const errorEl = document.getElementById('login-error');
    
    const username = usernameInput.value;
    const password = passwordInput.value;
    
    if (!username || !password) {
        errorEl.textContent = 'Please enter username and password';
        errorEl.style.display = 'block';
        return;
    }
    
    try {
        let response;
        try {
            response = await apiCall('/api/login', {
                method: 'POST',
                body: JSON.stringify({ username, password })
            });
        } catch (e1) {
            response = await fetch('/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
        }
        let result;
        try {
            result = await response.json();
        } catch (e2) {
            const text = await response.clone().text();
            result = { message: text || ('HTTP ' + response.status) };
        }
        if (response.ok && result.token) {
            authToken = result.token;
            userRole = result.role;
            userName = result.username;
            localStorage.setItem('pos_token', authToken);
            localStorage.setItem('pos_role', userRole);
            localStorage.setItem('pos_username', userName);
            loginModal.style.display = 'none';
            document.querySelector('.user-profile span').textContent = userName + ' (' + userRole + ')';
            setupRoleUI();
            fetchProducts();
            fetchCategories();
            if (loginBtnEl) loginBtnEl.style.display = 'none';
            if (logoutBtnEl) logoutBtnEl.style.display = '';
        } else {
            errorEl.textContent = result.message || 'Login failed';
            errorEl.style.display = 'block';
        }
    } catch (error) {
        errorEl.textContent = 'Login failed. Please reload and try again.';
        errorEl.style.display = 'block';
    }
}
// Expose for onclick handlers
window.login = login;

// Check auth on load
if (authToken) {
    loginModal.style.display = 'none';
    userName = localStorage.getItem('pos_username') || userName || '';
    if (userName && userRole) {
        const userDisplay = document.getElementById('user-display-name') || document.querySelector('.user-profile span');
        if (userDisplay) userDisplay.textContent = userName + ' (' + userRole + ')';
    }
    if (loginBtnEl) loginBtnEl.style.display = 'none';
    if (logoutBtnEl) logoutBtnEl.style.display = '';
    setupRoleUI();
    fetchProducts();
    fetchCategories();
    loadBrandLogo();
    if (barcodeInput) {
        safeFocus(barcodeInput);
    }
    if (paymentMethodEl) {
        const v = paymentMethodEl.value;
        const needsRef = ['mpesa', 'card', 'cheque', 'jumia'].includes(v);
        if (paymentRefRow) paymentRefRow.style.display = needsRef ? '' : 'none';
        if (bankSelectRow) bankSelectRow.style.display = v === 'bank' ? '' : 'none';
        if (v === 'bank') loadBanksForPayment();
        if (mpesaPhoneRow) mpesaPhoneRow.style.display = v === 'mpesa' ? '' : 'none';
        if (mpesaStatusRow) mpesaStatusRow.style.display = v === 'mpesa' ? '' : 'none';
        updateRefPlaceholder(v);
    }
} else {
    loginModal.style.display = 'block';
    if (loginBtnEl) loginBtnEl.style.display = '';
    if (logoutBtnEl) logoutBtnEl.style.display = 'none';
    loadBrandLogo();
}

function updateRefPlaceholder(method) {
    if (!paymentRefEl) return;
    if (method === 'mpesa') paymentRefEl.placeholder = 'M-Pesa Code';
    else if (method === 'bank') paymentRefEl.placeholder = 'Transaction Ref';
    else if (method === 'card') paymentRefEl.placeholder = 'Last 4 Digits / Ref';
    else if (method === 'cheque') paymentRefEl.placeholder = 'Cheque Number';
    else if (method === 'jumia') paymentRefEl.placeholder = 'Jumia Order No / Ref';
    else paymentRefEl.placeholder = 'Reference';
}

// API Helper
const isMobile = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;

function safeFocus(el, force = false) {
    if (!el) return;
    if (isMobile() && el === barcodeInput) return;
    
    try {
        el.focus({ preventScroll: true });
    } catch (e) {
        el.focus();
    }
}

async function compressImage(file, maxWidth = 1280, maxHeight = 1280, quality = 0.8) {
    try {
        if (!file || !file.type || !file.type.startsWith('image/')) return file;
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        const img = await new Promise((resolve, reject) => {
            const i = new Image();
            i.onload = () => resolve(i);
            i.onerror = reject;
            i.src = dataUrl;
        });
        let { width, height } = img;
        const scale = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const compressedDataUrl = canvas.toDataURL(mime, quality);
        const compressedFile = await (await fetch(compressedDataUrl)).blob();
        const ext = mime === 'image/png' ? 'png' : 'jpg';
        return new File([compressedFile], (file.name || 'image').replace(/\.[^.]+$/, '') + '.' + ext, { type: mime });
    } catch (e) {
        console.warn('Image compression failed, using original:', e);
        return file;
    }
}

async function apiCall(url, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };

    if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
    }

    const isRead = !options.method || options.method === 'GET';
    const maxRetries = isRead ? 3 : 1;
    let lastErr = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        if (attempt > 0) {
            await new Promise(r => setTimeout(r, 600 * attempt));
        }
        const fullUrl = url.startsWith('/api/') && API_BASE ? (API_BASE + url) : url;
        let response;

        // Timeout: 12s for reads (retryable), 25s for writes (POST/PUT/DELETE)
        const timeoutMs = isRead ? 12000 : 25000;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            response = await fetch(fullUrl, { ...options, headers, signal: controller.signal });
        } catch (e) {
            clearTimeout(timeoutId);
            lastErr = e;
            if (url.startsWith('/api/') && API_BASE) {
                try {
                    const ctrl2 = new AbortController();
                    const tid2 = setTimeout(() => ctrl2.abort(), timeoutMs);
                    response = await fetch(url, { ...options, headers, signal: ctrl2.signal });
                    clearTimeout(tid2);
                } catch (e2) {
                    if (attempt < maxRetries - 1) continue;
                    throw e;
                }
            } else {
                if (attempt < maxRetries - 1) continue;
                throw e;
            }
        }
        clearTimeout(timeoutId);

        if (response && response.status === 401) {
            authToken = null;
            localStorage.removeItem('pos_token');
            if (loginModal) loginModal.style.display = 'block';
            if (!options.allow401) throw new Error('Unauthorized');
        }

        if (response && [500, 502, 503, 504].includes(response.status) && attempt < maxRetries - 1) {
            lastErr = new Error('HTTP ' + response.status);
            continue;
        }

        return response;
    }
    throw lastErr || new Error('Request failed');
}
window.setApiBase = async function() {
    const hostname = typeof location !== 'undefined' ? location.hostname : '';
    const isLocalOrLAN = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+)$/.test(hostname);

    if (isLocalOrLAN) {
        if (!confirm('You are on a local/LAN network. Using a custom API URL is NOT recommended here — relative URLs work best for both PC and phones. Continue anyway?')) {
            return;
        }
    }

    const current = API_BASE || '';
    const next = prompt('Enter Backend URL (leave empty to use same origin / relative URLs)', current);
    if (next !== null) {
        const candidate = (next || '').trim().replace(/\/$/, '');
        if (!candidate) {
            API_BASE = '';
            localStorage.removeItem('pos_api_base');
        } else {
            try {
                const resp = await fetch(candidate + '/api/ping', { method: 'GET' });
                if (!resp.ok) throw new Error('ping failed');
                API_BASE = candidate;
                localStorage.setItem('pos_api_base', API_BASE);
            } catch (e) {
                alert('Backend unreachable. Ensure correct host and port.');
                return;
            }
        }
        if (apiIndicator) apiIndicator.textContent = API_BASE ? ('API: ' + API_BASE) : 'API: same origin';
        if (loginApiIndicator) loginApiIndicator.textContent = API_BASE ? ('API: ' + API_BASE) : 'API: same origin';
        window.location.reload();
    }
};

// --- Navigation ---
function getAllowedTabs(role) {
    if (role === 'cashier') return ['pos'];
    if (role === 'assistant') return ['pos', 'reports'];
    if (role === 'admin' || role === 'super_admin') return ['pos', 'reports', 'inventory', 'users', 'backups'];
    return ['pos'];
}

function setupRoleUI() {
    const role = userRole;
    const allowed = getAllowedTabs(role);
    const reports = document.getElementById('nav-reports');
    const inventory = document.getElementById('nav-inventory');
    const backups = document.getElementById('nav-backups');
    const users = document.getElementById('nav-users');
    const adminPanel = document.getElementById('product-admin-panel');
    if (reports) reports.style.display = allowed.includes('reports') ? '' : 'none';
    if (inventory) inventory.style.display = allowed.includes('inventory') ? '' : 'none';
    if (backups) backups.style.display = allowed.includes('backups') ? '' : 'none';
    if (users) users.style.display = allowed.includes('users') ? '' : 'none';
    if (adminPanel) {
        const canUse = (role === 'admin' || role === 'super_admin' || role === 'assistant');
        // Hide/show the container of the toggle button based on role
        const toggleBtn = document.querySelector('button[onclick="toggleAdminPanel()"]');
        if (toggleBtn) {
            toggleBtn.parentElement.style.display = canUse ? 'flex' : 'none';
        }
        adminPanel.style.display = 'none'; // always start collapsed
    }
    const cashierCard = document.querySelector('#reports-view .report-card:nth-of-type(2)');
    const pmCard = document.querySelector('#reports-view .report-card:nth-of-type(3)');
    if (cashierCard) cashierCard.style.display = (role === 'admin' || role === 'super_admin') ? '' : 'none';
    if (pmCard) pmCard.style.display = (role === 'admin' || role === 'super_admin') ? '' : 'none';
    // Restrict payment method period options for super_admin
    const pmSel = document.getElementById('pm-period');
    if (pmSel) {
        if (role === 'super_admin') {
            pmSel.innerHTML = `
                <option value="daily" selected>Daily (Today)</option>
                <option value="weekly">Weekly (Last 7 days)</option>
            `;
        } else {
            pmSel.innerHTML = `
                <option value="weekly" selected>Weekly (Last 7 days)</option>
                <option value="monthly">Monthly (This month)</option>
                <option value="annual">Annual (This year)</option>
                <option value="daily">Daily (Today)</option>
            `;
        }
    }
    const saQuickCard = document.getElementById('sa-quick-card');
    if (saQuickCard) saQuickCard.style.display = (role === 'super_admin') ? '' : 'none';
    const addBankBtn = document.querySelector('button[onclick="addBank()"]');
    const newBankInput = document.getElementById('new-bank-name');
    const banksCard = newBankInput ? newBankInput.closest('.report-card') : null;
    const showBankAdd = role === 'admin';
    if (addBankBtn) addBankBtn.style.display = showBankAdd ? '' : 'none';
    if (newBankInput) newBankInput.style.display = showBankAdd ? '' : 'none';
    if (banksCard) {
        const table = banksCard.querySelector('table');
        if (table) table.style.display = '';
    }
    const addCategoryBtn = document.querySelector('button[onclick="addCategory()"]');
    const newCategoryInput = document.getElementById('new-category-name');
    const showCategoryAdd = role === 'admin';
    if (addCategoryBtn) addCategoryBtn.style.display = showCategoryAdd ? '' : 'none';
    if (newCategoryInput) newCategoryInput.style.display = showCategoryAdd ? '' : 'none';
}

window.toggleAdminPanel = function() {
    const panel = document.getElementById('product-admin-panel');
    if (!panel) return;
    const current = window.getComputedStyle(panel).display;
    panel.style.display = (current === 'none') ? '' : 'none';
};

async function fetchCategories() {
    try {
        const response = await apiCall('/api/categories');
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            categories = (result.data || []).map(c => c.name);
        } else {
            categories = DEFAULT_CATEGORIES.slice();
        }
    } catch (e) {
        categories = DEFAULT_CATEGORIES.slice();
    }
    // Merge in any locally added categories
    const all = Array.from(new Set([...(categories || []), ...(customCategories || [])]));
    const sel = document.getElementById('admin-prod-category');
    if (sel) {
        sel.innerHTML = ['<option value=\"\">Select category</option>'].concat(
            all.map(n => `<option value=\"${n}\">${n}</option>`)
        ).join('');
    }
}

window.addCategory = async function() {
    const input = document.getElementById('new-category-name');
    const name = (input && input.value || '').trim();
    if (!name) { alert('Enter category name'); return; }
    if (userRole !== 'admin') { alert('Admin only: permission denied'); return; }
    // Client-side duplicate check (case-insensitive); select existing instead
    const existing = Array.from(new Set([...(categories || []), ...(customCategories || [])]));
    if (existing.map(n => n.toLowerCase()).includes(name.toLowerCase())) {
        const sel = document.getElementById('admin-prod-category');
        const match = existing.find(n => n.toLowerCase() === name.toLowerCase());
        if (sel) sel.value = match;
        if (input) input.value = '';
        alert('Category already exists');
        return;
    }
    // Optimistic local add to avoid blocking on network
    customCategories.push(name);
    localStorage.setItem('pos_custom_categories', JSON.stringify(customCategories));
    await fetchCategories();
    const sel = document.getElementById('admin-prod-category');
    if (sel) sel.value = name;
    try {
        const response = await apiCall('/api/categories', {
            method: 'POST',
            body: JSON.stringify({ name }),
            allow401: true
        });
        let result;
        try { result = await response.json(); } catch { 
            const text = await response.text();
            result = { error: text };
        }
        if (response.status === 401) {
            // Keep local category; prompt login
            alert('Please login and try again');
            return;
        }
        if (response.status === 403) {
            alert('Admin only: permission denied');
            return;
        }
        if (response.ok && result.message === 'success') {
            if (input) input.value = '';
            await fetchCategories();
            alert('Category added');
        } else {
            // Keep local category, show server message
            alert(result.error || 'Failed to add category');
        }
    } catch (e) {
        // Keep local category; avoid noisy error
        alert('Category added (saved locally). Backend unreachable.');
    }
};

window.switchTab = function(tabName) {
    const allowed = getAllowedTabs(userRole);
    if (!allowed.includes(tabName)) tabName = 'pos';
    
    // Hide all view sections
    document.querySelectorAll('.view-section').forEach(el => {
        el.style.display = 'none';
        el.classList.remove('active');
    });
    
    // Remove active class from all nav items
    document.querySelectorAll('.nav-links li').forEach(el => el.classList.remove('active'));
    
    // Show selected view
    const viewEl = document.getElementById(tabName + '-view');
    if (viewEl) {
        viewEl.style.display = (tabName === 'pos') ? 'flex' : 'block';
        viewEl.classList.add('active');
    }
    
    // Set active class on nav item
    const navEl = document.getElementById('nav-' + tabName);
    if (navEl) {
        navEl.classList.add('active');
    }
    
    // Tab specific actions
    if (tabName === 'pos') {
        fetchProducts();
        if (barcodeInput) {
            safeFocus(barcodeInput);
        }
        if (userRole === 'admin') {
            fetchLowStockAlerts();
        }
    } else if (tabName === 'reports') {
        fetchDailyReport();
    } else if (tabName === 'inventory') {
        fetchInventory();
    } else if (tabName === 'users') {
        fetchUsers();
        fetchBanksAdmin();
    } else if (tabName === 'backups') {
        fetchBackupsList();
    }
    
    // Update mobile nav if it exists
    document.querySelectorAll('#mobile-bottom-nav button').forEach(btn => {
        btn.style.display = allowed.includes(btn.dataset.tab) ? '' : 'none';
        if (btn.dataset.tab === tabName) btn.classList.add('active');
        else btn.classList.remove('active');
    });
};

window.reprintReceipt = async function(passedId) {
    const idEl = document.getElementById('reprint-sale-id');
    const statusEl = document.getElementById('reprint-status');
    const id = Number.isFinite(passedId) && passedId > 0
        ? parseInt(passedId, 10)
        : (idEl && idEl.value ? parseInt(idEl.value, 10) : NaN);
    if (Number.isNaN(id) || id <= 0) {
        if (statusEl) statusEl.textContent = 'Enter a valid Sale ID';
        return;
    }
    if (statusEl) statusEl.textContent = 'Loading...';
    try {
        const response = await apiCall(`/api/sales/${id}`);
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const sale = result.sale;
            const items = (result.items || []).map(it => ({
                name: it.name || '',
                price: Number(it.price || 0),
                quantity: Number(it.quantity || 0)
            }));
            showReceipt(sale.id, items, Number(sale.subtotal || 0), Number(sale.vat || 0), Number(sale.total || 0), sale.payment_method, sale.payment_reference, sale.date, sale.cashier);
            switchTab('pos');
            setTimeout(() => { try { window.print(); } catch {} }, 300);
            if (statusEl) statusEl.textContent = '';
        } else {
            if (statusEl) statusEl.textContent = result.error || 'Sale not found';
        }
    } catch (e) {
        if (statusEl) statusEl.textContent = 'Connection error';
    }
};

async function fetchRecentSales() {
    const qEl = document.getElementById('recent-q');
    const statusEl = document.getElementById('recent-status');
    const tbody = document.getElementById('recent-sales-body');
    if (!tbody) return;
    const startEl = document.getElementById('report-start');
    const endEl = document.getElementById('report-end');
    const q = qEl && qEl.value ? qEl.value.trim() : '';
    const start = startEl && startEl.value ? startEl.value : '';
    const end = endEl && endEl.value ? endEl.value : '';
    const qs = [];
    if (q) qs.push('q=' + encodeURIComponent(q));
    if (start && end) {
        qs.push('start=' + encodeURIComponent(start));
        qs.push('end=' + encodeURIComponent(end));
    }
    const url = '/api/sales/recent' + (qs.length ? ('?' + qs.join('&')) : '');
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Loading...</td></tr>';
    statusEl && (statusEl.textContent = '');
    try {
        const response = await apiCall(url, { allow401: true });
        let result;
        try { 
            result = await response.json(); 
        } catch (e) { 
            const text = await response.text(); 
            result = { error: text }; 
        }
        if (response.status === 401) {
            tbody.innerHTML = '<tr><td colspan="4" style="color:red;">Please login to view this report</td></tr>';
            if (loginModal) loginModal.style.display = 'block';
            return;
        }
        if (response.ok && result.message === 'success') {
            const rows = result.data || [];
            if (rows.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No sales found</td></tr>';
                return;
            }
            tbody.innerHTML = rows.map(r => `
                <tr>
                    <td>#${r.id}</td>
                    <td>${r.date}</td>
                    <td>${r.cashier || ''}</td>
                    <td>${r.payment_method || ''}</td>
                    <td>${r.payment_reference || ''}</td>
                    <td>KES ${Number(r.total || 0).toLocaleString()}</td>
                    <td><button class="secondary-btn" onclick="reprintReceipt(${r.id})"><i class="fa-solid fa-print"></i> Reprint</button></td>
                </tr>
            `).join('');
            statusEl && (statusEl.textContent = rows.length + ' sales');
        } else {
            tbody.innerHTML = '<tr><td colspan="7" style="color:red;">Failed to load</td></tr>';
            statusEl && (statusEl.textContent = result.error || '');
        }
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="7" style="color:red;">Connection error</td></tr>';
        statusEl && (statusEl.textContent = 'Connection error');
    }
}
// --- Inventory Management ---
async function fetchInventory() {
    try {
        const response = await apiCall('/api/products');
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            products = result.data;
            renderInventory(products);
        }
    } catch (e) {
        const tbody = document.getElementById('inventory-body');
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="color:red;">Failed to load products</td></tr>';
    }
}

function renderInventory(rows) {
    const tbody = document.getElementById('inventory-body');
    if (!tbody) return;
    if (!rows || rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No products</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map(r => {
        const thr = r.low_stock_threshold == null ? '' : r.low_stock_threshold;
        const mp = r.min_price == null ? '' : r.min_price;
        return `
            <tr>
                <td>${r.name}</td>
                <td>${r.category || ''}</td>
                <td>KES ${Number(r.price || 0).toLocaleString()}</td>
                <td>
                    <input id="inv-min-${r.id}" type="number" value="${mp}" placeholder="-" style="width:120px;padding:0.4rem;border:1px solid var(--border-color);border-radius:6px;">
                </td>
                <td>
                    <input id="inv-stock-${r.id}" type="number" value="${r.stock}" style="width:90px;padding:0.4rem;border:1px solid var(--border-color);border-radius:6px;">
                </td>
                <td>
                    <input id="inv-thr-${r.id}" type="number" value="${thr}" placeholder="-" style="width:120px;padding:0.4rem;border:1px solid var(--border-color);border-radius:6px;">
                </td>
                <td style="display:flex;gap:0.5rem;">
                    <button class="secondary-btn" style="padding:0.4rem 0.6rem;" onclick="updateStock(${r.id})">Save Stock</button>
                    <button class="secondary-btn" style="padding:0.4rem 0.6rem;" onclick="updateThreshold(${r.id})">Save Threshold</button>
                    <button class="secondary-btn" style="padding:0.4rem 0.6rem;" onclick="updateMinPrice(${r.id})">Save Min Price</button>
                </td>
            </tr>
        `;
    }).join('');
}

window.updateStock = async function(id) {
    const el = document.getElementById(`inv-stock-${id}`);
    if (!el) return;
    const stock = parseInt(el.value, 10);
    if (Number.isNaN(stock)) { alert('Invalid stock'); return; }
    try {
        const response = await apiCall(`/api/products/${id}/stock`, {
            method: 'PUT',
            body: JSON.stringify({ stock })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            alert('Stock updated');
            fetchInventory();
        } else {
            alert('Update failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Connection error');
    }
};

window.updateMinPrice = async function(id) {
    const el = document.getElementById(`inv-min-${id}`);
    if (!el) return;
    const min_price = parseFloat(el.value);
    if (Number.isNaN(min_price) || min_price < 0) { alert('Invalid min price'); return; }
    try {
        const response = await apiCall(`/api/products/${id}/min_price`, {
            method: 'PUT',
            body: JSON.stringify({ min_price })
        });
        let result;
        try {
            result = await response.json();
        } catch (e) {
            const text = await response.text();
            alert('Update failed: ' + (text || ('HTTP ' + response.status)));
            return;
        }
        if (response.ok && result.message === 'success') {
            alert('Min price updated');
            fetchInventory();
            fetchProducts();
        } else {
            alert('Update failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Connection error. Ensure API base is set to an HTTPS backend and you are logged in as Admin.');
    }
};
window.updateThreshold = async function(id) {
    const el = document.getElementById(`inv-thr-${id}`);
    if (!el) return;
    const thr = parseInt(el.value, 10);
    if (Number.isNaN(thr)) { alert('Invalid threshold'); return; }
    try {
        const response = await apiCall(`/api/products/${id}/threshold`, {
            method: 'PUT',
            body: JSON.stringify({ low_stock_threshold: thr })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            alert('Threshold updated');
            fetchInventory();
        } else {
            alert('Update failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Connection error');
    }
};
// --- Branding: Upload Logo ---
async function uploadLogo(file) {
    try {
        const form = new FormData();
        form.append('file', file);
        const response = await fetch('/api/branding/logo', {
            method: 'POST',
            headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {},
            body: form
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const logoEl = document.getElementById('app-logo');
            if (logoEl) {
                const url = result.image_url + '?t=' + Date.now();
                logoEl.src = url;
                logoEl.style.display = 'inline-block';
                const fallback = document.querySelector('.fallback-logo');
                if (fallback) fallback.style.display = 'none';
            }
            alert('Logo updated successfully');
        } else {
            alert('Logo update failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Failed to update logo');
    }
}

window.uploadLogoClick = function() {
    if (!(userRole === 'admin' || userRole === 'super_admin')) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return;
        uploadLogo(file);
    };
    input.click();
};

async function loadBrandLogo() {
    try {
        const response = await fetch('/api/branding/logo');
        if (!response.ok) return;
        const result = await response.json();
        let url = result.image_url;
        
        // Handle cloud URLs vs local paths
        if (url && !url.startsWith('http')) {
            url = (API_BASE ? (API_BASE + url) : url);
        }
        
        const logoEl = document.getElementById('app-logo');
        if (logoEl && url) {
            logoEl.src = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
            logoEl.style.display = 'inline-block';
            const fallback = document.querySelector('.fallback-logo');
            if (fallback) fallback.style.display = 'none';
        }
    } catch (e) {
        // ignore
    }
}

// --- Users Management ---
async function fetchUsers() {
    try {
        const response = await apiCall('/api/users?role=cashier');
        const result = await response.json();
        const tbody = document.getElementById('users-body');
        if (!tbody) return;
        if (response.ok && result.message === 'success') {
            renderUsers(result.data || []);
        } else {
            tbody.innerHTML = '<tr><td colspan="3" style="color:red;">Failed to load users</td></tr>';
        }
    } catch (e) {
        const tbody = document.getElementById('users-body');
        if (tbody) tbody.innerHTML = '<tr><td colspan="3" style="color:red;">Connection error</td></tr>';
    }
}

function renderUsers(rows) {
    const tbody = document.getElementById('users-body');
    if (!tbody) return;
    if (!rows || rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No cashiers</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map(u => `
        <tr>
            <td>${u.id}</td>
            <td>${u.username}</td>
            <td>${u.role}</td>
        </tr>
    `).join('');
}

window.createUser = async function() {
    const uEl = document.getElementById('new-user-username');
    const pEl = document.getElementById('new-user-password');
    const rEl = document.getElementById('new-user-role');
    const err = document.getElementById('new-user-error');
    if (!uEl || !pEl) return;
    const username = (uEl.value || '').trim();
    const password = (pEl.value || '').trim();
    const role = (rEl && rEl.value) ? rEl.value : 'cashier';
    if (!username || !password) {
        if (err) { err.textContent = 'Username and password required'; err.style.display = 'block'; }
        return;
    }
    try {
        const response = await apiCall('/api/users', {
            method: 'POST',
            body: JSON.stringify({ username, password, role })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            if (err) { err.style.display = 'none'; }
            uEl.value = '';
            pEl.value = '';
            if (rEl) rEl.value = 'cashier';
            fetchUsers();
            alert('User created');
        } else {
            if (err) { err.textContent = result.error || 'Create failed'; err.style.display = 'block'; }
        }
    } catch (e) {
        if (err) { err.textContent = 'Connection error'; err.style.display = 'block'; }
    }
};

window.changeMyPassword = async function() {
    const oldEl = document.getElementById('my-old-password');
    const newEl = document.getElementById('my-new-password');
    const err = document.getElementById('my-password-error');
    if (!oldEl || !newEl) return;
    const old_password = (oldEl.value || '').trim();
    const new_password = (newEl.value || '').trim();
    if (!old_password || !new_password) {
        if (err) { err.textContent = 'Both fields required'; err.style.display = 'block'; }
        return;
    }
    try {
        const response = await apiCall('/api/me/password', {
            method: 'POST',
            body: JSON.stringify({ old_password, new_password })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            if (err) { err.style.display = 'none'; }
            oldEl.value = '';
            newEl.value = '';
            alert('Password updated');
        } else {
            if (err) { err.textContent = result.error || 'Update failed'; err.style.display = 'block'; }
        }
    } catch (e) {
        if (err) { err.textContent = 'Connection error'; err.style.display = 'block'; }
    }
};
// --- POS Functions ---

function _cacheProducts(data) {
    try {
        localStorage.setItem('pos_cache_products', JSON.stringify({
            ts: Date.now(),
            data: data || []
        }));
    } catch (e) {}
}
function _restoreCachedProducts() {
    try {
        const raw = localStorage.getItem('pos_cache_products');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.data)) return null;
        return parsed.data;
    } catch (e) {
        return null;
    }
}

async function fetchProducts() {
    try {
        let response;
        try {
            // Added cache-busting timestamp
            response = await apiCall(`/api/pos/products?_=${Date.now()}`);
        } catch (e) {
            console.warn('Primary products fetch failed, trying fallback...', e);
            try {
                // Added cache-busting timestamp
                response = await apiCall(`/api/products?_=${Date.now()}`);
            } catch (e2) {
                const cached = _restoreCachedProducts();
                if (cached && cached.length) {
                    products = cached;
                    renderProducts(products);
                    if (productsListEl) {
                        const warn = document.createElement('div');
                        warn.style.cssText = 'margin:0.5rem 0;padding:0.5rem;background:#fff7ed;color:#9a3412;border:1px solid #fdba74;border-radius:8px;font-size:0.85rem;';
                        warn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Showing cached products. Server is warming up — refresh in a moment.';
                        productsListEl.parentElement.insertBefore(warn, productsListEl);
                        setTimeout(() => { try { warn.remove(); } catch {} }, 8000);
                    }
                    return;
                }
                throw e;
            }
        }

        if (!response.ok) {
            const cached = _restoreCachedProducts();
            if (cached && cached.length) {
                products = cached;
                renderProducts(products);
            } else {
                const result = await response.json().catch(() => ({}));
                const msg = result.error || result.message || `HTTP ${response.status}`;
                if (productsListEl) productsListEl.innerHTML = `<p class="error">Server Error: ${msg}</p>`;
            }
            return;
        }

        const result = await response.json();
        if (result.message === 'success') {
            products = result.data;
            _cacheProducts(products);
            renderProducts(products);
            if (userRole === 'admin') {
                fetchLowStockAlerts();
            }
        } else {
            const cached = _restoreCachedProducts();
            if (cached && cached.length) {
                products = cached;
                renderProducts(products);
            } else {
                if (productsListEl) productsListEl.innerHTML = `<p class="error">Failed to load products: ${result.message || 'Unknown error'}</p>`;
            }
        }
    } catch (error) {
        console.error('Error fetching products:', error);
        const cached = _restoreCachedProducts();
        if (cached && cached.length) {
            products = cached;
            renderProducts(products);
            if (productsListEl) {
                const warn = document.createElement('div');
                warn.style.cssText = 'margin:0.5rem 0;padding:0.5rem;background:#fff7ed;color:#9a3412;border:1px solid #fdba74;border-radius:8px;font-size:0.85rem;';
                warn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Offline: Showing cached products. Check your internet or server and refresh.';
                productsListEl.parentElement.insertBefore(warn, productsListEl);
                setTimeout(() => { try { warn.remove(); } catch {} }, 10000);
            }
            return;
        }
        if (error.message !== 'Unauthorized' && productsListEl) {
             productsListEl.innerHTML = `<p class="error">Connection Error: Could not connect to the server. Please ensure the backend is running at ${API_BASE || 'the same origin'}.</p>`;
        }
    }
}

// Render products to the grid
function renderProducts(productsToRender) {
    productsListEl.innerHTML = '';
    
    // Update product count in UI
    const countEl = document.getElementById('pos-product-count');
    if (countEl) {
        countEl.textContent = `(${productsToRender.length} products)`;
    }

    // Filter to show only main products (where parent_id is null or 0)
    // Variations will be selectable inside these cards
    const mainProducts = productsToRender.filter(p => !p.parent_id || p.parent_id == 0);
    
    // If we have no main products but have some variants in the list (e.g. from search),
    // we should also include their parents to ensure they are visible.
    if (mainProducts.length === 0 && productsToRender.length > 0) {
        const parentIds = [...new Set(productsToRender.map(p => p.parent_id).filter(Boolean))];
        parentIds.forEach(pid => {
            const parent = products.find(p => p.id == pid);
            if (parent && !mainProducts.find(m => m.id == parent.id)) {
                mainProducts.push(parent);
            }
        });
    }

    mainProducts.forEach(product => {
        const productVariants = products.filter(v => v.parent_id === product.id);
        const hasVariants = productVariants.length > 0;
        
        const productCard = document.createElement('div');
        productCard.className = 'product-card' + (product.low_stock ? ' low-stock' : '');
        productCard.id = `product-card-${product.id}`;
        
        // Helper to get full image URL (handles cloud URLs, data URLs, and local paths)
        const getImageUrl = (url) => {
            if (!url) return '';
            if (url.startsWith('http') || url.startsWith('data:')) return url;
            // If it's a relative local path, prepend API_BASE
            // But if API_BASE is just localhost/127.0.0.1 and we are on a different device, 
            // it's better to use relative paths if we're on the same origin
            if (API_BASE) {
                try {
                    const baseHost = new URL(API_BASE).host;
                    const currentHost = location.host;
                    if (baseHost === currentHost) return url;
                } catch(e) {}
                return API_BASE + url;
            }
            return url;
        };

        const currentImageUrl = getImageUrl(product.image_url);
        const imgHtml = currentImageUrl ? `<img id="img-${product.id}" src="${currentImageUrl}" alt="${product.name}" style="width:100%;height:160px;object-fit:cover;border-radius:12px;margin-bottom:8px;">` : `<div id="img-${product.id}"></div>`;
        
        const adminControls = (userRole === 'admin' || userRole === 'super_admin' || userRole === 'assistant')
            ? `<div class="admin-controls">
                   <button onclick="setProductImage(${product.id})" class="secondary-btn">Set Image</button>
                   ${product.image_url ? `<button onclick="removeProductImage(${product.id})" class="secondary-btn danger">Remove</button>` : ''}
                   <button onclick="openVariants(${product.id}, '${String(product.name).replace(/'/g, "\\'")}')" class="secondary-btn">Add Variants</button>
                   <button onclick="deleteProduct(${product.id})" class="secondary-btn danger" title="Delete Product"><i class="fa-solid fa-trash"></i></button>
               </div>`
            : '';

        let variantSelectorHtml = '';
        if (hasVariants) {
            variantSelectorHtml = `
                <div class="variant-selector-container">
                    <label>Select Variant:</label>
                    <select onchange="handleVariantChange(${product.id}, this.value)" class="variant-select">
                        <option value="${product.id}">Main Product</option>
                        ${productVariants.map(v => `<option value="${v.id}">${v.name.replace(product.name, '').replace(/[()]/g, '').trim() || 'Default'}</option>`).join('')}
                    </select>
                </div>
            `;
        }

        productCard.innerHTML = `
            ${product.low_stock ? '<span class="low-stock-badge"><i class="fa-solid fa-triangle-exclamation"></i> Low stock</span>' : ''}
            ${imgHtml}
            <h3>${product.name}</h3>
            <p class="category">${product.category}</p>
            <div id="price-stock-${product.id}">
                <p class="price">KES ${product.price.toLocaleString()}</p>
                <p class="stock">Stock: ${product.stock}</p>
            </div>
            ${variantSelectorHtml}
            <div class="quantity-input-container">
                <label>Qty:</label>
                <input type="number" id="qty-input-${product.id}" value="1" min="1" max="${product.stock}" class="qty-input">
            </div>
            <button id="add-btn-${product.id}" onclick="addToCart(${product.id}, document.getElementById('qty-input-${product.id}').value)" ${product.stock === 0 ? 'disabled' : ''}>
                ${product.stock === 0 ? 'Out of Stock' : '<i class="fa-solid fa-cart-plus"></i> Add to Cart'}
            </button>
            ${adminControls}
        `;
        productsListEl.appendChild(productCard);
    });
    ensureBarcodeFocus();
}

window.handleVariantChange = function(parentId, variantId) {
    const selectedVariantId = parseInt(variantId);
    const variant = products.find(p => p.id === selectedVariantId);
    if (!variant) return;

    // Update price and stock display
    const priceStockEl = document.getElementById(`price-stock-${parentId}`);
    if (priceStockEl) {
        priceStockEl.innerHTML = `
            <p class="price">KES ${variant.price.toLocaleString()}</p>
            <p class="stock">Stock: ${variant.stock}</p>
        `;
    }

    // Update image if variant has one, otherwise fallback to parent image
    const parent = products.find(p => p.id === parentId);
    const imgEl = document.getElementById(`img-${parentId}`);
    
    // Helper to get full image URL (reused from renderProducts logic)
    const getImageUrl = (url) => {
        if (!url) return '';
        if (url.startsWith('http') || url.startsWith('data:')) return url;
        if (API_BASE) {
            try {
                const baseHost = new URL(API_BASE).host;
                const currentHost = location.host;
                if (baseHost === currentHost) return url;
            } catch(e) {}
            return API_BASE + url;
        }
        return url;
    };

    if (imgEl) {
        const targetImgUrl = getImageUrl(variant.image_url || parent.image_url);
        if (targetImgUrl) {
            if (imgEl.tagName === 'IMG') {
                imgEl.src = targetImgUrl;
            } else {
                // It was a placeholder div, replace it with an img
                const newImg = document.createElement('img');
                newImg.id = `img-${parentId}`;
                newImg.src = targetImgUrl;
                newImg.alt = variant.name;
                newImg.style.cssText = "width:100%;height:160px;object-fit:cover;border-radius:12px;margin-bottom:8px;";
                imgEl.replaceWith(newImg);
            }
        } else if (imgEl.tagName === 'IMG') {
            // Both variant and parent have no image, replace img with placeholder div
            const placeholder = document.createElement('div');
            placeholder.id = `img-${parentId}`;
            imgEl.replaceWith(placeholder);
        }
    }

    // Update Add to Cart button
    const addBtn = document.getElementById(`add-btn-${parentId}`);
    const qtyInput = document.getElementById(`qty-input-${parentId}`);
    if (addBtn) {
        addBtn.setAttribute('onclick', `addToCart(${variant.id}, document.getElementById('qty-input-${parentId}').value)`);
        addBtn.disabled = variant.stock === 0;
        addBtn.innerHTML = variant.stock === 0 ? 'Out of Stock' : '<i class="fa-solid fa-cart-plus"></i> Add to Cart';
    }
    
    // Update max quantity on input
    if (qtyInput) {
        qtyInput.max = variant.stock;
        if (parseInt(qtyInput.value) > variant.stock) {
            qtyInput.value = variant.stock;
        }
    }

    // Update low stock badge if necessary
    const card = document.getElementById(`product-card-${parentId}`);
    if (card) {
        if (variant.low_stock) {
            card.classList.add('low-stock');
            if (!card.querySelector('.low-stock-badge')) {
                const badge = document.createElement('span');
                badge.className = 'low-stock-badge';
                badge.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Low stock';
                card.prepend(badge);
            }
        } else {
            card.classList.remove('low-stock');
            const badge = card.querySelector('.low-stock-badge');
            if (badge) badge.remove();
        }
    }
};

// ----- Variants -----
window.openVariants = function(productId, productName) {
    const modal = document.getElementById('variants-modal');
    const title = document.getElementById('variants-title');
    const tbody = document.getElementById('variants-rows');
    if (!modal || !tbody) return;
    modal.dataset.productId = String(productId);
    if (title) title.textContent = `Add Variants for ${productName}`;
    tbody.innerHTML = '';
    addVariantRow();
    modal.style.display = 'block';
};

window.addVariantRow = function() {
    const tbody = document.getElementById('variants-rows');
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td><input type="text" placeholder="Color" style="width:100%;padding:6px;border:1px solid var(--border-color);border-radius:6px;"></td>
        <td><input type="text" placeholder="Size" style="width:100%;padding:6px;border:1px solid var(--border-color);border-radius:6px;"></td>
        <td><input type="number" step="0.01" placeholder="Price" style="width:100%;padding:6px;border:1px solid var(--border-color);border-radius:6px;"></td>
        <td><input type="number" placeholder="Stock" style="width:100%;padding:6px;border:1px solid var(--border-color);border-radius:6px;"></td>
        <td><input type="text" placeholder="Barcode" style="width:100%;padding:6px;border:1px solid var(--border-color);border-radius:6px;"></td>
        <td><input type="number" step="0.01" placeholder="Min Price" style="width:100%;padding:6px;border:1px solid var(--border-color);border-radius:6px;"></td>
        <td><button class="secondary-btn danger" onclick="this.closest('tr').remove()">Remove</button></td>
    `;
    tbody.appendChild(tr);
};

window.saveVariants = async function() {
    const modal = document.getElementById('variants-modal');
    const tbody = document.getElementById('variants-rows');
    const status = document.getElementById('variants-status');
    if (!modal || !tbody) return;
    const productId = Number(modal.dataset.productId);
    const rows = Array.from(tbody.querySelectorAll('tr'));
    const variants = rows.map(tr => {
        const [color,size,price,stock,barcode,minp] = Array.from(tr.querySelectorAll('input')).map(i => i.value);
        const o = { color, size };
        if (price) o.price = Number(price);
        if (stock) o.stock = Number(stock);
        if (barcode) o.barcode = barcode;
        if (minp) o.min_price = Number(minp);
        return o;
    }).filter(v => (v.color || v.size));
    if (variants.length === 0) { alert('Add at least one row'); return; }
    status.textContent = 'Saving...';
    try {
        let response = await apiCall(`/api/products/${productId}/variants`, {
            method: 'POST',
            body: JSON.stringify({ variants }),
            allow401: true
        });
        // If network failed or route/method mismatch (404/405), fallback to non-API alias
        if (!response || response.status === 404 || response.status === 405) {
            response = await fetch(`/products/${productId}/variants`, {
                method: 'POST',
                headers: authToken ? { 'Authorization': `Bearer ${authToken}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' },
                body: JSON.stringify({ variants })
            });
        }
        // Safely parse JSON or fall back to text (avoid double-read error)
        let result;
        try { 
            result = await response.json(); 
        } catch (e) { 
            try {
                const text = await response.clone().text();
                result = { error: text || (`HTTP ${response.status}`) };
            } catch {
                result = { error: `HTTP ${response.status}` };
            }
        }
        if (response.status === 401) {
            status.textContent = 'Please login';
            if (loginModal) loginModal.style.display = 'block';
            return;
        }
        if (!response.ok || result.message !== 'success') {
            status.textContent = result.error || 'Failed';
            return;
        }
        status.textContent = 'Saved';
        modal.style.display = 'none';
        fetchProducts();
        alert('Variants added');
    } catch (e) {
        status.textContent = (e && e.message) ? `Connection error: ${e.message}` : 'Connection error. Ensure server is running.';
    }
};

window.closeVariants = function() {
    const modal = document.getElementById('variants-modal');
    if (modal) modal.style.display = 'none';
};

// --- Pause / Held Orders ---
window.pauseOrder = async function() {
    if (!cart || cart.length === 0) { alert('Cart is empty'); return; }
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const vat = Math.round(subtotal * VAT_RATE);
    const total = subtotal + vat;
    const method = paymentMethodEl ? paymentMethodEl.value : 'cash';
    let reference = paymentRefEl ? paymentRefEl.value.trim() : '';
    if (method === 'bank') {
        reference = bankSelectEl ? bankSelectEl.value : '';
    }
    const note = prompt('Optional note for this held order (e.g., customer name):', '');
    try {
        const response = await apiCall('/api/holds', {
            method: 'POST',
            body: JSON.stringify({
                items: cart,
                payment_method: method,
                payment_reference: reference,
                subtotal, vat, total,
                note
            }),
            allow401: true
        });
        const result = await response.json();
        if (response.status === 401) {
            alert('Session expired. Please login and try again.');
            if (loginModal) loginModal.style.display = 'block';
            return;
        }
        if (!response.ok || result.message !== 'success') {
            alert('Failed to pause order: ' + (result.error || 'Unknown error'));
            return;
        }
        const id = result.id;
        cart = [];
        renderCart();
        alert('Order paused as Hold #' + id);
    } catch (e) {
        alert('Connection error');
    }
};

window.openHeldOrders = function() {
    if (!holdsModal) return;
    holdsModal.style.display = 'block';
    refreshHeldOrders();
};

async function loadHeldRows() {
    try {
        const response = await apiCall('/api/holds?mine=1', { allow401: true });
        const result = await response.json();
        if (response.status === 401) {
            if (holdsBody) holdsBody.innerHTML = '<tr><td colspan="6" style="color:red;">Please login to view held orders</td></tr>';
            if (loginModal) loginModal.style.display = 'block';
            return;
        }
        if (response.ok && result.message === 'success') {
            const rows = result.data || [];
            if (rows.length === 0) {
                if (holdsBody) holdsBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No held orders</td></tr>';
            } else {
                if (holdsBody) {
                    holdsBody.innerHTML = rows.map(r => `
                        <tr>
                            <td>#${r.id}</td>
                            <td>${r.date}</td>
                            <td>${r.cashier || ''}</td>
                            <td>${(r.note || '').slice(0,40)}</td>
                            <td>KES ${(Number(r.total||0)).toLocaleString()}</td>
                            <td>
                                <button class="secondary-btn" onclick="resumeHold(${r.id})"><i class="fa-solid fa-play"></i> Resume</button>
                                <button class="secondary-btn" onclick="deleteHold(${r.id})" style="margin-left:6px;color:#ef4444;border-color:#ef4444;"><i class="fa-solid fa-trash"></i></button>
                            </td>
                        </tr>
                    `).join('');
                }
                if (holdsStatus) holdsStatus.textContent = `${rows.length} held`;
            }
        } else {
            if (holdsBody) holdsBody.innerHTML = `<tr><td colspan="6" style="color:red;">${result.error || 'Failed to load held orders'}</td></tr>`;
        }
    } catch (e) {
        if (holdsBody) holdsBody.innerHTML = '<tr><td colspan="6" style="color:red;">Connection error</td></tr>';
    }
}

window.refreshHeldOrders = function() {
    if (holdsBody) holdsBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Loading...</td></tr>';
    loadHeldRows();
};

window.resumeHold = async function(id) {
    try {
        const response = await apiCall(`/api/holds/${id}`, { allow401: true });
        const result = await response.json();
        if (response.status === 401) {
            alert('Please login to resume held orders.');
            if (loginModal) loginModal.style.display = 'block';
            return;
        }
        if (!response.ok || result.message !== 'success') {
            alert('Failed to load hold');
            return;
        }
        const data = result.data || {};
        const items = Array.isArray(data.items) ? data.items : [];
        cart = items.map(it => {
            const rawId = (it.productId != null) ? it.productId : it.id;
            return {
                productId: Number(rawId),
                name: it.name || (it.product != null ? it.product.name : ''),
                price: Number(it.price),
                quantity: Number(it.quantity)
            };
        });
        // Try to refresh missing products into state
        try {
            const anyMissing = cart.some(it => !products.find(p => Number(p.id) === Number(it.productId)));
            if (anyMissing) await fetchProducts();
        } catch (e) { /* ignore */ }
        renderCart();
        if (paymentMethodEl && data.payment_method) {
            window.selectPayment(data.payment_method);
        }
        if (paymentRefEl && data.payment_reference) {
            paymentRefEl.value = data.payment_reference;
        }
        if (holdsModal) holdsModal.style.display = 'none';
        // Delete the hold now that it's resumed
        try { await apiCall(`/api/holds/${id}`, { method: 'DELETE', allow401: true }); } catch (e) { /* ignore */ }
    } catch (e) {
        alert('Connection error');
    }
};

window.deleteHold = async function(id) {
    if (!confirm('Delete this held order?')) return;
    try {
        const response = await apiCall(`/api/holds/${id}`, { method: 'DELETE', allow401: true });
        const result = await response.json();
        if (response.status === 401) {
            alert('Please login and try again.');
            if (loginModal) loginModal.style.display = 'block';
            return;
        }
        if (response.ok && result.message === 'success') {
            refreshHeldOrders();
        } else {
            alert(result.error || 'Delete failed');
        }
    } catch (e) {
        alert('Connection error');
    }
};

// Close held orders modal
const closeHolds = document.querySelector('.close-holds');
if (closeHolds && holdsModal) {
    closeHolds.addEventListener('click', () => holdsModal.style.display = 'none');
}
window.addEventListener('click', (e) => {
    if (holdsModal && e.target === holdsModal) holdsModal.style.display = 'none';
});

window.deleteProduct = async function(id) {
    if (!confirm('Are you sure you want to PERMANENTLY delete this product and all its variants from the database?')) return;
    try {
        const response = await apiCall(`/api/products/${id}`, {
            method: 'DELETE'
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            alert('Product deleted successfully from database');
            await fetchProducts();
            if (typeof fetchInventory === 'function') fetchInventory();
        } else {
            alert('Delete failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Connection error');
    }
};

window.setProductImage = async function(productId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
        let file = input.files && input.files[0];
        if (!file) return;
        file = await compressImage(file);
        await uploadProductImage(productId, file);
    };
    input.click();
};

window.removeProductImage = async function(productId) {
    if (!confirm('Remove product image?')) return;
    try {
        const response = await apiCall(`/api/products/${productId}/image`, {
            method: 'DELETE'
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            fetchProducts();
        } else {
            alert('Remove failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Failed to remove image');
    }
};

async function uploadProductImage(productId, file) {
    const pid = Number(productId);
    try {
        const form = new FormData();
        form.append('file', file);
        // Always use relative URL — API_BASE is forced empty on local/LAN networks
        const uploadUrl = `/api/products/${pid}/image/upload`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const response = await fetch(uploadUrl, {
            method: 'POST',
            headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {},
            body: form,
            signal: controller.signal
        });
        clearTimeout(timeoutId);

        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const product = products.find(p => Number(p.id) === pid);
            if (product) {
                product.image_url = result.image_url;
                renderProducts(products);
                if (typeof renderVariants === 'function') { try { renderVariants(); } catch(e) {} }
            }
            try { await fetchProducts(); } catch (e) {}
        } else {
            alert('Image upload failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        console.error('Upload error:', e);
        if (e.name === 'AbortError') {
            alert('Image upload timed out. Please try again.');
        } else {
            alert('Failed to upload image. Check your connection.');
        }
    }
}
// --- Backup Management ---
window.fetchBackupsList = async function() {
    const body = document.getElementById('backups-list-body');
    const status = document.getElementById('backup-status');
    const dbInfoEl = document.getElementById('db-status-info');
    
    if (body) body.innerHTML = '<tr><td colspan="4" style="text-align:center;">Loading...</td></tr>';
    if (status) status.textContent = 'Fetching backups...';

    // Fetch DB Info too
    try {
        const infoRes = await apiCall('/api/db/info');
        const infoResult = await infoRes.json();
        if (infoRes.ok && infoResult.message === 'success' && dbInfoEl) {
            const d = infoResult.data;
            dbInfoEl.innerHTML = `
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;">
                    <span><strong>Path:</strong> ${d.path}</span>
                    <span><strong>Mode:</strong> ${d.mode}</span>
                    <span><strong>Products:</strong> ${d.product_count}</span>
                    <span><strong>Size:</strong> ${(d.size_bytes / 1024).toFixed(2)} KB</span>
                </div>
            `;
        }
    } catch(e) {}

    try {
        const response = await apiCall('/api/db/list-backups');
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const backups = result.data || [];
            if (backups.length === 0) {
                body.innerHTML = '<tr><td colspan="4" style="text-align:center;">No backups found</td></tr>';
            } else {
                body.innerHTML = backups.map(b => {
                    const date = new Date(b.created_at).toLocaleString();
                    const size = (b.bytes / 1024).toFixed(2) + ' KB';
                    const id = b.public_id.replace('pimut_pos/backups/', '');
                    return `
                        <tr>
                            <td>${id}</td>
                            <td>${date}</td>
                            <td>${size}</td>
                            <td>
                                <button onclick="restoreSpecificBackup('${b.public_id}', true)" class="secondary-btn" style="color:var(--text-secondary);border-color:var(--border-color);">Validate</button>
                                <button onclick="restoreSpecificBackup('${b.public_id}', false)" class="secondary-btn" style="color:var(--primary-color);border-color:var(--primary-color);">Restore</button>
                                <a href="${b.url}" target="_blank" class="secondary-btn" style="text-decoration:none;">Download</a>
                            </td>
                        </tr>
                    `;
                }).join('');
            }
            if (status) status.textContent = `${backups.length} backups found`;
        } else {
            if (body) body.innerHTML = '<tr><td colspan="4" style="text-align:center;color:red;">Failed to load backups</td></tr>';
        }
    } catch (e) {
        if (body) body.innerHTML = '<tr><td colspan="4" style="text-align:center;color:red;">Connection error</td></tr>';
    }
};

window.createDatabaseBackup = async function() {
    const status = document.getElementById('backup-status');
    if (status) status.textContent = 'Creating backup...';
    try {
        const response = await apiCall('/api/db/sync', {
            method: 'POST',
            body: JSON.stringify({ action: 'backup' })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            alert('Database backup created successfully and saved to Cloudinary.');
            fetchBackupsList();
        } else {
            alert('Backup failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('Connection error');
    }
};

window.restoreSpecificBackup = async function(publicId, isTest = false) {
    if (!isTest && !confirm('WARNING: This will overwrite your current database with the selected backup. A safety backup of your current data will be created first. Continue?')) return;
    
    const status = document.getElementById('backup-status');
    if (status) status.textContent = isTest ? 'Validating backup...' : 'Restoring backup...';
    
    try {
        const response = await apiCall('/api/db/restore-backup', {
            method: 'POST',
            body: JSON.stringify({ public_id: publicId, is_test: isTest })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            if (isTest) {
                alert('Success: This backup file is valid and can be safely restored.');
                if (status) status.textContent = 'Validation successful';
            } else {
                alert('Database restored successfully. The application will now reload.');
                window.location.reload();
            }
        } else {
            alert((isTest ? 'Validation failed: ' : 'Restore failed: ') + (result.error || 'Unknown error'));
            if (status) status.textContent = 'Operation failed';
        }
    } catch (e) {
        alert('Connection error');
    }
};
if (productSearchInput) {
    productSearchInput.addEventListener('input', (e) => {
        const searchTerm = (e.target.value || '').toLowerCase();
        const filteredProducts = products.filter(product => {
            const name = (product.name || '').toLowerCase();
            const cat = (product.category || '').toLowerCase();
            const barcode = (product.barcode || '').toLowerCase();
            return name.includes(searchTerm) || cat.includes(searchTerm) || barcode.includes(searchTerm);
        });
        renderProducts(filteredProducts);
    });
}

// Payment method listener removed (replaced by handlePaymentChange above)

// Add item to cart
window.addToCart = function(productId, quantity = 1) {
    const pid = Number(productId);
    const product = products.find(p => Number(p.id) === pid);
    if (!product || product.stock === 0) return;
    
    // Ensure quantity is a valid number and at least 1
    const qtyToAdd = parseInt(quantity);
    if (isNaN(qtyToAdd) || qtyToAdd < 1) {
        alert('Please enter a valid quantity');
        return;
    }

    const cartItem = cart.find(item => Number(item.productId) === pid);
    if (cartItem) {
        if (cartItem.quantity + qtyToAdd <= product.stock) {
            cartItem.quantity += qtyToAdd;
        } else {
            alert('Cannot add more than available stock');
        }
    } else {
        if (qtyToAdd <= product.stock) {
            cart.push({
                productId: Number(product.id),
                name: product.name,
                price: Number(product.price),
                quantity: qtyToAdd
            });
        } else {
            alert('Cannot add more than available stock');
        }
    }
    renderCart();
};

function processBarcode(code) {
    const cleaned = (code || '').trim();
    if (!cleaned) return;
    const product = products.find(p => String(p.barcode || '').trim() === cleaned);
    if (product) {
        addToCart(product.id);
    } else {
        apiBarcodeLookup(cleaned);
    }
}

async function apiBarcodeLookup(code) {
    try {
        const response = await apiCall(`/api/products/barcode/${encodeURIComponent(code)}`);
        const result = await response.json();
        if (response.ok && result.message === 'success' && result.data) {
            const p = result.data;
            const existing = products.find(pr => Number(pr.id) === Number(p.id));
            if (!existing) {
                products.push(p);
            }
            if (p.stock > 0) {
                addToCart(p.id);
                safeFocus(barcodeInput, true); // Ensure focus for next scan
            }
        }
    } catch (e) {
        console.error('Barcode lookup failed', e);
    }
}

if (barcodeInput) {
    barcodeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            processBarcode(barcodeInput.value);
            barcodeInput.value = '';
            safeFocus(barcodeInput, true); // Force refocus after enter
        }
    });
    barcodeInput.addEventListener('blur', () => {
        if (isMobile()) return; // Disable auto-refocus on mobile
        setTimeout(() => {
            const el = document.activeElement;
            const tag = (el && el.tagName || '').toLowerCase();
            const isInputLike = tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable);
            if (!isInputLike) safeFocus(barcodeInput);
        }, 0);
    });
}

// Remove item from cart
window.removeFromCart = function(productId) {
    const pid = Number(productId);
    const index = cart.findIndex(item => Number(item.productId) === pid);
    if (index !== -1) {
        cart.splice(index, 1);
        renderCart();
    }
};

// Clear Cart
window.clearCart = function() {
    if (confirm('Are you sure you want to clear the cart?')) {
        cart = [];
        renderCart();
    }
};

// Update quantity
window.updateQuantity = function(productId, change) {
    const pid = Number(productId);
    const cartItem = cart.find(item => Number(item.productId) === pid);
    const product = products.find(p => Number(p.id) === pid);
    
    if (cartItem && product) {
        const newQuantity = cartItem.quantity + change;
        if (newQuantity > 0 && newQuantity <= product.stock) {
            cartItem.quantity = newQuantity;
        } else if (newQuantity <= 0) {
            removeFromCart(pid);
            return;
        }
    }
    renderCart();
};

// Render cart items
function renderCart() {
    cartItemsEl.innerHTML = '';
    let total = 0;

    if (cart.length === 0) {
        cartItemsEl.innerHTML = '<p class="empty-cart-msg">No items added</p>';
        checkoutBtn.disabled = true;
    } else {
        cart.forEach(item => {
            const itemTotal = item.price * item.quantity;
            total += itemTotal;
            
            const cartItemEl = document.createElement('div');
            cartItemEl.className = 'cart-item';
            cartItemEl.innerHTML = `
                <div class="item-info">
                    <h4>${item.name}</h4>
                    <p>KES ${item.price.toLocaleString()} x ${item.quantity}</p>
                    <button class="secondary-btn" style="padding:4px 8px;margin-top:6px;" onclick="editPrice(${item.productId})">Change Price</button>
                </div>
                <div class="item-actions">
                    <button onclick="updateQuantity(${item.productId}, -1)"><i class="fa-solid fa-minus"></i></button>
                    <span>${item.quantity}</span>
                    <button onclick="updateQuantity(${item.productId}, 1)"><i class="fa-solid fa-plus"></i></button>
                    <button class="remove-btn" onclick="removeFromCart(${item.productId})"><i class="fa-solid fa-times"></i></button>
                </div>
            `;
            cartItemsEl.appendChild(cartItemEl);
        });
        checkoutBtn.disabled = false;
    }

    if (cartSubtotalEl) cartSubtotalEl.textContent = `KES ${total.toLocaleString()}`;
    cartTotalEl.textContent = `KES ${total.toLocaleString()}`;
    ensureBarcodeFocus();
}

window.editPrice = function(productId) {
    const pid = Number(productId);
    const item = cart.find(ci => Number(ci.productId) === pid);
    const product = products.find(p => Number(p.id) === pid);
    if (!item || !product) return;
    const current = item.price;
    const input = prompt(`Enter new price for ${item.name}`, String(current));
    if (input == null) return;
    const newPrice = parseFloat(input);
    if (Number.isNaN(newPrice) || newPrice <= 0) { alert('Invalid price'); return; }
    if (product.min_price != null && newPrice < Number(product.min_price)) {
        alert(`This item cannot go below KES ${Number(product.min_price).toLocaleString()}`);
        return;
    }
    item.price = newPrice;
    renderCart();
};
// Process Sale
checkoutBtn.addEventListener('click', async () => {
    if (cart.length === 0) return;

    const method = paymentMethodEl ? paymentMethodEl.value : 'cash';
    let reference = paymentRefEl ? paymentRefEl.value.trim() : '';
    if (method === 'bank') {
        reference = bankSelectEl ? bankSelectEl.value : '';
        if (!reference) {
            alert('Select a bank');
            return;
        }
    }

    let cartNeedsReRender = false;
    for (let i = cart.length - 1; i >= 0; i--) {
        const it = cart[i];
        if (it.productId != null && typeof it.productId !== 'number') {
            it.productId = parseInt(it.productId, 10);
            cartNeedsReRender = true;
        }
        if (it.quantity != null && typeof it.quantity !== 'number') {
            it.quantity = parseInt(it.quantity, 10) || 0;
            cartNeedsReRender = true;
        }
        if (it.price != null && typeof it.price !== 'number') {
            it.price = parseFloat(it.price) || 0;
            cartNeedsReRender = true;
        }
        const p = products.find(pp => Number(pp.id) === Number(it.productId));
        if (!p) {
            try {
                const presp = await apiCall(`/api/products/${encodeURIComponent(it.productId)}`, { allow404: true });
                if (presp && presp.status === 404) {
                    alert(`Item "${it.name}" no longer exists. Removing from cart.`);
                    cart.splice(i, 1);
                    cartNeedsReRender = true;
                    continue;
                }
                if (presp && presp.ok) {
                    const pres = await presp.json();
                    if (pres && pres.message === 'success' && pres.data) {
                        const existing = products.find(pr => Number(pr.id) === Number(pres.data.id));
                        if (!existing) products.push(pres.data);
                    }
                }
            } catch (e) { /* ignore */ }
            try {
                await fetchProducts();
            } catch (e) { /* ignore */ }
            const p2 = products.find(pp => Number(pp.id) === Number(it.productId));
            if (!p2) {
                alert(`Item "${it.name}" not in inventory. Please refresh and re-add.`);
                return;
            }
        }
    }
    if (cart.length === 0) {
        if (cartNeedsReRender) renderCart();
        return;
    }
    if (cartNeedsReRender) renderCart();

    const subtotal = cart.reduce((sum, item) => sum + (Number(item.price) * Number(item.quantity)), 0);
    const vat = Math.round(subtotal * VAT_RATE);
    const total = subtotal + vat;
    const saleData = {
        total: total,
        items: cart.map(it => ({
            productId: parseInt(it.productId, 10),
            quantity: parseInt(it.quantity, 10),
            price: parseFloat(it.price),
            name: it.name
        })),
        payment_method: method,
        payment_reference: reference
    };

    try {
        for (const item of cart) {
            const p = products.find(pp => Number(pp.id) === Number(item.productId));
            if (p && p.min_price != null && Number(item.price) < Number(p.min_price)) {
                alert(`This item cannot go below KES ${Number(p.min_price).toLocaleString()} (${p.name})`);
                return;
            }
        }
        checkoutBtn.disabled = true;
        checkoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';

        const response = await apiCall('/api/sales', {
            method: 'POST',
            body: JSON.stringify(saleData)
        });

        const result = await response.json();
        
        if (result.message === 'success') {
            const saleId = result.saleId;
            const items = [...cart];
            const saleSubtotal = subtotal;
            const saleVat = vat;
            const saleTotal = total;
            const sendMethod = saleData.payment_method;
            const sendRef = saleData.payment_reference;
            
            cart = [];
            renderCart();
            fetchProducts();
            
            showReceipt(saleId, items, saleSubtotal, saleVat, saleTotal, sendMethod, sendRef);
        } else {
            const msg = result.error || result.message || `HTTP ${response.status}`;
            alert('Error processing sale: ' + msg);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Failed to connect to server');
    } finally {
        checkoutBtn.disabled = false;
        checkoutBtn.innerHTML = '<span>Checkout</span> <i class="fa-solid fa-arrow-right"></i>';
        ensureBarcodeFocus();
    }
});

async function loadBanksForPayment() {
    try {
        const response = await apiCall('/api/banks');
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            if (bankSelectEl) {
                bankSelectEl.innerHTML = '<option value=\"\">Select bank</option>' + (result.data || []).map(b => `<option value=\"${b.name}\">${b.name}</option>`).join('');
            }
        }
    } catch (e) {
        if (bankSelectEl) {
            bankSelectEl.innerHTML = '<option value=\"\">Select bank</option><option>KCB Bank</option><option>Co-op Bank</option><option>Equity Bank</option>';
        }
    }
}

window.promptMpesa = async function() {
    const method = paymentMethodEl ? paymentMethodEl.value : 'cash';
    if (method !== 'mpesa') return;
    const phone = (mpesaPhoneEl && mpesaPhoneEl.value || '').trim();
    if (!phone) { alert('Enter M-Pesa phone number'); return; }
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const vat = Math.round(subtotal * VAT_RATE);
    const amount = subtotal + vat;
    try {
        mpesaStatusEl && (mpesaStatusEl.textContent = 'Sending prompt...');
        const response = await apiCall('/api/pay/mpesa/stkpush', {
            method: 'POST',
            body: JSON.stringify({ amount, phone })
        });
        const result = await response.json();
        if (!response.ok) {
            mpesaStatusEl && (mpesaStatusEl.textContent = 'Error: ' + (result.error || 'Failed'));
            return;
        }
        const checkoutId = result.CheckoutRequestID || 'SIMULATED_CHECKOUT';
        mpesaStatusEl && (mpesaStatusEl.textContent = (result.CustomerMessage || 'Prompt sent') + ' Waiting for PIN...');
        // Poll query
        let tries = 0;
        const poll = setInterval(async () => {
            tries++;
            try {
                const qres = await apiCall(`/api/pay/mpesa/query?CheckoutRequestID=${encodeURIComponent(checkoutId)}`);
                const qdata = await qres.json();
                const code = String(qdata.ResultCode || '');
                if (code === '0' || code === '0.0' || qdata.MpesaReceiptNumber) {
                    clearInterval(poll);
                    const receipt = qdata.MpesaReceiptNumber || 'MPESA-' + Date.now();
                    if (paymentRefEl) paymentRefEl.value = receipt;
                    mpesaStatusEl && (mpesaStatusEl.textContent = 'Payment confirmed: ' + receipt);
                    alert('M-Pesa payment confirmed: ' + receipt);
                } else if (tries > 12) { // ~60s
                    clearInterval(poll);
                    mpesaStatusEl && (mpesaStatusEl.textContent = 'Timed out. You can enter code manually.');
                } else {
                    mpesaStatusEl && (mpesaStatusEl.textContent = 'Waiting for confirmation...');
                }
            } catch (e) {
                clearInterval(poll);
                mpesaStatusEl && (mpesaStatusEl.textContent = 'Query error');
            }
        }, 5000);
    } catch (e) {
        mpesaStatusEl && (mpesaStatusEl.textContent = 'Connection error');
    }
}
async function fetchBanksAdmin() {
    try {
        const response = await apiCall('/api/banks');
        const result = await response.json();
        const tbody = document.getElementById('banks-body');
        if (!tbody) return;
        if (response.ok && result.message === 'success') {
            tbody.innerHTML = (result.data || []).map(b => `<tr><td>${b.id}</td><td>${b.name}</td></tr>`).join('');
        } else {
            tbody.innerHTML = '<tr><td colspan=\"2\" style=\"color:red;\">Failed to load banks</td></tr>';
        }
    } catch (e) {
        const tbody = document.getElementById('banks-body');
        if (tbody) tbody.innerHTML = '<tr><td colspan=\"2\" style=\"color:red;\">Connection error</td></tr>';
    }
}

window.addBank = async function() {
    const nameEl = document.getElementById('new-bank-name');
    const name = (nameEl && nameEl.value || '').trim();
    if (!name) {
        alert('Enter bank name');
        return;
    }
    try {
        const response = await apiCall('/api/banks', {
            method: 'POST',
            body: JSON.stringify({ name })
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            if (nameEl) nameEl.value = '';
            fetchBanksAdmin();
            if (bankSelectRow && bankSelectRow.style.display !== 'none') loadBanksForPayment();
            alert('Bank added');
        } else {
            alert(result.error || 'Failed to add bank');
        }
    } catch (e) {
        alert('Connection error');
    }
}
// --- Receipt Modal ---
function showReceipt(saleId, items, subtotal, vat, total, method, reference, dateStr, cashierName) {
    const date = dateStr || new Date().toLocaleString();
    let itemsHtml = items.map(item => {
        const lineTotal = item.price * item.quantity;
        return `
            <div style="display:flex;justify-content:space-between;margin-bottom:5px;">
                <span>${item.name}</span>
                <span>${item.quantity} x KES ${item.price.toLocaleString()}</span>
                <span>KES ${lineTotal.toLocaleString()}</span>
            </div>
        `;
    }).join('');
    
    receiptDetailsEl.innerHTML = `
        <div style="text-align: center; margin-bottom: 15px; border-bottom: 1px dashed #ccc; padding-bottom: 10px;">
            <strong>PIMUT TRADERS</strong><br>
            Wholesale Shop<br>
            Tel: 0743599971
        </div>
        <p><strong>Sale ID:</strong> #${saleId}</p>
        <p><strong>Date:</strong> ${date}</p>
        <p><strong>Cashier:</strong> ${(cashierName || userName) || 'Unknown'}</p>
        <p><strong>Payment:</strong> ${method || 'cash'}${reference ? ' (' + reference + ')' : ''}</p>
        <hr style="border: 0; border-top: 1px dashed #ccc; margin: 10px 0;">
        ${itemsHtml}
        <hr style="border: 0; border-top: 1px dashed #ccc; margin: 10px 0;">
        <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>KES ${subtotal.toLocaleString()}</span></div>
        <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:1.1em;"><span>Total</span><span>KES ${total.toLocaleString()}</span></div>
        <div style="text-align: center; margin-top: 15px; font-size: 0.8em;">
            Thank you for shopping with us!
            <br>
            Goods once sold cannot be returned.
        </div>
    `;
    receiptModal.style.display = 'block';
}

window.closeReceipt = function() {
    receiptModal.style.display = 'none';
};

// Close modal when clicking X (guard if missing)
const closeReceiptBtn = document.querySelector('.close-modal');
if (closeReceiptBtn) {
    closeReceiptBtn.addEventListener('click', window.closeReceipt);
}

// Close modals when clicking outside the content
window.addEventListener('click', function(event) {
    if (receiptModal && event.target == receiptModal) {
        receiptModal.style.display = 'none';
    }
});

// Show mobile bottom nav if this is a touch device, hide sidebar on tiny screens
if (isMobile()) {
    const mbNav = document.getElementById('mobile-bottom-nav');
    if (mbNav) mbNav.style.display = '';
}

function ensureBarcodeFocus() {
    if (isMobile()) return;
    const posActive = document.getElementById('pos-view') && document.getElementById('pos-view').classList.contains('active');
    if (barcodeInput && posActive) {
        const el = document.activeElement;
        const tag = (el && el.tagName || '').toLowerCase();
        const isInputLike = tag === 'input' || tag === 'textarea' || (el && el.isContentEditable);
        if (!isInputLike || el === barcodeInput) {
            safeFocus(barcodeInput);
        }
    }
}

document.addEventListener('keydown', (e) => {
    if (!barcodeInput) return;
    if (isMobile()) return;
    if (receiptModal && receiptModal.style.display === 'block') return;
    const tag = (e.target.tagName || '').toLowerCase();
    const isInputLike = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
    const isBarcodeFocused = document.activeElement === barcodeInput;
    if (!isBarcodeFocused && !isInputLike) {
        if (e.key.length === 1 && /[0-9A-Za-z]/.test(e.key)) {
            e.preventDefault();
            safeFocus(barcodeInput, true);
            barcodeInput.value += e.key;
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const val = (barcodeInput.value || '').trim();
            if (val) {
                processBarcode(val);
                barcodeInput.value = '';
            }
            safeFocus(barcodeInput, true);
        }
    }
});
async function downloadCSV(url, filename) {
    try {
        const response = await apiCall(url);
        if (!response.ok) {
            const err = await response.text();
            alert('Export failed: ' + err);
            return;
        }
        const blob = await response.blob();
        const link = document.createElement('a');
        const objUrl = URL.createObjectURL(blob);
        link.href = objUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objUrl);
    } catch (e) {
        alert('Export error');
    }
}

function downloadSalesCSV(useBackupInputs=false) {
    const startEl = document.getElementById(useBackupInputs ? 'backup-start' : 'report-start');
    const endEl = document.getElementById(useBackupInputs ? 'backup-end' : 'report-end');
    const start = startEl && startEl.value ? startEl.value : '';
    const end = endEl && endEl.value ? endEl.value : '';
    const url = start && end ? `/api/export/sales.csv?start=${start}&end=${end}` : '/api/export/sales.csv';
    downloadCSV(url, 'sales_export.csv');
}

function downloadProductsCSV() {
    const url = '/api/export/products.csv';
    downloadCSV(url, 'products_export.csv');
}
async function fetchLowStockAlerts() {
    const box = document.getElementById('low-stock-alerts');
    if (!box) return;
    try {
        const response = await apiCall('/api/products/low-stock');
        if (!response.ok) {
            box.style.display = 'none';
            return;
        }
        const result = await response.json();
        const rows = result.data || [];
        if (rows.length === 0) {
            box.style.display = 'none';
            box.innerHTML = '';
            return;
        }
        const names = rows.slice(0, 5).map(r => r.name).join(', ');
        const extra = rows.length > 5 ? ` +${rows.length - 5} more` : '';
        box.innerHTML = `<i class="fa-solid fa-bell"></i> Low stock: ${names}${extra}`;
        box.style.display = 'block';
    } catch (e) {
        const box2 = document.getElementById('low-stock-alerts');
        if (box2) box2.style.display = 'none';
    }
}
// --- Reports ---
async function fetchDailyReport() {
    const tbody = document.getElementById('daily-sales-body');
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Loading...</td></tr>';
    
    try {
        const startEl = document.getElementById('report-start');
        const endEl = document.getElementById('report-end');
        const start = startEl && startEl.value ? startEl.value : '';
        const end = endEl && endEl.value ? endEl.value : '';
        const url = start && end ? `/api/reports/daily?start=${start}&end=${end}` : '/api/reports/daily';
        const response = await apiCall(url);
        const result = await response.json();
        
        if (result.message === 'success') {
            const data = result.data;
            if (data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No sales records found</td></tr>';
                return;
            }
            
            tbody.innerHTML = data.map(row => {
                const subtotal = (row.subtotal_sum || 0).toLocaleString();
                const vat = (row.vat_sum || 0).toLocaleString();
                const total = (row.total_sum || 0).toLocaleString();
                return `
                    <tr>
                        <td>${row.sale_date}</td>
                        <td>${row.total_sales || 0}</td>
                        <td>KES ${subtotal}</td>
                        <td>KES ${vat}</td>
                        <td>KES ${total}</td>
                    </tr>
                `;
            }).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="3" style="color: red;">Error: ${result.error || 'Unknown error'}</td></tr>`;
        }
    } catch (error) {
        console.error('Error fetching report:', error);
        tbody.innerHTML = '<tr><td colspan="3" style="color: red;">Failed to load report</td></tr>';
    }
}

async function fetchCashierReport() {
    const tbody = document.getElementById('cashier-sales-body');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Loading...</td></tr>';
    try {
        const startEl = document.getElementById('report-start');
        const endEl = document.getElementById('report-end');
        const start = startEl && startEl.value ? startEl.value : '';
        const end = endEl && endEl.value ? endEl.value : '';
        const url = start && end ? `/api/reports/cashier?start=${start}&end=${end}` : '/api/reports/cashier';
        const response = await apiCall(url);
        const result = await response.json();
        if (result.message === 'success') {
            const rows = result.data;
            if (rows.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No data</td></tr>';
                return;
            }
            tbody.innerHTML = rows.map(r => `
                <tr>
                    <td>${r.cashier || 'Unknown'}</td>
                    <td>${r.total_sales || 0}</td>
                    <td>KES ${(r.subtotal_sum || 0).toLocaleString()}</td>
                    <td>KES ${(r.vat_sum || 0).toLocaleString()}</td>
                    <td>KES ${(r.total_sum || 0).toLocaleString()}</td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="5" style="color:red;">Error: ${result.error || 'Unknown error'}</td></tr>`;
        }
    } catch (e) {
        console.error('Error fetching cashier report', e);
        tbody.innerHTML = '<tr><td colspan="5" style="color:red;">Failed to load</td></tr>';
    }
}

async function fetchItemsReport() {
    const tbody = document.getElementById('items-report-body');
    const periodEl = document.getElementById('items-period');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Loading...</td></tr>';
    try {
        const startEl = document.getElementById('report-start');
        const endEl = document.getElementById('report-end');
        const start = startEl && startEl.value ? startEl.value : '';
        const end = endEl && endEl.value ? endEl.value : '';
        const period = periodEl && periodEl.value ? periodEl.value : 'daily';
        const base = `/api/reports/items?period=${period}`;
        const url = start && end ? `${base}&start=${start}&end=${end}` : base;
        const response = await apiCall(url);
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const rows = result.data || [];
            if (rows.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">No data</td></tr>';
                return;
            }
            tbody.innerHTML = rows.map(r => `
                <tr>
                    <td>${r.period_label}</td>
                    <td>${r.item_name}</td>
                    <td>${r.units_sold || 0}</td>
                    <td>KES ${(r.revenue || 0).toLocaleString()}</td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="4" style="color:red;">Error: ${result.error || 'Unknown error'}</td></tr>`;
        }
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="4" style="color:red;">Failed to load</td></tr>';
    }
}

function refreshReports() {
    fetchDailyReport();
    if (userRole === 'admin' || userRole === 'super_admin') {
        if (userRole === 'admin' || userRole === 'super_admin') fetchCashierReport();
        fetchPaymentMethodReport();
        fetchItemsReport();
    }
    if (userRole === 'super_admin') {
        fetchSAQuickTotals(1);
    }
    fetchRecentSales();
}

// Payment Method Selection
window.selectPayment = function(method) {
    console.log('Payment method selected:', method);
    const paymentMethodInput = document.getElementById('payment-method');
    if (paymentMethodInput) {
        paymentMethodInput.value = method;
    }

    // Update buttons UI
    document.querySelectorAll('.pay-btn').forEach(btn => {
        if (btn.dataset.method === method) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Update reference field visibility
    const needsRef = ['mpesa', 'card', 'cheque', 'jumia'].includes(method);
    if (paymentRefRow) paymentRefRow.style.display = needsRef ? 'flex' : 'none';
    if (bankSelectRow) bankSelectRow.style.display = method === 'bank' ? 'flex' : 'none';
    if (method === 'bank') loadBanksForPayment();
    if (mpesaPhoneRow) mpesaPhoneRow.style.display = method === 'mpesa' ? 'flex' : 'none';
    if (mpesaStatusRow) mpesaStatusRow.style.display = method === 'mpesa' ? 'flex' : 'none';

    // Update placeholder
    if (typeof updateRefPlaceholder === 'function') {
        updateRefPlaceholder(method);
    }
    
    // Focus on reference field if needed
    if (needsRef) {
        const refInput = document.getElementById('payment-ref');
        if (refInput) setTimeout(() => refInput.focus(), 100);
    }
};

// --- Admin: Create Product ---
window.createProduct = async function() {
    const nameEl = document.getElementById('admin-prod-name');
    const catEl = document.getElementById('admin-prod-category');
    const priceEl = document.getElementById('admin-prod-price');
    const stockEl = document.getElementById('admin-prod-stock');
    const minEl = document.getElementById('admin-prod-minprice');
    const barcodeEl = document.getElementById('admin-prod-barcode');
    const imageEl = document.getElementById('admin-prod-image');
    const errEl = document.getElementById('admin-prod-error');
    if (!nameEl || !priceEl || !stockEl || !catEl) return;
    const name = (nameEl.value || '').trim();
    const category = (catEl.value || '').trim() || 'General';
    const price = priceEl.value;
    const stock = stockEl.value;
    const min_price = (minEl && minEl.value) ? minEl.value : undefined;
    const barcode = (barcodeEl && barcodeEl.value || '').trim();
    const imageFileEl = document.getElementById('admin-prod-image-file');
    if (!name || !price || !stock) {
        if (errEl) {
            errEl.textContent = 'Please fill name, price and stock';
            errEl.style.display = 'block';
        } else {
            alert('Please fill name, price and stock');
        }
        return;
    }
    try {
        let file = imageFileEl && imageFileEl.files && imageFileEl.files[0];
        if (file) {
            file = await compressImage(file);
        }
        let image_data_url = null;
        if (file) {
            image_data_url = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(file);
            });
        }
        const body = { name, category, price, stock, barcode, min_price };
        if (image_data_url) body.image_url = image_data_url;
        const response = await apiCall('/api/products', {
            method: 'POST',
            body: JSON.stringify(body)
        });
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const newId = result.id;
            const returned_image_url = result.image_url || null;
            try {
                const already = products.find(p => Number(p.id) === Number(newId));
                if (!already) {
                    const prod = {
                        id: Number(newId),
                        name: name,
                        category: category,
                        price: parseFloat(price) || 0,
                        stock: parseInt(stock, 10) || 0,
                        barcode: barcode || null,
                        min_price: (min_price != null) ? parseFloat(min_price) : null,
                        low_stock_threshold: null,
                        image_url: returned_image_url
                    };
                    products.push(prod);
                    renderProducts(products);
                } else if (returned_image_url && !already.image_url) {
                    already.image_url = returned_image_url;
                    renderProducts(products);
                }
            } catch(e) {}
            nameEl.value = '';
            if (catEl && typeof catEl.selectedIndex === 'number') {
                catEl.selectedIndex = 0;
            } else {
                catEl.value = '';
            }
            priceEl.value = '';
            stockEl.value = '';
            if (minEl) minEl.value = '';
            if (barcodeEl) barcodeEl.value = '';
            if (imageFileEl) imageFileEl.value = '';
            if (file && newId) {
                const needsUpload = !returned_image_url || returned_image_url.startsWith('data:') || !returned_image_url.startsWith('http');
                if (needsUpload) {
                    try {
                        await uploadProductImage(newId, file);
                    } catch (upErr) {
                        console.warn('Image upload had issues, product was still saved:', upErr);
                    }
                }
            }
            if (errEl) errEl.style.display = 'none';
            try { 
                await fetchProducts(); 
                // Double-check if the new product is in the fetched list
                const newlyFetched = products.find(p => Number(p.id) === Number(newId));
                if (newlyFetched) {
                    alert('Product saved permanently to database.');
                } else {
                    console.warn('Product saved but not found in immediate refresh. Server might be syncing.');
                    alert('Product saved to server. It will appear in your list shortly.');
                }
            } catch(e) {
                alert('Product saved, but failed to refresh list automatically. Please refresh the page manually.');
            }
        } else {
            const msg = result.error || 'Failed to add product';
            if (errEl) {
                errEl.textContent = msg;
                errEl.style.display = 'block';
            } else {
                alert(msg);
            }
        }
    } catch (e) {
        if (errEl) {
            errEl.textContent = 'Connection error';
            errEl.style.display = 'block';
        } else {
            alert('Connection error');
        }
    }
};

// --- Inventory: Barcode Lookup ---
window.inventoryBarcodeLookup = async function() {
    const input = document.getElementById('inventory-barcode');
    const statusEl = document.getElementById('inventory-barcode-status');
    if (!input) return;
    const code = (input.value || '').trim();
    if (!code) { statusEl && (statusEl.textContent = 'Enter barcode'); return; }
    // Try local match first
    let product = products.find(p => String(p.barcode || '').trim() === code);
    if (!product) {
        try {
            const response = await apiCall(`/api/products/barcode/${encodeURIComponent(code)}`);
            const result = await response.json();
            if (response.ok && result.message === 'success' && result.data) {
                product = result.data;
                const exists = products.find(pr => pr.id === product.id);
                if (!exists) products.push(product);
                // Refresh inventory to make sure row exists
                await fetchInventory();
            }
        } catch (e) {
            // ignore
        }
    }
    if (product) {
        statusEl && (statusEl.textContent = `Found: ${product.name}`);
        setTimeout(() => highlightInventoryRow(product.id), 50);
    } else {
        statusEl && (statusEl.textContent = 'Not found');
    }
};

function highlightInventoryRow(id) {
    const tbody = document.getElementById('inventory-body');
    if (!tbody) return;
    const row = Array.from(tbody.querySelectorAll('tr')).find(tr => {
        const btn = tr.querySelector(`button[onclick="updateStock(${id})"]`);
        return !!btn;
    });
    if (row) {
        row.classList.add('row-highlight');
        const stockInput = document.getElementById(`inv-stock-${id}`);
        if (stockInput) {
            stockInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            stockInput.focus();
        }
        setTimeout(() => row.classList.remove('row-highlight'), 1200);
    }
}

// --- Super Admin Quick Totals (1 day / 3 days) ---
function formatYMD(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
window.fetchSAQuickTotals = async function(days) {
    const status = document.getElementById('sa-quick-status');
    const body = document.getElementById('sa-quick-body');
    if (!body) return;
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - (Math.max(1, days) - 1));
    const start = formatYMD(startDate);
    const end = formatYMD(today);
    if (status) status.textContent = 'Loading...';
    body.innerHTML = '<tr><td colspan="5" style="text-align:center;">Loading...</td></tr>';
    try {
        const resp = await apiCall(`/api/reports/daily?start=${start}&end=${end}`);
        const result = await resp.json();
        if (resp.ok && result.message === 'success') {
            const rows = result.data || [];
            const salesCount = rows.reduce((acc, r) => acc + (r.total_sales || 0), 0);
            const subtotal = rows.reduce((acc, r) => acc + (r.subtotal_sum || 0), 0);
            const vat = rows.reduce((acc, r) => acc + (r.vat_sum || 0), 0);
            const total = rows.reduce((acc, r) => acc + (r.total_sum || 0), 0);
            body.innerHTML = `
                <tr>
                    <td>${days === 1 ? 'Today' : `Last ${days} days`}</td>
                    <td>${salesCount}</td>
                    <td>KES ${subtotal.toLocaleString()}</td>
                    <td>KES ${vat.toLocaleString()}</td>
                    <td>KES ${total.toLocaleString()}</td>
                </tr>
            `;
            if (status) status.textContent = '';
        } else {
            body.innerHTML = `<tr><td colspan="5" style="color:red;">Error: ${result.error || 'Unknown error'}</td></tr>`;
            if (status) status.textContent = '';
        }
    } catch (e) {
        body.innerHTML = '<tr><td colspan="5" style="color:red;">Failed to load</td></tr>';
        if (status) status.textContent = '';
    }
};

// --- Reports: Payment Method Totals ---
async function fetchPaymentMethodReport() {
    const tbody = document.getElementById('pm-report-body');
    const periodEl = document.getElementById('pm-period');
    if (!tbody || !periodEl) return;
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Loading...</td></tr>';
    try {
        const startEl = document.getElementById('report-start');
        const endEl = document.getElementById('report-end');
        const start = startEl && startEl.value ? startEl.value : '';
        const end = endEl && endEl.value ? endEl.value : '';
        const period = periodEl.value || 'monthly';
        const url = start && end ? `/api/reports/payment_methods?period=${period}&start=${start}&end=${end}` : `/api/reports/payment_methods?period=${period}`;
        const response = await apiCall(url);
        const result = await response.json();
        if (response.ok && result.message === 'success') {
            const rows = result.data || [];
            if (rows.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No data</td></tr>';
                return;
            }
            tbody.innerHTML = rows.map(r => `
                <tr>
                    <td>${r.period_label}</td>
                    <td>${r.payment_method}</td>
                    <td>${r.total_sales || 0}</td>
                    <td>KES ${(r.subtotal_sum || 0).toLocaleString()}</td>
                    <td>KES ${(r.vat_sum || 0).toLocaleString()}</td>
                    <td>KES ${(r.total_sum || 0).toLocaleString()}</td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="6" style="color:red;">Error: ${result.error || 'Unknown error'}</td></tr>`;
        }
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="6" style="color:red;">Failed to load</td></tr>';
    }
}
// Initial load
// fetchProducts() is called after auth check
