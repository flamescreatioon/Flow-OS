'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import {
  DashboardTour,
  isTourCompleted,
} from '@/features/onboarding/dashboard-tour';

function DashboardOnboardingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
const { organizations, loading } = useActiveOrganization();

const wantsTour = searchParams.get('onboarding') === 'tour';
const [tourDismissed, setTourDismissed] = useState(false);

  useEffect(() => {
    if (loading || wantsTour) return;
    if (organizations.length === 0) {
      router.replace('/onboarding');
    }
  }, [loading, wantsTour, organizations.length, router]);

  const showTour = wantsTour && !tourDismissed && !isTourCompleted();

  if (!showTour) return null;

  function handleDone(): void {
    setTourDismissed(true);
    router.replace('/dashboard');
  }

  return <DashboardTour onDone={handleDone} />;
}

export function DashboardOnboarding() {
  return (
    <Suspense fallback={null}>
      <DashboardOnboardingInner />
    </Suspense>
  );
}
