'use client';

import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Cloud,
  CreditCard,
  Layers,
  Menu,
  Play,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Wallet,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Solutions', href: '#solutions' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
];

const TRUSTED_BY = ['ShopPlus', 'Cirecles', 'Catalog', 'Layers', 'Quotient'];

const FEATURE_CARDS = [
  {
    icon: BarChart3,
    title: 'Advance analytics',
    body: 'flowOS gives you the blocks needed to create a truly professional view of your sales and web page.',
    tint: 'bg-orange-100 text-orange-600',
    card: 'bg-orange-50',
  },
  {
    icon: CreditCard,
    title: 'Easy payment method',
    body: 'flowOS gives you the blocks needed to create a truly professional view of your sales and web page.',
    tint: 'bg-sky-100 text-sky-600',
    card: 'bg-sky-50',
  },
  {
    icon: Layers,
    title: 'Fully integrated',
    body: 'flowOS gives you the blocks needed to create a truly professional view of your sales and web page.',
    tint: 'bg-lime-100 text-lime-600',
    card: 'bg-lime-50',
  },
] as const;

const SOLUTION_POINTS_A = [
  'Cloud-Based Infrastructure',
  'Real-time Collaboration',
  'Scalability for Growth',
] as const;

const SOLUTION_POINTS_B = [
  'Advanced Reporting',
  'Offline-First Operation',
  'Branch and Staff Management',
] as const;

type Plan = {
  name: string;
  monthly?: number;
  yearly?: number;
  custom?: boolean;
  blurb: string;
  features: readonly string[];
  featured: boolean;
  ctaLabel?: string;
  ctaHref?: string;
};

const PLANS: readonly Plan[] = [
  {
    name: 'Basic',
    monthly: 2500000,
    yearly: 25000000,
    blurb:
      'flowOS gives you the blocks needed to create a truly professional store.',
    features: [
      'Single branch POS',
      'Inventory management',
      'Customizable invoices',
      'Transparent pricing structure',
    ],
    featured: false,
  },
  {
    name: 'Premium',
    monthly: 4950000,
    yearly: 45000000,
    blurb:
      'flowOS gives you the blocks needed to create a truly professional store.',
    features: [
      'Everything in Basic',
      'Multi-branch support',
      'Purchasing and suppliers',
      'Expenses and reporting',
      'Transparent pricing structure',
    ],
    featured: true,
  },
  {
    name: 'Enterprise',
    custom: true,
    blurb:
      'flowOS gives you the blocks needed to create a truly professional store.',
    features: [
      'Everything in Premium',
      'Unlimited staff seats',
      'Custom roles and approvals',
      'Priority support',
      'Transparent pricing structure',
    ],
    featured: false,
    ctaLabel: 'Contact Us',
    ctaHref: '#waitlist',
  },
];

const FAQS = [
  {
    q: 'What is flowOS?',
    a: 'flowOS is an offline-capable business operating system for Nigerian businesses — POS, inventory, sales, purchasing, invoicing, expenses and reporting in one place.',
  },
  {
    q: 'How does flowOS help my business?',
    a: 'It keeps selling even without internet: local writes first, then syncs to the cloud. You get stock truth, money accuracy in kobo, and reports per branch, cashier and day.',
  },
  {
    q: 'Is my data secure on your platform?',
    a: 'Yes. Every organisation’s data is isolated by organisation, access is role-based, and sensitive values are never logged or exposed.',
  },
  {
    q: 'What industries do you cater to?',
    a: 'Retail shops, supermarkets, pharmacies, restaurants, wholesalers and service businesses — anywhere that sells, stocks or invoices.',
  },
  {
    q: 'Can I customize the software to my business needs?',
    a: 'Yes — branches, staff roles, taxes, receipts, and pricing plans adapt to how you already operate.',
  },
] as const;

const ARTICLES = [
  {
    tag: 'Retail',
    date: 'Nov 28, 2026',
    title: 'Making this the variation of all passages of the majority',
  },
  {
    tag: 'Growth',
    date: 'Nov 20, 2026',
    title: 'Cartolina Reaches its revenue goals faster with flowOS',
  },
  {
    tag: 'Retail',
    date: 'Nov 12, 2026',
    title: 'Making this the variation of all passages of the majority',
  },
] as const;

/**
 * Display-only NGN formatting for the landing page's static plan prices.
 * Grouping is done manually (not via Intl) so the server prerender and the
 * client hydration always produce identical strings. Returns null for
 * missing or non-finite input so callers render "Custom" instead of "₦NaN".
 */
export function formatNgn(minor: number | undefined): string | null {
  if (minor == null || !Number.isFinite(minor)) return null;
  const major = Math.round(minor / 100);
  const grouped = Math.abs(major)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `₦${major < 0 ? '-' : ''}${grouped}`;
}

const BARS = [38, 52, 44, 78, 60, 46, 58];

function DashboardMock() {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute -inset-3 rounded-[2rem] bg-lime-300 sm:-inset-4"
      />
      <div className="relative overflow-hidden rounded-3xl bg-neutral-900 p-5 text-white shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Spending</p>
          <div className="flex gap-1.5" aria-hidden>
            <span className="h-2 w-2 rounded-full bg-red-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-lime-400" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {['10,234', '10,234', '10,234'].map((v, i) => (
            <div key={i} className="rounded-xl bg-white/10 px-2 py-2">
              <p className="text-[10px] uppercase tracking-wide text-white/60">
                Sales
              </p>
              <p className="text-sm font-bold">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-28 items-end justify-between gap-2 rounded-2xl bg-white p-3">
          {BARS.map((h, i) => (
            <div
              key={i}
              style={{ height: `${h}%` }}
              className={cn(
                'w-full rounded-md',
                i === 3 ? 'bg-orange-500' : 'bg-orange-200',
              )}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-white/70">
          <span>Total sale amount</span>
          <span>Total sale amount</span>
        </div>
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span>200k sales</span>
          <span>8% verdict done</span>
        </div>
      </div>
      <div className="absolute -left-4 top-1/2 hidden -translate-y-1/2 items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-xl sm:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-900 text-white">
          <Wallet className="h-4 w-4" aria-hidden />
        </span>
        <span>
          <span className="block text-[11px] text-neutral-500">
            Total balance
          </span>
          <span className="block text-sm font-bold text-neutral-900">
            ₦456.21
          </span>
        </span>
      </div>
    </div>
  );
}

function PhotoPanel({
  icon: Icon,
  title,
  tint,
}: {
  icon: typeof Cloud;
  title: string;
  tint: string;
}) {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute -inset-3 rounded-[2rem] bg-indigo-500"
      />
      <div className="relative flex aspect-[4/3] flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-neutral-200 via-neutral-300 to-neutral-400 text-neutral-600">
        <span
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-2xl',
            tint,
          )}
        >
          <Icon className="h-7 w-7" aria-hidden />
        </span>
        <p className="text-sm font-medium">{title}</p>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [yearly, setYearly] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#FFFBF4] text-neutral-900">
      {/* Nav */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <a
          href="#"
          className="flex items-center gap-2"
          aria-label="flowOS home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 font-bold text-white">
            f
          </span>
          <span className="text-lg font-bold">flowOS</span>
        </a>
        <nav
          className="hidden items-center gap-6 text-sm font-medium text-neutral-600 md:flex"
          aria-label="Primary"
        >
          {NAV_LINKS.map((l) => (
            <a key={l.label} href={l.href} className="hover:text-neutral-900">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          <a
            href="/login"
            className="text-sm font-medium text-neutral-700 hover:text-neutral-900"
          >
            Sign in
          </a>
          <a
            href="#waitlist"
            className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:border-neutral-400"
          >
            Join Waitlist
          </a>
          <a
            href="/register"
            className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700"
          >
            Get Started
          </a>
        </div>
        <button
          type="button"
          className="rounded-lg p-2 hover:bg-neutral-100 md:hidden"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden />
          ) : (
            <Menu className="h-5 w-5" aria-hidden />
          )}
        </button>
      </header>
      {menuOpen ? (
        <nav
          className="mx-4 rounded-2xl bg-white p-4 shadow-lg md:hidden"
          aria-label="Mobile"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((l) => (
              <a
                key={l.label}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
              >
                {l.label}
              </a>
            ))}
            <a
              href="#waitlist"
              onClick={() => setMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              Join Waitlist
            </a>
            <a
              href="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              Sign in
            </a>
            <a
              href="/register"
              className="mt-1 rounded-full bg-neutral-900 px-4 py-2 text-center text-sm font-semibold text-white"
            >
              Get Started
            </a>
          </div>
        </nav>
      ) : null}

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-6 sm:px-6 lg:grid-cols-2">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            MODERN BUSINESS CLOUD
          </p>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">
            Transforming businesses with technology.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-neutral-500">
            flowOS gives you the blocks needed to create a truly professional
            business — POS, inventory, invoicing and reports that work even
            offline.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
            >
              Get Started Now
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <a
              href="#solutions"
              className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-5 py-2.5 text-sm font-semibold text-neutral-800 hover:border-neutral-300"
            >
              <Play className="h-4 w-4" aria-hidden />
              Watch How We Help
            </a>
          </div>
          <div className="mt-6 flex items-center gap-3">
            <div className="flex -space-x-2" aria-hidden>
              {['AO', 'CK', 'MN'].map((n) => (
                <span
                  key={n}
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFFBF4] bg-neutral-300 text-[10px] font-bold text-neutral-700"
                >
                  {n}
                </span>
              ))}
            </div>
            <p className="text-xs text-neutral-500">
              Join other top businesses and start
              <br />
              boosting your reputation today.
            </p>
          </div>
        </div>
        <DashboardMock />
      </section>

      {/* Trusted strip */}
      <section className="border-y border-neutral-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-5 sm:px-6">
          <p className="w-full text-center text-xs text-neutral-400 sm:w-auto sm:text-left">
            Trusted by industry leaders
          </p>
          {TRUSTED_BY.map((b) => (
            <span
              key={b}
              className="flex items-center gap-1.5 text-sm font-bold text-neutral-500"
            >
              <span
                aria-hidden
                className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-[10px] text-indigo-600"
              >
                ✦
              </span>
              {b}
            </span>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="mx-auto max-w-xl text-center text-2xl font-extrabold leading-snug sm:text-3xl">
          Empowering your business every day with curated solutions
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {FEATURE_CARDS.map((f) => (
            <article key={f.title} className={cn('rounded-3xl p-6', f.card)}>
              <span
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl',
                  f.tint,
                )}
              >
                <f.icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-base font-bold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-500">
                {f.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Solutions (dark) */}
      <section id="solutions" className="bg-neutral-900 py-14 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <PhotoPanel
            icon={ShoppingCart}
            title="Sell even when offline"
            tint="bg-white text-orange-500"
          />
          <div>
            <p className="inline-block rounded-full bg-lime-300 px-3 py-1 text-[11px] font-bold text-neutral-900">
              FULLY OPTIMIZED
            </p>
            <h2 className="mt-3 text-2xl font-extrabold leading-snug sm:text-3xl">
              Connecting businesses, empowering dreams
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/60">
              flowOS gives you the blocks needed to create a truly professional
              business with local-first POS, real-time sync, and reports you can
              trust.
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {SOLUTION_POINTS_A.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-lime-300" aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 sm:px-6 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <p className="inline-block rounded-full bg-orange-500 px-3 py-1 text-[11px] font-bold text-white">
              FULLY OPTIMIZED
            </p>
            <h2 className="mt-3 text-2xl font-extrabold leading-snug sm:text-3xl">
              Great overview of your{' '}
              <span className="text-lime-300 underline decoration-lime-300/60 underline-offset-4">
                entire sales funnel
              </span>{' '}
              &amp; leads
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-white/80">
              {SOLUTION_POINTS_B.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-lime-300" aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex items-center gap-3 rounded-2xl bg-white p-4 text-neutral-900">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-300 font-bold">
                M
              </span>
              <span className="flex-1">
                <span className="block text-sm font-bold">Advanced Report</span>
                <span className="block text-xs text-neutral-500">
                  Daily sales, cashier and branch breakdowns.
                </span>
              </span>
              <a
                href="/register"
                className="text-xs font-semibold text-neutral-700 underline underline-offset-2"
              >
                Learn More
              </a>
            </div>
          </div>
          <div className="relative order-1 lg:order-2">
            <div
              aria-hidden
              className="absolute -inset-3 rounded-[2rem] bg-lime-300"
            />
            <div className="relative flex aspect-[4/3] flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-neutral-200 via-neutral-300 to-neutral-400 text-neutral-600">
              <Wifi className="h-7 w-7" aria-hidden />
              <p className="text-sm font-medium">Syncs when you reconnect</p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-center text-2xl font-extrabold sm:text-3xl">
          Choose a plan that works for you
        </h2>
        <p className="mt-2 text-center text-sm text-neutral-500">
          flowOS gives you the blocks needed to create a truly professional
          business.
        </p>
        <div
          className="mx-auto mt-5 flex w-fit items-center gap-1 rounded-full bg-neutral-100 p-1 text-sm font-medium"
          role="group"
          aria-label="Billing period"
        >
          {(['Monthly', 'Yearly'] as const).map((label) => {
            const active = yearly === (label === 'Yearly');
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() => setYearly(label === 'Yearly')}
                className={cn(
                  'rounded-full px-4 py-1.5',
                  active
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-500 hover:text-neutral-900',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => {
            const amount = yearly ? p.yearly : p.monthly;
            return (
              <article
                key={p.name}
                className={cn(
                  'relative rounded-3xl border p-6',
                  p.featured
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-200 bg-white',
                )}
              >
                {p.featured ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-lime-300 px-3 py-0.5 text-[11px] font-bold text-neutral-900">
                    MOST POPULAR
                  </span>
                ) : null}
                <h3 className="text-sm font-bold">{p.name}</h3>
                <p
                  className={cn(
                    'mt-1 text-xs leading-relaxed',
                    p.featured ? 'text-white/60' : 'text-neutral-500',
                  )}
                >
                  {p.blurb}
                </p>
                <p className="mt-4 text-3xl font-extrabold">
                  {(() => {
                    const formatted =
                      p.custom || amount == null ? null : formatNgn(amount);
                    return formatted == null ? (
                      'Custom'
                    ) : (
                      <>
                        {formatted}
                        <span
                          className={cn(
                            'text-sm font-normal',
                            p.featured ? 'text-white/60' : 'text-neutral-400',
                          )}
                        >
                          /{yearly ? 'yr' : 'mo'}
                        </span>
                      </>
                    );
                  })()}
                </p>
                <ul className="mt-4 space-y-2 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check
                        className={cn(
                          'h-4 w-4',
                          p.featured ? 'text-lime-300' : 'text-orange-500',
                        )}
                        aria-hidden
                      />
                      <span
                        className={p.featured ? 'text-white/85' : undefined}
                      >
                        {f}
                      </span>
                    </li>
                  ))}
                </ul>
                <a
                  href={p.ctaHref ?? '/register'}
                  className={cn(
                    'mt-6 block rounded-full py-2.5 text-center text-sm font-semibold',
                    p.featured
                      ? 'bg-orange-500 text-white hover:bg-orange-600'
                      : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200',
                  )}
                >
                  {p.ctaLabel ?? 'Get Started Now'}
                </a>
              </article>
            );
          })}
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-14 sm:px-6 lg:grid-cols-2">
        <div className="flex aspect-square flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-neutral-700 via-neutral-800 to-neutral-900 text-white/70">
          <Star className="h-8 w-8" aria-hidden />
          <p className="text-sm font-medium">Loved by shop owners</p>
        </div>
        <div>
          <p className="inline-block rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-bold text-neutral-600">
            CUSTOMER STORIES
          </p>
          <h2 className="mt-3 text-2xl font-extrabold leading-snug sm:text-3xl">
            What our customers say about flowOS
          </h2>
          <figure className="mt-5 rounded-3xl border border-neutral-200 bg-white p-6">
            <blockquote className="text-sm leading-relaxed text-neutral-600">
              “Using flowOS, our team’s productivity soared. The intuitive
              interface and powerful collaboration features streamlined our
              workflow and won us back so much time every single day.”
            </blockquote>
            <figcaption className="mt-4 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-900 text-xs font-bold text-white">
                JW
              </span>
              <span>
                <span className="block text-sm font-bold">Jenny Wilson</span>
                <span className="block text-xs text-neutral-500">
                  Retail Owner, Lagos
                </span>
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 pb-14 sm:px-6">
        <h2 className="text-center text-2xl font-extrabold sm:text-3xl">
          Frequently Asked Questions
        </h2>
        <p className="mt-2 text-center text-sm text-neutral-500">
          flowOS gives you the blocks needed to create a truly professional
          business.
        </p>
        <div className="mt-6 space-y-3">
          {FAQS.map((f, i) => {
            const open = openFaq === i;
            return (
              <div
                key={f.q}
                className="overflow-hidden rounded-2xl border border-neutral-200 bg-white"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold"
                >
                  {f.q}
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-neutral-400 transition-transform',
                      open && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </button>
                {open ? (
                  <p className="px-5 pb-4 text-sm leading-relaxed text-neutral-500">
                    {f.a}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* News */}
      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <h2 className="text-center text-2xl font-extrabold sm:text-3xl">
          Latest News &amp; Articles
        </h2>
        <p className="mt-2 text-center text-sm text-neutral-500">
          flowOS gives you the blocks needed to create a truly professional
          business.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {ARTICLES.map((a) => (
            <article
              key={a.title + a.date}
              className="overflow-hidden rounded-3xl border border-neutral-200 bg-white"
            >
              <div className="flex aspect-[16/10] flex-col items-start justify-end gap-2 bg-gradient-to-br from-neutral-200 via-neutral-300 to-neutral-400 p-4">
                <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
                  {a.tag}
                </span>
              </div>
              <div className="p-5">
                <p className="text-xs text-neutral-400">{a.date}</p>
                <h3 className="mt-1 text-sm font-bold leading-snug">
                  {a.title}
                </h3>
                <a
                  href="#"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-orange-500 hover:text-orange-600"
                >
                  Read Full Article
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer id="waitlist" className="bg-neutral-900 text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <h2 className="max-w-md text-2xl font-extrabold leading-snug">
              Subscribe our{' '}
              <span className="text-lime-300 underline decoration-lime-300/60 underline-offset-4">
                newsletter
              </span>{' '}
              to get update information
            </h2>
            <form
              className="flex w-full max-w-md items-center gap-2 rounded-full bg-white p-1.5"
              onSubmit={(e) => e.preventDefault()}
            >
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                placeholder="Your email address"
                className="w-full bg-transparent px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
              />
              <button
                type="submit"
                className="shrink-0 rounded-full bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
              >
                Get Started
              </button>
            </form>
          </div>
          <div className="mt-10 grid gap-8 border-t border-white/10 pt-8 text-sm md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <p className="flex items-center gap-2 text-base font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500 text-white">
                  f
                </span>
                flowOS
              </p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-white/50">
                The offline-capable business operating system for Nigerian
                businesses — sell, stock, invoice and report with confidence.
              </p>
              <div className="mt-4 space-y-1.5 text-xs text-white/50">
                <p className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  Organisation-scoped, role-based access
                </p>
                <p className="flex items-center gap-2">
                  <Cloud className="h-3.5 w-3.5" aria-hidden />
                  Offline-first with cloud sync
                </p>
                <p className="flex items-center gap-2">
                  <Zap className="h-3.5 w-3.5" aria-hidden />
                  Money-safe to the kobo
                </p>
              </div>
            </div>
            {(
              [
                [
                  'Product',
                  ['POS Terminal', 'Inventory', 'Invoicing', 'Reports'],
                ],
                ['Company', ['About', 'Careers', 'Contact']],
                ['Resources', ['Documentation', 'Release Notes', 'Support']],
              ] as const
            ).map(([title, links]) => (
              <nav key={title} aria-label={title}>
                <p className="font-semibold">{title}</p>
                <ul className="mt-3 space-y-2 text-white/50">
                  {links.map((l) => (
                    <li key={l}>
                      <a href="#" className="hover:text-white">
                        {l}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <p
            className="mt-10 border-t border-white/10 pt-6 text-center text-xs text-white/40"
            suppressHydrationWarning
          >
            © {new Date().getFullYear()} flowOS. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
