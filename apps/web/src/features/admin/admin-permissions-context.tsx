'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { getEffectivePermissions } from '@/features/admin/service';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import type { EffectivePermissions } from '@/types';

interface AdminPermissionsContextValue {
  /** Effective permission keys for the active organization, or null while loading. */
  permissions: Set<string> | null;
  /** True when the fetch failed; the server remains the authority either way. */
  loadFailed: boolean;
  can: (permissionKey: string) => boolean;
}

const AdminPermissionsContext = createContext<AdminPermissionsContextValue | null>(null);

interface LoadedPermissions {
  organizationId: string;
  permissions: string[];
  loadFailed: boolean;
}

/**
 * Loads the signed-in user's effective permissions for the active
 * organization so the admin area can hide tabs and actions the user cannot
 * use. This is presentation-only gating; the API re-authorizes every request.
 */
export function AdminPermissionsProvider({ children }: { children: React.ReactNode }) {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;

  const [loaded, setLoaded] = useState<LoadedPermissions | null>(null);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    (async () => {
      try {
        const result: EffectivePermissions = await getEffectivePermissions(organizationId);
        if (!cancelled) {
          setLoaded({ organizationId, permissions: result.permissions, loadFailed: false });
        }
      } catch {
        if (!cancelled) {
          setLoaded({ organizationId, permissions: [], loadFailed: true });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const value = useMemo<AdminPermissionsContextValue>(() => {
    // Permissions from a previously selected organization are not shown
    // while the new organization's set is loading.
    const current = loaded?.organizationId === organizationId ? loaded : null;
    return {
      permissions: current ? new Set(current.permissions) : null,
      loadFailed: current?.loadFailed ?? false,
      can: (permissionKey) => current?.permissions.includes(permissionKey) ?? false,
    };
  }, [loaded, organizationId]);

  return (
    <AdminPermissionsContext.Provider value={value}>
      {children}
    </AdminPermissionsContext.Provider>
  );
}

export function useAdminPermissions(): AdminPermissionsContextValue {
  const context = useContext(AdminPermissionsContext);
  if (!context) {
    throw new Error(
      'useAdminPermissions must be used within an AdminPermissionsProvider.',
    );
  }
  return context;
}
