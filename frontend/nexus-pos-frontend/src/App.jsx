import LandingPage from './LandingPage';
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
  Pencil,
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
  Menu,
  ClipboardCheck,
  ChevronUp,
  Building2,
  Settings,
  MessageCircle,
  Clock,
  Copy,
  Key,
  Sparkles,
  WifiOff,
  ArrowLeftRight,
  Download,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

const formatGHS = (value) => {
  const num = Number(value || 0);
  return `GH₵ ${num.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const errorMessage = (data, fallback) => {
  const d = data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join(', ');
  if (d && typeof d === 'object') return d.message || fallback;
  return d || fallback;
};

// 403 bodies like { detail: { code: 'SUBSCRIPTION_EXPIRED' | 'ACCOUNT_SUSPENDED', ... } }
const isLockDetail = (detail) =>
  !!detail &&
  typeof detail === 'object' &&
  (detail.code === 'SUBSCRIPTION_EXPIRED' || detail.code === 'ACCOUNT_SUSPENDED');

const readJSON = (key) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

const buildWhatsAppLink = (whatsapp, text) =>
  `https://wa.me/${String(whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

const renewalMessage = (business, momoNumber, momoName, price) =>
  `Hello NexusPOS Support, I have sent ${formatGHS(price)} via MoMo to ${momoNumber} (${momoName}) ` +
  `as the subscription renewal for "${business}". Please confirm my payment and reactivate my account.`;

const EMPTY_ONBOARD = {
  business_name: '',
  owner_phone: '',
  plan_name: 'Standard',
  max_shops: '1',
  initial_days: '30',
  owner_full_name: '',
  username: '',
  password: '',
};

const toSettingsForm = (d) => ({
  momo_number: d?.momo_number ?? '',
  momo_name: d?.momo_name ?? '',
  support_whatsapp: d?.support_whatsapp ?? '',
  monthly_price_ghs: String(d?.monthly_price_ghs ?? ''),
  grace_period_days: String(d?.grace_period_days ?? ''),
});

const httpError = (message, status) => Object.assign(new Error(message), { status });

// fetch() rejects with a TypeError when there is no connection
const isNetworkError = (err) => err instanceof TypeError || !navigator.onLine;

const OFFLINE_QUEUE_KEY = 'nexus_offline_sales_queue';
const productsCacheKey = (shopId) => `nexus_cached_products_${shopId}`;

// Promo-aware pricing. effective_price comes from the backend; we also honour promo_expires_at
// so a cached product stops showing its promo once the promo has ended.
const promoEnded = (p) => !!p.promo_expires_at && Date.parse(p.promo_expires_at) <= Date.now();
const effPrice = (p) => {
  const base = Number(p.price) || 0;
  if (p.effective_price == null || promoEnded(p)) return base;
  const e = Number(p.effective_price);
  return Number.isFinite(e) ? e : base;
};
const hasPromo = (p) => effPrice(p) < (Number(p.price) || 0) - 0.0001;
const promoPct = (p) => {
  const d = Number(p.discount_percent);
  if (d > 0) return Number(d.toFixed(2));
  const base = Number(p.price) || 0;
  return base > 0 ? Math.round((1 - effPrice(p) / base) * 100) : 0;
};

const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const promoPayload = (f) => ({
  discount_percent: Number(f.discount_percent) || 0,
  promo_expires_at: f.promo_expires_at ? new Date(f.promo_expires_at).toISOString() : null,
  expiry_date: f.expiry_date || null,
});

const expiryDays = (dateStr) => Math.ceil((new Date(`${dateStr}T23:59:59`).getTime() - Date.now()) / 86400000);

// Show stock as the cashier expects it: server stock minus sales still waiting to sync
const withPendingDeductions = (list, shopId) => {
  const pending = (readJSON(OFFLINE_QUEUE_KEY) || []).filter((e) => e.payload?.shop_id === shopId && !e.error);
  if (pending.length === 0) return list;
  const sold = {};
  pending.forEach((e) =>
    e.payload.items.forEach((i) => {
      sold[i.product_id] = (sold[i.product_id] || 0) + i.quantity;
    })
  );
  return list.map((pr) => (sold[pr.id] ? { ...pr, stock_qty: Math.max(0, pr.stock_qty - sold[pr.id]) } : pr));
};

const orgBadge = (days) => {
  if (days > 5) return { tone: 'ok', label: `${days} days left` };
  if (days > 0) return { tone: 'warn', label: `${days} day${days === 1 ? '' : 's'} left` };
  if (days === 0) return { tone: 'danger', label: 'Expired today' };
  return { tone: 'danger', label: `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago` };
};

const formatDate = (value) => {
  if (!value) return '—';
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(value));
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(isDateOnly ? { timeZone: 'UTC' } : {}),
  });
};

/* ------------------------------------------------------------------ */
/*  Accounting helpers: dates, number coercion, response normalisers,  */
/*  CSV export                                                         */
/* ------------------------------------------------------------------ */
const localDateStr = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const monthStartStr = () => {
  const d = new Date();
  return localDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
};
const parseYMD = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00`);
const shortDate = (s) => {
  const d = parseYMD(s);
  return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
const longDate = (s) => {
  const d = parseYMD(s);
  return Number.isNaN(d.getTime())
    ? String(s)
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const compactGHS = (v) => {
  const n = Number(v) || 0;
  const a = Math.abs(n);
  if (a >= 1e6) return `GH₵ ${(n / 1e6).toFixed(1)}M`;
  if (a >= 1000) return `GH₵ ${(n / 1000).toFixed(a >= 10000 ? 0 : 1)}k`;
  return `GH₵ ${Math.round(n)}`;
};

// First value that is a finite number, otherwise 0
const num = (...vals) => {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== '') {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return 0;
};
const hasVal = (...vals) => vals.some((v) => v !== undefined && v !== null && v !== '');
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const normalizeTrends = (d) => {
  const raw = [d, d?.trends, d?.items, d?.data, d?.days, d?.daily].find(Array.isArray) || [];
  return raw.map((r) => ({
    date: String(r.date || r.day || '').slice(0, 10),
    revenue: num(r.revenue, r.total_revenue),
    profit: num(r.gross_profit, r.profit, r.total_profit),
    orders: num(r.order_count, r.orders, r.total_orders),
  }));
};

const normalizeReport = (d) => {
  const revenue = num(d?.gross_revenue, d?.total_revenue, d?.revenue);
  const cogs = num(d?.cogs, d?.total_cogs, d?.cost_of_goods_sold);
  const profit = hasVal(d?.gross_profit) ? num(d.gross_profit) : revenue - cogs;
  const margin = hasVal(d?.profit_margin_percent, d?.profit_margin, d?.margin_percent)
    ? num(d.profit_margin_percent, d.profit_margin, d.margin_percent)
    : revenue > 0
    ? (profit / revenue) * 100
    : 0;
  const payments = [d?.payment_breakdown, d?.payment_methods, d?.breakdown].find(Array.isArray) || [];
  const top = [d?.top_products, d?.top_selling_products, d?.top_items].find(Array.isArray) || [];
  return {
    shopName: d?.shop_name || '',
    revenue,
    cogs,
    profit,
    margin,
    discounts: num(d?.promo_discounts_given, d?.total_discounts, d?.discount_total, d?.promo_discounts, d?.total_discount),
    orders: num(d?.total_orders, d?.order_count),
    payments: payments.map((p) => ({
      method: p.payment_method || p.method || 'Unknown',
      orders: num(p.order_count, p.orders),
      amount: num(p.total_amount, p.amount, p.revenue),
    })),
    top: top.map((p) => ({
      name: p.product_name || p.name || 'Unnamed product',
      sku: p.sku || p.product_sku || '',
      qty: num(p.quantity_sold, p.quantity, p.qty, p.units_sold),
      revenue: num(p.revenue, p.total_revenue, p.total_amount),
      profit: num(p.gross_profit, p.profit),
    })),
  };
};

const personName = (v) => (v && typeof v === 'object' ? v.full_name || v.username || '—' : v || '—');

// Spreadsheet apps run text that starts with = + - @ as a formula, so text cells get a leading apostrophe
const csvCell = (v) => {
  if (typeof v === 'number') return String(v);
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const downloadCSV = (filename, rows) => {
  // The BOM makes Excel open the file as UTF-8, so GH₵ and accented names display correctly
  const csv = `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const safeFile = (s) =>
  String(s || 'branch')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '') || 'branch';

/* ------------------------------------------------------------------ */
/*  Shared class strings (full literals so Tailwind v4 can detect them) */
/* ------------------------------------------------------------------ */
const card = 'bg-slate-900 border border-slate-800 rounded-2xl';
const inputCls =
  'w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-50';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400 active:scale-[0.98] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-10 rounded-xl bg-slate-800/70 border border-slate-700/70 text-slate-200 text-sm font-medium hover:bg-slate-800 active:scale-[0.98] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed';
const thCls = 'px-4 py-3 font-semibold whitespace-nowrap';
const tdCls = 'px-4 py-3.5 whitespace-nowrap';

const pillTones = {
  ok: 'bg-emerald-500/15 text-emerald-300',
  warn: 'bg-amber-400/15 text-amber-300',
  danger: 'bg-rose-500/15 text-rose-300',
  info: 'bg-indigo-500/15 text-indigo-300',
};

const Pill = ({ tone = 'ok', children }) => (
  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${pillTones[tone]}`}>
    {children}
  </span>
);

const Field = ({ label, children, className = '' }) => (
  <div className={className}>
    <label className="block text-xs font-medium text-slate-400 mb-1.5">{label}</label>
    {children}
  </div>
);

const PageTitle = ({ title, sub, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">{title}</h2>
      {sub && <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{sub}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

const statTones = {
  ink: 'text-white',
  danger: 'text-rose-400',
  ok: 'text-emerald-400',
  warn: 'text-amber-300',
  info: 'text-indigo-300',
};

const Stat = ({ label, value, tone = 'ink', hint }) => (
  <div className={`${card} p-4 sm:p-5`}>
    <div className="text-xs sm:text-sm text-slate-400">{label}</div>
    <div className={`text-xl sm:text-2xl lg:text-3xl font-extrabold mt-1 tracking-tight break-words ${statTones[tone]}`}>
      {value}
    </div>
    {hint && <div className="text-xs text-slate-500 mt-1">{hint}</div>}
  </div>
);

const TableWrap = ({ children, minWidth = 'min-w-[640px]', footer = null, loading = false }) => (
  <div className={`${card} overflow-hidden`}>
    <div className={`overflow-x-auto thin-scroll transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <table className={`w-full text-left text-sm ${minWidth}`}>{children}</table>
    </div>
    {footer && <div className="border-t border-slate-800 px-4 py-3">{footer}</div>}
  </div>
);

/* ------------------------------------------------------------------ */
/*  Print rules for the accounting statement. They only apply while the */
/*  body has the "printing-report" class, so receipts and Z-reports    */
/*  keep printing exactly as before.                                   */
/* ------------------------------------------------------------------ */
const PrintStyles = () => (
  <style>{`
    @media print {
      @page { size: A4; margin: 14mm; }
      body.printing-report, body.printing-report html { background: #fff !important; }
      body.printing-report * { visibility: hidden !important; }
      body.printing-report #printable-report,
      body.printing-report #printable-report * { visibility: visible !important; }
      body.printing-report #printable-report {
        display: block !important;
        position: absolute !important;
        left: 0 !important;
        top: 0 !important;
        width: 100% !important;
        background: #fff !important;
        color: #000 !important;
      }
    }
  `}</style>
);

/* ------------------------------------------------------------------ */
/*  Revenue vs gross profit bar chart (pure Tailwind, no chart library) */
/* ------------------------------------------------------------------ */
const TrendChart = ({ data, loading }) => {
  const n = data.length;
  const max = Math.max(1, ...data.flatMap((d) => [d.revenue, d.profit]));
  const barPct = (v) => (v > 0 ? Math.max(1.5, (v / max) * 100) : 0);
  const labelEvery = n <= 8 ? 1 : n <= 16 ? 2 : 5;

  return (
    <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mb-4 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Revenue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> Gross profit
        </span>
      </div>

      <div className="overflow-x-auto thin-scroll pb-1">
        <div className={`flex gap-2 ${n > 8 ? 'min-w-[760px]' : 'min-w-[420px]'}`}>
          <div className="h-56 w-16 shrink-0 flex flex-col justify-between text-right text-[10px] text-slate-500">
            <span>{compactGHS(max)}</span>
            <span>{compactGHS(max / 2)}</span>
            <span>GH₵ 0</span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="relative h-56 border-b border-slate-700">
              <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-800" />
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-800" />
              <div className="absolute inset-0 flex items-stretch gap-1">
                {data.map((d, i) => (
                  <div
                    key={`${d.date}-${i}`}
                    tabIndex={0}
                    aria-label={`${longDate(d.date)}: revenue ${formatGHS(d.revenue)}, gross profit ${formatGHS(
                      d.profit
                    )}, ${d.orders} orders`}
                    className="group relative flex-1 min-w-0 flex items-end justify-center gap-px rounded-t outline-none hover:bg-slate-800/50 focus-visible:bg-slate-800/50"
                  >
                    <div
                      className="flex-1 max-w-[14px] rounded-t-sm bg-emerald-500"
                      style={{ height: `${barPct(d.revenue)}%` }}
                    />
                    <div
                      className="flex-1 max-w-[14px] rounded-t-sm bg-amber-400"
                      style={{ height: `${barPct(d.profit)}%` }}
                    />
                    <div
                      role="tooltip"
                      className={`pointer-events-none hidden group-hover:block group-focus:block absolute top-1 z-20 w-48 p-3 rounded-xl bg-slate-950 border border-slate-700 shadow-xl text-left ${
                        i < n / 2 ? 'left-0' : 'right-0'
                      }`}
                    >
                      <div className="text-xs font-semibold text-white mb-2">{longDate(d.date)}</div>
                      <div className="flex justify-between gap-3 text-xs">
                        <span className="text-emerald-400">Revenue</span>
                        <span className="font-semibold text-white">{formatGHS(d.revenue)}</span>
                      </div>
                      <div className="flex justify-between gap-3 text-xs mt-1">
                        <span className="text-amber-300">Gross profit</span>
                        <span className="font-semibold text-white">{formatGHS(d.profit)}</span>
                      </div>
                      <div className="flex justify-between gap-3 text-xs mt-1">
                        <span className="text-slate-400">Orders</span>
                        <span className="font-semibold text-white">{d.orders}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex gap-1 mt-1.5">
              {data.map((d, i) => (
                <div key={`${d.date}-${i}`} className="flex-1 min-w-0 text-center text-[10px] text-slate-500">
                  {i % labelEvery === 0 ? shortDate(d.date) : ''}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Server-side pagination + search                                    */
/*  Every list endpoint returns { items, total, page, limit, total_pages } */
/* ------------------------------------------------------------------ */
const PAGE_LIMIT = 20;
const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: PAGE_LIMIT, total_pages: 1 };

const normalizePage = (d) =>
  Array.isArray(d)
    ? { items: d, total: d.length, page: 1, limit: d.length || PAGE_LIMIT, total_pages: 1 }
    : {
        items: d?.items || [],
        total: d?.total ?? 0,
        page: d?.page ?? 1,
        limit: d?.limit ?? PAGE_LIMIT,
        total_pages: d?.total_pages ?? 1,
      };

const itemsOf = (d) => (Array.isArray(d) ? d : d?.items || []);

const useDebounced = (value, delay = 350) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
};

// Fetches one page of a list whenever its path (page / search / branch) changes.
// Only the newest request may update the table, so slow responses can't overwrite fresh ones.
const usePagedList = ({ path, enabled, page, setPage, apiFetch, onError }) => {
  const [data, setData] = useState(EMPTY_PAGE);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  const api = useRef(apiFetch);
  const fail = useRef(onError);
  const pageRef = useRef(page);
  const setPageRef = useRef(setPage);
  api.current = apiFetch;
  fail.current = onError;
  pageRef.current = page;
  setPageRef.current = setPage;

  useEffect(() => {
    if (!enabled || !path) return;
    const id = ++seq.current;
    setLoading(true);
    api
      .current(path)
      .then((d) => {
        if (id !== seq.current) return;
        const next = normalizePage(d);
        setData(next);
        // The last row of the last page was removed: step back to a page that exists
        if (next.total_pages >= 1 && pageRef.current > next.total_pages) setPageRef.current(next.total_pages);
      })
      .catch((err) => {
        if (id === seq.current) fail.current(err);
      })
      .finally(() => {
        if (id === seq.current) setLoading(false);
      });
  }, [enabled, path, tick]);

  return { data, loading, reload: () => setTick((t) => t + 1) };
};

const SearchBox = ({ value, onChange, placeholder }) => (
  <div className="relative w-full max-w-md">
    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
    <input
      type="text"
      placeholder={placeholder}
      aria-label={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputCls} pl-10`}
    />
  </div>
);

const PaginationBar = ({ data, loading, onPage }) => {
  const page = data.page || 1;
  const totalPages = Math.max(1, data.total_pages || 1);
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p className="text-sm text-slate-400">
        Page {page} of {totalPages} ({data.total} total)
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onPage(page - 1)} disabled={loading || page <= 1} className={btnGhost}>
          Previous
        </button>
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={loading || page >= totalPages}
          className={btnGhost}
        >
          Next
        </button>
      </div>
    </div>
  );
};

const stockState = (p) => (p.stock_qty <= 0 ? 'out' : p.stock_qty <= p.min_stock ? 'low' : 'ok');

const PAYMENT_METHODS = [
  { id: 'Cash', icon: Banknote, dot: 'bg-emerald-400' },
  { id: 'MTN MoMo', icon: Smartphone, dot: 'bg-amber-400' },
  { id: 'Telecel Cash', icon: Smartphone, dot: 'bg-rose-500' },
  { id: 'AT Money', icon: Smartphone, dot: 'bg-sky-400' },
  { id: 'Bank Card', icon: CreditCard, dot: 'bg-indigo-400' },
];

const TAB_TITLES = {
  insights: 'AI Retail Insights',
  orgs: 'Client Organizations',
  billing: 'Platform Billing Settings',
  pos: 'POS Terminal',
  zreport: 'Shift Closing (Z-Report)',
  analytics: 'Analytics & Reports',
  inventory: 'Inventory Catalog',
  transfers: 'Stock Transfers',
  sales: 'Sales Ledger',
  shops: 'Branch Stores',
  staff: 'Staff & Roles',
};

const QUICK_CASH = [10, 20, 50, 100, 200];

const EMPTY_TRANSFER = { from_shop_id: '', to_shop_id: '', product_id: '', quantity: '', notes: '' };

export default function App() {
  // Auth
  const [token, setToken] = useState(() => localStorage.getItem('nexus_token') || '');
  const [showLoginScreen, setShowLoginScreen] = useState(false);

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [businessName, setBusinessName] = useState(() => localStorage.getItem('nexus_business') || '');
  const [billing, setBilling] = useState(() => readJSON('nexus_billing'));
  const [daysRemaining, setDaysRemaining] = useState(() => readJSON('nexus_days'));
  const [daysStamp, setDaysStamp] = useState(() => Number(localStorage.getItem('nexus_days_at')) || Date.now());
  const [lockout, setLockout] = useState(null); // details from a SUBSCRIPTION_EXPIRED / ACCOUNT_SUSPENDED 403
  const [copied, setCopied] = useState('');
  const [authForm, setAuthForm] = useState({ username: '', password: '' });
  const [authError, setAuthError] = useState('');

  // Super admin console
  const [settingsForm, setSettingsForm] = useState(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [onboardForm, setOnboardForm] = useState(EMPTY_ONBOARD);
  const [onboardError, setOnboardError] = useState('');
  const [onboardSaving, setOnboardSaving] = useState(false);
  const [extendModal, setExtendModal] = useState(null); // { org, preset, custom, max_shops }
  const [extendError, setExtendError] = useState('');
  const [extendSaving, setExtendSaving] = useState(false);

  // Password reset / change modal (mode: 'org' | 'staff' | 'self')
  const [pwModal, setPwModal] = useState(null); // { mode, target, current_password, new_password, confirm }
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  // AI Retail Insights
  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');
  const [markdownBusy, setMarkdownBusy] = useState(null);

  // Profit trends + date-range accounting statement (Analytics & Reports)
  const [trendDays, setTrendDays] = useState(7);
  const [trends, setTrends] = useState(null);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trendsError, setTrendsError] = useState('');
  const trendSeq = useRef(0);
  const [startDate, setStartDate] = useState(() => monthStartStr());
  const [endDate, setEndDate] = useState(() => localDateStr());
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const reportSeq = useRef(0);

  // Inter-branch stock transfers
  const [newTransfer, setNewTransfer] = useState(EMPTY_TRANSFER);
  const [transferProducts, setTransferProducts] = useState([]);
  const [transferProductsLoading, setTransferProductsLoading] = useState(false);
  const [transferTick, setTransferTick] = useState(0);
  const [transferSaving, setTransferSaving] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [transfersPage, setTransfersPage] = useState(1);

  // Offline-first
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState(() => readJSON(OFFLINE_QUEUE_KEY) || []);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const shopRef = useRef(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation & layout
  const [activeTab, setActiveTab] = useState(() =>
    readJSON('nexus_user')?.role === 'super_admin' ? 'orgs' : 'pos'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [shops, setShops] = useState([]);
  const [selectedShopId, setSelectedShopId] = useState(null);

  // Domain data
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]); // latest sales, used for the analytics panels only
  const [analytics, setAnalytics] = useState({ today_revenue: 0, total_orders: 0, low_stock_count: 0 });
  const [zReport, setZReport] = useState(null);
  const [zLoading, setZLoading] = useState(false);

  // POS
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [tendered, setTendered] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [receiptModalSale, setReceiptModalSale] = useState(null);
  const [receiptMeta, setReceiptMeta] = useState(null); // { cashier, tendered }
  const searchInputRef = useRef(null);

  // Forms & misc
  const [toast, setToast] = useState(null);
  // Server-side pagination + search: one page/search pair per table
  const [prodPage, setProdPage] = useState(1);
  const [prodSearch, setProdSearch] = useState('');
  const [salesPage, setSalesPage] = useState(1);
  const [salesSearch, setSalesSearch] = useState('');
  const [orgPage, setOrgPage] = useState(1);
  const [orgSearch, setOrgSearch] = useState('');
  const [usersPage, setUsersPage] = useState(1);
  const [usersSearch, setUsersSearch] = useState('');
  const [shopsPage, setShopsPage] = useState(1);
  const [shopsSearch, setShopsSearch] = useState('');
  const [newProduct, setNewProduct] = useState({
    sku: '',
    name: '',
    category: 'General',
    price: '',
    cost_price: '0',
    stock_qty: '',
    min_stock: 5,
    discount_percent: '0',
    promo_expires_at: '',
    expiry_date: '',
  });
  const [restockModal, setRestockModal] = useState(null);
  const [editModal, setEditModal] = useState(null); // { id, sku, name, category, price, cost_price, stock_qty, min_stock }
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [deleteModal, setDeleteModal] = useState(null); // product being deleted
  const [deleteError, setDeleteError] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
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

  shopRef.current = selectedShopId;

  const apiFetch = async (path, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (options.body && !(options.body instanceof URLSearchParams)) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (res.status === 401) {
      handleLogout();
      throw httpError('Session expired. Please sign in again.', 401);
    }
    const data = await res.json().catch(() => ({}));
    // Subscription expired / account suspended mid-session -> full-screen renewal card
    if (res.status === 403 && isLockDetail(data.detail)) {
      setLockout(data.detail);
      throw httpError(data.detail.message || 'Subscription renewal required.', 403);
    }
    if (!res.ok) throw httpError(errorMessage(data, 'Request failed'), res.status);
    return data;
  };

  // ---- Server-side paginated lists (each only fetches while its tab is open) ----
  const roleNow = currentUser?.role;
  const listError = (err) => showToast(err.message, 'error');
  const dProd = useDebounced(prodSearch);
  const dSales = useDebounced(salesSearch);
  const dOrg = useDebounced(orgSearch);
  const dUsers = useDebounced(usersSearch);
  const dShops = useDebounced(shopsSearch);
  const q = (v) => encodeURIComponent(v.trim());

  const prodList = usePagedList({
    path: `/products?shop_id=${selectedShopId}&page=${prodPage}&limit=${PAGE_LIMIT}&search=${q(dProd)}`,
    enabled: !!token && roleNow === 'admin' && !!selectedShopId && activeTab === 'inventory',
    page: prodPage,
    setPage: setProdPage,
    apiFetch,
    onError: listError,
  });
  const salesList = usePagedList({
    path: `/sales?shop_id=${selectedShopId}&page=${salesPage}&limit=${PAGE_LIMIT}&search=${q(dSales)}`,
    enabled: !!token && !!roleNow && roleNow !== 'super_admin' && !!selectedShopId && activeTab === 'sales',
    page: salesPage,
    setPage: setSalesPage,
    apiFetch,
    onError: listError,
  });
  const orgList = usePagedList({
    path: `/super/organizations?page=${orgPage}&limit=${PAGE_LIMIT}&search=${q(dOrg)}`,
    enabled: !!token && roleNow === 'super_admin' && activeTab === 'orgs',
    page: orgPage,
    setPage: setOrgPage,
    apiFetch,
    onError: listError,
  });
  // Unfiltered first 100 organizations, for the summary cards above the table
  const orgStatsList = usePagedList({
    path: '/super/organizations?page=1&limit=100',
    enabled: !!token && roleNow === 'super_admin' && activeTab === 'orgs',
    page: 1,
    setPage: () => {},
    apiFetch,
    onError: listError,
  });
  const staffList = usePagedList({
    path: `/users?page=${usersPage}&limit=${PAGE_LIMIT}&search=${q(dUsers)}`,
    enabled: !!token && roleNow === 'admin' && activeTab === 'staff',
    page: usersPage,
    setPage: setUsersPage,
    apiFetch,
    onError: listError,
  });
  const shopsList = usePagedList({
    path: `/shops?page=${shopsPage}&limit=${PAGE_LIMIT}&search=${q(dShops)}`,
    enabled: !!token && roleNow === 'admin' && activeTab === 'shops',
    page: shopsPage,
    setPage: setShopsPage,
    apiFetch,
    onError: listError,
  });
  // Transfer audit history (works with a plain array or a paginated { items, ... } response)
  const transferList = usePagedList({
    path: `/transfers?page=${transfersPage}&limit=${PAGE_LIMIT}`,
    enabled: !!token && roleNow === 'admin' && activeTab === 'transfers',
    page: transfersPage,
    setPage: setTransfersPage,
    apiFetch,
    onError: listError,
  });

  // A different branch means different products and sales: start from page 1
  useEffect(() => {
    setProdPage(1);
    setSalesPage(1);
  }, [selectedShopId]);

  const handleLogout = () => {
    localStorage.removeItem('nexus_token');
    localStorage.removeItem('nexus_user');
    localStorage.removeItem('nexus_business');
    localStorage.removeItem('nexus_billing');
    localStorage.removeItem('nexus_days');
    localStorage.removeItem('nexus_days_at');
    setToken('');
    setShowLoginScreen(false);
    setCurrentUser(null);
    setBusinessName('');
    setBilling(null);
    setDaysRemaining(null);
    setLockout(null);
    setSettingsForm(null);
    setCart([]);
    setShops([]);
    setProducts([]);
    setSales([]);
    setZReport(null);
    setTrends(null);
    setReport(null);
    setNewTransfer(EMPTY_TRANSFER);
    setTransferProducts([]);
    setSelectedShopId(null);
    setSidebarOpen(false);
    setCartOpen(false);
    setActiveTab('pos');
  };

   const applyLoginSession = (loginData) => {
    const biz = loginData.business_name || '';
    const days = loginData.days_remaining ?? null;
    const bill = loginData.billing ?? null;
    const stamp = Date.now();

    localStorage.setItem('nexus_token', loginData.access_token);
    localStorage.setItem('nexus_user', JSON.stringify(loginData.user));
    localStorage.setItem('nexus_business', biz);
    localStorage.setItem('nexus_days', JSON.stringify(days));
    localStorage.setItem('nexus_days_at', String(stamp));
    localStorage.setItem('nexus_billing', JSON.stringify(bill));

    setToken(loginData.access_token);
    setCurrentUser(loginData.user);
    setBusinessName(biz);
    setDaysRemaining(days);
    setDaysStamp(stamp);
    setBilling(bill);
    setShowLoginScreen(false);
    setAuthForm((f) => ({ ...f, password: '' }));
    setActiveTab(loginData.user?.role === 'super_admin' ? 'orgs' : 'pos');
  };
 

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const formBody = new URLSearchParams();
      formBody.append('username', authForm.username.trim());
      formBody.append('password', authForm.password);

      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
      });
      const loginData = await loginRes.json().catch(() => ({}));

      // Expired or suspended business: show the renewal screen instead of an error
      if (loginRes.status === 403 && isLockDetail(loginData.detail)) {
        setLockout({ ...loginData.detail, _username: authForm.username.trim() });
        setAuthForm((f) => ({ ...f, password: '' }));
        return;
      }
      if (!loginRes.ok) throw new Error(errorMessage(loginData, 'Login failed'));

      const biz = loginData.business_name || '';
      const days = loginData.days_remaining ?? null;
      const bill = loginData.billing ?? null;
      const stamp = Date.now();

      localStorage.setItem('nexus_token', loginData.access_token);
      localStorage.setItem('nexus_user', JSON.stringify(loginData.user));
      localStorage.setItem('nexus_business', biz);
      localStorage.setItem('nexus_days', JSON.stringify(days));
      localStorage.setItem('nexus_days_at', String(stamp));
      localStorage.setItem('nexus_billing', JSON.stringify(bill));

      setToken(loginData.access_token);
      setCurrentUser(loginData.user);
      setBusinessName(biz);
      setDaysRemaining(days);
      setDaysStamp(stamp);
      setBilling(bill);
      setAuthForm((f) => ({ ...f, password: '' }));
      setActiveTab(loginData.user?.role === 'super_admin' ? 'orgs' : 'pos');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Refresh the signed-in user from the server (also logs out on 401)
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiFetch('/auth/me')
      .then((u) => {
        if (cancelled) return;
        setCurrentUser(u);
        localStorage.setItem('nexus_user', JSON.stringify(u));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Load shops (and staff for admins) once signed in
  useEffect(() => {
    if (!token || !currentUser) return;
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, currentUser?.id, currentUser?.role, currentUser?.shop_id]);

  // Reload branch data when the branch changes
  useEffect(() => {
    if (!token || !selectedShopId) return;
    loadBranchData(selectedShopId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedShopId, token]);

  // Load the Z-report whenever its tab is opened or the branch changes
  useEffect(() => {
    if (!token || !selectedShopId || activeTab !== 'zreport') return;
    loadZReport(selectedShopId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedShopId, token]);

  // Load AI insights whenever that tab is opened or the branch changes
  useEffect(() => {
    if (!token || !selectedShopId || activeTab !== 'insights' || currentUser?.role !== 'admin') return;
    setInsights(null);
    loadInsights(selectedShopId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedShopId, token]);

  // Load the 7 / 30 day revenue & profit trend when Analytics opens, the branch changes or the range is toggled
  useEffect(() => {
    if (!token || !selectedShopId || activeTab !== 'analytics' || currentUser?.role !== 'admin') return;
    loadTrends(selectedShopId, trendDays);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedShopId, token, trendDays]);

  // Load the date-range sales & profit statement whenever the branch or either date changes
  useEffect(() => {
    if (!token || !selectedShopId || activeTab !== 'analytics' || currentUser?.role !== 'admin') return;
    loadReport(selectedShopId, startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedShopId, token, startDate, endDate]);

  // Transfers: default the source branch to the branch the admin is working in
  useEffect(() => {
    if (activeTab !== 'transfers' || roleNow !== 'admin' || shops.length === 0) return;
    setNewTransfer((t) => (t.from_shop_id ? t : { ...t, from_shop_id: String(selectedShopId || shops[0].id) }));
  }, [activeTab, roleNow, shops, selectedShopId]);

  // Transfers: load the products (with live stock) of the chosen source branch
  useEffect(() => {
    if (!token || activeTab !== 'transfers' || roleNow !== 'admin' || !newTransfer.from_shop_id) {
      setTransferProducts([]);
      return;
    }
    let cancelled = false;
    setTransferProductsLoading(true);
    apiFetch(`/products?shop_id=${newTransfer.from_shop_id}&page=1&limit=500`)
      .then((d) => {
        if (!cancelled) setTransferProducts(itemsOf(d));
      })
      .catch((err) => {
        if (cancelled) return;
        setTransferProducts([]);
        showToast(err.message, 'error');
      })
      .finally(() => {
        if (!cancelled) setTransferProductsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, token, roleNow, newTransfer.from_shop_id, transferTick]);

  const loadInitialData = async () => {
    // The platform owner has no shops or products: load the console data instead
    if (currentUser?.role === 'super_admin') {
      setActiveTab((t) => (t === 'orgs' || t === 'billing' ? t : 'orgs'));
      loadPlatformSettings();
      return;
    }
    // Cashiers always work in their own branch, even if the shop list can't load
    if (currentUser?.role === 'cashier' && currentUser.shop_id) setSelectedShopId(currentUser.shop_id);
    try {
      const shopData = itemsOf(await apiFetch('/shops?page=1&limit=100')); // header branch selector
      setShops(shopData);
      try {
        localStorage.setItem('nexus_cached_shops', JSON.stringify(shopData));
      } catch {
        /* storage full or unavailable */
      }
      if (currentUser?.role === 'cashier') {
        setSelectedShopId(currentUser.shop_id || null);
      } else if (shopData.length > 0) {
        setSelectedShopId((prev) => prev || shopData[0].id);
      }
    } catch (err) {
      if (isNetworkError(err)) {
        // Offline: fall back to the branch list saved on this device
        const cachedShops = readJSON('nexus_cached_shops');
        if (Array.isArray(cachedShops) && cachedShops.length > 0) {
          setShops(cachedShops);
          if (currentUser?.role === 'admin') setSelectedShopId((prev) => prev || cachedShops[0].id);
        }
        return;
      }
      showToast(err.message, 'error');
    }
  };

  const loadBranchData = async (shopId) => {
    // Offline (or the network drops mid-request): use the product list saved on this device
    const loadCachedProducts = () => {
      const cached = readJSON(productsCacheKey(shopId));
      if (Array.isArray(cached)) setProducts(cached);
      return Array.isArray(cached);
    };
    if (!navigator.onLine) {
      loadCachedProducts();
      return;
    }
    try {
      // Full product list (up to 500) keeps the POS grid, low-stock badge and offline cache instant
      const prodData = itemsOf(await apiFetch(`/products?shop_id=${shopId}&page=1&limit=500`));
      const visible = withPendingDeductions(prodData, shopId);
      setProducts(visible);
      try {
        localStorage.setItem(productsCacheKey(shopId), JSON.stringify(visible));
      } catch {
        /* storage full or unavailable */
      }
      if (currentUser?.role === 'admin') {
        setAnalytics(await apiFetch(`/analytics/summary?shop_id=${shopId}`));
        // Latest sales feed the best-seller and payment-split panels
        setSales(itemsOf(await apiFetch(`/sales?shop_id=${shopId}&page=1&limit=100`)));
      }
    } catch (err) {
      if (isNetworkError(err)) {
        if (!loadCachedProducts()) showToast('No internet and no saved products on this device yet.', 'error');
        return;
      }
      showToast(err.message, 'error');
    }
  };

  const loadZReport = async (shopId) => {
    setZLoading(true);
    try {
      setZReport(await apiFetch(`/analytics/daily-closing?shop_id=${shopId}`));
    } catch (err) {
      setZReport(null);
      showToast(err.message, 'error');
    } finally {
      setZLoading(false);
    }
  };

  /* ---------------- Trends + accounting statement ---------------- */
  const loadTrends = async (shopId, days) => {
    const id = ++trendSeq.current;
    setTrendsLoading(true);
    setTrendsError('');
    try {
      const d = await apiFetch(`/analytics/trends?shop_id=${shopId}&days=${days}`);
      if (id !== trendSeq.current) return;
      setTrends(normalizeTrends(d));
    } catch (err) {
      if (id !== trendSeq.current) return;
      setTrends([]);
      setTrendsError(isNetworkError(err) ? 'No internet connection. Reconnect to see trends.' : err.message);
    } finally {
      if (id === trendSeq.current) setTrendsLoading(false);
    }
  };

  const loadReport = async (shopId, start, end) => {
    if (!start || !end) return;
    if (start > end) {
      reportSeq.current += 1;
      setReport(null);
      setReportLoading(false);
      setReportError('The start date must be on or before the end date.');
      return;
    }
    const id = ++reportSeq.current;
    setReportLoading(true);
    setReportError('');
    try {
      const d = await apiFetch(
        `/reports/sales-summary?shop_id=${shopId}&start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`
      );
      if (id !== reportSeq.current) return;
      setReport(normalizeReport(d));
    } catch (err) {
      if (id !== reportSeq.current) return;
      setReport(null);
      setReportError(isNetworkError(err) ? 'No internet connection. Reconnect to run this report.' : err.message);
    } finally {
      if (id === reportSeq.current) setReportLoading(false);
    }
  };

  const handlePrintReport = () => {
    if (!report) return;
    // Scope the print stylesheet to this statement only (see <PrintStyles />)
    const cleanup = () => document.body.classList.remove('printing-report');
    document.body.classList.add('printing-report');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
  };

  const handleExportReportCSV = () => {
    if (!report) return;
    const shopName = report.shopName || activeShopName();
    const rows = [
      ['Sales & Profit Statement'],
      ['Business', businessName],
      ['Branch', shopName],
      ['Period', `${startDate} to ${endDate}`],
      ['Generated', new Date().toLocaleString()],
      [],
      ['Summary'],
      ['Gross Revenue (GHS)', r2(report.revenue)],
      ['Cost of Goods Sold (GHS)', r2(report.cogs)],
      ['Gross Profit (GHS)', r2(report.profit)],
      ['Profit Margin (%)', r2(report.margin)],
      ['Promo Discounts Given (GHS)', r2(report.discounts)],
      ['Total Orders', report.orders],
      [],
      ['Payment Method Breakdown'],
      ['Payment Method', 'Orders', 'Amount (GHS)'],
      ...report.payments.map((p) => [p.method, p.orders, r2(p.amount)]),
      [],
      ['Top-Selling Products'],
      ['Product', 'SKU', 'Units Sold', 'Revenue (GHS)', 'Gross Profit (GHS)'],
      ...report.top.map((p) => [p.name, p.sku, p.qty, r2(p.revenue), r2(p.profit)]),
    ];
    downloadCSV(`sales-report_${safeFile(shopName)}_${startDate}_to_${endDate}.csv`, rows);
    showToast('Report exported as CSV.');
  };

  // Name of the branch currently selected (the shell below also derives activeShop; this is for handlers)
  const activeShopName = () => shops.find((s) => s.id === selectedShopId)?.name || '';

  /* ---------------- Cart helpers ---------------- */
  const addToCart = (product) => {
    if (product.stock_qty <= 0) {
      showToast(`${product.name} is out of stock.`, 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) {
          showToast(`Only ${product.stock_qty} units of ${product.name} in stock.`, 'error');
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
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

  const cartTotal = cart.reduce((sum, item) => sum + effPrice(item.product) * item.quantity, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const tenderedNum = tendered === '' ? null : Number(tendered);
  const changeDue = paymentMethod === 'Cash' && tenderedNum !== null ? tenderedNum - cartTotal : null;
  const shortfall = changeDue !== null && changeDue < -0.0001;

  const handleCheckout = async () => {
    if (!selectedShopId || cart.length === 0 || checkoutLoading || shortfall) return;
    setCheckoutLoading(true);
    const payload = {
      shop_id: selectedShopId,
      payment_method: paymentMethod,
      idempotency_key: crypto.randomUUID(),
      items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
    };
    try {
      if (!navigator.onLine) throw new TypeError('offline');
      const sale = await apiFetch('/sales', { method: 'POST', body: JSON.stringify(payload) });
      setReceiptMeta({
        cashier: currentUser?.full_name,
        tendered: paymentMethod === 'Cash' ? tenderedNum : null,
      });
      setCart([]);
      setTendered('');
      setCartOpen(false);
      setReceiptModalSale(sale);
      showToast(`Sale completed: ${sale.receipt_number}`);
      await loadBranchData(selectedShopId);
    } catch (err) {
      if (isNetworkError(err)) {
        queueOfflineSale(payload); // no connection: keep selling, sync later
      } else {
        showToast(err.message, 'error');
      }
    } finally {
      setCheckoutLoading(false);
    }
  };

  const closeReceipt = () => {
    setReceiptModalSale(null);
    setReceiptMeta(null);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };

  // Barcode scanners type the SKU and press Enter
  const handleBarcodeEnter = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const raw = searchQuery.trim();
    if (!raw) return;
    const q = raw.toLowerCase();
    const exact = products.find((p) => p.sku.toLowerCase() === q);
    if (exact) {
      addToCart(exact);
      setSearchQuery('');
      return;
    }
    if (filteredProducts.length === 1) {
      addToCart(filteredProducts[0]);
      setSearchQuery('');
      return;
    }
    if (filteredProducts.length === 0) {
      showToast(`No item matches "${raw}" in this branch.`, 'error');
    }
  };

  // Connectivity: flush the offline queue the moment the internet returns
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncOfflineSales();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  });

  // Also retry after sign-in and every 30s (the 'online' event is unreliable on mobile networks)
  useEffect(() => {
    if (!token) return;
    syncOfflineSales();
    const id = setInterval(() => syncOfflineSales(), 30000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, currentUser?.id]);

  // Keyboard: F2 focus scanner, F9 charge, Esc closes drawers
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setCartOpen(false);
        setEditModal(null);
        setDeleteModal(null);
        setOnboardOpen(false);
        setExtendModal(null);
        setPwModal(null);
      }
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

  /* ---------------- Admin actions ---------------- */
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
          cost_price: Number(newProduct.cost_price) || 0,
          stock_qty: Number(newProduct.stock_qty),
          min_stock: Number(newProduct.min_stock),
          ...promoPayload(newProduct),
        }),
      });
      setNewProduct({
        sku: '',
        name: '',
        category: 'General',
        price: '',
        cost_price: '0',
        stock_qty: '',
        min_stock: 5,
        discount_percent: '0',
        promo_expires_at: '',
        expiry_date: '',
      });
      showToast('Product added to branch inventory.');
      setProdPage(1);
      prodList.reload();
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
      prodList.reload();
      loadBranchData(selectedShopId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  /* ---------------- Inter-branch stock transfers ---------------- */
  const transferProduct = transferProducts.find((p) => String(p.id) === String(newTransfer.product_id));

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (transferSaving) return;
    const from = Number(newTransfer.from_shop_id);
    const to = Number(newTransfer.to_shop_id);
    const pid = Number(newTransfer.product_id);
    const qty = Number(newTransfer.quantity);

    if (!from || !to) {
      setTransferError('Choose both a source and a destination branch.');
      return;
    }
    if (from === to) {
      setTransferError('The source and destination branches must be different.');
      return;
    }
    if (!pid || !transferProduct) {
      setTransferError('Choose the product to transfer.');
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      setTransferError('Enter a whole number of units (1 or more).');
      return;
    }
    if (qty > transferProduct.stock_qty) {
      setTransferError(`Only ${transferProduct.stock_qty} unit${transferProduct.stock_qty === 1 ? '' : 's'} available in the source branch.`);
      return;
    }

    setTransferError('');
    setTransferSaving(true);
    try {
      const created = await apiFetch('/transfers', {
        method: 'POST',
        body: JSON.stringify({
          from_shop_id: from,
          to_shop_id: to,
          product_id: pid,
          quantity: qty,
          notes: newTransfer.notes.trim(),
        }),
      });
      setNewTransfer((t) => ({ ...t, product_id: '', quantity: '', notes: '' }));
      showToast(
        `Transferred ${qty} × ${transferProduct.name}${created?.transfer_reference ? ` (${created.transfer_reference})` : ''}.`
      );
      setTransfersPage(1);
      transferList.reload();
      setTransferTick((n) => n + 1); // refresh the source branch stock shown in the form
      if (selectedShopId) loadBranchData(selectedShopId);
    } catch (err) {
      setTransferError(
        isNetworkError(err) ? 'No internet connection. Stock transfers can only be made while online.' : err.message
      );
    } finally {
      setTransferSaving(false);
    }
  };

  /* ---------------- Super admin actions ---------------- */
  const reloadOrgs = () => {
    orgList.reload();
    orgStatsList.reload();
  };

  const loadPlatformSettings = async () => {
    try {
      setSettingsForm(toSettingsForm(await apiFetch('/super/settings')));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleOnboardOrg = async (e) => {
    e.preventDefault();
    if (onboardSaving) return;
    setOnboardError('');
    setOnboardSaving(true);
    try {
      const created = await apiFetch('/super/organizations', {
        method: 'POST',
        body: JSON.stringify({
          business_name: onboardForm.business_name.trim(),
          owner_phone: onboardForm.owner_phone.trim(),
          plan_name: onboardForm.plan_name.trim() || 'Standard',
          max_shops: parseInt(onboardForm.max_shops, 10) || 1,
          initial_days: parseInt(onboardForm.initial_days, 10) || 30,
          owner_full_name: onboardForm.owner_full_name.trim(),
          username: onboardForm.username.trim(),
          password: onboardForm.password,
        }),
      });
      setOrgSearch('');
      setOrgPage(1);
      reloadOrgs();
      setOnboardOpen(false);
      setOnboardForm(EMPTY_ONBOARD);
      showToast(`${created.business_name} onboarded. Give the owner their admin login.`);
    } catch (err) {
      setOnboardError(err.message);
    } finally {
      setOnboardSaving(false);
    }
  };

  const handleExtendSubmit = async (e) => {
    e.preventDefault();
    if (!extendModal || extendSaving) return;
    const days =
      extendModal.preset === 'custom' ? parseInt(extendModal.custom, 10) : parseInt(extendModal.preset, 10);
    if (!days || days < 1) {
      setExtendError('Enter a number of days (1 or more).');
      return;
    }
    setExtendError('');
    setExtendSaving(true);
    try {
      const body = { days_to_add: days };
      if (extendModal.max_shops !== '') body.max_shops = parseInt(extendModal.max_shops, 10);
      const updated = await apiFetch(`/super/organizations/${extendModal.org.id}/extend`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      reloadOrgs();
      setExtendModal(null);
      showToast(`${updated.business_name} extended by ${days} day${days === 1 ? '' : 's'}.`);
    } catch (err) {
      setExtendError(err.message);
    } finally {
      setExtendSaving(false);
    }
  };

  const handleToggleOrg = async (org) => {
    if (
      org.is_active &&
      !window.confirm(`Lock ${org.business_name}? Their staff cannot sign in until you unlock or extend them.`)
    ) {
      return;
    }
    try {
      const updated = await apiFetch(`/super/organizations/${org.id}/toggle-active`, { method: 'PATCH' });
      reloadOrgs();
      showToast(updated.is_active ? `${updated.business_name} unlocked.` : `${updated.business_name} locked.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteOrg = async (org) => {
    if (
      !window.confirm(
        `Permanently delete ${org.business_name} and all its branches, products, staff, and sales? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/super/organizations/${org.id}`, { method: 'DELETE' }); // 204 No Content
      reloadOrgs();
      showToast(`${org.business_name} deleted.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openPasswordModal = (mode, target = null) => {
    setPwError('');
    setPwModal({ mode, target, current_password: '', new_password: '', confirm: '' });
    setSidebarOpen(false);
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!pwModal || pwSaving) return;
    if (pwModal.new_password.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (pwModal.new_password !== pwModal.confirm) {
      setPwError('The new passwords do not match.');
      return;
    }
    setPwError('');
    setPwSaving(true);
    try {
      if (pwModal.mode === 'self') {
        // Direct call so a wrong current password (401) shows here instead of signing the user out
        const res = await fetch(`${API_BASE}/auth/change-password`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            current_password: pwModal.current_password,
            new_password: pwModal.new_password,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && isLockDetail(data.detail)) {
          setPwModal(null);
          setLockout(data.detail);
          return;
        }
        if (!res.ok) {
          throw new Error(
            errorMessage(data, res.status === 401 ? 'Current password is incorrect.' : 'Could not change password')
          );
        }
        setPwModal(null);
        showToast('Your password has been changed.');
        return;
      }

      const isOrg = pwModal.mode === 'org';
      await apiFetch(
        isOrg
          ? `/super/organizations/${pwModal.target.id}/reset-owner-password`
          : `/users/${pwModal.target.id}/reset-password`,
        { method: 'PATCH', body: JSON.stringify({ new_password: pwModal.new_password }) }
      );
      const who = isOrg ? `${pwModal.target.business_name}'s owner` : pwModal.target.full_name;
      setPwModal(null);
      showToast(`Password reset for ${who}.`);
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settingsForm || settingsSaving) return;
    setSettingsSaving(true);
    try {
      const saved = await apiFetch('/super/settings', {
        method: 'PUT',
        body: JSON.stringify({
          momo_number: settingsForm.momo_number.trim(),
          momo_name: settingsForm.momo_name.trim(),
          support_whatsapp: settingsForm.support_whatsapp.replace(/\D/g, ''),
          monthly_price_ghs: Number(settingsForm.monthly_price_ghs),
          grace_period_days: parseInt(settingsForm.grace_period_days, 10),
        }),
      });
      setSettingsForm(toSettingsForm(saved));
      showToast('Billing settings saved.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  const copyText = (key, value) => {
    navigator.clipboard?.writeText(String(value)).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };

  /* ---------------- AI Retail Insights ---------------- */
  const loadInsights = async (shopId) => {
    setInsightsLoading(true);
    setInsightsError('');
    try {
      setInsights(await apiFetch(`/analytics/insights?shop_id=${shopId}`));
    } catch (err) {
      setInsightsError(err.message);
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleApplyMarkdown = async (item) => {
    if (markdownBusy) return;
    setMarkdownBusy(item.product_id);
    try {
      await apiFetch(
        `/products/${item.product_id}/apply-markdown?discount_percent=${encodeURIComponent(
          item.suggested_markdown_percent
        )}`,
        { method: 'POST' }
      );
      showToast(`${Number(item.suggested_markdown_percent)}% markdown applied to ${item.name}.`);
      await Promise.all([loadInsights(selectedShopId), loadBranchData(selectedShopId)]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setMarkdownBusy(null);
    }
  };

  /* ---------------- Offline-first sales queue ---------------- */
  const persistQueue = (queue) => {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    setOfflineQueue(queue);
  };

  const queueOfflineSale = (payload) => {
    const now = new Date();
    const localId = `OFFLINE-${now.getTime()}`;

    // Save the sale on this device first; if that fails, keep the cart so nothing is lost
    try {
      persistQueue([...offlineQueue, { local_id: localId, payload, queued_at: now.toISOString() }]);
    } catch {
      showToast('No internet, and this device could not save the sale. Please try again.', 'error');
      return;
    }

    // Local receipt, printable right away
    const items = cart.map((c, i) => {
      const base = Number(c.product.price) || 0;
      const eff = effPrice(c.product);
      return {
        id: `${localId}-${i}`,
        product_id: c.product.id,
        product_name: c.product.name,
        quantity: c.quantity,
        unit_price: eff,
        discount_amount: Math.max(0, base - eff) * c.quantity,
      };
    });
    const localSale = {
      id: localId,
      receipt_number: localId,
      payment_method: paymentMethod,
      total_amount: cartTotal,
      created_at: now.toISOString(),
      items,
      offline: true,
    };

    // Optimistic stock deduction, on screen and in the saved product cache
    const updated = products.map((pr) => {
      const line = cart.find((c) => c.product.id === pr.id);
      return line ? { ...pr, stock_qty: Math.max(0, pr.stock_qty - line.quantity) } : pr;
    });
    setProducts(updated);
    try {
      localStorage.setItem(productsCacheKey(selectedShopId), JSON.stringify(updated));
    } catch {
      /* storage full or unavailable */
    }

    setReceiptMeta({
      cashier: currentUser?.full_name,
      tendered: paymentMethod === 'Cash' ? tenderedNum : null,
    });
    setCart([]);
    setTendered('');
    setCartOpen(false);
    setReceiptModalSale(localSale);
    showToast('No internet: sale saved on this device and will sync automatically.');
  };

  const syncOfflineSales = async ({ retryFailed = false } = {}) => {
    if (syncingRef.current || !token || !navigator.onLine) return;
    let queue = readJSON(OFFLINE_QUEUE_KEY) || [];
    if (retryFailed) queue = queue.map(({ error, ...rest }) => rest);
    const pending = queue.filter((e) => !e.error);
    if (pending.length === 0) {
      if (retryFailed) {
        try {
          persistQueue(queue);
        } catch {
          /* ignore */
        }
      }
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    let synced = 0;
    try {
      for (const entry of pending) {
        try {
          await apiFetch('/sales', { method: 'POST', body: JSON.stringify(entry.payload) });
          queue = queue.filter((e) => e.local_id !== entry.local_id);
          synced += 1;
        } catch (err) {
          // Still offline, signed out, or locked: stop and try again later
          if (isNetworkError(err) || err.status === 401 || err.status === 403) break;
          // The server refused this sale (e.g. not enough stock): keep it, flag it, carry on
          queue = queue.map((e) => (e.local_id === entry.local_id ? { ...e, error: err.message } : e));
        }
        try {
          persistQueue(queue);
        } catch {
          /* ignore */
        }
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }

    if (synced > 0) {
      showToast(`${synced} offline sale${synced === 1 ? '' : 's'} synced.`);
      if (shopRef.current) loadBranchData(shopRef.current);
    }
    const failed = queue.filter((e) => e.error);
    if (failed.length > 0) {
      showToast(`${failed.length} offline sale${failed.length === 1 ? '' : 's'} could not sync: ${failed[0].error}`, 'error');
    }
  };

  const discardFailedSales = () => {
    const failed = offlineQueue.filter((e) => e.error);
    if (failed.length === 0) return;
    if (
      !window.confirm(
        `Discard ${failed.length} offline sale${failed.length === 1 ? '' : 's'} that the server rejected? These sales will not be recorded.`
      )
    ) {
      return;
    }
    try {
      persistQueue(offlineQueue.filter((e) => !e.error));
    } catch {
      /* ignore */
    }
  };

  const openEditModal = (p) => {
    setEditError('');
    setEditModal({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category || '',
      price: String(p.price),
      cost_price: String(Number(p.cost_price) || 0),
      stock_qty: String(p.stock_qty),
      min_stock: String(p.min_stock),
      discount_percent: String(Number(p.discount_percent) || 0),
      promo_expires_at: toLocalInput(p.promo_expires_at),
      expiry_date: p.expiry_date || '',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editModal || editSaving) return;
    setEditError('');
    setEditSaving(true);
    try {
      const body = {
        sku: editModal.sku.trim(),
        name: editModal.name.trim(),
        category: editModal.category.trim() || 'General',
        price: Number(editModal.price),
        cost_price: Number(editModal.cost_price) || 0,
        stock_qty: parseInt(editModal.stock_qty, 10),
        min_stock: parseInt(editModal.min_stock, 10),
        ...promoPayload(editModal),
      };
      const updated = await apiFetch(`/products/${editModal.id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });

      // Update the list right away (the low-stock badge is derived from it)
      const existing = products.find((pr) => pr.id === editModal.id) || {};
      const merged = { ...existing, ...body, ...(updated && updated.id ? updated : {}) };
      setProducts((prev) => prev.map((pr) => (pr.id === merged.id ? merged : pr)));

      // Keep any open sale in step with the new price / stock
      setCart((prev) =>
        prev
          .map((item) =>
            item.product.id === merged.id
              ? { ...item, product: merged, quantity: Math.min(item.quantity, Math.max(merged.stock_qty, 0)) }
              : item
          )
          .filter((item) => item.quantity > 0)
      );

      setEditModal(null);
      showToast('Product updated.');
      prodList.reload();
      loadBranchData(selectedShopId); // refresh server-side analytics in the background
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal || deleteLoading) return;
    setDeleteError('');
    setDeleteLoading(true);
    try {
      await apiFetch(`/products/${deleteModal.id}`, { method: 'DELETE' }); // 204 No Content
      const removedId = deleteModal.id;
      const removedName = deleteModal.name;
      setProducts((prev) => prev.filter((pr) => pr.id !== removedId));
      setCart((prev) => prev.filter((item) => item.product.id !== removedId));
      setDeleteModal(null);
      showToast(`"${removedName}" deleted.`);
      prodList.reload();
      loadBranchData(selectedShopId);
    } catch (err) {
      setDeleteError(err.message); // e.g. 400: product is linked to past sales
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleCreateShop = async (e) => {
    e.preventDefault();
    try {
      const created = await apiFetch('/shops', {
        method: 'POST',
        body: JSON.stringify({ name: newShop.name, location: newShop.location, status: 'Active' }),
      });
      setNewShop({ name: '', location: '', status: 'Active' });
      showToast(`Branch "${created.name}" created.`);
      setShops(itemsOf(await apiFetch('/shops?page=1&limit=100')));
      shopsList.reload();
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
      staffList.reload();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleStaff = async (userId) => {
    try {
      await apiFetch(`/users/${userId}/toggle-active`, { method: 'PATCH' });
      staffList.reload();
      showToast('Staff access updated.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  /* ---------------- Derived data (hooks stay above the early return) ---------------- */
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

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock_qty <= p.min_stock).length,
    [products]
  );

  const topItems = useMemo(() => {
    const map = {};
    sales.forEach((s) =>
      s.items.forEach((i) => {
        const row = (map[i.product_name] ||= { name: i.product_name, qty: 0, revenue: 0 });
        row.qty += i.quantity;
        row.revenue += Number(i.unit_price) * i.quantity;
      })
    );
    return Object.values(map)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [sales]);

  const trendTotals = useMemo(() => {
    const rows = trends || [];
    return {
      revenue: rows.reduce((s, d) => s + d.revenue, 0),
      profit: rows.reduce((s, d) => s + d.profit, 0),
      orders: rows.reduce((s, d) => s + d.orders, 0),
    };
  }, [trends]);

  /* ================= SUBSCRIPTION LOCKED / RENEWAL REQUIRED ================= */
  if (lockout) {
    const biz = lockout.business_name || businessName || '';
    const reference = biz || lockout._username || '';
    const suspended = lockout.code === 'ACCOUNT_SUSPENDED';
    const waLink = lockout.support_whatsapp
      ? buildWhatsAppLink(
          lockout.support_whatsapp,
          renewalMessage(reference, lockout.momo_number, lockout.momo_name, lockout.monthly_price_ghs)
        )
      : null;
    return (
      <div className="min-h-dvh bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className={`${card} w-full max-w-lg p-6 sm:p-8 shadow-2xl shadow-black/40`}>
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300 shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-rose-300">
                {suspended ? 'Account suspended' : 'Subscription expired'}
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">Renewal required</h1>
              {biz && <p className="text-sm font-semibold text-slate-200 mt-0.5 break-words">{biz}</p>}
            </div>
          </div>

          <p className="mt-4 text-sm text-slate-300 leading-relaxed">
            {lockout.message || 'Your subscription needs to be renewed to continue using NexusPOS.'}
          </p>

          <div className="mt-5 rounded-2xl bg-slate-950 border border-slate-800 divide-y divide-slate-800">
            <div className="px-4 py-3 text-xs font-semibold text-slate-400">Pay by Mobile Money</div>
            {[
              { key: 'number', label: 'MoMo number', value: lockout.momo_number, copy: true, mono: true },
              { key: 'name', label: 'Account name', value: lockout.momo_name },
              { key: 'rate', label: 'Monthly rate', value: formatGHS(lockout.monthly_price_ghs), strong: true },
              { key: 'ref', label: 'Reference', value: reference },
            ].map((row) => (
              <div key={row.key} className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-sm text-slate-400 shrink-0">{row.label}</span>
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-sm text-right break-words min-w-0 ${row.mono ? 'font-mono' : ''} ${
                      row.strong ? 'text-lg font-extrabold text-emerald-400' : 'font-semibold text-white'
                    }`}
                  >
                    {row.value || '—'}
                  </span>
                  {row.copy && row.value && (
                    <button
                      type="button"
                      onClick={() => copyText(row.key, row.value)}
                      aria-label={`Copy ${row.label}`}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                    >
                      <Copy className="w-3.5 h-3.5" /> {copied === row.key ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Use the business name as the payment reference so your payment can be matched quickly.
          </p>

          <div className="mt-5 space-y-2.5">
            {waLink && (
              <a href={waLink} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} w-full`}>
                <MessageCircle className="w-4 h-4" /> Confirm payment on WhatsApp
              </a>
            )}
            <button type="button" onClick={handleLogout} className={`${btnGhost} w-full min-h-11`}>
              <LogOut className="w-4 h-4" /> Back to login / Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ================= SIGN IN ================= */
  if (!token || !currentUser) {
       if (!showLoginScreen) {
      return (
        <LandingPage
          onLoginSuccess={applyLoginSession}
          onOpenLoginModal={() => setShowLoginScreen(true)}
        />
      );
    }
    return (
      <div className="min-h-dvh bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className={`${card} w-full max-w-md p-6 sm:p-8 shadow-2xl shadow-black/40`}>
           <button
            type="button"
            onClick={() => setShowLoginScreen(false)}
            className="mb-5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
          >
            ← Back to NexusPOS Website
          </button>
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white">NexusPOS</h1>
              <p className="text-xs text-slate-400">Multi-branch retail & inventory</p>
            </div>
          </div>

          <h2 className="text-lg font-bold text-white">Staff & Owner Sign In</h2>
          <p className="text-sm text-slate-400 mt-0.5 mb-5">Use the username and password given to you.</p>

          {authError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <Field label="Username">
              <input
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                value={authForm.username}
                onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Password">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className={inputCls}
              />
            </Field>
            <button type="submit" disabled={authLoading} className={`${btnPrimary} w-full`}>
              <Lock className="w-4 h-4" />
              {authLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-slate-800 text-xs text-slate-500 text-center">
            Need an account for your shop? Contact NexusPOS Platform Support
          </p>
        </div>
      </div>
    );
  }

  /* ================= SIGNED-IN SHELL ================= */
  const isSuper = currentUser.role === 'super_admin';
  const isAdmin = currentUser.role === 'admin';
  const activeShop = shops.find((s) => s.id === selectedShopId);

  // Days left, kept current between logins (server value minus time since login)
  const liveDays =
    !isSuper && daysRemaining !== null && daysRemaining !== undefined
      ? Math.ceil(daysRemaining - (Date.now() - daysStamp) / 86400000)
      : null;

  const pendingCount = offlineQueue.filter((e) => !e.error).length;
  const failedCount = offlineQueue.length - pendingCount;

  const statRows = orgStatsList.data.items;
  const orgStats = {
    total: orgStatsList.data.total || statRows.length,
    active: statRows.filter((o) => o.is_active && o.days_remaining > 0).length,
    expiring: statRows.filter((o) => o.is_active && o.days_remaining > 0 && o.days_remaining <= 5).length,
    locked: statRows.filter((o) => !o.is_active || o.days_remaining <= 0).length,
  };

  const navItems = isSuper
    ? [
        { id: 'orgs', icon: Building2 },
        { id: 'billing', icon: Settings },
      ]
    : isAdmin
    ? [
        { id: 'pos', icon: ShoppingCart },
        { id: 'zreport', icon: ClipboardCheck },
        { id: 'analytics', icon: BarChart3 },
        { id: 'insights', icon: Sparkles },
        { id: 'inventory', icon: Package, badge: lowStockCount },
        { id: 'transfers', icon: ArrowLeftRight },
        { id: 'sales', icon: Receipt },
        { id: 'shops', icon: Store },
        { id: 'staff', icon: Users },
      ]
    : [
        { id: 'pos', icon: ShoppingCart },
        { id: 'zreport', icon: ClipboardCheck },
        { id: 'sales', icon: Receipt },
      ];

  const goTo = (id) => {
    setActiveTab(id);
    setSidebarOpen(false);
  };

  const zRows = zReport?.breakdown || [];
  const zRevenue = Number(zReport?.total_revenue || 0);
  const cashRow = zRows.find((r) => String(r.payment_method).toLowerCase() === 'cash');

  const paymentSplit = (() => {
    const map = {};
    sales.forEach((s) => {
      map[s.payment_method] = (map[s.payment_method] || 0) + Number(s.total_amount);
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .map(([method, amount]) => ({ method, amount, pct: total ? (amount / total) * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount);
  })();

  const stockValue = products.reduce((sum, p) => sum + Number(p.price) * p.stock_qty, 0);

  /* ---------------- Cart panel (shared by desktop column + mobile drawer) ---------------- */
  const renderCart = (inDrawer = false) => (
    <div
      className={`flex flex-col min-h-0 bg-slate-900 border border-slate-800 overflow-hidden ${
        inDrawer ? 'rounded-t-3xl max-h-[92dvh] border-b-0' : 'rounded-2xl max-h-[calc(100dvh-7rem)]'
      }`}
    >
      {inDrawer && <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-700 shrink-0" />}
      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShoppingCart className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <h3 className="font-bold text-white leading-tight">Current order</h3>
            <p className="text-xs text-slate-500">
              {cartCount === 0 ? 'No items yet' : `${cartCount} item${cartCount === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <button
              onClick={() => {
                setCart([]);
                setTendered('');
              }}
              className={`${btnGhost} text-rose-300`}
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
          {inDrawer && (
            <button onClick={() => setCartOpen(false)} aria-label="Close order" className={`${btnGhost} px-2.5`}>
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-24 overflow-y-auto thin-scroll border-y border-slate-800">
        {cart.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            Tap an item or scan a barcode to start a sale.
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {cart.map(({ product, quantity }) => (
              <li key={product.id} className="px-4 sm:px-5 py-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white truncate">{product.name}</div>
                  <div className="text-xs text-slate-500">
                    {hasPromo(product) && <span className="line-through mr-1.5">{formatGHS(product.price)}</span>}
                    {formatGHS(effPrice(product))} each
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    aria-label={`Remove one ${product.name}`}
                    onClick={() => updateCartQty(product.id, -1)}
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-7 text-center text-sm font-bold">{quantity}</span>
                  <button
                    aria-label={`Add one ${product.name}`}
                    onClick={() => updateCartQty(product.id, 1)}
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="w-[5.5rem] text-right text-sm font-bold text-white shrink-0">
                  {formatGHS(effPrice(product) * quantity)}
                </div>
                <button
                  aria-label={`Remove ${product.name} from order`}
                  onClick={() => updateCartQty(product.id, -quantity)}
                  className="p-1 text-slate-500 hover:text-rose-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="px-4 sm:px-5 py-4 space-y-3.5 shrink-0 overflow-y-auto thin-scroll max-h-[62%]">
        <div>
          <div className="text-xs font-medium text-slate-400 mb-1.5">Payment method</div>
          <div className="grid grid-cols-3 gap-2">
            {PAYMENT_METHODS.map(({ id, icon: Icon, dot }) => {
              const active = paymentMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaymentMethod(id)}
                  aria-pressed={active}
                  className={`relative flex flex-col items-center gap-1 px-1 py-2.5 min-h-14 rounded-xl border text-[11px] font-semibold leading-tight text-center transition ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <span className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${dot}`} />
                  <Icon className="w-4 h-4" />
                  {id}
                </button>
              );
            })}
          </div>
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
                aria-label="Cash received"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                className={inputCls}
              />
              <button type="button" onClick={() => setTendered(cartTotal.toFixed(2))} className={`${btnGhost} shrink-0`}>
                Exact
              </button>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {QUICK_CASH.map((n) => (
                <button key={n} type="button" onClick={() => setTendered(String(n))} className={`${btnGhost} px-3`}>
                  {n}
                </button>
              ))}
            </div>
            {changeDue !== null && (
              <div
                className={`flex items-center justify-between text-sm font-semibold px-3 py-2 rounded-lg ${
                  shortfall ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/10 text-emerald-300'
                }`}
              >
                <span>{shortfall ? 'Still to pay' : 'Change due'}</span>
                <span>{formatGHS(Math.abs(changeDue))}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-end justify-between pt-1">
          <span className="text-sm font-medium text-slate-400">Total</span>
          <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-emerald-400">
            {formatGHS(cartTotal)}
          </span>
        </div>

        <button
          disabled={cart.length === 0 || checkoutLoading || shortfall}
          onClick={handleCheckout}
          className={`${btnPrimary} w-full min-h-12 text-base`}
        >
          {checkoutLoading ? 'Processing…' : `Charge ${formatGHS(cartTotal)}`}
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-dvh bg-slate-950 text-slate-100 flex overflow-hidden tabular-nums">
      <PrintStyles />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed top-3 inset-x-3 sm:inset-x-auto sm:right-4 sm:top-4 z-[80] px-4 py-3 rounded-xl border text-sm font-medium shadow-xl flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
              : 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Sidebar backdrop (mobile / tablet) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar: fixed on lg+, slide-over drawer below */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] lg:static lg:z-auto lg:w-64 lg:max-w-none shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col justify-between p-4 transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
        aria-label="Main navigation"
      >
        <div className="min-h-0 overflow-y-auto thin-scroll">
          <div className="flex items-center justify-between gap-3 px-2 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-white tracking-tight leading-tight">NexusPOS</div>
                <div className="text-[11px] text-emerald-400 font-medium">Connected to server</div>
              </div>
            </div>
            <button
              className="lg:hidden p-2 -mr-2 text-slate-400 hover:text-white"
              aria-label="Close menu"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {businessName && (
            <div className="mx-1 mb-5 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] font-medium text-slate-500">Business</div>
              <div className="text-sm font-bold text-white leading-snug break-words">{businessName}</div>
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => goTo(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 min-h-11 rounded-xl text-sm font-semibold transition ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 border border-transparent hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="flex-1 text-left">{TAB_TITLES[item.id]}</span>
                  {item.badge > 0 && (
                    <span
                      title={`${item.badge} item${item.badge === 1 ? '' : 's'} at or below minimum stock`}
                      className="min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full text-[11px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40"
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 mt-4 border-t border-slate-800 space-y-3 shrink-0">
          <div className="px-2 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-emerald-400">
              {isAdmin || isSuper ? <ShieldCheck className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{currentUser.full_name}</div>
              <div className="text-[11px] text-slate-400 capitalize">{currentUser.role.replace('_', ' ')}</div>
            </div>
          </div>
          <button onClick={() => openPasswordModal('self')} className={`${btnGhost} w-full`}>
            <Key className="w-4 h-4" /> Change password
          </button>
          <button onClick={handleLogout} className={`${btnGhost} w-full hover:text-rose-300`}>
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top header */}
        <header className="shrink-0 h-16 px-3 sm:px-6 flex items-center gap-3 bg-slate-950/90 backdrop-blur border-b border-slate-800 z-30">
          <button
            className="lg:hidden w-11 h-11 -ml-1 rounded-xl flex items-center justify-center text-slate-300 hover:bg-slate-800/70"
            aria-label="Open menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="w-5 h-5" />
            {isAdmin && lowStockCount > 0 && (
              <span className="absolute ml-5 -mt-4 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-slate-950" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="text-sm sm:text-base font-bold text-white truncate">{TAB_TITLES[activeTab]}</div>
            <div className="text-[11px] sm:text-xs text-slate-500 truncate">
              {isSuper
                ? 'Platform owner console'
                : activeShop
                ? `${activeShop.name} · ${activeShop.location}`
                : 'No branch selected'}
            </div>
          </div>

          {!isSuper && (offlineQueue.length > 0 || !isOnline) && (
            <div className="flex items-center gap-2 shrink-0">
              <span
                title={failedCount > 0 ? offlineQueue.find((e) => e.error)?.error : undefined}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-9 rounded-full text-xs font-semibold bg-amber-400/15 text-amber-300 border border-amber-400/40"
              >
                {isOnline ? (
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                ) : (
                  <WifiOff className="w-3.5 h-3.5" />
                )}
                {pendingCount > 0 ? (
                  <>
                    <span className="hidden sm:inline">
                      {pendingCount} Offline Sale{pendingCount === 1 ? '' : 's'} Pending Sync
                    </span>
                    <span className="sm:hidden">{pendingCount} pending</span>
                  </>
                ) : failedCount > 0 ? (
                  <span>
                    {failedCount} failed sale{failedCount === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span>Offline</span>
                )}
              </span>
              {offlineQueue.length > 0 && (
                <button
                  onClick={() => syncOfflineSales({ retryFailed: true })}
                  disabled={syncing || !isOnline}
                  className={`${btnGhost} min-h-9 px-2.5 text-xs`}
                >
                  Sync Now
                </button>
              )}
              {failedCount > 0 && (
                <button onClick={discardFailedSales} className={`${btnGhost} min-h-9 px-2.5 text-xs text-rose-300`}>
                  Discard failed
                </button>
              )}
            </div>
          )}

          {isSuper ? null : isAdmin ? (
            shops.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <Store className="w-4 h-4 text-slate-500 hidden sm:block" />
                <select
                  aria-label="Active branch"
                  value={selectedShopId || ''}
                  onChange={(e) => {
                    setSelectedShopId(Number(e.target.value));
                    setCart([]);
                    setCategory('All');
                  }}
                  className="max-w-[9.5rem] sm:max-w-56 px-3 py-2 min-h-10 bg-slate-900 border border-slate-800 rounded-xl text-sm font-medium text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25"
                >
                  {shops.map((shop) => (
                    <option key={shop.id} value={shop.id}>
                      {shop.name}
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            <Pill tone="info">{activeShop?.name || 'Unassigned'}</Pill>
          )}
        </header>

        {/* Subscription countdown reminder (admins & cashiers) */}
        {liveDays !== null && liveDays <= 5 && (
          <div
            role="alert"
            className={`shrink-0 px-3 sm:px-6 py-3 border-b flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 text-sm ${
              liveDays <= 0
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-100'
                : 'bg-amber-400/15 border-amber-400/40 text-amber-100'
            }`}
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-0">
              {liveDays <= 0 ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
              ) : (
                <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              )}
              <p className="leading-snug">
                {liveDays <= 0
                  ? `Grace Period Active: Subscription expired! Pay via MoMo (${billing?.momo_number || '—'} - ${
                      billing?.momo_name || '—'
                    }) immediately to avoid automatic lockout.`
                  : `Reminder: Your subscription expires in ${liveDays} day(s). Send ${formatGHS(
                      billing?.monthly_price_ghs
                    )} to ${billing?.momo_number || '—'} (${billing?.momo_name || '—'}) to renew.`}
              </p>
            </div>
            {billing?.support_whatsapp && (
              <a
                href={buildWhatsAppLink(
                  billing.support_whatsapp,
                  renewalMessage(businessName, billing.momo_number, billing.momo_name, billing.monthly_price_ghs)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className={`${btnGhost} shrink-0 self-start sm:self-auto`}
              >
                <MessageCircle className="w-4 h-4" /> Renew on WhatsApp
              </a>
            )}
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 overflow-y-auto thin-scroll p-3 sm:p-6">
          {!isSuper && shops.length === 0 && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-200 text-sm">
              {isAdmin
                ? 'No branches yet. Open Branch Stores and create your first shop to start selling.'
                : 'No branch is assigned to your account. Ask the owner to assign one.'}
            </div>
          )}

          {/* ===== AI RETAIL INSIGHTS ===== */}
          {activeTab === 'insights' && isAdmin && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle
                title="AI Retail Insights"
                sub={`Demand forecast, clearance and buying patterns for ${activeShop?.name || 'this branch'}`}
              >
                <button
                  onClick={() => selectedShopId && loadInsights(selectedShopId)}
                  disabled={insightsLoading || !selectedShopId}
                  className={btnGhost}
                >
                  <RefreshCw className={`w-4 h-4 ${insightsLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </PageTitle>

              {insightsError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{insightsError}</span>
                </div>
              )}

              {!insights && !insightsError && (
                <div className={`${card} p-10 text-center text-sm text-slate-400`}>
                  {selectedShopId ? 'Crunching your sales data…' : 'Select a branch to see its insights.'}
                </div>
              )}

              {insights && (
                <>
                  {/* Panel A: restock forecast */}
                  <section className="space-y-3">
                    <div>
                      <h3 className="font-bold text-white flex items-center gap-2">
                        <Package className="w-4 h-4 text-emerald-400" /> Smart restock & demand forecast
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Based on how fast each item has been selling recently.
                      </p>
                    </div>
                    {(insights.restock_recommendations || []).length === 0 ? (
                      <div className={`${card} p-8 text-center text-sm text-slate-400`}>
                        No stock-outs predicted. Every item has enough cover for now.
                      </div>
                    ) : (
                      <TableWrap minWidth="min-w-[820px]">
                        <thead className="bg-slate-950/60 text-slate-400 text-xs">
                          <tr>
                            <th className={thCls}>Product</th>
                            <th className={thCls}>In stock</th>
                            <th className={thCls}>Daily sales velocity</th>
                            <th className={thCls}>Days until stockout</th>
                            <th className={thCls}>Urgency</th>
                            <th className={`${thCls} text-right`}>Suggested reorder</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {[...insights.restock_recommendations]
                            .sort((a, b) => {
                              const rank = (u) => (u === 'CRITICAL' ? 0 : u === 'WARNING' ? 1 : 2);
                              return rank(a.urgency) - rank(b.urgency) || a.days_until_stockout - b.days_until_stockout;
                            })
                            .map((r) => (
                              <tr key={r.product_id}>
                                <td className={tdCls}>
                                  <div className="font-semibold text-white">{r.name}</div>
                                  <div className="text-xs text-slate-500">
                                    <span className="font-mono">{r.sku}</span> · {r.category}
                                  </div>
                                </td>
                                <td className={`${tdCls} font-semibold`}>{r.current_stock}</td>
                                <td className={tdCls}>{Number(r.daily_velocity).toFixed(1)} units/day</td>
                                <td className={`${tdCls} font-semibold`}>
                                  {Number(r.days_until_stockout).toFixed(1)} days
                                </td>
                                <td className={tdCls}>
                                  <Pill tone={r.urgency === 'CRITICAL' ? 'danger' : r.urgency === 'WARNING' ? 'warn' : 'info'}>
                                    {r.urgency}
                                  </Pill>
                                </td>
                                <td className={`${tdCls} text-right font-extrabold text-emerald-400`}>
                                  {r.suggested_reorder_qty} units
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </TableWrap>
                    )}
                  </section>

                  {/* Panel B: expiry clearance */}
                  <section className="space-y-3">
                    <div>
                      <h3 className="font-bold text-white flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-300" /> Expiry clearance & auto-markdowns
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">Items that expire within 45 days.</p>
                    </div>
                    {(() => {
                      const expiring = (insights.expiry_alerts || [])
                        .filter((i) => i.days_to_expiry <= 45)
                        .sort((a, b) => a.days_to_expiry - b.days_to_expiry);
                      if (expiring.length === 0) {
                        return (
                          <div className={`${card} p-8 text-center text-sm text-slate-400`}>
                            Nothing is expiring in the next 45 days.
                          </div>
                        );
                      }
                      return (
                        <TableWrap minWidth="min-w-[900px]">
                          <thead className="bg-slate-950/60 text-slate-400 text-xs">
                            <tr>
                              <th className={thCls}>Product</th>
                              <th className={thCls}>In stock</th>
                              <th className={thCls}>Expiry</th>
                              <th className={thCls}>Current discount</th>
                              <th className={thCls}>Suggested markdown</th>
                              <th className={`${thCls} text-right`}>Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {expiring.map((i) => {
                              const expired = i.days_to_expiry <= 0;
                              const applied = Number(i.current_discount) >= Number(i.suggested_markdown_percent);
                              return (
                                <tr key={i.product_id}>
                                  <td className={tdCls}>
                                    <div className="font-semibold text-white">{i.name}</div>
                                    <div className="text-xs text-slate-500 font-mono">{i.sku}</div>
                                  </td>
                                  <td className={`${tdCls} font-semibold`}>{i.stock_qty}</td>
                                  <td className={tdCls}>
                                    <div className="text-xs text-slate-400 mb-1">{formatDate(i.expiry_date)}</div>
                                    <Pill tone={expired || i.days_to_expiry <= 7 ? 'danger' : i.days_to_expiry <= 14 ? 'warn' : 'info'}>
                                      {expired ? 'EXPIRED' : `${i.days_to_expiry} day${i.days_to_expiry === 1 ? '' : 's'}`}
                                    </Pill>
                                  </td>
                                  <td className={tdCls}>{Number(i.current_discount)}%</td>
                                  <td className={`${tdCls} font-bold text-amber-300`}>
                                    {Number(i.suggested_markdown_percent)}%
                                  </td>
                                  <td className={`${tdCls} text-right`}>
                                    <button
                                      onClick={() => handleApplyMarkdown(i)}
                                      disabled={applied || markdownBusy !== null}
                                      className={`${btnPrimary} min-h-10 px-3 text-xs sm:text-sm`}
                                    >
                                      {markdownBusy === i.product_id
                                        ? 'Applying…'
                                        : applied
                                        ? 'Markdown applied'
                                        : `Apply ${Number(i.suggested_markdown_percent)}% Markdown`}
                                    </button>
                                    {expired && <div className="text-[11px] text-rose-300 mt-1">Pull from the shelf</div>}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </TableWrap>
                      );
                    })()}
                  </section>

                  {/* Panel C: market basket */}
                  <section className="space-y-3">
                    <div>
                      <h3 className="font-bold text-white flex items-center gap-2">
                        <ShoppingCart className="w-4 h-4 text-indigo-300" /> Frequently bought together
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pairs that often land in the same basket. Shelve them close or bundle them.
                      </p>
                    </div>
                    {(insights.market_basket_pairs || []).length === 0 ? (
                      <div className={`${card} p-8 text-center text-sm text-slate-400`}>
                        Not enough sales yet to find product pairs.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                        {insights.market_basket_pairs.map((pair, idx) => (
                          <div key={`${pair.item_a}-${pair.item_b}-${idx}`} className={`${card} p-4 sm:p-5`}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-sm font-semibold text-white">
                                {pair.item_a}
                              </span>
                              <Plus className="w-4 h-4 text-slate-500 shrink-0" />
                              <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-sm font-semibold text-white">
                                {pair.item_b}
                              </span>
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-3">
                              <div>
                                <div className="text-xs text-slate-500">Bought together</div>
                                <div className="text-lg font-extrabold text-white">
                                  {pair.co_occurrence_count}{' '}
                                  <span className="text-xs font-medium text-slate-400">receipts</span>
                                </div>
                              </div>
                              <div>
                                <div className="text-xs text-slate-500">Confidence</div>
                                <div className="text-lg font-extrabold text-emerald-400">
                                  {Number(pair.confidence_percent).toFixed(1)}%
                                </div>
                              </div>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-800 mt-3">
                              <div
                                className="h-1.5 rounded-full bg-emerald-500"
                                style={{ width: `${Math.min(100, Number(pair.confidence_percent) || 0)}%` }}
                              />
                            </div>
                            <div className="mt-3 text-sm font-semibold text-indigo-300">
                              Lift {Number(pair.lift_score).toFixed(1)}x{' '}
                              <span className="font-normal text-slate-400">more likely together</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

          {/* ===== SUPER ADMIN: CLIENT ORGANIZATIONS ===== */}
          {activeTab === 'orgs' && isSuper && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle title="Client Organizations" sub="Every business on the platform, with plan and subscription status">
                <button onClick={reloadOrgs} disabled={orgList.loading} className={btnGhost}>
                  <RefreshCw className={`w-4 h-4 ${orgList.loading ? 'animate-spin' : ''}`} /> Refresh
                </button>
                <button
                  onClick={() => {
                    setOnboardError('');
                    setOnboardForm(EMPTY_ONBOARD);
                    setOnboardOpen(true);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="w-4 h-4" /> Onboard client
                </button>
              </PageTitle>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Stat label="Total organizations" value={orgStats.total} />
                <Stat label="Active businesses" value={orgStats.active} tone="ok" />
                <Stat label="Expiring soon" value={orgStats.expiring} tone="warn" hint="5 days or fewer left" />
                <Stat label="Locked / expired" value={orgStats.locked} tone="danger" />
              </div>

              <SearchBox
                value={orgSearch}
                onChange={(v) => {
                  setOrgSearch(v);
                  setOrgPage(1);
                }}
                placeholder="Search by business name or owner phone"
              />

              <TableWrap
                minWidth="min-w-[1300px]"
                loading={orgList.loading}
                footer={<PaginationBar data={orgList.data} loading={orgList.loading} onPage={setOrgPage} />}
              >
                <thead className="bg-slate-950/60 text-slate-400 text-xs">
                  <tr>
                    <th className={thCls}>Business</th>
                    <th className={thCls}>Plan & branches</th>
                    <th className={thCls}>Staff</th>
                    <th className={thCls}>Subscription</th>
                    <th className={thCls}>Status</th>
                    <th className={`${thCls} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {orgList.data.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {orgList.loading
                          ? 'Loading organizations…'
                          : orgSearch.trim()
                          ? 'No businesses match your search.'
                          : 'No clients yet. Use Onboard client to add the first one.'}
                      </td>
                    </tr>
                  )}
                  {orgList.data.items.map((org) => {
                    const badge = orgBadge(org.days_remaining);
                    return (
                      <tr key={org.id}>
                        <td className={tdCls}>
                          <div className="font-semibold text-white">{org.business_name}</div>
                          <div className="text-xs text-slate-500 font-mono">{org.owner_phone || '—'}</div>
                        </td>
                        <td className={tdCls}>
                          <div className="font-semibold text-slate-200">{org.plan_name}</div>
                          <div className="text-xs text-slate-500">
                            {org.shop_count} / {org.max_shops} branch{org.max_shops === 1 ? '' : 'es'}
                          </div>
                        </td>
                        <td className={`${tdCls} font-semibold`}>{org.user_count}</td>
                        <td className={tdCls}>
                          <div className="text-xs text-slate-400 mb-1">{formatDate(org.subscription_expires_at)}</div>
                          <Pill tone={badge.tone}>{badge.label}</Pill>
                        </td>
                        <td className={tdCls}>
                          <Pill tone={org.is_active ? 'ok' : 'danger'}>{org.is_active ? 'Active' : 'Locked'}</Pill>
                        </td>
                        <td className={`${tdCls} text-right`}>
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              onClick={() => {
                                setExtendError('');
                                setExtendModal({ org, preset: '30', custom: '', max_shops: '' });
                              }}
                              className={`${btnGhost} text-emerald-300`}
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Extend
                            </button>
                            <button
                              onClick={() => handleToggleOrg(org)}
                              className={`${btnGhost} ${
                                org.is_active ? 'text-rose-300 hover:bg-rose-500/15' : 'text-emerald-300'
                              }`}
                            >
                              <Lock className="w-3.5 h-3.5" /> {org.is_active ? 'Lock' : 'Unlock'}
                            </button>
                            <button
                              onClick={() => openPasswordModal('org', org)}
                              aria-label={`Reset owner password for ${org.business_name}`}
                              title="Reset owner password"
                              className={`${btnGhost} text-indigo-300`}
                            >
                              <Key className="w-3.5 h-3.5" /> Reset password
                            </button>
                            <button
                              onClick={() => handleDeleteOrg(org)}
                              aria-label={`Delete ${org.business_name}`}
                              title="Delete organization"
                              className={`${btnGhost} text-rose-300 hover:bg-rose-500/15`}
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            </div>
          )}

          {/* ===== SUPER ADMIN: PLATFORM BILLING SETTINGS ===== */}
          {activeTab === 'billing' && isSuper && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle
                title="Platform Billing Settings"
                sub="Shown to every client on the renewal screen and in reminder banners"
              />

              {!settingsForm ? (
                <div className={`${card} p-10 text-center text-sm text-slate-400`}>
                  Loading billing settings…
                  <div className="mt-3">
                    <button onClick={loadPlatformSettings} className={btnGhost}>
                      <RefreshCw className="w-4 h-4" /> Retry
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveSettings} className={`${card} p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl`}>
                  <Field label="MoMo number (MTN MoMo / Telecel Cash)">
                    <input
                      type="text"
                      required
                      inputMode="tel"
                      value={settingsForm.momo_number}
                      onChange={(e) => setSettingsForm({ ...settingsForm, momo_number: e.target.value })}
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                  <Field label="Registered MoMo account name">
                    <input
                      type="text"
                      required
                      value={settingsForm.momo_name}
                      onChange={(e) => setSettingsForm({ ...settingsForm, momo_name: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Support WhatsApp (international format, no +)">
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      placeholder="233240000000"
                      value={settingsForm.support_whatsapp}
                      onChange={(e) => setSettingsForm({ ...settingsForm, support_whatsapp: e.target.value })}
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                  <Field label="Monthly price (GH₵)">
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={settingsForm.monthly_price_ghs}
                      onChange={(e) => setSettingsForm({ ...settingsForm, monthly_price_ghs: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Grace period (days after expiry before lockout)" className="sm:col-span-2">
                    <input
                      type="number"
                      required
                      min="0"
                      inputMode="numeric"
                      value={settingsForm.grace_period_days}
                      onChange={(e) => setSettingsForm({ ...settingsForm, grace_period_days: e.target.value })}
                      className={`${inputCls} sm:max-w-xs`}
                    />
                  </Field>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-1">
                    <button type="submit" disabled={settingsSaving} className={btnPrimary}>
                      {settingsSaving ? 'Saving…' : 'Save billing settings'}
                    </button>
                    <button type="button" onClick={loadPlatformSettings} className={btnGhost}>
                      Discard changes
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ===== POS TERMINAL ===== */}
          {activeTab === 'pos' && (
            <div className={`grid gap-4 sm:gap-6 items-start lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] ${cartCount > 0 ? 'pb-24 lg:pb-0' : ''}`}>
              <div className="space-y-4 min-w-0">
                <div className="relative">
                  <ScanBarcode className="w-[18px] h-[18px] text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    autoFocus
                    autoCapitalize="none"
                    autoComplete="off"
                    placeholder="Scan barcode / SKU or search items"
                    aria-label="Scan barcode or search items"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                    className={`${inputCls} pl-11 pr-14 min-h-12`}
                  />
                  <kbd className="hidden lg:block absolute right-3 top-1/2 -translate-y-1/2 text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                    F2
                  </kbd>
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
                  {categories.map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategory(c)}
                      className={`shrink-0 px-4 min-h-10 rounded-full text-sm font-semibold border transition ${
                        category === c
                          ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {filteredProducts.length === 0 ? (
                  <div className={`${card} p-10 sm:p-12 text-center`}>
                    <Package className="w-8 h-8 mx-auto mb-3 text-slate-600" />
                    <p className="font-semibold text-white">
                      {products.length === 0 ? 'This branch has no products yet' : 'Nothing matches your search'}
                    </p>
                    <p className="text-sm text-slate-400 mt-1">
                      {products.length === 0
                        ? isAdmin
                          ? 'Open Inventory Catalog to add your first item.'
                          : 'Ask the owner to add stock to this branch.'
                        : 'Check the spelling or choose another category.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5 sm:gap-3.5">
                    {filteredProducts.map((product) => {
                      const state = stockState(product);
                      return (
                        <button
                          key={product.id}
                          disabled={state === 'out'}
                          onClick={() => addToCart(product)}
                          className={`text-left p-3 sm:p-4 min-h-32 rounded-2xl border transition flex flex-col justify-between gap-3 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 ${
                            state === 'out'
                              ? 'bg-slate-900/30 border-slate-800/50 opacity-50 cursor-not-allowed'
                              : 'bg-slate-900 border-slate-800 hover:border-emerald-500/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <span className="text-[11px] font-medium text-slate-500 truncate">{product.category}</span>
                              <Pill tone={state === 'out' ? 'danger' : state === 'low' ? 'warn' : 'ok'}>
                                {state === 'out' ? 'Sold out' : `${product.stock_qty} left`}
                              </Pill>
                            </div>
                            <h3 className="font-semibold text-white text-sm leading-snug line-clamp-2">{product.name}</h3>
                          </div>
                          <div className="space-y-1.5">
                            {hasPromo(product) && (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400/20 text-amber-300 border border-amber-400/40">
                                -{promoPct(product)}% PROMO
                              </span>
                            )}
                            <div className="flex items-end justify-between gap-2">
                              <div className="min-w-0">
                                {hasPromo(product) && (
                                  <div className="text-xs text-slate-500 line-through leading-none mb-0.5">
                                    {formatGHS(product.price)}
                                  </div>
                                )}
                                <span className="font-extrabold text-emerald-400 text-base">
                                  {formatGHS(effPrice(product))}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-500 truncate max-w-[40%]">{product.sku}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Desktop / large-tablet order panel */}
              <div className="hidden lg:block lg:sticky lg:top-0">{renderCart(false)}</div>
            </div>
          )}

          {/* ===== Z-REPORT ===== */}
          {activeTab === 'zreport' && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle title="Shift closing (Z-Report)" sub="End-of-day takings by payment method for the selected branch">
                <button
                  onClick={() => selectedShopId && loadZReport(selectedShopId)}
                  disabled={zLoading || !selectedShopId}
                  className={btnGhost}
                >
                  <RefreshCw className={`w-4 h-4 ${zLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
                <button onClick={() => window.print()} disabled={!zReport} className={btnPrimary}>
                  <Printer className="w-4 h-4" /> Print shift report
                </button>
              </PageTitle>

              {!zReport ? (
                <div className={`${card} p-10 text-center text-sm text-slate-400`}>
                  {zLoading
                    ? 'Loading today’s report…'
                    : selectedShopId
                    ? 'The report could not be loaded. Press Refresh to try again.'
                    : 'Select a branch to see its shift report.'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <Stat label="Branch" value={zReport.shop_name} />
                    <Stat label="Report date" value={formatDate(zReport.report_date)} tone="info" />
                    <Stat label="Total orders" value={zReport.total_orders} />
                    <Stat label="Grand revenue" value={formatGHS(zReport.total_revenue)} tone="ok" />
                  </div>

                  {cashRow && (
                    <div className="px-4 py-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-emerald-200 text-sm font-semibold">
                        <Banknote className="w-5 h-5" /> Cash expected in the drawer
                      </div>
                      <div className="text-xl font-extrabold text-emerald-300">{formatGHS(cashRow.total_amount)}</div>
                    </div>
                  )}

                  <div>
                    <h3 className="font-bold text-white mb-3">Breakdown by payment method</h3>
                    {zRows.length === 0 ? (
                      <div className={`${card} p-8 text-center text-sm text-slate-400`}>
                        No sales recorded yet for this date.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                        {zRows.map((row) => {
                          const pct = zRevenue ? (Number(row.total_amount) / zRevenue) * 100 : 0;
                          return (
                            <div key={row.payment_method} className={`${card} p-4 sm:p-5`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-white">{row.payment_method}</span>
                                <Pill tone="info">
                                  {row.order_count} order{row.order_count === 1 ? '' : 's'}
                                </Pill>
                              </div>
                              <div className="text-2xl font-extrabold text-white mt-2">{formatGHS(row.total_amount)}</div>
                              <div className="h-1.5 rounded-full bg-slate-800 mt-3">
                                <div className="h-1.5 rounded-full bg-indigo-400" style={{ width: `${Math.min(100, pct)}%` }} />
                              </div>
                              <div className="text-xs text-slate-500 mt-1.5">{pct.toFixed(0)}% of revenue</div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Printable 80mm shift report (hidden on screen, shown only when printing) */}
                  <div id="printable-zreport" className="hidden">
                    <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: 8 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, textTransform: 'uppercase' }}>{zReport.shop_name}</div>
                      <div>SHIFT CLOSING REPORT</div>
                      <div>{formatDate(zReport.report_date)}</div>
                      <div>Printed {new Date().toLocaleString()}</div>
                      <div>By {currentUser.full_name}</div>
                    </div>
                    <div style={{ padding: '8px 0', borderBottom: '1px dashed #000' }}>
                      {zRows.map((row) => (
                        <div key={row.payment_method} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <span>
                            {row.payment_method} ({row.order_count})
                          </span>
                          <span>{formatGHS(row.total_amount)}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ padding: '8px 0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Total orders</span>
                        <span>{zReport.total_orders}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 13 }}>
                        <span>GRAND TOTAL</span>
                        <span>{formatGHS(zReport.total_revenue)}</span>
                      </div>
                    </div>
                    <div style={{ marginTop: 20, borderTop: '1px solid #000', paddingTop: 4 }}>Cashier signature</div>
                    <div style={{ marginTop: 20, borderTop: '1px solid #000', paddingTop: 4 }}>Manager signature</div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ===== ANALYTICS & REPORTS ===== */}
          {activeTab === 'analytics' && isAdmin && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle title="Analytics & Reports" sub={`Live figures, profit trends and accounting statements for ${activeShop?.name || 'this branch'}`} />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Stat label="Today's revenue" value={formatGHS(analytics.today_revenue)} tone="ok" />
                <Stat label="Completed orders" value={analytics.total_orders} />
                <Stat
                  label="Low-stock items"
                  value={analytics.low_stock_count}
                  tone={analytics.low_stock_count > 0 ? 'warn' : 'ink'}
                  hint={analytics.low_stock_count > 0 ? 'Restock from Inventory' : 'All above minimum'}
                />
                <Stat label="Stock value at retail" value={formatGHS(stockValue)} tone="info" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className={`${card} p-4 sm:p-5`}>
                  <h3 className="font-bold text-white">Best sellers</h3>
                  <p className="text-xs text-slate-500 mb-4">From the latest {sales.length} sales</p>
                  {topItems.length === 0 ? (
                    <p className="text-sm text-slate-500">Items will rank here after your first sales.</p>
                  ) : (
                    <div className="space-y-3.5">
                      {topItems.map((item) => (
                        <div key={item.name}>
                          <div className="flex justify-between gap-3 text-sm">
                            <span className="font-semibold text-white truncate">{item.name}</span>
                            <span className="text-slate-400 shrink-0">
                              {item.qty} sold · {formatGHS(item.revenue)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 mt-1.5">
                            <div
                              className="h-2 rounded-full bg-emerald-500"
                              style={{ width: `${(item.qty / topItems[0].qty) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className={`${card} p-4 sm:p-5`}>
                  <h3 className="font-bold text-white">How customers pay</h3>
                  <p className="text-xs text-slate-500 mb-4">From the latest {sales.length} sales</p>
                  {paymentSplit.length === 0 ? (
                    <p className="text-sm text-slate-500">Payment methods will appear after your first sale.</p>
                  ) : (
                    <div className="space-y-3.5">
                      {paymentSplit.map((row) => (
                        <div key={row.method}>
                          <div className="flex justify-between gap-3 text-sm">
                            <span className="font-semibold text-white">{row.method}</span>
                            <span className="text-slate-400">
                              {formatGHS(row.amount)} · {row.pct.toFixed(0)}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 mt-1.5">
                            <div className="h-2 rounded-full bg-indigo-400" style={{ width: `${row.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ---- Revenue & gross profit trend ---- */}
              <section className={`${card} p-4 sm:p-5 space-y-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-white">Revenue & profit trend</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Daily revenue against gross profit. Hover or tap a day for the exact figures.
                    </p>
                  </div>
                  <div role="group" aria-label="Trend range" className="inline-flex p-1 rounded-xl bg-slate-950 border border-slate-800">
                    {[
                      { d: 7, label: 'Last 7 Days' },
                      { d: 30, label: 'Last 30 Days' },
                    ].map((o) => (
                      <button
                        key={o.d}
                        type="button"
                        aria-pressed={trendDays === o.d}
                        onClick={() => setTrendDays(o.d)}
                        className={`px-3.5 min-h-9 rounded-lg text-xs sm:text-sm font-semibold transition ${
                          trendDays === o.d ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                {trendsError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{trendsError}</span>
                  </div>
                )}

                {!trends && !trendsError ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    {selectedShopId ? 'Loading trend…' : 'Select a branch to see its trend.'}
                  </div>
                ) : trends && trends.length > 0 ? (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5">
                        <div className="text-[11px] text-slate-500">Revenue ({trendDays} days)</div>
                        <div className="text-sm sm:text-lg font-extrabold text-emerald-400 break-words">
                          {formatGHS(trendTotals.revenue)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5">
                        <div className="text-[11px] text-slate-500">Gross profit</div>
                        <div className="text-sm sm:text-lg font-extrabold text-amber-300 break-words">
                          {formatGHS(trendTotals.profit)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5">
                        <div className="text-[11px] text-slate-500">Orders</div>
                        <div className="text-sm sm:text-lg font-extrabold text-white">{trendTotals.orders}</div>
                      </div>
                    </div>
                    <TrendChart data={trends} loading={trendsLoading} />
                  </>
                ) : trends && !trendsError ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    No sales in the last {trendDays} days yet.
                  </div>
                ) : null}
              </section>

              {/* ---- Date-range sales & profit statement ---- */}
              <section className="space-y-4">
                <PageTitle title="Sales & profit statement" sub="Pick a period to see revenue, cost of goods and gross profit">
                  <button onClick={handlePrintReport} disabled={!report || reportLoading} className={btnPrimary}>
                    <Printer className="w-4 h-4" /> Print Statement
                  </button>
                  <button onClick={handleExportReportCSV} disabled={!report || reportLoading} className={btnGhost}>
                    <Download className="w-4 h-4" /> Export CSV (Excel)
                  </button>
                </PageTitle>

                <div className={`${card} p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end`}>
                  <Field label="Start date">
                    <input
                      type="date"
                      value={startDate}
                      max={endDate || undefined}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="End date">
                    <input
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => selectedShopId && loadReport(selectedShopId, startDate, endDate)}
                    disabled={reportLoading || !selectedShopId}
                    className={btnGhost}
                  >
                    <RefreshCw className={`w-4 h-4 ${reportLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>

                {reportError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{reportError}</span>
                  </div>
                )}

                {!report && !reportError && (
                  <div className={`${card} p-10 text-center text-sm text-slate-400`}>
                    {reportLoading
                      ? 'Building your statement…'
                      : selectedShopId
                      ? 'Choose a start and end date to build the statement.'
                      : 'Select a branch to build its statement.'}
                  </div>
                )}

                {report && (
                  <div className={`space-y-4 transition-opacity ${reportLoading ? 'opacity-60' : ''}`}>
                    <p className="text-sm text-slate-400">
                      {activeShop?.name || report.shopName} · {formatDate(startDate)} to {formatDate(endDate)} ·{' '}
                      {report.orders} order{report.orders === 1 ? '' : 's'}
                    </p>

                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                      <Stat label="Gross revenue" value={formatGHS(report.revenue)} tone="ok" />
                      <Stat label="Cost of goods sold (COGS)" value={formatGHS(report.cogs)} />
                      <Stat
                        label="Gross profit"
                        value={formatGHS(report.profit)}
                        tone={report.profit < 0 ? 'danger' : 'warn'}
                      />
                      <Stat
                        label="Profit margin"
                        value={`${report.margin.toFixed(1)}%`}
                        tone={report.margin < 0 ? 'danger' : 'info'}
                        hint="Gross profit ÷ revenue"
                      />
                      <Stat label="Promo discounts given" value={formatGHS(report.discounts)} />
                    </div>

                    {report.cogs === 0 && report.revenue > 0 && (
                      <div className="px-4 py-3 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-200 text-sm">
                        COGS is GH₵ 0.00, so profit equals revenue. Add each product’s cost price in Inventory Catalog
                        for accurate margins.
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                      <div className={`${card} p-4 sm:p-5 lg:col-span-2`}>
                        <h3 className="font-bold text-white mb-4">Payment method breakdown</h3>
                        {report.payments.length === 0 ? (
                          <p className="text-sm text-slate-500">No sales in this period.</p>
                        ) : (
                          <div className="space-y-3.5">
                            {report.payments.map((p) => {
                              const pct = report.revenue > 0 ? Math.min(100, (p.amount / report.revenue) * 100) : 0;
                              return (
                                <div key={p.method}>
                                  <div className="flex justify-between gap-3 text-sm">
                                    <span className="font-semibold text-white">
                                      {p.method} <span className="font-normal text-slate-500">({p.orders})</span>
                                    </span>
                                    <span className="text-slate-400">{formatGHS(p.amount)}</span>
                                  </div>
                                  <div className="h-2 rounded-full bg-slate-800 mt-1.5">
                                    <div className="h-2 rounded-full bg-indigo-400" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-3">
                        <TableWrap minWidth="min-w-[560px]">
                          <thead className="bg-slate-950/60 text-slate-400 text-xs">
                            <tr>
                              <th className={thCls}>Top-selling product</th>
                              <th className={`${thCls} text-right`}>Units</th>
                              <th className={`${thCls} text-right`}>Revenue</th>
                              <th className={`${thCls} text-right`}>Gross profit</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {report.top.length === 0 && (
                              <tr>
                                <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                                  No products sold in this period.
                                </td>
                              </tr>
                            )}
                            {report.top.map((p, i) => (
                              <tr key={`${p.sku}-${p.name}-${i}`}>
                                <td className={tdCls}>
                                  <div className="font-semibold text-white">{p.name}</div>
                                  {p.sku && <div className="text-xs text-slate-500 font-mono">{p.sku}</div>}
                                </td>
                                <td className={`${tdCls} text-right font-semibold`}>{p.qty}</td>
                                <td className={`${tdCls} text-right text-emerald-400 font-semibold`}>
                                  {formatGHS(p.revenue)}
                                </td>
                                <td
                                  className={`${tdCls} text-right font-semibold ${
                                    p.profit < 0 ? 'text-rose-400' : 'text-amber-300'
                                  }`}
                                >
                                  {formatGHS(p.profit)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </TableWrap>
                      </div>
                    </div>

                    {/* Printable A4 accounting statement (hidden on screen, shown only when printing) */}
                    <div id="printable-report" className="hidden" style={{ fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 12 }}>
                      <div style={{ borderBottom: '2px solid #000', paddingBottom: 10, marginBottom: 14 }}>
                        <div style={{ fontSize: 20, fontWeight: 700 }}>{businessName || 'NexusPOS'}</div>
                        <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>Sales & Profit Statement</div>
                        <div style={{ marginTop: 6 }}>Branch: {activeShop?.name || report.shopName || '—'}</div>
                        <div>
                          Period: {formatDate(startDate)} to {formatDate(endDate)}
                        </div>
                        <div>
                          Printed {new Date().toLocaleString()} by {currentUser.full_name}
                        </div>
                      </div>

                      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 18 }}>
                        <tbody>
                          {[
                            ['Gross revenue', formatGHS(report.revenue)],
                            ['Cost of goods sold (COGS)', formatGHS(report.cogs)],
                            ['Gross profit', formatGHS(report.profit)],
                            ['Profit margin', `${report.margin.toFixed(1)}%`],
                            ['Promo discounts given', formatGHS(report.discounts)],
                            ['Total orders', String(report.orders)],
                          ].map(([label, value], i) => (
                            <tr key={label}>
                              <td style={{ padding: '5px 0', borderBottom: '1px solid #bbb', fontWeight: i === 2 ? 700 : 400 }}>
                                {label}
                              </td>
                              <td
                                style={{
                                  padding: '5px 0',
                                  borderBottom: '1px solid #bbb',
                                  textAlign: 'right',
                                  fontWeight: i === 2 ? 700 : 400,
                                }}
                              >
                                {value}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div style={{ fontWeight: 700, marginBottom: 4 }}>Payment method breakdown</div>
                      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 18 }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: 'left', padding: '4px 0', borderBottom: '1px solid #000' }}>Method</th>
                            <th style={{ textAlign: 'right', padding: '4px 0', borderBottom: '1px solid #000' }}>Orders</th>
                            <th style={{ textAlign: 'right', padding: '4px 0', borderBottom: '1px solid #000' }}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.payments.map((p) => (
                            <tr key={p.method}>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd' }}>{p.method}</td>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd', textAlign: 'right' }}>{p.orders}</td>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd', textAlign: 'right' }}>
                                {formatGHS(p.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div style={{ fontWeight: 700, marginBottom: 4 }}>Top-selling products</div>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: 'left', padding: '4px 0', borderBottom: '1px solid #000' }}>Product</th>
                            <th style={{ textAlign: 'right', padding: '4px 0', borderBottom: '1px solid #000' }}>Units</th>
                            <th style={{ textAlign: 'right', padding: '4px 0', borderBottom: '1px solid #000' }}>Revenue</th>
                            <th style={{ textAlign: 'right', padding: '4px 0', borderBottom: '1px solid #000' }}>Gross profit</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.top.map((p, i) => (
                            <tr key={`${p.sku}-${p.name}-${i}`}>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd' }}>
                                {p.name}
                                {p.sku ? ` (${p.sku})` : ''}
                              </td>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd', textAlign: 'right' }}>{p.qty}</td>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd', textAlign: 'right' }}>
                                {formatGHS(p.revenue)}
                              </td>
                              <td style={{ padding: '4px 0', borderBottom: '1px solid #ddd', textAlign: 'right' }}>
                                {formatGHS(p.profit)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div style={{ display: 'flex', gap: 40, marginTop: 48 }}>
                        <div style={{ flex: 1, borderTop: '1px solid #000', paddingTop: 4 }}>Prepared by</div>
                        <div style={{ flex: 1, borderTop: '1px solid #000', paddingTop: 4 }}>Approved by</div>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ===== INVENTORY ===== */}
          {activeTab === 'inventory' && isAdmin && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle
                title="Inventory Catalog"
                sub={`Add new stock or restock items for ${activeShop?.name || 'this branch'}`}
              >
                {lowStockCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-400/20 text-amber-300 border border-amber-400/40">
                    <AlertTriangle className="w-3.5 h-3.5" /> {lowStockCount} low or sold out
                  </span>
                )}
              </PageTitle>

              <form onSubmit={handleCreateProduct} className={`${card} p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end`}>
                <Field label="Barcode / SKU" className="lg:col-span-2">
                  <input
                    type="text"
                    required
                    value={newProduct.sku}
                    onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </Field>
                <Field label="Product name" className="sm:col-span-2 lg:col-span-3">
                  <input
                    type="text"
                    required
                    value={newProduct.name}
                    onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Category" className="lg:col-span-2">
                  <input
                    type="text"
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Selling Price (GH₵)" className="lg:col-span-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    required
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Wholesale / Cost Price (GH₵)" className="lg:col-span-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={newProduct.cost_price}
                    onChange={(e) => setNewProduct({ ...newProduct, cost_price: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Opening qty" className="lg:col-span-1">
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    required
                    value={newProduct.stock_qty}
                    onChange={(e) => setNewProduct({ ...newProduct, stock_qty: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Alert at" className="lg:col-span-2">
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={newProduct.min_stock}
                    onChange={(e) => setNewProduct({ ...newProduct, min_stock: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Promo Discount %" className="lg:col-span-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    inputMode="decimal"
                    value={newProduct.discount_percent}
                    onChange={(e) => setNewProduct({ ...newProduct, discount_percent: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Promo End Date/Time (optional)" className="sm:col-span-2 lg:col-span-4">
                  <input
                    type="datetime-local"
                    value={newProduct.promo_expires_at}
                    onChange={(e) => setNewProduct({ ...newProduct, promo_expires_at: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Product Expiry Date (optional)" className="sm:col-span-2 lg:col-span-4">
                  <input
                    type="date"
                    value={newProduct.expiry_date}
                    onChange={(e) => setNewProduct({ ...newProduct, expiry_date: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <button type="submit" className={`${btnPrimary} sm:col-span-2 lg:col-span-12`}>
                  <Plus className="w-4 h-4" /> Add item
                </button>
              </form>

              <SearchBox
                value={prodSearch}
                onChange={(v) => {
                  setProdSearch(v);
                  setProdPage(1);
                }}
                placeholder="Search by name or SKU"
              />

              <TableWrap
                minWidth="min-w-[960px]"
                loading={prodList.loading}
                footer={<PaginationBar data={prodList.data} loading={prodList.loading} onPage={setProdPage} />}
              >
                <thead className="bg-slate-950/60 text-slate-400 text-xs">
                  <tr>
                    <th className={thCls}>SKU</th>
                    <th className={thCls}>Product</th>
                    <th className={thCls}>Category</th>
                    <th className={thCls}>Cost</th>
                    <th className={thCls}>Price</th>
                    <th className={thCls}>In stock</th>
                    <th className={thCls}>Status</th>
                    <th className={`${thCls} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {prodList.data.items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        {prodList.loading
                          ? 'Loading products…'
                          : prodSearch.trim()
                          ? 'No products match your search.'
                          : 'No items found. Add one using the form above.'}
                      </td>
                    </tr>
                  )}
                  {prodList.data.items.map((p) => {
                    const state = stockState(p);
                    const dte = p.expiry_date ? expiryDays(p.expiry_date) : null;
                    return (
                      <tr key={p.id}>
                        <td className={`${tdCls} font-mono text-xs text-slate-300`}>{p.sku}</td>
                        <td className={`${tdCls} font-semibold text-white`}>
                          <div>{p.name}</div>
                          {dte !== null && (
                            <div
                              className={`text-xs font-medium ${
                                dte <= 0 ? 'text-rose-300' : dte <= 45 ? 'text-amber-300' : 'text-slate-500'
                              }`}
                            >
                              {dte <= 0 ? 'Expired' : 'Exp'} {formatDate(p.expiry_date)}
                            </div>
                          )}
                        </td>
                        <td className={`${tdCls} text-slate-400`}>{p.category}</td>
                        <td className={`${tdCls} text-slate-300`}>{formatGHS(p.cost_price)}</td>
                        <td className={`${tdCls} font-semibold text-emerald-400`}>
                          {formatGHS(effPrice(p))}
                          {hasPromo(p) && (
                            <div className="text-xs font-normal text-slate-500 line-through">{formatGHS(p.price)}</div>
                          )}
                        </td>
                        <td className={`${tdCls} font-semibold`}>{p.stock_qty}</td>
                        <td className={tdCls}>
                          <Pill tone={state === 'out' ? 'danger' : state === 'low' ? 'warn' : 'ok'}>
                            {state === 'out' ? 'Sold out' : state === 'low' ? 'Low stock' : 'In stock'}
                          </Pill>
                        </td>
                        <td className={`${tdCls} text-right`}>
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              onClick={() => setRestockModal({ product: p, add_qty: 10, new_price: '' })}
                              className={`${btnGhost} text-emerald-300`}
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Restock / price
                            </button>
                            <button
                              onClick={() => openEditModal(p)}
                              aria-label={`Edit ${p.name}`}
                              title="Edit product"
                              className={`${btnGhost} px-3 text-indigo-300`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setDeleteError('');
                                setDeleteModal(p);
                              }}
                              aria-label={`Delete ${p.name}`}
                              title="Delete product"
                              className={`${btnGhost} px-3 text-rose-300 hover:bg-rose-500/15`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            </div>
          )}

          {/* ===== STOCK TRANSFERS ===== */}
          {activeTab === 'transfers' && isAdmin && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle
                title="Stock Transfers"
                sub="Move stock between your branches. Stock is deducted from one branch and added to the other in a single step."
              >
                <button onClick={transferList.reload} disabled={transferList.loading} className={btnGhost}>
                  <RefreshCw className={`w-4 h-4 ${transferList.loading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </PageTitle>

              {shops.length < 2 ? (
                <div className={`${card} p-8 text-center text-sm text-slate-400`}>
                  You need at least two branches to transfer stock. Create another one in Branch Stores.
                </div>
              ) : (
                <form onSubmit={handleTransferSubmit} className={`${card} p-4 sm:p-5 space-y-4`}>
                  {transferError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{transferError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                    <Field label="From branch" className="lg:col-span-3">
                      <select
                        required
                        value={newTransfer.from_shop_id}
                        onChange={(e) => {
                          const from = e.target.value;
                          setTransferError('');
                          setNewTransfer((t) => ({
                            ...t,
                            from_shop_id: from,
                            to_shop_id: t.to_shop_id === from ? '' : t.to_shop_id,
                            product_id: '',
                            quantity: '',
                          }));
                        }}
                        className={inputCls}
                      >
                        <option value="">Choose source branch…</option>
                        {shops.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="To branch" className="lg:col-span-3">
                      <select
                        required
                        value={newTransfer.to_shop_id}
                        onChange={(e) => {
                          setTransferError('');
                          setNewTransfer({ ...newTransfer, to_shop_id: e.target.value });
                        }}
                        className={inputCls}
                      >
                        <option value="">Choose destination branch…</option>
                        {shops
                          .filter((s) => String(s.id) !== String(newTransfer.from_shop_id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Product" className="sm:col-span-2 lg:col-span-4">
                      <select
                        required
                        disabled={!newTransfer.from_shop_id || transferProductsLoading}
                        value={newTransfer.product_id}
                        onChange={(e) => {
                          setTransferError('');
                          setNewTransfer({ ...newTransfer, product_id: e.target.value, quantity: '' });
                        }}
                        className={inputCls}
                      >
                        <option value="">
                          {!newTransfer.from_shop_id
                            ? 'Choose a source branch first'
                            : transferProductsLoading
                            ? 'Loading products…'
                            : transferProducts.length === 0
                            ? 'No products in this branch'
                            : 'Choose product…'}
                        </option>
                        {transferProducts.map((p) => (
                          <option key={p.id} value={p.id} disabled={p.stock_qty <= 0}>
                            {p.name} ({p.sku}) · {p.stock_qty} in stock
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label={transferProduct ? `Quantity (max ${transferProduct.stock_qty})` : 'Quantity'}
                      className="lg:col-span-2"
                    >
                      <input
                        type="number"
                        required
                        min="1"
                        max={transferProduct ? transferProduct.stock_qty : undefined}
                        step="1"
                        inputMode="numeric"
                        disabled={!transferProduct}
                        value={newTransfer.quantity}
                        onChange={(e) => {
                          setTransferError('');
                          setNewTransfer({ ...newTransfer, quantity: e.target.value });
                        }}
                        className={inputCls}
                      />
                    </Field>
                    <Field label="Notes (optional)" className="sm:col-span-2 lg:col-span-12">
                      <input
                        type="text"
                        maxLength={200}
                        placeholder="e.g. Restocking Odumase branch"
                        value={newTransfer.notes}
                        onChange={(e) => setNewTransfer({ ...newTransfer, notes: e.target.value })}
                        className={inputCls}
                      />
                    </Field>
                  </div>

                  <button type="submit" disabled={transferSaving} className={`${btnPrimary} w-full sm:w-auto`}>
                    <ArrowLeftRight className="w-4 h-4" /> {transferSaving ? 'Transferring…' : 'Transfer stock'}
                  </button>
                </form>
              )}

              <div>
                <h3 className="font-bold text-white mb-3">Transfer history</h3>
                <TableWrap
                  minWidth="min-w-[1000px]"
                  loading={transferList.loading}
                  footer={
                    <PaginationBar data={transferList.data} loading={transferList.loading} onPage={setTransfersPage} />
                  }
                >
                  <thead className="bg-slate-950/60 text-slate-400 text-xs">
                    <tr>
                      <th className={thCls}>Reference</th>
                      <th className={thCls}>Date</th>
                      <th className={thCls}>Product</th>
                      <th className={thCls}>Route</th>
                      <th className={`${thCls} text-right`}>Qty</th>
                      <th className={thCls}>Created by</th>
                      <th className={thCls}>Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {transferList.data.items.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                          {transferList.loading
                            ? 'Loading transfers…'
                            : 'No transfers yet. Completed transfers are listed here as an audit trail.'}
                        </td>
                      </tr>
                    )}
                    {transferList.data.items.map((t) => (
                      <tr key={t.id ?? t.transfer_reference}>
                        <td className={`${tdCls} font-mono text-xs text-emerald-400`}>{t.transfer_reference}</td>
                        <td className={`${tdCls} text-xs text-slate-400`}>
                          {t.created_at ? new Date(t.created_at).toLocaleString() : '—'}
                        </td>
                        <td className={tdCls}>
                          <div className="font-semibold text-white">{t.product_name ?? t.product?.name ?? '—'}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {t.product_sku ?? t.sku ?? t.product?.sku ?? ''}
                          </div>
                        </td>
                        <td className={tdCls}>
                          <span className="inline-flex items-center gap-2 text-slate-200">
                            {t.from_shop_name}
                            <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            {t.to_shop_name}
                          </span>
                        </td>
                        <td className={`${tdCls} text-right font-extrabold text-white`}>{t.quantity}</td>
                        <td className={`${tdCls} text-slate-300`}>{personName(t.created_by ?? t.created_by_name)}</td>
                        <td className={`${tdCls} text-slate-400 max-w-[18rem] truncate`} title={t.notes || undefined}>
                          {t.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            </div>
          )}

          {/* ===== SALES LEDGER ===== */}
          {activeTab === 'sales' && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle title="Sales Ledger" sub={`Completed receipts for ${activeShop?.name || 'this branch'}`} />

              <SearchBox
                value={salesSearch}
                onChange={(v) => {
                  setSalesSearch(v);
                  setSalesPage(1);
                }}
                placeholder="Search by receipt number or payment method"
              />

              <TableWrap
                minWidth="min-w-[680px]"
                loading={salesList.loading}
                footer={<PaginationBar data={salesList.data} loading={salesList.loading} onPage={setSalesPage} />}
              >
                <thead className="bg-slate-950/60 text-slate-400 text-xs">
                  <tr>
                    <th className={thCls}>Receipt #</th>
                    <th className={thCls}>Date & time</th>
                    <th className={thCls}>Payment</th>
                    <th className={thCls}>Items</th>
                    <th className={thCls}>Total</th>
                    <th className={`${thCls} text-right`}>Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {salesList.data.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {salesList.loading
                          ? 'Loading sales…'
                          : salesSearch.trim()
                          ? 'No sales match your search.'
                          : 'No sales yet. Completed sales will be listed here.'}
                      </td>
                    </tr>
                  )}
                  {salesList.data.items.map((s) => (
                    <tr key={s.id}>
                      <td className={`${tdCls} font-mono text-xs text-emerald-400`}>{s.receipt_number}</td>
                      <td className={`${tdCls} text-xs text-slate-400`}>{new Date(s.created_at).toLocaleString()}</td>
                      <td className={tdCls}>
                        <Pill tone="info">{s.payment_method}</Pill>
                      </td>
                      <td className={`${tdCls} text-slate-300`}>{s.items.length} item(s)</td>
                      <td className={`${tdCls} font-bold text-white`}>{formatGHS(s.total_amount)}</td>
                      <td className={`${tdCls} text-right`}>
                        <button
                          onClick={() => {
                            setReceiptMeta(null);
                            setReceiptModalSale(s);
                          }}
                          className={btnGhost}
                        >
                          <Printer className="w-3.5 h-3.5" /> Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          )}

          {/* ===== BRANCH STORES ===== */}
          {activeTab === 'shops' && isAdmin && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle title="Branch Stores" sub="Create and manage separate retail locations" />

              <form onSubmit={handleCreateShop} className={`${card} p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end`}>
                <Field label="Branch name">
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sunyani Main"
                    value={newShop.name}
                    onChange={(e) => setNewShop({ ...newShop, name: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Location / address">
                  <input
                    type="text"
                    required
                    value={newShop.location}
                    onChange={(e) => setNewShop({ ...newShop, location: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <button type="submit" className={btnPrimary}>
                  <Plus className="w-4 h-4" /> Create branch
                </button>
              </form>

              <SearchBox
                value={shopsSearch}
                onChange={(v) => {
                  setShopsSearch(v);
                  setShopsPage(1);
                }}
                placeholder="Search by branch name or location"
              />

              <div className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 transition-opacity ${shopsList.loading ? 'opacity-60' : ''}`}>
                {shopsList.data.items.length === 0 && (
                  <div className={`${card} p-8 text-center text-sm text-slate-400 col-span-full`}>
                    {shopsList.loading
                      ? 'Loading branches…'
                      : shopsSearch.trim()
                      ? 'No branches match your search.'
                      : 'No branches yet. Create your first one above.'}
                  </div>
                )}
                {shopsList.data.items.map((shop) => (
                  <button
                    key={shop.id}
                    onClick={() => {
                      setSelectedShopId(shop.id);
                      setCart([]);
                      goTo('pos');
                    }}
                    className={`${card} p-4 sm:p-5 text-left transition hover:border-emerald-500/50 ${
                      shop.id === selectedShopId ? 'border-emerald-500/60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-bold text-white truncate">{shop.name}</span>
                      <Pill tone={shop.status === 'Active' ? 'ok' : 'warn'}>{shop.status}</Pill>
                    </div>
                    <p className="text-sm text-slate-400">{shop.location}</p>
                    {shop.id === selectedShopId && <p className="text-xs text-emerald-400 mt-2">Currently selected</p>}
                  </button>
                ))}
              </div>

              <div className={`${card} px-4 py-3`}>
                <PaginationBar data={shopsList.data} loading={shopsList.loading} onPage={setShopsPage} />
              </div>
            </div>
          )}

          {/* ===== STAFF & ROLES ===== */}
          {activeTab === 'staff' && isAdmin && (
            <div className="space-y-5 sm:space-y-6">
              <PageTitle title="Staff & Roles" sub="Cashiers can only sell and view receipts in the branch you assign" />

              <form onSubmit={handleCreateStaff} className={`${card} p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end`}>
                <Field label="Full name" className="lg:col-span-3">
                  <input
                    type="text"
                    required
                    value={newStaff.full_name}
                    onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Username" className="lg:col-span-2">
                  <input
                    type="text"
                    required
                    autoCapitalize="none"
                    value={newStaff.username}
                    onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Password" className="lg:col-span-2">
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Min. 6 characters"
                    value={newStaff.password}
                    onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Role" className="lg:col-span-2">
                  <select
                    value={newStaff.role}
                    onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                    className={inputCls}
                  >
                    <option value="cashier">Cashier</option>
                    <option value="admin">Admin</option>
                  </select>
                </Field>
                <Field label="Branch" className="lg:col-span-3">
                  <select
                    disabled={newStaff.role === 'admin'}
                    required={newStaff.role === 'cashier'}
                    value={newStaff.shop_id}
                    onChange={(e) => setNewStaff({ ...newStaff, shop_id: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">{newStaff.role === 'admin' ? 'All branches' : 'Assign branch…'}</option>
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <button type="submit" className={`${btnPrimary} sm:col-span-2 lg:col-span-12`}>
                  <Plus className="w-4 h-4" /> Add staff account
                </button>
              </form>

              <SearchBox
                value={usersSearch}
                onChange={(v) => {
                  setUsersSearch(v);
                  setUsersPage(1);
                }}
                placeholder="Search by name or username"
              />

              <TableWrap
                minWidth="min-w-[860px]"
                loading={staffList.loading}
                footer={<PaginationBar data={staffList.data} loading={staffList.loading} onPage={setUsersPage} />}
              >
                <thead className="bg-slate-950/60 text-slate-400 text-xs">
                  <tr>
                    <th className={thCls}>Name</th>
                    <th className={thCls}>Username</th>
                    <th className={thCls}>Role</th>
                    <th className={thCls}>Assigned shop</th>
                    <th className={thCls}>Status</th>
                    <th className={`${thCls} text-right`}>Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {staffList.data.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {staffList.loading
                          ? 'Loading staff…'
                          : usersSearch.trim()
                          ? 'No staff match your search.'
                          : 'No staff accounts yet.'}
                      </td>
                    </tr>
                  )}
                  {staffList.data.items.map((u) => (
                    <tr key={u.id}>
                      <td className={`${tdCls} font-semibold text-white`}>{u.full_name}</td>
                      <td className={`${tdCls} font-mono text-xs`}>{u.username}</td>
                      <td className={tdCls}>
                        <Pill tone={u.role === 'admin' ? 'info' : 'ok'}>{u.role === 'admin' ? 'Admin' : 'Cashier'}</Pill>
                      </td>
                      <td className={`${tdCls} text-slate-400`}>
                        {u.shop_id ? shops.find((s) => s.id === u.shop_id)?.name || `Shop #${u.shop_id}` : 'All branches'}
                      </td>
                      <td className={tdCls}>
                        <Pill tone={u.is_active ? 'ok' : 'danger'}>{u.is_active ? 'Active' : 'Suspended'}</Pill>
                      </td>
                      <td className={`${tdCls} text-right`}>
                        {u.id !== currentUser.id && (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              onClick={() => openPasswordModal('staff', u)}
                              aria-label={`Reset password for ${u.full_name}`}
                              title="Reset password"
                              className={`${btnGhost} text-indigo-300`}
                            >
                              <Key className="w-3.5 h-3.5" /> Reset password
                            </button>
                            <button onClick={() => handleToggleStaff(u.id)} className={btnGhost}>
                              {u.is_active ? 'Suspend' : 'Reactivate'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          )}
        </main>
      </div>

      {/* Mobile / tablet floating order bar */}
      {activeTab === 'pos' && cartCount > 0 && !cartOpen && !receiptModalSale && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-linear-to-t from-slate-950 via-slate-950/95 to-transparent">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full min-h-14 px-4 rounded-2xl bg-emerald-500 text-slate-950 shadow-xl shadow-emerald-950/50 flex items-center justify-between gap-3 active:scale-[0.99] transition"
          >
            <span className="flex items-center gap-3 font-bold">
              <span className="relative">
                <ShoppingCart className="w-6 h-6" />
                <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-slate-950 text-emerald-300 text-[11px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              </span>
              View order
            </span>
            <span className="flex items-center gap-2 text-lg font-extrabold">
              {formatGHS(cartTotal)} <ChevronUp className="w-5 h-5" />
            </span>
          </button>
        </div>
      )}

      {/* Mobile / tablet order drawer */}
      {cartOpen && activeTab === 'pos' && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setCartOpen(false)} aria-hidden="true" />
          <div className="relative pb-[env(safe-area-inset-bottom)] bg-slate-900" role="dialog" aria-modal="true" aria-label="Current order">
            {renderCart(true)}
          </div>
        </div>
      )}

      {/* Restock / reprice modal */}
      {restockModal && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`${card} w-full sm:max-w-md p-5 sm:p-6 space-y-4 rounded-b-none sm:rounded-b-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]`}
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-white">Restock: {restockModal.product.name}</h3>
              <button onClick={() => setRestockModal(null)} aria-label="Close" className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRestockSubmit} className="space-y-4">
              <Field label={`Quantity to add (now ${restockModal.product.stock_qty} in stock)`}>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  required
                  value={restockModal.add_qty}
                  onChange={(e) => setRestockModal({ ...restockModal, add_qty: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label={`New unit price (leave blank to keep ${formatGHS(restockModal.product.price)})`}>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Keep current price"
                  value={restockModal.new_price}
                  onChange={(e) => setRestockModal({ ...restockModal, new_price: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <button type="submit" className={`${btnPrimary} w-full`}>
                Save inventory update
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Password reset / change modal */}
      {pwModal && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`${card} w-full sm:max-w-md p-5 sm:p-6 space-y-4 rounded-b-none sm:rounded-b-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]`}
            role="dialog"
            aria-modal="true"
            aria-label={pwModal.mode === 'self' ? 'Change password' : 'Reset password'}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-white">
                  {pwModal.mode === 'self'
                    ? 'Change your password'
                    : pwModal.mode === 'org'
                    ? 'Reset owner password'
                    : 'Reset staff password'}
                </h3>
                <p className="text-sm text-slate-400 mt-0.5 break-words">
                  {pwModal.mode === 'self'
                    ? `Signed in as ${currentUser.username}`
                    : pwModal.mode === 'org'
                    ? `Owner of ${pwModal.target.business_name}`
                    : `${pwModal.target.full_name} (${pwModal.target.username})`}
                </p>
              </div>
              <button onClick={() => setPwModal(null)} aria-label="Close" className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {pwError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {pwModal.mode === 'self' && (
                <Field label="Current password">
                  <input
                    type="password"
                    required
                    autoFocus
                    autoComplete="current-password"
                    value={pwModal.current_password}
                    onChange={(e) => setPwModal({ ...pwModal, current_password: e.target.value })}
                    className={inputCls}
                  />
                </Field>
              )}
              <Field label="New password">
                <input
                  type="password"
                  required
                  minLength={6}
                  autoFocus={pwModal.mode !== 'self'}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  value={pwModal.new_password}
                  onChange={(e) => setPwModal({ ...pwModal, new_password: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Confirm new password">
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={pwModal.confirm}
                  onChange={(e) => setPwModal({ ...pwModal, confirm: e.target.value })}
                  className={inputCls}
                />
              </Field>
              {pwModal.mode !== 'self' && (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Share the new password with them privately. They can change it themselves after signing in.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setPwModal(null)} className={`${btnGhost} min-h-11`}>
                  Cancel
                </button>
                <button type="submit" disabled={pwSaving} className={btnPrimary}>
                  {pwSaving ? 'Saving…' : pwModal.mode === 'self' ? 'Change password' : 'Reset password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super admin: onboard new client */}
      {onboardOpen && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`${card} w-full sm:max-w-2xl p-5 sm:p-6 space-y-4 rounded-b-none sm:rounded-b-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]`}
            role="dialog"
            aria-modal="true"
            aria-label="Onboard new client"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-white">Onboard new client</h3>
              <button onClick={() => setOnboardOpen(false)} aria-label="Close" className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {onboardError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{onboardError}</span>
              </div>
            )}

            <form onSubmit={handleOnboardOrg} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Business name">
                <input
                  type="text"
                  required
                  placeholder="e.g. Kwame Electronics Ltd"
                  value={onboardForm.business_name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, business_name: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Owner phone">
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  value={onboardForm.owner_phone}
                  onChange={(e) => setOnboardForm({ ...onboardForm, owner_phone: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Plan name">
                <input
                  type="text"
                  list="plan-options"
                  required
                  value={onboardForm.plan_name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, plan_name: e.target.value })}
                  className={inputCls}
                />
                <datalist id="plan-options">
                  <option value="Standard" />
                  <option value="Multi-Branch Pro" />
                </datalist>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Max branches">
                  <input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    required
                    value={onboardForm.max_shops}
                    onChange={(e) => setOnboardForm({ ...onboardForm, max_shops: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Initial days">
                  <input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    required
                    value={onboardForm.initial_days}
                    onChange={(e) => setOnboardForm({ ...onboardForm, initial_days: e.target.value })}
                    className={inputCls}
                  />
                </Field>
              </div>
              <Field label="Owner full name" className="sm:col-span-2">
                <input
                  type="text"
                  required
                  value={onboardForm.owner_full_name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, owner_full_name: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Admin username">
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoComplete="off"
                  value={onboardForm.username}
                  onChange={(e) => setOnboardForm({ ...onboardForm, username: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Admin password">
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  value={onboardForm.password}
                  onChange={(e) => setOnboardForm({ ...onboardForm, password: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <div className="sm:col-span-2 grid grid-cols-2 gap-2 pt-1">
                <button type="button" onClick={() => setOnboardOpen(false)} className={`${btnGhost} min-h-11`}>
                  Cancel
                </button>
                <button type="submit" disabled={onboardSaving} className={btnPrimary}>
                  {onboardSaving ? 'Creating…' : 'Create client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super admin: extend / renew subscription */}
      {extendModal && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`${card} w-full sm:max-w-md p-5 sm:p-6 space-y-4 rounded-b-none sm:rounded-b-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]`}
            role="dialog"
            aria-modal="true"
            aria-label="Extend subscription"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-white">Extend subscription</h3>
                <p className="text-sm text-slate-400 mt-0.5 break-words">
                  {extendModal.org.business_name} · expires {formatDate(extendModal.org.subscription_expires_at)}
                </p>
              </div>
              <button onClick={() => setExtendModal(null)} aria-label="Close" className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {extendError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{extendError}</span>
              </div>
            )}

            <form onSubmit={handleExtendSubmit} className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1.5">Add time</div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: '30', label: '30 days' },
                    { id: '90', label: '90 days' },
                    { id: '365', label: '1 year' },
                    { id: 'custom', label: 'Custom' },
                  ].map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={extendModal.preset === o.id}
                      onClick={() => setExtendModal({ ...extendModal, preset: o.id })}
                      className={`min-h-11 px-1 rounded-xl border text-xs sm:text-sm font-semibold transition ${
                        extendModal.preset === o.id
                          ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {extendModal.preset === 'custom' && (
                <Field label="Number of days">
                  <input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    required
                    autoFocus
                    value={extendModal.custom}
                    onChange={(e) => setExtendModal({ ...extendModal, custom: e.target.value })}
                    className={inputCls}
                  />
                </Field>
              )}

              <Field label={`Branch limit (optional, now ${extendModal.org.max_shops})`}>
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  placeholder="Leave blank to keep"
                  value={extendModal.max_shops}
                  onChange={(e) => setExtendModal({ ...extendModal, max_shops: e.target.value })}
                  className={inputCls}
                />
              </Field>

              <p className="text-xs text-slate-500 leading-relaxed">
                If the subscription is still running, the days are added to what's left. If it has already expired,
                the new period starts today. The account is also unlocked.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setExtendModal(null)} className={`${btnGhost} min-h-11`}>
                  Cancel
                </button>
                <button type="submit" disabled={extendSaving} className={btnPrimary}>
                  {extendSaving ? 'Extending…' : 'Extend'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit product modal */}
      {editModal && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`${card} w-full sm:max-w-lg p-5 sm:p-6 space-y-4 rounded-b-none sm:rounded-b-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]`}
            role="dialog"
            aria-modal="true"
            aria-label="Edit product"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-white">Edit product</h3>
              <button
                onClick={() => setEditModal(null)}
                aria-label="Close"
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Barcode / SKU">
                <input
                  type="text"
                  required
                  value={editModal.sku}
                  onChange={(e) => setEditModal({ ...editModal, sku: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Category">
                <input
                  type="text"
                  value={editModal.category}
                  onChange={(e) => setEditModal({ ...editModal, category: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Product name" className="sm:col-span-2">
                <input
                  type="text"
                  required
                  value={editModal.name}
                  onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Selling Price (GH₵)">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  required
                  value={editModal.price}
                  onChange={(e) => setEditModal({ ...editModal, price: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Wholesale / Cost Price (GH₵)">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={editModal.cost_price}
                  onChange={(e) => setEditModal({ ...editModal, cost_price: e.target.value })}
                  className={inputCls}
                />
              </Field>
              {Number(editModal.cost_price) > Number(editModal.price) && Number(editModal.price) > 0 && (
                <p className="sm:col-span-2 text-xs text-amber-300">
                  The cost price is higher than the selling price, so each sale will record a loss.
                </p>
              )}
              <Field label="Quantity in stock">
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  required
                  value={editModal.stock_qty}
                  onChange={(e) => setEditModal({ ...editModal, stock_qty: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Low-stock alert at">
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  required
                  value={editModal.min_stock}
                  onChange={(e) => setEditModal({ ...editModal, min_stock: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Promo Discount %">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  inputMode="decimal"
                  value={editModal.discount_percent}
                  onChange={(e) => setEditModal({ ...editModal, discount_percent: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Promo End Date/Time (optional)">
                <input
                  type="datetime-local"
                  value={editModal.promo_expires_at}
                  onChange={(e) => setEditModal({ ...editModal, promo_expires_at: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Product Expiry Date (optional)" className="sm:col-span-2">
                <input
                  type="date"
                  value={editModal.expiry_date}
                  onChange={(e) => setEditModal({ ...editModal, expiry_date: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <div className="sm:col-span-2 grid grid-cols-2 gap-2 pt-1">
                <button type="button" onClick={() => setEditModal(null)} className={`${btnGhost} min-h-11`}>
                  Cancel
                </button>
                <button type="submit" disabled={editSaving} className={btnPrimary}>
                  {editSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete product confirmation */}
      {deleteModal && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`${card} w-full sm:max-w-md p-5 sm:p-6 space-y-4 rounded-b-none sm:rounded-b-2xl max-h-[92dvh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]`}
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete product"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-white">Delete this product?</h3>
                <p className="text-sm text-slate-400 mt-1 break-words">
                  <span className="font-semibold text-slate-200">{deleteModal.name}</span>{' '}
                  <span className="font-mono text-xs">({deleteModal.sku})</span> will be removed from this branch.
                  This cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm space-y-1.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{deleteError}</span>
                </div>
                <p className="text-xs text-rose-200/70 pl-6">
                  Products with past sales usually can’t be deleted. Use Edit and set the stock to 0 to stop selling
                  it.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteModal(null)}
                disabled={deleteLoading}
                className={`${btnGhost} min-h-11`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 rounded-xl bg-rose-500 text-white font-bold text-sm hover:bg-rose-400 active:scale-[0.98] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" /> {deleteLoading ? 'Deleting…' : 'Delete product'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 80mm thermal receipt modal */}
      {receiptModalSale && (
        <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm overflow-y-auto">
          <div className="min-h-full flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className={`${card} w-full sm:max-w-sm p-4 sm:p-5 space-y-4 rounded-b-none sm:rounded-b-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]`}
              role="dialog"
              aria-modal="true"
              aria-label="Customer receipt"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-white">Customer receipt</h3>
                <button onClick={closeReceipt} aria-label="Close receipt" className="p-1 text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div
                id="printable-receipt"
                className="bg-white text-slate-950 p-5 rounded-xl font-mono text-xs space-y-3 max-w-[22rem] mx-auto w-full"
              >
                <div className="text-center border-b border-dashed border-slate-400 pb-3">
                  {businessName && (
                    <div className="font-extrabold text-base uppercase tracking-wide mb-1">{businessName}</div>
                  )}
                  <div className="font-bold text-sm uppercase">{activeShop?.name || 'NexusPOS Retail'}</div>
                  <div>{activeShop?.location}</div>
                  <div className="mt-1.5">Receipt: {receiptModalSale.receipt_number}</div>
                  {receiptModalSale.offline && <div>Offline receipt - pending sync</div>}
                  <div>{new Date(receiptModalSale.created_at).toLocaleString()}</div>
                  {receiptMeta?.cashier && <div>Served by {receiptMeta.cashier}</div>}
                </div>

                <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-3">
                  {receiptModalSale.items.map((item) => (
                    <div key={item.id}>
                      <div className="flex justify-between gap-3">
                        <span className="min-w-0 break-words">
                          {item.quantity}x {item.product_name}
                        </span>
                        <span className="shrink-0">{(Number(item.unit_price) * item.quantity).toFixed(2)}</span>
                      </div>
                      {Number(item.discount_amount) > 0 && (
                        <div className="text-[11px] text-slate-500 pl-3">
                          Promo Savings: -{formatGHS(item.discount_amount)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-bold text-sm">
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
                        <span>
                          {formatGHS(Math.max(0, receiptMeta.tendered - Number(receiptModalSale.total_amount)))}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="text-center text-[11px] pt-3 border-t border-dashed border-slate-400">
                  Thank you for shopping with us!
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => window.print()} className={btnPrimary}>
                  <Printer className="w-4 h-4" /> Print receipt
                </button>
                <button onClick={closeReceipt} className={`${btnGhost} min-h-11`}>
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}