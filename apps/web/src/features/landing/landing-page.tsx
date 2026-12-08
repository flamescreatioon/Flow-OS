'use client';

import Image from 'next/image';
import Link from 'next/link';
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
Sparkles,
Wallet,
X,
Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type { LandingContent } from '@/types';

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Solutions', href: '#solutions' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
];

const TRUSTED_BY = [
  'Retail',
  'Restaurant',
  'Wholesale',
  'Factories',
  'Services',
];

const FEATURE_CARDS = [
  {
    icon: BarChart3,
title: 'Fast offline POS',
body: 'Ring up sales in seconds with zero network. Cash, transfer, discounts, and receipts, all queued and synced automatically.',
    tint: 'bg-orange-100 text-orange-600',
    card: 'bg-orange-50',
  },
  {
    icon: CreditCard,
title: 'Stock you can trust',
body: 'Every sale, purchase, and transfer is a tracked movement. Low-stock alerts and per-branch levels, no guesswork.',
    tint: 'bg-sky-100 text-sky-600',
    card: 'bg-sky-50',
  },
  {
    icon: Layers,
title: 'Money accurate to the kobo',
body: 'No float rounding, ever. Cashier closures, expenses, and profit reports that balance every time.',
    tint: 'bg-lime-100 text-lime-600',
    card: 'bg-lime-50',
  },
] as const;

const SOLUTION_POINTS_A = [
'Works fully offline',
'Auto-sync with conflict safety',
'Per-cashier, per-branch tracking',
] as const;

const SOLUTION_POINTS_B = [
'Advanced reports',
'Low-stock alerts',
'Staff roles and approvals',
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
blurb: 'For single shops getting organized.',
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
blurb: 'For growing businesses.',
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
blurb: 'For chains and franchises.',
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
a: 'Yes — flowOS saves sales on-device first and syncs later, so downtime never stops you. You get stock truth, money accuracy in kobo, and reports per branch, cashier and day.',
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
title: 'How to stop silent stock loss in a busy shop',
image:
'https://images.unsplash.com/photo-1583258292688-d0213dc5a3a8?auto=format&fit=crop&w=1200&q=80',
imageAlt: 'Stocked retail shelves in a busy shop',
},
{
tag: 'Growth',
date: 'Nov 20, 2026',
title: 'Closing cashier sales without stories that touch',
image:
'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&q=80',
imageAlt: 'Cashier closing sales at the till',
},
{
tag: 'Retail',
date: 'Nov 12, 2026',
title: 'From one shop to three: when to add a branch',
image:
'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=80',
imageAlt: 'Front of a retail store ready for customers',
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
          <span>Total sales</span>
          <span>This week</span>
        </div>
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span>200k sales</span>
          <span>8% growth</span>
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
src,
alt,
title,
tint,
}: {
src: string;
alt: string;
title: string;
tint: string;
}) {
return (
<div className="relative">
<div
aria-hidden
className="absolute -inset-3 rounded-[2rem] bg-indigo-500"
/>
<div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
<Image
src={src}
alt={alt}
fill
sizes="(max-width: 768px) 100vw, 50vw"
className="object-cover"
/>
<span
className={cn(
'absolute bottom-3 left-3 flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-white backdrop-blur',
tint,
)}
>
{title}
</span>
</div>
</div>
);
}

/**
 * The shipped copy, used when the API is unreachable or the operator has not
 * overridden a field. Mirrors LandingContentService::defaults() on the API.
 */
const DEFAULT_CONTENT: LandingContent = {
  hero: {
    eyebrow: 'BUILT FOR NIGERIAN BUSINESS',
    title: 'Sell every day, with or without internet.',
    subtitle:
      "flowOS is your shop's operating system — POS, inventory, invoicing, and reports in one place. Sell through network downtime, sync when you're back, and know your stock and cash to the kobo.",
    primary_cta_label: 'Get Started Now',
    primary_cta_href: '/register',
    secondary_cta_label: 'See How It Works',
    secondary_cta_href: '#solutions',
    social_proof: 'Trusted by 500+ shops, pharmacies, and restaurants across Nigeria.',
  },
  trusted_by: [...TRUSTED_BY],
  features: {
    title: 'Everything you need to run the whole shop',
    items: FEATURE_CARDS.map((f) => ({ title: f.title, body: f.body })),
  },
  pricing: {
    title: 'Simple pricing in naira. No surprises.',
    subtitle:
      'Start with one shop, scale to many branches. Every plan includes offline POS, cloud backup, and support.',
    plans: PLANS.map((p) => ({
      name: p.name,
      monthly: p.monthly ?? null,
      yearly: p.yearly ?? null,
      blurb: p.blurb,
      features: [...p.features],
      featured: p.featured,
      cta_label: p.ctaLabel ?? null,
      cta_href: p.ctaHref ?? null,
    })),
  },
  faq: {
    title: 'Frequently Asked Questions',
    subtitle: 'Answers about offline sales, stock, pricing, and getting started.',
    items: FAQS.map((f) => ({ q: f.q, a: f.a })),
  },
  footer: {
    tagline:
      'The offline-capable business operating system for Nigerian businesses — sell, stock, invoice and report with confidence.',
    support_email: 'support@flowos.ng',
  },
};

export function LandingPage({ content = DEFAULT_CONTENT }: { content?: LandingContent }) {
const [menuOpen, setMenuOpen] = useState(false);
const [yearly, setYearly] = useState(false);
const [openFaq, setOpenFaq] = useState<number | null>(0);
const [subscribed, setSubscribed] = useState(false);
const [subscribeError, setSubscribeError] = useState<string | null>(null);
const [subscribing, setSubscribing] = useState(false);

async function handleSubscribe(email: string) {
setSubscribing(true);
setSubscribeError(null);
try {
const res = await fetch(
`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1'}/waitlist`,
{
method: 'POST',
headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
body: JSON.stringify({ email, source: 'landing' }),
},
);
if (!res.ok) {
const body = await res.json().catch(() => null);
const firstFieldError =
body?.error?.details?.fields != null
? Object.values(
body.error.details.fields as Record<string, string[]>,
).flat()[0]
: null;
throw new Error(
firstFieldError ??
body?.error?.message ??
'Could not join the list. Please try again.',
);
}
setSubscribed(true);
} catch (err) {
setSubscribeError(
err instanceof Error ? err.message : 'Please try again.',
);
} finally {
setSubscribing(false);
}
}

  return (
    <div className="min-h-screen bg-[#FFFBF4] text-neutral-900">
      {/* Nav */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2"
          aria-label="flowOS home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 font-bold text-white">
            f
          </span>
          <span className="text-lg font-bold">flowOS</span>
        </Link>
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
                {content.hero.eyebrow}
              </p>
              <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">
                {content.hero.title}
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-neutral-500">
                {content.hero.subtitle}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href={content.hero.primary_cta_href}
                  className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
                >
                  {content.hero.primary_cta_label}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
                <a
                  href={content.hero.secondary_cta_href}
                  className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-5 py-2.5 text-sm font-semibold text-neutral-800 hover:border-neutral-300"
                >
                  <Play className="h-4 w-4" aria-hidden />
                  {content.hero.secondary_cta_label}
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
              <p className="text-xs text-neutral-500">{content.hero.social_proof}</p>
          </div>
        </div>
        <DashboardMock />
      </section>

      {/* Trusted strip */}
      <section className="border-y border-neutral-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-5 sm:px-6">
          <p className="w-full text-center text-xs text-neutral-400 sm:w-auto sm:text-left">
            Trusted by businesses across Umuahia, Warri, Benin, PH
          </p>
              {content.trusted_by.map((b) => (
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
              {content.features.title}
            </h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {content.features.items.map((item, index) => {
                // Icons and tints are presentation, not content: cycle the
                // shipped palette so any number of cards still looks designed.
                const visual = FEATURE_CARDS[index % FEATURE_CARDS.length];
                return (
                  <article
                    key={`${item.title}-${index}`}
                    className={cn('rounded-3xl p-6', visual.card)}
                  >
                    <span
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-xl',
                        visual.tint,
                      )}
                    >
                      <visual.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <h3 className="mt-4 text-base font-bold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-neutral-500">
                      {item.body}
                    </p>
                  </article>
                );
              })}
            </div>
      </section>

      {/* Solutions (dark) */}
      <section id="solutions" className="bg-neutral-900 py-14 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
<PhotoPanel
src="https://images.unsplash.com/photo-1556740738-b6a63e27c4df?auto=format&fit=crop&w=1200&q=80"
alt="Shopkeeper ringing up a sale at a market till"
title="Sell even when offline"
tint="bg-neutral-900/70"
/>
          <div>
<p className="inline-block rounded-full bg-lime-300 px-3 py-1 text-[11px] font-bold text-neutral-900">
NEVER LOSE A SALE
</p>
<h2 className="mt-3 text-2xl font-extrabold leading-snug sm:text-3xl">
Light out? Network down? Keep selling.
</h2>
<p className="mt-3 text-sm leading-relaxed text-white/60">
Every sale saves on-device first, then syncs safely. No
double-charges, no missing sales.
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
KNOW YOUR NUMBERS
</p>
<h2 className="mt-3 text-2xl font-extrabold leading-snug sm:text-3xl">
See your{' '}
<span className="text-lime-300 underline decoration-lime-300/60 underline-offset-4">
whole business
</span>{' '}
at a glance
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
                href="#features"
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
<div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
<Image
src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&q=80"
alt="Cashier accepting a card payment in a shop"
fill
sizes="(max-width: 768px) 100vw, 50vw"
className="object-cover"
/>
<span className="absolute bottom-3 left-3 rounded-full bg-neutral-900/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
Syncs when you reconnect
</span>
</div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-extrabold sm:text-3xl">
              {content.pricing.title}
            </h2>
            <p className="mt-2 text-center text-sm text-neutral-500">
              {content.pricing.subtitle}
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
              {content.pricing.plans.map((p) => {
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
                        const formatted = amount == null ? null : formatNgn(amount);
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
                      href={p.cta_href ?? '/register'}
                      className={cn(
                        'mt-6 block rounded-full py-2.5 text-center text-sm font-semibold',
                        p.featured
                          ? 'bg-orange-500 text-white hover:bg-orange-600'
                          : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200',
                      )}
                    >
                      {p.cta_label ?? 'Get Started Now'}
                    </a>
              </article>
            );
          })}
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-14 sm:px-6 lg:grid-cols-2">
<div className="relative aspect-square overflow-hidden rounded-3xl">
<Image
src="https://images.unsplash.com/photo-1604719312566-8912e9227c6a?auto=format&fit=crop&w=1200&q=80"
alt="Smiling shop owner behind the counter"
fill
sizes="(max-width: 768px) 100vw, 50vw"
className="object-cover"
/>
<span className="absolute bottom-3 left-3 rounded-full bg-neutral-900/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
Loved by shop owners
</span>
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
&ldquo;NEPA took light, network went with it &mdash; we kept
selling. At close of day, cash balanced to the kobo. That has
never happened before.&rdquo;
</blockquote>
<figcaption className="mt-4 flex items-center gap-3">
<span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-900 text-xs font-bold text-white">
AO
</span>
<span>
<span className="block text-sm font-bold">Adaeze O.</span>
<span className="block text-xs text-neutral-500">
Boutique Owner, Umuahia
</span>
</span>
</figcaption>
          </figure>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 pb-14 sm:px-6">
            <h2 className="text-center text-2xl font-extrabold sm:text-3xl">
              {content.faq.title}
            </h2>
            <p className="mt-2 text-center text-sm text-neutral-500">
              {content.faq.subtitle}
            </p>
            <div className="mt-6 space-y-3">
              {content.faq.items.map((f, i) => {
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
Shop tips on stock, cashier closing, and growing to more branches.
</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {ARTICLES.map((a) => (
            <article
              key={a.title + a.date}
              className="overflow-hidden rounded-3xl border border-neutral-200 bg-white"
            >
<div className="relative aspect-[16/10] overflow-hidden">
<Image
src={a.image}
alt={a.imageAlt}
fill
sizes="(max-width: 768px) 100vw, 50vw"
className="object-cover"
/>
<span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
{a.tag}
</span>
</div>
              <div className="p-5">
                <p className="text-xs text-neutral-400">{a.date}</p>
                <h3 className="mt-1 text-sm font-bold leading-snug">
                  {a.title}
                </h3>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-orange-500">
                  Full article coming soon
                </span>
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
Get shop tips and{' '}
<span className="text-lime-300 underline decoration-lime-300/60 underline-offset-4">
product updates
</span>{' '}
once a month
</h2>
          {subscribed ? (
            <p
              role="status"
              className="w-full max-w-md rounded-2xl bg-white/10 px-5 py-4 text-sm font-medium text-white"
            >
              You&apos;re on the list — shop tips and product updates, once
              a month.
            </p>
) : (
<div className="w-full max-w-md">
<form
className="flex w-full items-center gap-2 rounded-full bg-white p-1.5"
onSubmit={(e) => {
e.preventDefault();
const data = new FormData(e.currentTarget);
const email = String(data.get('email') ?? '').trim();
if (email) void handleSubscribe(email);
}}
>
<label htmlFor="newsletter-email" className="sr-only">
Email address
</label>
<input
id="newsletter-email"
name="email"
type="email"
required
placeholder="Your email address"
disabled={subscribing}
className="w-full bg-transparent px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 disabled:opacity-60"
/>
<button
type="submit"
disabled={subscribing}
className="shrink-0 rounded-full bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
>
{subscribing ? 'Joining…' : 'Get Started'}
</button>
</form>
{subscribeError ? (
<p role="alert" className="mt-2 text-sm text-red-300">
{subscribeError}
</p>
) : null}
</div>
)}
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
                  {content.footer.tagline}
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
                    <li key={l}>{l}</li>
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
