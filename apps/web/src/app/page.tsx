import type { Metadata } from 'next';
import { LandingPage } from '@/features/landing/landing-page';
import { MaintenanceGate } from '@/features/platform/maintenance-gate';
import { fetchLandingContent, fetchPublicStatus } from '@/features/platform/server';

export const metadata: Metadata = {
  title: 'flowOS — Business Operating System for Nigerian Businesses',
  description:
    'POS, inventory, sales, purchasing, invoicing and reporting in one offline-capable platform.',
};

export default async function HomePage() {
  // Both reads are no-store, so the page reflects the operator's latest copy
  // and the maintenance switch on every request.
  const [status, content] = await Promise.all([
    fetchPublicStatus(),
    fetchLandingContent(),
  ]);

  return (
    <MaintenanceGate initialStatus={status}>
      <LandingPage content={content ?? undefined} />
    </MaintenanceGate>
  );
}
