import React, { useEffect, useRef, useState } from 'react';
import {
  Store,
  Menu,
  X,
  ScanBarcode,
  ClipboardCheck,
  TrendingUp,
  WifiOff,
  Sparkles,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  MessageCircle,
  Phone,
  Copy,
  Loader2,
  ShieldCheck,
  Printer,
  Smartphone,
  Banknote,
  Pill,
  ShoppingBasket,
  ShoppingBag,
  Warehouse,
  Lock,
  UserCheck,
  Clock,
  AlertTriangle,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

const WHATSAPP_NUMBER = '233554670252';
const PHONE_DISPLAY = '0554670252';
const DEMO_PASSWORD = 'Demo@1234';

const waLink = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
const ghs = (n) =>
  `GH₵ ${Number(n).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/* ------------------------------------------------------------------ */
/*  Content                                                            */
/* ------------------------------------------------------------------ */
const NAV_LINKS = [
  { id: 'features', label: 'Features' },
  { id: 'industries', label: 'Industries' },
  { id: 'demo', label: 'Live Demo' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'faq', label: 'FAQ' },
];

const INDUSTRIES = [
  {
    id: 'provisions',
    tab: 'Provisions & Mini-Marts',
    icon: ShoppingBasket,
    headline: 'Fast tills for busy provision shops and mini-marts',
    blurb:
      'Scan, charge and move on. Your cashiers stop writing prices in exercise books, and you stop guessing what is left on the shelf.',
    points: [
      'Scan Milo 400g, Ideal Milk or Royal Aroma Rice and the price, promo and stock update instantly',
      'Auto-promotions: set a % discount with an end date and the till applies it for you',
      'Low-stock alerts per item, so you reorder before the shelf is empty',
      'Cash, MTN MoMo, Telecel Cash, AT Money and card tracked on every sale',
    ],
    panelTitle: 'Low-stock watch',
    panelRows: [
      { name: 'Ideal Milk 380g', meta: '6 left · alert at 10', tone: 'warn' },
      { name: 'Royal Aroma Rice 5kg', meta: '3 left · alert at 8', tone: 'danger' },
      { name: 'Milo 400g', meta: '42 left', tone: 'ok' },
    ],
  },
  {
    id: 'pharmacy',
    tab: 'Pharmacies & Chemical Shops',
    icon: Pill,
    headline: 'Never let stock expire on the shelf unnoticed',
    blurb:
      'Record a product expiry date once. NexusPOS flags what is about to expire and suggests a markdown so you recover cost instead of writing it off.',
    points: [
      'Expiry date on every product, with a 45-day clearance watch-list',
      'Expiry Date Auto-Markdowns: one tap applies the suggested discount',
      'Expired items are clearly marked so they can be pulled from the shelf',
      'Cost price versus selling price on every item, so margins are never a guess',
    ],
    panelTitle: 'Expiry clearance',
    panelRows: [
      { name: 'Vitamin C 1000mg', meta: 'Expires in 12 days · suggest 25% off', tone: 'warn' },
      { name: 'Cough syrup 100ml', meta: 'Expires in 5 days · suggest 40% off', tone: 'danger' },
      { name: 'Hand sanitizer 250ml', meta: 'Expires in 38 days', tone: 'ok' },
    ],
  },
  {
    id: 'cosmetics',
    tab: 'Cosmetics & Boutiques',
    icon: ShoppingBag,
    headline: 'Run promos and know which items really make money',
    blurb:
      'Launch a weekend promo on Kleen Touch Lotion, watch it expire on its own, and see the gross profit on every item sold.',
    points: [
      'Timed promotions that switch off automatically at the end date',
      'Promo savings printed on the customer receipt',
      'Best sellers and “frequently bought together” pairs to plan displays and bundles',
      'Print or export a profit statement for any date range',
    ],
    panelTitle: 'Frequently bought together',
    panelRows: [
      { name: 'Kleen Touch Lotion + Body soap', meta: 'Bought together on 28 receipts', tone: 'ok' },
      { name: 'Hair cream + Comb set', meta: 'Bought together on 17 receipts', tone: 'ok' },
      { name: 'Perfume spray + Gift bag', meta: 'Bought together on 9 receipts', tone: 'ok' },
    ],
  },
  {
    id: 'wholesale',
    tab: 'Multi-Branch Wholesale',
    icon: Warehouse,
    headline: 'One owner login. Every branch under control.',
    blurb:
      'Switch between branches in one click, see each branch’s takings, and move stock from your warehouse to a shop without double-entry.',
    points: [
      'Inter-Branch Stock Transfers: stock leaves Branch A and arrives at Branch B in one atomic step',
      'Every transfer is saved with a reference number, who made it and why',
      'Cashiers are locked to their own branch, so nobody sells from the wrong store',
      'Owner-only reports, prices and staff controls',
    ],
    panelTitle: 'Latest transfer',
    panelRows: [
      { name: 'Milo 400g × 24', meta: 'Kumasi Main → Odumase', tone: 'ok' },
      { name: 'Royal Aroma Rice 5kg × 10', meta: 'Kumasi Main → Sunyani', tone: 'ok' },
      { name: 'Note: “Restocking Odumase branch”', meta: 'Audit trail saved', tone: 'info' },
    ],
  },
];

const PLANS = [
  {
    name: 'Standard Shop',
    price: 150,
    setup: 350,
    tagline: 'For a single shop that wants tight control.',
    features: [
      '1 branch',
      'Unlimited products & receipts',
      'Offline mode',
      '80mm receipt printing',
      'Cash & MoMo shift closing (Z-Report)',
      'WhatsApp support',
    ],
  },
  {
    name: 'Multi-Branch Pro',
    price: 300,
    setup: 600,
    popular: true,
    tagline: 'For owners running more than one location.',
    features: [
      'Up to 3 branches',
      'Inter-Branch Stock Transfers',
      'AI Retail Insights',
      'Gross Profit & CSV reports',
      'Everything in Standard Shop',
    ],
  },
  {
    name: 'Enterprise',
    price: 500,
    setup: 1000,
    tagline: 'For growing chains and wholesalers.',
    features: [
      '4+ branches',
      'Custom domain setup',
      'Priority on-site training',
      'Everything in Multi-Branch Pro',
    ],
  },
];

const FAQS = [
  {
    q: 'What happens if my internet or lights go off?',
    a: 'NexusPOS keeps selling. If the internet drops, sales are saved on the device, you can still print the receipt, and everything syncs automatically when the connection returns. A “pending sync” badge shows what is waiting. For power cuts, a laptop or phone battery (or a small UPS for a desktop) keeps the till running.',
  },
  {
    q: 'Can my cashier change prices or delete sales?',
    a: 'No. Cashier accounts are locked to their own branch and can only sell, view receipts and close their shift. Prices, stock, staff, reports and transfers are owner-only, and you can suspend or reset any staff login at any time.',
  },
  {
    q: 'Does it work with my existing barcode scanner and receipt printer?',
    a: 'Standard USB and Bluetooth barcode scanners that type the code and press Enter work out of the box, and receipts are laid out for 80mm thermal printers through your browser’s normal print dialog. If you are unsure about a specific model, send us a photo on WhatsApp and we will confirm.',
  },
  {
    q: 'How fast can you set up my shop?',
    a: 'Send us your product list (even a photo of your price list or a spreadsheet) and your branch details on WhatsApp. We create your account, load your products and train your staff. Tell us your timeline and we will give you a clear date.',
  },
];

/* ------------------------------------------------------------------ */
/*  Small building blocks                                              */
/* ------------------------------------------------------------------ */
const cardCls =
  'bg-white border border-slate-200/80 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)]';
const btnEmerald =
  'inline-flex items-center justify-center gap-2 px-5 min-h-12 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 active:scale-[0.98] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed';
const btnOutline =
  'inline-flex items-center justify-center gap-2 px-5 min-h-12 rounded-xl bg-white border border-slate-300 text-slate-900 font-semibold text-sm hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';
const inputCls =
  'w-full px-3.5 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20';

const toneDot = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  danger: 'bg-rose-500',
  info: 'bg-slate-400',
};

const Eyebrow = ({ children, tone = 'emerald' }) => (
  <span
    className={`inline-block text-xs font-bold tracking-[0.14em] uppercase ${
      tone === 'amber' ? 'text-amber-600' : tone === 'light' ? 'text-emerald-400' : 'text-emerald-600'
    }`}
  >
    {children}
  </span>
);

const SectionHead = ({ eyebrow, title, sub, light = false, center = true }) => (
  <div className={`max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
    <Eyebrow tone={light ? 'light' : 'emerald'}>{eyebrow}</Eyebrow>
    <h2
      className={`mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-balance ${
        light ? 'text-white' : 'text-slate-900'
      }`}
    >
      {title}
    </h2>
    {sub && <p className={`mt-4 text-base sm:text-lg leading-relaxed ${light ? 'text-slate-300' : 'text-slate-600'}`}>{sub}</p>}
  </div>
);

const scrollToId = (id) => {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

/* ------------------------------------------------------------------ */
/*  Hero preview: POS terminal + gross profit dashboard                */
/* ------------------------------------------------------------------ */
const CART = [
  { name: 'Milo 400g', qty: 2, unit: 48.0 },
  { name: 'Ideal Milk 380g', qty: 3, unit: 14.0, promo: 10 },
  { name: 'Royal Aroma Rice 5kg', qty: 1, unit: 95.0 },
  { name: 'Kleen Touch Lotion', qty: 1, unit: 32.0 },
];
const lineTotal = (i) => i.qty * i.unit * (1 - (i.promo || 0) / 100);
const CART_TOTAL = CART.reduce((s, i) => s + lineTotal(i), 0);

const HeroPreview = () => (
  <div className="relative mx-auto w-full max-w-xl lg:max-w-none pb-4 lg:pb-16" aria-label="Preview of the NexusPOS till and dashboard">
    {/* soft backdrop shapes */}
    <div className="absolute -top-6 -right-6 w-56 h-56 rounded-full bg-emerald-100/70 blur-3xl" aria-hidden="true" />
    <div className="absolute bottom-10 -left-8 w-48 h-48 rounded-full bg-amber-100/70 blur-3xl" aria-hidden="true" />

    {/* POS terminal */}
    <div className={`${cardCls} relative overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200/80 bg-slate-50/80">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
          </span>
          <span className="text-xs font-semibold text-slate-700 truncate">POS Terminal · Kumasi Main</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Online
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-emerald-600/40 bg-emerald-50/50 text-sm text-slate-700">
          <ScanBarcode className="w-[18px] h-[18px] text-emerald-600 shrink-0" />
          <span className="truncate">
            Scanned <span className="font-mono font-semibold">6154000012345</span> → Kleen Touch Lotion
          </span>
        </div>

        <ul className="mt-3 divide-y divide-slate-100">
          {CART.map((i) => (
            <li key={i.name} className="py-2.5 flex items-center gap-3">
              <span className="w-7 h-7 shrink-0 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center tabular-nums">
                {i.qty}×
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 truncate">{i.name}</div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {i.promo ? (
                    <>
                      <span className="line-through mr-1.5">{ghs(i.unit)}</span>
                      {ghs(i.unit * (1 - i.promo / 100))} each
                    </>
                  ) : (
                    <>{ghs(i.unit)} each</>
                  )}
                </div>
              </div>
              {i.promo && (
                <span className="shrink-0 text-[10px] font-extrabold text-amber-700 bg-amber-100 border border-amber-300/70 rounded-full px-2 py-0.5">
                  -{i.promo}% PROMO
                </span>
              )}
              <span className="shrink-0 text-sm font-bold text-slate-900 tabular-nums">{ghs(lineTotal(i))}</span>
            </li>
          ))}
        </ul>

        <div className="mt-2 pt-3 border-t border-slate-200 flex items-end justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">Total · Paid by MTN MoMo</div>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {ghs(CART_TOTAL)}
            </div>
          </div>
          <span className="inline-flex items-center gap-2 px-4 min-h-11 rounded-xl bg-emerald-600 text-white text-sm font-bold">
            Charge
          </span>
        </div>
      </div>
    </div>

    {/* Gross profit dashboard (overlaps on large screens) */}
    <div className={`${cardCls} mt-4 lg:mt-0 lg:absolute lg:-bottom-0 lg:-left-10 lg:w-[19rem] p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">Today · Gross profit</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5">
          <TrendingUp className="w-3 h-3" /> 25.0% margin
        </span>
      </div>
      <div className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">{ghs(1214.3)}</div>
      <div className="text-xs text-slate-500 tabular-nums">
        on {ghs(4860.5)} revenue · COGS {ghs(3646.2)}
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
          <span className="inline-flex items-center gap-1">
            <Banknote className="w-3.5 h-3.5 text-emerald-600" /> Cash 58%
          </span>
          <span className="inline-flex items-center gap-1">
            <Smartphone className="w-3.5 h-3.5 text-amber-600" /> MTN MoMo 42%
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-amber-400 overflow-hidden" role="img" aria-label="58 percent cash, 42 percent MoMo">
          <div className="h-full bg-emerald-600 rounded-full" style={{ width: '58%' }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-slate-500 tabular-nums">
          <span>{ghs(2819.09)}</span>
          <span>{ghs(2041.41)}</span>
        </div>
      </div>
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function LandingPage({ onLoginSuccess, onOpenLoginModal }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [industry, setIndustry] = useState(INDUSTRIES[0].id);
  const [openFaq, setOpenFaq] = useState(0);
  const [demoLoading, setDemoLoading] = useState(null); // 'owner' | 'cashier' | null
  const [demoError, setDemoError] = useState('');
  const [copied, setCopied] = useState('');
  const [lead, setLead] = useState({ business: '', owner: '', phone: '', city: '', branches: '1' });
  const [leadSent, setLeadSent] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const go = (id) => {
    setMenuOpen(false);
    scrollToId(id);
  };

  const launchDemo = async (role) => {
    if (demoLoading) return;
    const username = role === 'owner' ? 'demo_owner' : 'demo_cashier';
    setDemoError('');
    setDemoLoading(role);
    try {
      const body = new URLSearchParams();
      body.append('username', username);
      body.append('password', DEMO_PASSWORD);
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const d = data?.detail;
        const msg = Array.isArray(d)
          ? d.map((x) => x.msg).join(', ')
          : d && typeof d === 'object'
          ? d.message
          : d;
        throw new Error(msg || 'The demo could not start. Please try again in a moment.');
      }
      if (typeof onLoginSuccess === 'function') onLoginSuccess(data);
    } catch (err) {
      if (!mounted.current) return;
      setDemoError(
        err instanceof TypeError
          ? 'Could not reach the demo server. Check your internet connection and try again.'
          : err.message
      );
    } finally {
      if (mounted.current) setDemoLoading(null);
    }
  };

  const copy = (key, value) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };

  const submitLead = (e) => {
    e.preventDefault();
    const text =
      `Hello NexusCore Systems, I would like NexusPOS Ghana set up for my shop.\n\n` +
      `Business: ${lead.business.trim()}\n` +
      `Owner: ${lead.owner.trim()}\n` +
      `Phone / WhatsApp: ${lead.phone.trim()}\n` +
      `City / Town: ${lead.city.trim()}\n` +
      `Number of branches: ${lead.branches}`;
    window.open(waLink(text), '_blank', 'noopener,noreferrer');
    setLeadSent(true);
  };

  const planMessage = (p) =>
    `Hello NexusCore Systems, I would like to request onboarding for NexusPOS Ghana, ${p.name} plan ` +
    `(${ghs(p.price)}/month + ${ghs(p.setup)} one-time setup). Please contact me.`;

  const active = INDUSTRIES.find((i) => i.id === industry);
  const ActiveIcon = active.icon;

  return (
    <div className="min-h-dvh bg-white text-slate-900 antialiased tabular-nums" style={{ fontFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');`}</style>

      {/* ============ NAVBAR ============ */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex items-center gap-2.5 shrink-0" aria-label="NexusPOS home">
            <span className="w-9 h-9 rounded-xl bg-[#0F172A] text-emerald-400 flex items-center justify-center">
              <Store className="w-[18px] h-[18px]" />
            </span>
            <span className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-slate-900">NexusPOS</span>
              <span className="block text-[10px] font-medium text-slate-500 -mt-0.5">by NexusCore Systems</span>
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            {NAV_LINKS.map((l) => (
              <button key={l.id} onClick={() => go(l.id)} className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition">
                {l.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button onClick={() => onOpenLoginModal?.()} className="hidden sm:inline-flex items-center justify-center px-4 min-h-10 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition">
              Sign In
            </button>
            <button onClick={() => go('demo')} className="inline-flex items-center justify-center gap-1.5 px-4 min-h-10 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.98] transition">
              Try Live Demo
            </button>
            <button
              className="lg:hidden w-10 h-10 rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-100"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden border-t border-slate-200/70 bg-white px-4 py-3 space-y-1">
            {NAV_LINKS.map((l) => (
              <button key={l.id} onClick={() => go(l.id)} className="w-full text-left px-3 min-h-11 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100">
                {l.label}
              </button>
            ))}
            <button onClick={() => { setMenuOpen(false); onOpenLoginModal?.(); }} className="w-full text-left px-3 min-h-11 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100">
              Sign In
            </button>
          </div>
        )}
      </header>

      <main id="top">
        {/* ============ HERO ============ */}
        <section className="relative overflow-hidden bg-white">
          <div
            className="absolute inset-0 opacity-[0.5]"
            style={{ backgroundImage: 'radial-gradient(#e2e8f0 1px, transparent 1px)', backgroundSize: '22px 22px', maskImage: 'linear-gradient(to bottom, black 40%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, black 40%, transparent)' }}
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-12 sm:pt-16 lg:pt-20 pb-16 sm:pb-24 grid lg:grid-cols-[1.05fr_1fr] gap-12 lg:gap-16 items-center">
            <div>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] sm:text-xs font-bold tracking-wider text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> BUILT FOR GHANAIAN RETAIL &amp; PHARMACY
              </span>
              <h1 className="mt-5 text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.08] text-slate-900 text-balance">
                Complete Control Over Your Shop’s Sales, Stock &amp; Cash—From Anywhere.
              </h1>
              <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 max-w-xl">
                NexusPOS Ghana is the cloud till for shops that are tired of cash going missing and stock disappearing. Sell with a barcode scanner, close every shift to the pesewa, track real profit, and watch every branch from your phone.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <button onClick={() => go('demo')} className={btnEmerald}>
                  Try Live Interactive Demo <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href={waLink('Hello NexusCore Systems, I would like a free shop setup for NexusPOS Ghana.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={btnOutline}
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600" /> Book Free Shop Setup on WhatsApp
                </a>
              </div>
              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-slate-600">
                {[
                  { icon: WifiOff, label: 'Works Offline' },
                  { icon: Printer, label: '80mm Receipt Ready' },
                  { icon: Smartphone, label: 'MTN MoMo & Cash Tracking' },
                ].map(({ icon: Icon, label }) => (
                  <li key={label} className="inline-flex items-center gap-2">
                    <Icon className="w-4 h-4 text-emerald-600" /> {label}
                  </li>
                ))}
              </ul>
            </div>
            <HeroPreview />
          </div>
        </section>

        {/* ============ INDUSTRIES ============ */}
        <section id="industries" className="scroll-mt-16 bg-slate-50/80 border-y border-slate-200/70 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <SectionHead
              eyebrow="Industries"
              title="Shaped around how your kind of shop actually works"
              sub="Pick your business type to see the workflows NexusPOS gives you on day one."
            />

            <div role="tablist" aria-label="Industries" className="mt-10 flex gap-2 overflow-x-auto pb-1 sm:justify-center -mx-4 px-4 sm:mx-0 sm:px-0">
              {INDUSTRIES.map((i) => {
                const Icon = i.icon;
                const on = i.id === industry;
                return (
                  <button
                    key={i.id}
                    role="tab"
                    id={`tab-${i.id}`}
                    aria-selected={on}
                    aria-controls={`panel-${i.id}`}
                    onClick={() => setIndustry(i.id)}
                    className={`shrink-0 inline-flex items-center gap-2 px-4 min-h-11 rounded-full border text-sm font-semibold transition ${
                      on
                        ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${on ? 'text-emerald-400' : 'text-slate-400'}`} /> {i.tab}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              id={`panel-${active.id}`}
              aria-labelledby={`tab-${active.id}`}
              className={`${cardCls} mt-8 grid lg:grid-cols-[1.1fr_1fr] overflow-hidden`}
            >
              <div className="p-6 sm:p-9">
                <span className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                  <ActiveIcon className="w-5 h-5" />
                </span>
                <h3 className="mt-5 text-2xl sm:text-[1.7rem] font-extrabold tracking-tight text-slate-900 text-balance">{active.headline}</h3>
                <p className="mt-3 text-slate-600 leading-relaxed">{active.blurb}</p>
                <ul className="mt-6 space-y-3">
                  {active.points.map((p) => (
                    <li key={p} className="flex items-start gap-3 text-sm sm:text-[15px] text-slate-700 leading-snug">
                      <span className="mt-0.5 w-5 h-5 shrink-0 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-slate-50 border-t lg:border-t-0 lg:border-l border-slate-200/80 p-6 sm:p-9 flex flex-col justify-center">
                <div className="rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold tracking-wide uppercase text-slate-500">
                    {active.panelTitle}
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {active.panelRows.map((r) => (
                      <li key={r.name} className="px-4 py-3.5 flex items-start gap-3">
                        <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${toneDot[r.tone]}`} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">{r.name}</div>
                          <div className="text-xs text-slate-500">{r.meta}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-3 text-xs text-slate-500">Illustrative example of what you will see in your own dashboard.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ FEATURES (BENTO) ============ */}
        <section id="features" className="scroll-mt-16 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <SectionHead
              eyebrow="Core features"
              title="Everything between the barcode and the bank, in one system"
              sub="Six tools that fix the problems Ghanaian shop owners tell us about most."
            />

            <div className="mt-12 grid grid-cols-1 md:grid-cols-6 gap-4 sm:gap-5">
              {/* 1 */}
              <div className={`${cardCls} p-6 sm:p-7 md:col-span-4`}>
                <span className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center"><ScanBarcode className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">Fast Barcode POS &amp; Auto-Promotions</h3>
                <p className="mt-2 text-slate-600 leading-relaxed max-w-xl">
                  Scan, tap or search. Set a promo discount with an end date and the till applies it automatically, just like the supermarket scanners, with the saving printed on the receipt.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3 text-sm">
                  <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="font-semibold text-slate-900">Ideal Milk 380g</span>
                    <span className="text-slate-400 line-through">{ghs(14)}</span>
                    <span className="font-extrabold text-emerald-700">{ghs(12.6)}</span>
                  </span>
                  <span className="text-[11px] font-extrabold text-amber-700 bg-amber-100 border border-amber-300/70 rounded-full px-2.5 py-1">-10% PROMO · ends Sunday</span>
                </div>
              </div>

              {/* 2 */}
              <div className={`${cardCls} p-6 sm:p-7 md:col-span-2`}>
                <span className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center"><ClipboardCheck className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">Exact Cash vs. MoMo Shift Closing</h3>
                <p className="mt-2 text-slate-600 leading-relaxed text-sm sm:text-[15px]">
                  The Z-Report tells you exactly how much cash should be in the drawer and how much came through MoMo. End-of-day shortages have nowhere to hide.
                </p>
                <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between text-sm">
                  <span className="font-semibold text-emerald-800">Cash expected</span>
                  <span className="font-extrabold text-emerald-700">{ghs(2819.09)}</span>
                </div>
              </div>

              {/* 3 */}
              <div className={`${cardCls} p-6 sm:p-7 md:col-span-2`}>
                <span className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center"><TrendingUp className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">True Gross Profit &amp; COGS Accounting</h3>
                <p className="mt-2 text-slate-600 leading-relaxed text-sm sm:text-[15px]">
                  Record what you paid and what you sell for. See revenue, cost of goods and profit margin for any date range, then print the statement or export it to Excel as a CSV.
                </p>
              </div>

              {/* 4 */}
              <div className={`${cardCls} p-6 sm:p-7 md:col-span-2`}>
                <span className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center"><WifiOff className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">Offline-First PWA Resilience</h3>
                <p className="mt-2 text-slate-600 leading-relaxed text-sm sm:text-[15px]">
                  Install it on your desktop or phone. When the internet drops, keep selling and printing receipts. Sales sync by themselves when the network is back.
                </p>
              </div>

              {/* 5 */}
              <div className={`${cardCls} p-6 sm:p-7 md:col-span-2`}>
                <span className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center"><Sparkles className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">AI Restock, Expiry Alerts &amp; Basket Insights</h3>
                <p className="mt-2 text-slate-600 leading-relaxed text-sm sm:text-[15px]">
                  Predicts which items will run out and when, flags products nearing expiry with a suggested markdown, and shows which items customers buy together.
                </p>
              </div>

              {/* 6 */}
              <div className="rounded-2xl bg-[#0F172A] p-6 sm:p-8 md:col-span-6 grid md:grid-cols-[1.2fr_1fr] gap-6 items-center shadow-[0_12px_32px_-14px_rgba(15,23,42,0.5)]">
                <div>
                  <span className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center"><ArrowLeftRight className="w-5 h-5" /></span>
                  <h3 className="mt-4 text-xl sm:text-2xl font-extrabold tracking-tight text-white">Atomic Inter-Branch Stock Transfers &amp; Role Lock</h3>
                  <p className="mt-2 text-slate-300 leading-relaxed max-w-xl">
                    Move stock from Branch A to Branch B in one step: it leaves one shelf and lands on the other together, with no duplicate SKUs and no lost units. Cashiers stay locked to their own branch and to selling only.
                  </p>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-4 text-sm">
                  <div className="text-[11px] font-bold tracking-wider uppercase text-slate-400">Transfer saved</div>
                  <div className="mt-2 flex items-center gap-2 text-white font-semibold">
                    Kumasi Main <ArrowLeftRight className="w-4 h-4 text-emerald-400" /> Odumase
                  </div>
                  <div className="mt-1 text-slate-300">Milo 400g × 24</div>
                  <div className="mt-2 text-xs text-slate-400">“Restocking Odumase branch” · by Owner</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ LIVE DEMO ============ */}
        <section id="demo" className="scroll-mt-16 bg-[#0F172A] py-16 sm:py-24 relative overflow-hidden">
          <div className="absolute -top-24 right-0 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
            <SectionHead
              light
              eyebrow="Live interactive demo"
              title="Don’t take our word for it. Run a real shop in 10 seconds."
              sub="One click signs you into a live NexusPOS with sample products. Sell something, close the shift, explore the owner’s dashboard."
            />

            <div className="mt-12 grid lg:grid-cols-2 gap-5">
              <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-xl">
                <span className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center"><ShieldCheck className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">Owner demo</h3>
                <p className="mt-1.5 text-sm text-slate-600">Full access: inventory, cost prices, profit reports, AI insights, branches, staff and stock transfers.</p>
                <button onClick={() => launchDemo('owner')} disabled={!!demoLoading} className={`${btnEmerald} w-full mt-6`}>
                  {demoLoading === 'owner' ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Waking up demo server...</>
                  ) : (
                    <>Launch Owner Demo (Full Access) <ArrowRight className="w-4 h-4" /></>
                  )}
                </button>
              </div>

              <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-xl">
                <span className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center"><UserCheck className="w-5 h-5" /></span>
                <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">Cashier demo</h3>
                <p className="mt-1.5 text-sm text-slate-600">POS only: see how a cashier is locked to selling, receipts and shift closing, with no access to prices or reports.</p>
                <button onClick={() => launchDemo('cashier')} disabled={!!demoLoading} className={`${btnOutline} w-full mt-6 disabled:opacity-60 disabled:cursor-not-allowed`}>
                  {demoLoading === 'cashier' ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Waking up demo server...</>
                  ) : (
                    <>Launch Cashier Demo (POS Only) <Lock className="w-4 h-4 text-slate-500" /></>
                  )}
                </button>
              </div>
            </div>

            {demoLoading && (
              <p className="mt-4 text-center text-sm text-slate-300" role="status">
                The demo server sleeps when idle, so the first start can take a few seconds.
              </p>
            )}
            {demoError && (
              <div role="alert" className="mt-5 max-w-2xl mx-auto p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/40 text-rose-200 text-sm flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{demoError}</span>
              </div>
            )}

            <div className="mt-8 max-w-3xl mx-auto rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-bold text-white">Prefer to sign in yourself?</div>
                <button onClick={() => onOpenLoginModal?.()} className="text-sm font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5">
                  Open the sign-in screen <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-4 grid sm:grid-cols-2 gap-3">
                {[
                  { key: 'owner', role: 'Owner', user: 'demo_owner' },
                  { key: 'cashier', role: 'Cashier', user: 'demo_cashier' },
                ].map((c) => (
                  <div key={c.key} className="rounded-xl bg-[#0B1220] border border-white/10 p-4">
                    <div className="text-[11px] font-bold tracking-wider uppercase text-slate-400">{c.role}</div>
                    {[
                      { k: `${c.key}-u`, label: 'Username', value: c.user },
                      { k: `${c.key}-p`, label: 'Password', value: DEMO_PASSWORD },
                    ].map((f) => (
                      <div key={f.k} className="mt-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-500">{f.label}</div>
                          <div className="font-mono text-sm text-white truncate">{f.value}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copy(f.k, f.value)}
                          aria-label={`Copy ${c.role} ${f.label.toLowerCase()}`}
                          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 min-h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition"
                        >
                          {copied === f.k ? <><Check className="w-3.5 h-3.5 text-emerald-400" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy</>}
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============ PRICING ============ */}
        <section id="pricing" className="scroll-mt-16 bg-slate-50/80 border-y border-slate-200/70 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <SectionHead
              eyebrow="Pricing"
              title="Simple Ghana Cedi pricing. No hidden charges."
              sub="A monthly fee plus a one-time setup that covers loading your products and training your staff."
            />

            <div className="mt-12 grid lg:grid-cols-3 gap-5 items-stretch">
              {PLANS.map((p) => (
                <div
                  key={p.name}
                  className={`relative flex flex-col rounded-2xl p-6 sm:p-8 ${
                    p.popular
                      ? 'bg-white border-2 border-emerald-600 shadow-[0_20px_40px_-18px_rgba(5,150,105,0.35)] lg:-my-3'
                      : `${cardCls}`
                  }`}
                >
                  {p.popular && (
                    <span className="absolute -top-3.5 left-6 inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-white shadow-sm">
                      <Sparkles className="w-3.5 h-3.5" /> Most Popular
                    </span>
                  )}
                  <h3 className="text-lg font-extrabold tracking-tight text-slate-900">{p.name}</h3>
                  <p className="mt-1 text-sm text-slate-500">{p.tagline}</p>
                  <div className="mt-5 flex items-end gap-1.5">
                    <span className="text-4xl font-extrabold tracking-tight text-slate-900">GH₵ {p.price}</span>
                    <span className="pb-1.5 text-sm font-medium text-slate-500">/ month</span>
                  </div>
                  <div className="mt-1 text-sm text-slate-600">
                    + <span className="font-semibold text-slate-900">GH₵ {p.setup.toLocaleString('en-GH')}</span> one-time setup
                  </div>
                  <ul className="mt-6 space-y-3 flex-1">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-3 text-sm text-slate-700">
                        <span className="mt-0.5 w-5 h-5 shrink-0 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                  <a
                    href={waLink(planMessage(p))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${p.popular ? btnEmerald : btnOutline} w-full mt-8`}
                  >
                    <MessageCircle className="w-4 h-4" /> Request Onboarding on WhatsApp
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ ONBOARDING FORM ============ */}
        <section id="onboarding" className="scroll-mt-16 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 grid lg:grid-cols-[1fr_1.1fr] gap-10 lg:gap-16 items-start">
            <div>
              <Eyebrow>Get started</Eyebrow>
              <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance">
                Tell us about your shop. We’ll do the setup.
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">
                Fill in the short form and it opens a ready-written WhatsApp message to our team. We reply with next steps, a setup date and what we need from you.
              </p>
              <div className="mt-8 space-y-3">
                <a href={`tel:${PHONE_DISPLAY}`} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 hover:border-slate-300 transition">
                  <span className="w-11 h-11 rounded-xl bg-[#0F172A] text-emerald-400 flex items-center justify-center"><Phone className="w-5 h-5" /></span>
                  <span>
                    <span className="block text-xs font-medium text-slate-500">Call us</span>
                    <span className="block text-lg font-extrabold tracking-tight text-slate-900">{PHONE_DISPLAY}</span>
                  </span>
                </a>
                <a href={waLink('Hello NexusCore Systems, I have a question about NexusPOS Ghana.')} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 hover:border-slate-300 transition">
                  <span className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center"><MessageCircle className="w-5 h-5" /></span>
                  <span>
                    <span className="block text-xs font-medium text-slate-500">WhatsApp</span>
                    <span className="block text-lg font-extrabold tracking-tight text-slate-900">{PHONE_DISPLAY}</span>
                  </span>
                </a>
              </div>
            </div>

            <form onSubmit={submitLead} className={`${cardCls} p-6 sm:p-8 grid sm:grid-cols-2 gap-4`}>
              <div className="sm:col-span-2">
                <h3 className="text-xl font-extrabold tracking-tight text-slate-900">Request onboarding</h3>
                <p className="text-sm text-slate-500 mt-1">Takes about a minute.</p>
              </div>
              <label className="block sm:col-span-2">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">Business name</span>
                <input required type="text" autoComplete="organization" placeholder="e.g. Adwoa Provisions" value={lead.business} onChange={(e) => setLead({ ...lead, business: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">Owner name</span>
                <input required type="text" autoComplete="name" value={lead.owner} onChange={(e) => setLead({ ...lead, owner: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">Phone / WhatsApp number</span>
                <input required type="tel" inputMode="tel" autoComplete="tel" placeholder="05X XXX XXXX" value={lead.phone} onChange={(e) => setLead({ ...lead, phone: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">City / Town</span>
                <input required type="text" placeholder="e.g. Kumasi" value={lead.city} onChange={(e) => setLead({ ...lead, city: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">Number of branches</span>
                <select value={lead.branches} onChange={(e) => setLead({ ...lead, branches: e.target.value })} className={inputCls}>
                  {['1', '2', '3', '4', '5+'].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className={`${btnEmerald} sm:col-span-2 mt-1`}>
                <MessageCircle className="w-4 h-4" /> Send onboarding request on WhatsApp
              </button>
              {leadSent && (
                <p role="status" className="sm:col-span-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                  WhatsApp should now be open with your message. Press send there and we will reply shortly.
                </p>
              )}
            </form>
          </div>
        </section>

        {/* ============ FAQ ============ */}
        <section id="faq" className="scroll-mt-16 bg-slate-50/80 border-t border-slate-200/70 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <SectionHead eyebrow="FAQ" title="Questions shop owners ask us" />
            <div className="mt-10 space-y-3">
              {FAQS.map((f, i) => {
                const open = openFaq === i;
                return (
                  <div key={f.q} className={`${cardCls} overflow-hidden`}>
                    <h3>
                      <button
                        id={`faq-btn-${i}`}
                        aria-expanded={open}
                        aria-controls={`faq-panel-${i}`}
                        onClick={() => setOpenFaq(open ? -1 : i)}
                        className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4 min-h-14 text-left"
                      >
                        <span className="font-bold text-slate-900">{f.q}</span>
                        <ChevronDown className={`w-5 h-5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
                      </button>
                    </h3>
                    {open && (
                      <div id={`faq-panel-${i}`} role="region" aria-labelledby={`faq-btn-${i}`} className="px-5 sm:px-6 pb-5 -mt-1 text-slate-600 leading-relaxed">
                        {f.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="bg-[#0F172A] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] gap-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center"><Store className="w-[18px] h-[18px]" /></span>
              <span className="leading-tight">
                <span className="block text-base font-extrabold text-white">NexusPOS Ghana</span>
                <span className="block text-[10px] text-slate-400">by NexusCore Systems</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-400 max-w-xs">
              Cloud point of sale, multi-branch inventory and retail intelligence for Ghanaian shops.
            </p>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Product</div>
            <ul className="mt-3 space-y-2 text-sm">
              {NAV_LINKS.slice(0, 4).map((l) => (
                <li key={l.id}><button onClick={() => go(l.id)} className="hover:text-white transition">{l.label}</button></li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Access</div>
            <ul className="mt-3 space-y-2 text-sm">
              <li><button onClick={() => onOpenLoginModal?.()} className="hover:text-white transition">Staff / Owner Sign In</button></li>
              <li><button onClick={() => go('demo')} className="hover:text-white transition">Try Live Demo</button></li>
              <li><button onClick={() => go('faq')} className="hover:text-white transition">FAQ</button></li>
            </ul>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Contact</div>
            <ul className="mt-3 space-y-2 text-sm">
              <li><a href={`tel:${PHONE_DISPLAY}`} className="hover:text-white transition">Call {PHONE_DISPLAY}</a></li>
              <li><a href={waLink('Hello NexusCore Systems, I have a question about NexusPOS Ghana.')} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">WhatsApp {PHONE_DISPLAY}</a></li>
              <li className="inline-flex items-center gap-1.5 text-slate-400"><Clock className="w-3.5 h-3.5" /> Support on WhatsApp</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row justify-between gap-2">
            <span>© {new Date().getFullYear()} NexusCore Systems. All rights reserved.</span>
            <span>Made in Ghana for Ghanaian retail.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}