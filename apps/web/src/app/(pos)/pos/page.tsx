'use client';

import { PosTerminal } from '@/features/pos/pos-terminal';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';

export default function PosSellPage() {
  const { activeOrganization } = useActiveOrganization();

  if (!activeOrganization) {
    return (
      <p className="p-8 text-sm text-on-surface-variant">
        No organization selected. Pick one in the workspace first.
      </p>
    );
  }

  return (
    <PosTerminal
      key={activeOrganization.id}
      organizationId={activeOrganization.id}
      currency={activeOrganization.currency_code || 'NGN'}
    />
  );
}
