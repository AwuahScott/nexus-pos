import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Store,
  ShoppingCart,
  Package,
  BarChart3,
  Receipt,
  Users,
  Plus,
  Minus,
  Search,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Printer,
  ShieldCheck,
  UserCheck,
  RefreshCw,
  X,
  Lock,
  ScanBarcode,
  Banknote,
  Smartphone,
  CreditCard,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

const formatGHS = (value) => {
  const num = Number(value || 0);
  return `GH₵ ${num.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/* ------------------------------------------------------------------ */
/*  DESIGN TOKENS + COMPONENT CLASSES                                  */
/*  Forest green (trust, money) + brass (premium, highlights) on a     */
/*  cool porcelain work surface. Tailwind handles layout; colour and   */
/*  component styling live here so the palette changes in one place.   */
/* ------------------------------------------------------------------ */
const STYLES = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&display=swap');

:root {
  --ink: #13211B;
  --ink-2: #4B5A52;
  --ink-3: #7C8A82;
  --paper: #F1F4F2;
  --card: #FFFFFF;
  --line: #DCE3DE;
  --forest: #0D3B2E;
  --forest-2: #145040;
  --forest-3: #1D6A53;
  --brass: #B8893B;
  --brass-2: #D3A754;
  --brass-soft: #F4E9D1;
  --ok: #1F7A52;
  --ok-soft: #DDF1E7;
  --warn: #A9701A;
  --warn-soft: #F8EBCF;
  --danger: #A33A32;
  --danger-soft: #F7E0DD;
}

.nx-root { font-family: 'Manrope', system-ui, sans-serif; color: var(--ink); background: var(--paper); font-variant-numeric: tabular-nums; }
.nx-mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; }

.nx-card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; }
.nx-label { display: block; font-size: 12px; font-weight: 600; color: var(--ink-2); margin-bottom: 6px; }
.nx-input {
  width: 100%; padding: 10px 12px; font-size: 14px; color: var(--ink);
  background: #fff; border: 1px solid var(--line); border-radius: 10px;
  transition: border-color .15s, box-shadow .15s;
}
.nx-input::placeholder { color: #A3AEA7; }
.nx-input:focus { outline: none; border-color: var(--brass); box-shadow: 0 0 0 3px rgba(184,137,59,.22); }
.nx-input:disabled { background: #EEF2EF; color: var(--ink-3); }

.nx-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 16px; font-size: 14px; font-weight: 700; border-radius: 10px;
  border: 1px solid transparent; cursor: pointer; transition: background .15s, border-color .15s, transform .05s;
}
.nx-btn:active { transform: scale(.98); }
.nx-btn:focus-visible, .nx-nav:focus-visible, .nx-tile:focus-visible, .nx-chip:focus-visible { outline: 3px solid rgba(184,137,59,.55); outline-offset: 2px; }
.nx-btn:disabled { cursor: not-allowed; opacity: .55; }
.nx-btn-primary { background: var(--forest); color: #fff; }
.nx-btn-primary:hover:not(:disabled) { background: var(--forest-2); }
.nx-btn-brass { background: var(--brass-2); color: #2A1E08; }
.nx-btn-brass:hover:not(:disabled) { background: #E0B766; }
.nx-btn-ghost { background: #fff; color: var(--ink); border-color: var(--line); }
.nx-btn-ghost:hover:not(:disabled) { background: #F4F7F5; border-color: #C5CFC8; }
.nx-btn-sm { padding: 7px 12px; font-size: 13px; border-radius: 8px; }

.nx-side { background: var(--forest); color: #E4EEE8; }
.nx-nav {
  display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 14px;
  border-radius: 10px; font-size: 14px; font-weight: 600; color: #A9C2B6;
  background: transparent; border: 0; cursor: pointer; transition: background .15s, color .15s;
}
.nx-nav:hover { background: rgba(255,255,255,.06); color: #fff; }
.nx-nav[data-active="true"] { background: rgba(211,167,84,.16); color: #F6E6C3; box-shadow: inset 3px 0 0 var(--brass-2); }

.nx-chip {
  padding: 7px 14px; font-size: 13px; font-weight: 600; border-radius: 999px; white-space: nowrap;
  background: #fff; color: var(--ink-2); border: 1px solid var(--line); cursor: pointer; transition: all .15s;
}
.nx-chip:hover { border-color: var(--forest-3); color: var(--forest); }
.nx-chip[data-active="true"] { background: var(--forest); border-color: var(--forest); color: #fff; }

.nx-tile {
  text-align: left; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;
  padding: 14px; min-height: 132px; background: #fff; border: 1px solid var(--line); border-radius: 14px;
  cursor: pointer; transition: border-color .15s, box-shadow .15s, transform .05s;
}
.nx-tile:hover:not(:disabled) { border-color: var(--forest-3); box-shadow: 0 6px 18px -10px rgba(13,59,46,.45); }
.nx-tile:active:not(:disabled) { transform: scale(.985); }
.nx-tile:disabled { background: #EEF1EF; cursor: not-allowed; }
.nx-tile:disabled > * { opacity: .55; }

.nx-pill { display: inline-flex; align-items: center; padding: 2px 9px; font-size: 11.5px; font-weight: 700; border-radius: 999px; }
.nx-pill-ok { background: var(--ok-soft); color: var(--ok); }
.nx-pill-warn { background: var(--warn-soft); color: var(--warn); }
.nx-pill-danger { background: var(--danger-soft); color: var(--danger); }
.nx-pill-brass { background: var(--brass-soft); color: #7A5718; }

.nx-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.nx-table th { text-align: left; font-size: 12px; font-weight: 700; color: var(--ink-3); padding: 12px 16px; background: #F7F9F8; border-bottom: 1px solid var(--line); }
.nx-table td { padding: 14px 16px; border-bottom: 1px solid var(--line); }
.nx-table tr:last-child td { border-bottom: 0; }
.nx-table th.text-right, .nx-table td.text-right { text-align: right; }

.nx-ticket-foot { background: var(--forest); color: #E4EEE8; border-radius: 0 0 14px 14px; }
.nx-dash { border-top: 1px dashed #C9D3CC; }

.nx-kbd { font-family: 'IBM Plex Mono', monospace; font-size: 11px; padding: 1px 6px; border-radius: 5px; background: rgba(255,255,255,.12); }

.nx-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.nx-scroll::-webkit-scrollbar-thumb { background: #C9D3CC; border-radius: 8px; }

@media print {
  @page { size: 80mm auto; margin: 0; }
  body * { visibility: hidden !important; }
  #thermal-receipt-area, #thermal-receipt-area * { visibility: visible !important; }
  #thermal-receipt-area {
    position: fixed; left: 0; top: 0; width: 72mm; margin: 0 4mm;
    border-radius: 0 !important; box-shadow: none !important; background: #fff !important; color: #000 !important;
  }
}
`;

/* ------------------------------------------------------------------ */
/*  Small presentational helpers                                       */
/* ------------------------------------------------------------------ */
const Field = ({ label, children, className = '' }) => (
  <div className={className}>
    <label className="nx-label">{label}</label>
    {children}
  </div>
);

const PageHead = ({ title, sub, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h2 className="text-2xl font-extrabold tracking-tight">{title}</h2>
      {sub && <p className="text-sm mt-0.5" style={{ color: 'var(--ink-2)' }}>{sub}</p>}
    </div>
    {children}
  </div>
);

const Stat = ({ label, value, tone = 'ink', hint }) => {
  const color = { ink: 'var(--ink)', ok: 'var(--ok)', warn: 'var(--warn)', brass: '#7A5718' }[tone];
  return (
    <div className="nx-card p-5">
      <div className="text-sm font-semibold" style={{ color: 'var(--ink-2)' }}>{label}</div>
      <div className="text-3xl font-extrabold mt-1.5 tracking-tight" style={{ color }}>{value}</div>
      {hint && <div className="text-xs mt-1" style={{ color: 'var(--ink-3)' }}>{hint}</div>}
    </div>
  );
};

const stockState = (p) =>
  p.stock_qty <= 0 ? 'out' : p.stock_qty <= p.min_stock ? 'low' : 'ok';

const PAYMENT_METHODS = [
  { id: 'Cash', icon: Banknote },
  { id: 'Mobile Money', icon: Smartphone },
  { id: 'Card', icon: CreditCard },
];

export default function App() {
  // Auth state
  const [token, setToken] = useState(() => localStorage.getItem('nexus_token') || '');
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('nexus_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'setup'
  const [authForm, setAuthForm] = useState({ full_name: '', username: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation & Shop state
  const [activeTab, setActiveTab] = useState('pos');
  const [shops, setShops] = useState([]);
  const [selectedShopId, setSelectedShopId] = useState(null);

  // Domain Data
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [analytics, setAnalytics] = useState({ today_revenue: 0, total_orders: 0, low_stock_count: 0 });

  // POS Cart & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [tendered, setTendered] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [receiptModalSale, setReceiptModalSale] = useState(null);
  const [receiptMeta, setReceiptMeta] = useState(null); // { cashier, tendered }
  const searchInputRef = useRef(null);

  // Modals / Forms
  const [toast, setToast] = useState(null);
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [newProduct, setNewProduct] = useState({
    sku: '',
    name: '',
    category: 'General',
    price: '',
    stock_qty: '',
    min_stock: 5,
  });
  const [restockModal, setRestockModal] = useState(null); // { product, add_qty, new_price }
  const [newShop, setNewShop] = useState({ name: '', location: '', status: 'Active' });
  const [newStaff, setNewStaff] = useState({
    full_name: '',
    username: '',
    password: '',
    role: 'cashier',
    shop_id: '',
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const apiFetch = async (path, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (options.body && !(options.body instanceof URLSearchParams)) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (res.status === 401) {
      handleLogout();
      throw new Error('Session expired. Please sign in again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Request failed');
    return data;
  };

  const handleLogout = () => {
    localStorage.removeItem('nexus_token');
    localStorage.removeItem('nexus_user');
    setToken('');
    setCurrentUser(null);
    setCart([]);
    setShops([]);
    setProducts([]);
    setSales([]);
    setSelectedShopId(null);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'setup') {
        const res = await fetch(`${API_BASE}/auth/setup-admin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: authForm.full_name,
            username: authForm.username,
            password: authForm.password,
            role: 'admin',
            shop_id: null,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.detail || 'Setup failed');
        showToast('Owner account created. Signing you in…');
      }

      const formBody = new URLSearchParams();
      formBody.append('username', authForm.username);
      formBody.append('password', authForm.password);

      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
      });
      const loginData = await loginRes.json().catch(() => ({}));
      if (!loginRes.ok) throw new Error(loginData.detail || 'Login failed');

      localStorage.setItem('nexus_token', loginData.access_token);
      localStorage.setItem('nexus_user', JSON.stringify(loginData.user));
      setToken(loginData.access_token);
      setCurrentUser(loginData.user);
      setActiveTab('pos');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Load shops when logged in
  useEffect(() => {
    if (!token || !currentUser) return;
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, currentUser]);

  // Reload branch data when selectedShopId changes
  useEffect(() => {
    if (!token || !selectedShopId) return;
    loadBranchData(selectedShopId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedShopId, token]);

  const loadInitialData = async () => {
    try {
      const shopData = await apiFetch('/shops');
      setShops(shopData);
      if (currentUser?.role === 'cashier' && currentUser?.shop_id) {
        setSelectedShopId(currentUser.shop_id);
      } else if (shopData.length > 0) {
        setSelectedShopId((prev) => prev || shopData[0].id);
      }

      if (currentUser?.role === 'admin') {
        const staffData = await apiFetch('/users');
        setUsersList(staffData);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const loadBranchData = async (shopId) => {
    try {
      const [prodData, salesData] = await Promise.all([
        apiFetch(`/products?shop_id=${shopId}`),
        apiFetch(`/sales?shop_id=${shopId}`),
      ]);
      setProducts(prodData);
      setSales(salesData);

      if (currentUser?.role === 'admin') {
        const stats = await apiFetch(`/analytics/summary?shop_id=${shopId}`);
        setAnalytics(stats);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // POS Cart Helpers
  const addToCart = (product) => {
    if (product.stock_qty <= 0) {
      showToast(`${product.name} is out of stock.`, 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) {
          showToast(`Only ${product.stock_qty} units left in stock.`, 'error');
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleBarcodeEnter = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find((p) => p.sku.toLowerCase() === q);
    if (exactMatch) {
      addToCart(exactMatch);
      setSearchQuery('');
    } else {
      showToast(`No item with SKU "${searchQuery.trim()}" in this branch.`, 'error');
    }
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty > item.product.stock_qty) {
            showToast(`Max available stock is ${item.product.stock_qty}.`, 'error');
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const cartTotal = cart.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const tenderedNum = tendered === '' ? null : Number(tendered);
  const changeDue = paymentMethod === 'Cash' && tenderedNum !== null ? tenderedNum - cartTotal : null;
  const shortfall = changeDue !== null && changeDue < 0;

  const handleCheckout = async () => {
    if (!selectedShopId || cart.length === 0 || checkoutLoading || shortfall) return;
    setCheckoutLoading(true);
    try {
      const sale = await apiFetch('/sales', {
        method: 'POST',
        body: JSON.stringify({
          shop_id: selectedShopId,
          payment_method: paymentMethod,
          items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
        }),
      });
      setReceiptMeta({
        cashier: currentUser.full_name,
        tendered: paymentMethod === 'Cash' ? tenderedNum : null,
      });
      setCart([]);
      setTendered('');
      setReceiptModalSale(sale);
      showToast(`Sale completed: ${sale.receipt_number}`);
      await loadBranchData(selectedShopId);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Counter shortcuts: F2 = focus scanner, F9 = charge
  useEffect(() => {
    const onKey = (e) => {
      if (!token || activeTab !== 'pos' || receiptModalSale) return;
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'F9') {
        e.preventDefault();
        handleCheckout();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Return focus to the scanner when a receipt is closed
  const closeReceipt = () => {
    setReceiptModalSale(null);
    setReceiptMeta(null);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };

  // Admin Actions
  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!selectedShopId) {
      showToast('Create or select a branch first.', 'error');
      return;
    }
    try {
      await apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify({
          shop_id: selectedShopId,
          sku: newProduct.sku.trim(),
          name: newProduct.name.trim(),
          category: newProduct.category.trim() || 'General',
          price: Number(newProduct.price),
          stock_qty: Number(newProduct.stock_qty),
          min_stock: Number(newProduct.min_stock),
        }),
      });
      setNewProduct({ sku: '', name: '', category: 'General', price: '', stock_qty: '', min_stock: 5 });
      showToast('Product added to branch inventory.');
      loadBranchData(selectedShopId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRestockSubmit = async (e) => {
    e.preventDefault();
    if (!restockModal) return;
    try {
      await apiFetch(`/products/${restockModal.product.id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({
          add_qty: Number(restockModal.add_qty || 0),
          new_price: restockModal.new_price !== '' ? Number(restockModal.new_price) : null,
        }),
      });
      setRestockModal(null);
      showToast('Inventory updated.');
      loadBranchData(selectedShopId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateShop = async (e) => {
    e.preventDefault();
    try {
      const created = await apiFetch('/shops', { method: 'POST', body: JSON.stringify(newShop) });
      setNewShop({ name: '', location: '', status: 'Active' });
      showToast(`Branch "${created.name}" created.`);
      const updatedShops = await apiFetch('/shops');
      setShops(updatedShops);
      if (!selectedShopId) setSelectedShopId(created.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: newStaff.full_name,
          username: newStaff.username,
          password: newStaff.password,
          role: newStaff.role,
          shop_id: newStaff.role === 'cashier' ? Number(newStaff.shop_id) : null,
        }),
      });
      setNewStaff({ full_name: '', username: '', password: '', role: 'cashier', shop_id: '' });
      showToast('Staff account created.');
      setUsersList(await apiFetch('/users'));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleStaff = async (userId) => {
    try {
      await apiFetch(`/users/${userId}/toggle-active`, { method: 'PATCH' });
      setUsersList(await apiFetch('/users'));
      showToast('Staff access updated.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Derived data (hooks must stay above the early return below)
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return products.filter(
      (p) =>
        (category === 'All' || p.category === category) &&
        (p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q))
    );
  }, [products, searchQuery, category]);

  const inventoryRows = useMemo(() => {
    const q = inventoryQuery.toLowerCase();
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [products, inventoryQuery]);

  const topItems = useMemo(() => {
    const map = {};
    sales.forEach((s) =>
      s.items.forEach((i) => {
        const row = (map[i.product_name] ||= { name: i.product_name, qty: 0, revenue: 0 });
        row.qty += i.quantity;
        row.revenue += Number(i.unit_price) * i.quantity;
      })
    );
    return Object.values(map).sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [sales]);

  const paymentSplit = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      map[s.payment_method] = (map[s.payment_method] || 0) + Number(s.total_amount);
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .map(([method, amount]) => ({ method, amount, pct: total ? (amount / total) * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount);
  }, [sales]);

  const stockValue = useMemo(
    () => products.reduce((sum, p) => sum + Number(p.price) * p.stock_qty, 0),
    [products]
  );

  /* ================= LOGIN / FIRST-TIME SETUP ================= */
  if (!token || !currentUser) {
    return (
      <div className="nx-root min-h-screen grid lg:grid-cols-2">
        <style>{STYLES}</style>

        <div className="nx-side hidden lg:flex flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(211,167,84,.18)', color: 'var(--brass-2)' }}
            >
              <Store className="w-6 h-6" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-white">NexusPOS</span>
          </div>

          <div className="max-w-md">
            <h1 className="text-4xl font-extrabold leading-tight text-white tracking-tight">
              Every branch, one counter.
            </h1>
            <p className="mt-4 text-base leading-relaxed" style={{ color: '#A9C2B6' }}>
              Sell, restock and review each shop's takings from one place — with cashiers locked to
              the branch they work in.
            </p>
          </div>

          <p className="text-sm" style={{ color: '#7FA091' }}>
            Prices in Ghana cedis · Cash, Mobile Money and Card
          </p>
        </div>

        <div className="flex items-center justify-center p-6">
          <div className="w-full max-w-md">
            <div className="lg:hidden flex items-center gap-3 mb-8">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: 'var(--forest)', color: 'var(--brass-2)' }}
              >
                <Store className="w-5 h-5" />
              </div>
              <span className="text-lg font-extrabold tracking-tight">NexusPOS</span>
            </div>

            <h2 className="text-2xl font-extrabold tracking-tight">
              {authMode === 'setup' ? 'Create the owner account' : 'Sign in to your terminal'}
            </h2>
            <p className="text-sm mt-1 mb-6" style={{ color: 'var(--ink-2)' }}>
              {authMode === 'setup'
                ? 'Use this once, on a new installation. The owner can add branches and staff afterwards.'
                : 'Use the username and password your owner gave you.'}
            </p>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl mb-6" style={{ background: '#E6EBE8' }}>
              {[
                { id: 'login', label: 'Staff sign in' },
                { id: 'setup', label: 'First-time setup' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setAuthMode(m.id);
                    setAuthError('');
                  }}
                  className="py-2 text-sm font-bold rounded-lg transition cursor-pointer"
                  style={
                    authMode === m.id
                      ? { background: '#fff', color: 'var(--forest)', boxShadow: '0 1px 3px rgba(0,0,0,.12)' }
                      : { color: 'var(--ink-2)' }
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>

            {authError && (
              <div
                className="mb-4 p-3 rounded-xl text-sm flex items-start gap-2"
                style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'setup' && (
                <Field label="Owner full name">
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kwame Mensah"
                    value={authForm.full_name}
                    onChange={(e) => setAuthForm({ ...authForm, full_name: e.target.value })}
                    className="nx-input"
                  />
                </Field>
              )}
              <Field label="Username">
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={authForm.username}
                  onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={authMode === 'setup' ? 'new-password' : 'current-password'}
                  placeholder="At least 6 characters"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <button type="submit" disabled={authLoading} className="nx-btn nx-btn-primary w-full py-3">
                <Lock className="w-4 h-4" />
                {authLoading
                  ? 'Signing in…'
                  : authMode === 'setup'
                  ? 'Create owner account'
                  : 'Sign in'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const activeShop = shops.find((s) => s.id === selectedShopId);

  const navItems = isAdmin
    ? [
        { id: 'pos', label: 'Sell', icon: ShoppingCart },
        { id: 'analytics', label: 'Analytics', icon: BarChart3 },
        { id: 'inventory', label: 'Inventory', icon: Package },
        { id: 'sales', label: 'Sales ledger', icon: Receipt },
        { id: 'shops', label: 'Branches', icon: Store },
        { id: 'staff', label: 'Staff & roles', icon: Users },
      ]
    : [
        { id: 'pos', label: 'Sell', icon: ShoppingCart },
        { id: 'sales', label: 'Sales ledger', icon: Receipt },
      ];

  const quickCash = [10, 20, 50, 100, 200];

  return (
    <div className="nx-root h-screen flex overflow-hidden">
      <style>{STYLES}</style>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-4 right-4 z-[60] px-4 py-3 rounded-xl text-sm font-semibold shadow-xl flex items-center gap-2"
          style={
            toast.type === 'error'
              ? { background: 'var(--danger)', color: '#fff' }
              : { background: 'var(--forest)', color: '#fff' }
          }
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--brass-2)' }} />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Sidebar */}
      <aside className="nx-side w-64 shrink-0 flex flex-col justify-between p-4">
        <div>
          <div className="flex items-center gap-3 px-2 mb-6">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(211,167,84,.18)', color: 'var(--brass-2)' }}
            >
              <Store className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-white tracking-tight leading-tight">NexusPOS</div>
              <div className="text-xs" style={{ color: '#8FB0A1' }}>Connected to server</div>
            </div>
          </div>

          <div className="mb-6">
            <label className="block text-xs font-semibold px-2 mb-1.5" style={{ color: '#8FB0A1' }}>
              Branch
            </label>
            {shops.length === 0 ? (
              <div
                className="px-3 py-2.5 rounded-xl text-xs leading-relaxed"
                style={{ background: 'rgba(211,167,84,.14)', color: '#F0DBAA' }}
              >
                {isAdmin
                  ? 'No branches yet. Open Branches and add your first shop.'
                  : 'No branch assigned to you. Ask the owner to assign one.'}
              </div>
            ) : (
              <select
                disabled={!isAdmin}
                value={selectedShopId || ''}
                onChange={(e) => {
                  setSelectedShopId(Number(e.target.value));
                  setCart([]);
                  setCategory('All');
                }}
                className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-white focus:outline-none disabled:opacity-80"
                style={{ background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.14)' }}
              >
                {shops.map((shop) => (
                  <option key={shop.id} value={shop.id} style={{ color: '#13211B' }}>
                    {shop.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  data-active={activeTab === item.id}
                  className="nx-nav"
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 space-y-3" style={{ borderTop: '1px solid rgba(255,255,255,.12)' }}>
          <div className="px-2 flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center"
              style={{ background: 'rgba(255,255,255,.1)', color: 'var(--brass-2)' }}
            >
              {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{currentUser.full_name}</div>
              <div className="text-xs capitalize" style={{ color: '#8FB0A1' }}>{currentUser.role}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="nx-btn nx-btn-sm w-full"
            style={{ background: 'rgba(255,255,255,.08)', color: '#E4EEE8', border: '1px solid rgba(255,255,255,.14)' }}
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto nx-scroll p-6">
        {/* ============ SELL ============ */}
        {activeTab === 'pos' && (
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_400px] gap-6 items-start">
            <div className="space-y-4 min-w-0">
              <PageHead
                title="Sell"
                sub={activeShop ? `${activeShop.name} · ${activeShop.location}` : 'Pick or create a branch to start selling'}
              >
                <div className="relative w-full sm:w-96">
                  <ScanBarcode className="w-[18px] h-[18px] absolute left-3.5 top-3" style={{ color: 'var(--forest-3)' }} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    autoFocus
                    placeholder="Scan a barcode or search items"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                    className="nx-input pl-11 py-2.5"
                    aria-label="Scan barcode or search items"
                  />
                  <span
                    className="nx-mono absolute right-3 top-2.5 text-[11px] px-1.5 py-0.5 rounded"
                    style={{ background: '#E6EBE8', color: 'var(--ink-2)' }}
                  >
                    F2
                  </span>
                </div>
              </PageHead>

              <div className="flex gap-2 overflow-x-auto nx-scroll pb-1">
                {categories.map((c) => (
                  <button key={c} className="nx-chip" data-active={category === c} onClick={() => setCategory(c)}>
                    {c}
                  </button>
                ))}
              </div>

              {filteredProducts.length === 0 ? (
                <div className="nx-card p-12 text-center">
                  <Package className="w-8 h-8 mx-auto mb-3" style={{ color: 'var(--ink-3)' }} />
                  <p className="font-bold">
                    {products.length === 0 ? 'This branch has no products yet' : 'Nothing matches your search'}
                  </p>
                  <p className="text-sm mt-1" style={{ color: 'var(--ink-2)' }}>
                    {products.length === 0
                      ? isAdmin
                        ? 'Open Inventory to add your first item.'
                        : 'Ask the owner to add stock to this branch.'
                      : 'Check the spelling or clear the category filter.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                  {filteredProducts.map((product) => {
                    const state = stockState(product);
                    return (
                      <button
                        key={product.id}
                        disabled={state === 'out'}
                        onClick={() => addToCart(product)}
                        className="nx-tile"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <span className="text-xs font-semibold" style={{ color: 'var(--ink-3)' }}>
                              {product.category}
                            </span>
                            <span
                              className={`nx-pill ${
                                state === 'out' ? 'nx-pill-danger' : state === 'low' ? 'nx-pill-warn' : 'nx-pill-ok'
                              }`}
                            >
                              {state === 'out' ? 'Sold out' : `${product.stock_qty} left`}
                            </span>
                          </div>
                          <h3 className="font-bold text-[15px] leading-snug line-clamp-2">{product.name}</h3>
                        </div>
                        <div className="flex items-end justify-between">
                          <span className="text-lg font-extrabold" style={{ color: 'var(--forest)' }}>
                            {formatGHS(product.price)}
                          </span>
                          <span className="nx-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                            {product.sku}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ticket */}
            <div
              className="nx-card flex flex-col xl:sticky xl:top-0 overflow-hidden"
              style={{ maxHeight: 'calc(100vh - 3rem)', boxShadow: '0 18px 40px -24px rgba(13,59,46,.45)' }}
            >
              <div className="px-5 pt-5 pb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-lg leading-tight">Current sale</h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--ink-3)' }}>
                    {cartCount === 0 ? 'No items yet' : `${cartCount} item${cartCount === 1 ? '' : 's'}`}
                  </p>
                </div>
                {cart.length > 0 && (
                  <button
                    onClick={() => {
                      setCart([]);
                      setTendered('');
                    }}
                    className="nx-btn nx-btn-ghost nx-btn-sm"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>

              <div className="nx-dash" />

              <div className="flex-1 overflow-y-auto nx-scroll min-h-[140px]">
                {cart.length === 0 ? (
                  <div className="px-5 py-12 text-center text-sm" style={{ color: 'var(--ink-3)' }}>
                    Tap an item or scan a barcode to add it here.
                  </div>
                ) : (
                  cart.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="px-5 py-3 flex items-center gap-3"
                      style={{ borderBottom: '1px solid #EEF2EF' }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate">{product.name}</div>
                        <div className="text-xs" style={{ color: 'var(--ink-3)' }}>
                          {formatGHS(product.price)} each
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          aria-label={`Remove one ${product.name}`}
                          onClick={() => updateCartQty(product.id, -1)}
                          className="nx-btn nx-btn-ghost"
                          style={{ width: 32, height: 32, padding: 0 }}
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center text-sm font-extrabold">{quantity}</span>
                        <button
                          aria-label={`Add one ${product.name}`}
                          onClick={() => updateCartQty(product.id, 1)}
                          className="nx-btn nx-btn-ghost"
                          style={{ width: 32, height: 32, padding: 0 }}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="w-24 text-right text-sm font-extrabold">
                        {formatGHS(Number(product.price) * quantity)}
                      </div>
                      <button
                        aria-label={`Remove ${product.name} from sale`}
                        onClick={() => updateCartQty(product.id, -quantity)}
                        className="p-1 cursor-pointer"
                        style={{ color: 'var(--ink-3)' }}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="nx-ticket-foot p-5 space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHODS.map(({ id, icon: Icon }) => {
                    const active = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className="flex flex-col items-center gap-1 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition"
                        style={
                          active
                            ? { background: 'var(--brass-2)', color: '#2A1E08' }
                            : { background: 'rgba(255,255,255,.08)', color: '#C9DCD2', border: '1px solid rgba(255,255,255,.12)' }
                        }
                      >
                        <Icon className="w-[18px] h-[18px]" />
                        {id}
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'Cash' && cart.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Cash received"
                        value={tendered}
                        onChange={(e) => setTendered(e.target.value)}
                        className="nx-input"
                        aria-label="Cash received"
                      />
                      <button
                        type="button"
                        onClick={() => setTendered(cartTotal.toFixed(2))}
                        className="nx-btn nx-btn-sm shrink-0"
                        style={{ background: 'rgba(255,255,255,.1)', color: '#fff', border: '1px solid rgba(255,255,255,.16)' }}
                      >
                        Exact
                      </button>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {quickCash.map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTendered(String(n))}
                          className="nx-btn nx-btn-sm"
                          style={{ background: 'rgba(255,255,255,.08)', color: '#E4EEE8', border: '1px solid rgba(255,255,255,.12)' }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    {changeDue !== null && (
                      <div
                        className="flex items-center justify-between text-sm font-bold px-3 py-2 rounded-lg"
                        style={
                          shortfall
                            ? { background: 'rgba(163,58,50,.35)', color: '#FFD9D5' }
                            : { background: 'rgba(255,255,255,.1)', color: '#F6E6C3' }
                        }
                      >
                        <span>{shortfall ? 'Still to pay' : 'Change due'}</span>
                        <span>{formatGHS(Math.abs(changeDue))}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-end justify-between">
                  <span className="text-sm font-semibold" style={{ color: '#A9C2B6' }}>Total</span>
                  <span className="text-4xl font-extrabold tracking-tight" style={{ color: '#F6E6C3' }}>
                    {formatGHS(cartTotal)}
                  </span>
                </div>

                <button
                  disabled={cart.length === 0 || checkoutLoading || shortfall}
                  onClick={handleCheckout}
                  className="nx-btn nx-btn-brass w-full py-3.5 text-base"
                >
                  {checkoutLoading ? 'Processing…' : `Charge ${formatGHS(cartTotal)}`}
                  <span className="nx-kbd" style={{ background: 'rgba(42,30,8,.15)' }}>F9</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============ ANALYTICS ============ */}
        {activeTab === 'analytics' && isAdmin && (
          <div className="space-y-6">
            <PageHead title="Analytics" sub={`Live figures for ${activeShop?.name || 'this branch'}`} />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Stat label="Today's revenue" value={formatGHS(analytics.today_revenue)} tone="ok" />
              <Stat label="Completed orders" value={analytics.total_orders} />
              <Stat
                label="Low-stock items"
                value={analytics.low_stock_count}
                tone={analytics.low_stock_count > 0 ? 'warn' : 'ink'}
                hint={analytics.low_stock_count > 0 ? 'Restock from Inventory' : 'All items above minimum'}
              />
              <Stat label="Stock value at retail" value={formatGHS(stockValue)} tone="brass" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="nx-card p-5">
                <h3 className="font-extrabold mb-4">Best sellers</h3>
                {topItems.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--ink-3)' }}>
                    Sales will rank here after your first transactions.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {topItems.map((item) => (
                      <div key={item.name} className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between text-sm">
                            <span className="font-bold truncate">{item.name}</span>
                            <span style={{ color: 'var(--ink-2)' }}>{item.qty} sold</span>
                          </div>
                          <div className="h-2 rounded-full mt-1.5" style={{ background: '#E9EEEB' }}>
                            <div
                              className="h-2 rounded-full"
                              style={{ width: `${(item.qty / topItems[0].qty) * 100}%`, background: 'var(--forest-3)' }}
                            />
                          </div>
                        </div>
                        <span className="text-sm font-bold w-28 text-right">{formatGHS(item.revenue)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="nx-card p-5">
                <h3 className="font-extrabold mb-4">How customers pay</h3>
                {paymentSplit.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--ink-3)' }}>
                    Payment methods will appear here after your first sale.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {paymentSplit.map((row) => (
                      <div key={row.method}>
                        <div className="flex justify-between text-sm mb-1.5">
                          <span className="font-bold">{row.method}</span>
                          <span style={{ color: 'var(--ink-2)' }}>
                            {formatGHS(row.amount)} · {row.pct.toFixed(0)}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full" style={{ background: '#E9EEEB' }}>
                          <div className="h-2 rounded-full" style={{ width: `${row.pct}%`, background: 'var(--brass)' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ============ INVENTORY ============ */}
        {activeTab === 'inventory' && isAdmin && (
          <div className="space-y-6">
            <PageHead title="Inventory" sub={`Add items and restock for ${activeShop?.name || 'this branch'}`} />

            <form onSubmit={handleCreateProduct} className="nx-card p-5 grid grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <Field label="Barcode / SKU" className="lg:col-span-2">
                <input
                  type="text"
                  required
                  value={newProduct.sku}
                  onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
                  className="nx-input nx-mono"
                />
              </Field>
              <Field label="Product name" className="col-span-2 lg:col-span-3">
                <input
                  type="text"
                  required
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Category" className="lg:col-span-2">
                <input
                  type="text"
                  value={newProduct.category}
                  onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Price (GH₵)" className="lg:col-span-1">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newProduct.price}
                  onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Opening qty" className="lg:col-span-1">
                <input
                  type="number"
                  min="0"
                  required
                  value={newProduct.stock_qty}
                  onChange={(e) => setNewProduct({ ...newProduct, stock_qty: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Alert at" className="lg:col-span-1">
                <input
                  type="number"
                  min="0"
                  value={newProduct.min_stock}
                  onChange={(e) => setNewProduct({ ...newProduct, min_stock: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <button type="submit" className="nx-btn nx-btn-primary col-span-2 lg:col-span-2">
                <Plus className="w-4 h-4" /> Add item
              </button>
            </form>

            <div className="relative max-w-sm">
              <Search className="w-4 h-4 absolute left-3.5 top-3" style={{ color: 'var(--ink-3)' }} />
              <input
                type="text"
                placeholder="Search by name or SKU"
                value={inventoryQuery}
                onChange={(e) => setInventoryQuery(e.target.value)}
                className="nx-input pl-10"
              />
            </div>

            <div className="nx-card overflow-hidden">
              <table className="nx-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>In stock</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center" style={{ color: 'var(--ink-3)' }}>
                        No items found. Add one using the form above.
                      </td>
                    </tr>
                  )}
                  {inventoryRows.map((p) => {
                    const state = stockState(p);
                    return (
                      <tr key={p.id}>
                        <td className="nx-mono text-xs" style={{ color: 'var(--ink-2)' }}>{p.sku}</td>
                        <td className="font-bold">{p.name}</td>
                        <td style={{ color: 'var(--ink-2)' }}>{p.category}</td>
                        <td className="font-bold" style={{ color: 'var(--forest)' }}>{formatGHS(p.price)}</td>
                        <td className="font-bold">{p.stock_qty}</td>
                        <td>
                          <span className={`nx-pill ${state === 'out' ? 'nx-pill-danger' : state === 'low' ? 'nx-pill-warn' : 'nx-pill-ok'}`}>
                            {state === 'out' ? 'Sold out' : state === 'low' ? 'Low' : 'In stock'}
                          </span>
                        </td>
                        <td className="text-right">
                          <button
                            onClick={() => setRestockModal({ product: p, add_qty: 10, new_price: '' })}
                            className="nx-btn nx-btn-ghost nx-btn-sm"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Restock / price
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============ SALES LEDGER ============ */}
        {activeTab === 'sales' && (
          <div className="space-y-6">
            <PageHead title="Sales ledger" sub={`Completed receipts for ${activeShop?.name || 'this branch'}`} />

            <div className="nx-card overflow-hidden">
              <table className="nx-table">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Date & time</th>
                    <th>Payment</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th className="text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center" style={{ color: 'var(--ink-3)' }}>
                        No sales yet. Completed sales will be listed here.
                      </td>
                    </tr>
                  )}
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td className="nx-mono text-xs font-semibold" style={{ color: 'var(--forest-3)' }}>
                        {s.receipt_number}
                      </td>
                      <td style={{ color: 'var(--ink-2)' }}>{new Date(s.created_at).toLocaleString()}</td>
                      <td>
                        <span className="nx-pill nx-pill-brass">{s.payment_method}</span>
                      </td>
                      <td style={{ color: 'var(--ink-2)' }}>{s.items.length} item(s)</td>
                      <td className="font-extrabold">{formatGHS(s.total_amount)}</td>
                      <td className="text-right">
                        <button
                          onClick={() => {
                            setReceiptMeta(null);
                            setReceiptModalSale(s);
                          }}
                          className="nx-btn nx-btn-ghost nx-btn-sm"
                        >
                          <Printer className="w-3.5 h-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============ BRANCHES ============ */}
        {activeTab === 'shops' && isAdmin && (
          <div className="space-y-6">
            <PageHead title="Branches" sub="Create and manage your retail locations" />

            <form onSubmit={handleCreateShop} className="nx-card p-5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
              <Field label="Branch name">
                <input
                  type="text"
                  required
                  placeholder="e.g. Sunyani Main"
                  value={newShop.name}
                  onChange={(e) => setNewShop({ ...newShop, name: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Location / address">
                <input
                  type="text"
                  required
                  value={newShop.location}
                  onChange={(e) => setNewShop({ ...newShop, location: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <button type="submit" className="nx-btn nx-btn-primary">
                <Plus className="w-4 h-4" /> Create branch
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {shops.map((shop) => (
                <button
                  key={shop.id}
                  onClick={() => {
                    setSelectedShopId(shop.id);
                    setCart([]);
                    setActiveTab('pos');
                  }}
                  className="nx-card p-5 text-left cursor-pointer transition hover:shadow-md"
                  style={shop.id === selectedShopId ? { borderColor: 'var(--brass)', boxShadow: '0 0 0 1px var(--brass)' } : undefined}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-extrabold">{shop.name}</span>
                    <span className={`nx-pill ${shop.status === 'Active' ? 'nx-pill-ok' : 'nx-pill-warn'}`}>{shop.status}</span>
                  </div>
                  <p className="text-sm" style={{ color: 'var(--ink-2)' }}>{shop.location}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ============ STAFF ============ */}
        {activeTab === 'staff' && isAdmin && (
          <div className="space-y-6">
            <PageHead title="Staff & roles" sub="Cashiers can only sell and view receipts in the branch you assign" />

            <form onSubmit={handleCreateStaff} className="nx-card p-5 grid grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <Field label="Full name" className="lg:col-span-3">
                <input
                  type="text"
                  required
                  value={newStaff.full_name}
                  onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Username" className="lg:col-span-2">
                <input
                  type="text"
                  required
                  value={newStaff.username}
                  onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Password" className="lg:col-span-2">
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Min. 6 characters"
                  value={newStaff.password}
                  onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label="Role" className="lg:col-span-1">
                <select
                  value={newStaff.role}
                  onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                  className="nx-input"
                >
                  <option value="cashier">Cashier</option>
                  <option value="admin">Admin</option>
                </select>
              </Field>
              <Field label="Branch" className="lg:col-span-2">
                <select
                  disabled={newStaff.role === 'admin'}
                  required={newStaff.role === 'cashier'}
                  value={newStaff.shop_id}
                  onChange={(e) => setNewStaff({ ...newStaff, shop_id: e.target.value })}
                  className="nx-input"
                >
                  <option value="">{newStaff.role === 'admin' ? 'All branches' : 'Choose branch'}</option>
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </Field>
              <button type="submit" className="nx-btn nx-btn-primary col-span-2 lg:col-span-2">
                <Plus className="w-4 h-4" /> Add staff
              </button>
            </form>

            <div className="nx-card overflow-hidden">
              <table className="nx-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Username</th>
                    <th>Role</th>
                    <th>Branch</th>
                    <th>Status</th>
                    <th className="text-right">Access</th>
                  </tr>
                </thead>
                <tbody>
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="font-bold">{u.full_name}</td>
                      <td className="nx-mono text-xs">{u.username}</td>
                      <td>
                        <span className={`nx-pill ${u.role === 'admin' ? 'nx-pill-brass' : 'nx-pill-ok'}`}>
                          {u.role === 'admin' ? 'Admin' : 'Cashier'}
                        </span>
                      </td>
                      <td style={{ color: 'var(--ink-2)' }}>
                        {u.shop_id ? shops.find((s) => s.id === u.shop_id)?.name || `Shop #${u.shop_id}` : 'All branches'}
                      </td>
                      <td>
                        <span className={`nx-pill ${u.is_active ? 'nx-pill-ok' : 'nx-pill-danger'}`}>
                          {u.is_active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="text-right">
                        {u.id !== currentUser.id && (
                          <button onClick={() => handleToggleStaff(u.id)} className="nx-btn nx-btn-ghost nx-btn-sm">
                            {u.is_active ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* RESTOCK / REPRICE MODAL */}
      {restockModal && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-50" style={{ background: 'rgba(10,25,19,.62)' }}>
          <div className="nx-card p-6 w-full max-w-md space-y-4" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">Restock {restockModal.product.name}</h3>
              <button onClick={() => setRestockModal(null)} aria-label="Close" className="cursor-pointer" style={{ color: 'var(--ink-3)' }}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRestockSubmit} className="space-y-4">
              <Field label={`Quantity to add (now ${restockModal.product.stock_qty} in stock)`}>
                <input
                  type="number"
                  min="0"
                  required
                  value={restockModal.add_qty}
                  onChange={(e) => setRestockModal({ ...restockModal, add_qty: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <Field label={`New unit price (leave blank to keep ${formatGHS(restockModal.product.price)})`}>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Keep current price"
                  value={restockModal.new_price}
                  onChange={(e) => setRestockModal({ ...restockModal, new_price: e.target.value })}
                  className="nx-input"
                />
              </Field>
              <button type="submit" className="nx-btn nx-btn-primary w-full py-3">Save changes</button>
            </form>
          </div>
        </div>
      )}

      {/* 80MM THERMAL RECEIPT MODAL */}
      {receiptModalSale && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-50" style={{ background: 'rgba(10,25,19,.7)' }}>
          <div className="nx-card p-5 w-full max-w-sm space-y-4" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">Receipt</h3>
              <button onClick={closeReceipt} aria-label="Close" className="cursor-pointer" style={{ color: 'var(--ink-3)' }}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              id="thermal-receipt-area"
              className="nx-mono p-5 text-xs space-y-3"
              style={{ background: '#fff', color: '#111', border: '1px solid var(--line)', borderRadius: 10 }}
            >
              <div className="text-center pb-3" style={{ borderBottom: '1px dashed #888' }}>
                <div className="font-semibold text-sm uppercase">{activeShop?.name || 'NexusPOS Retail'}</div>
                <div>{activeShop?.location}</div>
                <div className="mt-2">Receipt {receiptModalSale.receipt_number}</div>
                <div>{new Date(receiptModalSale.created_at).toLocaleString()}</div>
                {receiptMeta?.cashier && <div>Served by {receiptMeta.cashier}</div>}
              </div>

              <div className="space-y-1.5 pb-3" style={{ borderBottom: '1px dashed #888' }}>
                {receiptModalSale.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3">
                    <span>{item.quantity} × {item.product_name}</span>
                    <span>{(Number(item.unit_price) * item.quantity).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-semibold text-sm">
                  <span>TOTAL</span>
                  <span>{formatGHS(receiptModalSale.total_amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid by</span>
                  <span>{receiptModalSale.payment_method}</span>
                </div>
                {receiptMeta?.tendered != null && (
                  <>
                    <div className="flex justify-between">
                      <span>Cash received</span>
                      <span>{formatGHS(receiptMeta.tendered)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Change</span>
                      <span>{formatGHS(Math.max(0, receiptMeta.tendered - Number(receiptModalSale.total_amount)))}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="text-center pt-3" style={{ borderTop: '1px dashed #888' }}>
                Thank you for shopping with us.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => window.print()} className="nx-btn nx-btn-primary">
                <Printer className="w-4 h-4" /> Print receipt
              </button>
              <button onClick={closeReceipt} className="nx-btn nx-btn-ghost">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
