'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export const TOUR_COMPLETED_KEY = 'flowos.tourCompleted';

const TOUR_STEPS = [
  {
    title: 'Meet your dashboard',
    body: 'This is home base: sales, stock, and money at a glance for your new business.',
  },
  {
    title: 'Make your first sale',
    body: 'Head to POS to record a sale in seconds — cash, transfer, or card.',
  },
  {
    title: 'Stock truth',
    body: 'Every sale moves inventory. Low-stock alerts keep your shelves full.',
  },
  {
    title: 'Kobo-accurate reports',
    body: 'Invoices, expenses, and revenue reconcile to the kobo — no float math.',
  },
  {
    title: "You're set",
    body: 'Your workspace is ready. Add products, invite staff, and start selling.',
  },
] as const;

export function isTourCompleted(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(TOUR_COMPLETED_KEY) === '1';
}

export function DashboardTour({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const last = index === TOUR_STEPS.length - 1;
  const step = TOUR_STEPS[index];

  function finish(): void {
    try {
      window.localStorage.setItem(TOUR_COMPLETED_KEY, '1');
    } catch {
      // Storage may be unavailable; the tour still closes.
    }
    onDone();
  }

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={`Onboarding tour: ${step.title}`}
      className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-3xl border border-orange-200 bg-white p-6 shadow-xl sm:bottom-8 sm:right-8 sm:left-auto sm:translate-x-0"
    >
      <p aria-live="polite" className="text-xs font-semibold uppercase tracking-wide text-orange-600">
        Tour {index + 1} of {TOUR_STEPS.length}
      </p>
      <h2 className="mt-1 text-lg font-semibold text-gray-900">{step.title}</h2>
      <p className="mt-1 text-sm text-gray-600">{step.body}</p>
      <div aria-label="Tour progress" className="mt-4 flex items-center gap-1.5">
        {TOUR_STEPS.map((s, i) => (
          <span
            key={s.title}
            aria-hidden="true"
            className={`h-1.5 flex-1 rounded-full ${i <= index ? 'bg-orange-500' : 'bg-orange-100'}`}
          />
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" onClick={finish}>
          Skip
        </Button>
        <div className="flex items-center gap-2">
          {index > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIndex((i) => Math.max(i - 1, 0))}
            >
              Back
            </Button>
          )}
          {!last ? (
            <Button type="button" onClick={() => setIndex((i) => Math.min(i + 1, TOUR_STEPS.length - 1))}>
              Next
            </Button>
          ) : (
            <Button type="button" onClick={finish}>
              Go to dashboard
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
