import type { Metadata } from 'next';
import { LandingPage } from '@/features/landing/landing-page';

export const metadata: Metadata = {
  title: 'flowOS — Business Operating System for Nigerian Businesses',
  description:
    'POS, inventory, sales, purchasing, invoicing and reporting in one offline-capable platform.',
};

export default function HomePage() {
  return <LandingPage />;
}
