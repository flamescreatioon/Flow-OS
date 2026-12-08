'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw } from 'lucide-react';
import { useOutbox } from '@/features/offline/outbox-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

function relativeTime(iso: string | null): string {
  if (!iso) return 'not yet';
  const elapsed = Date.now() - Date.parse(iso);
  if (Number.isNaN(elapsed) || elapsed < 0) return 'just now';
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * Reports the local write queue. A user recording stock in a shop needs to
 * know whether the change they just made has reached the server, so this is
 * deliberately visible rather than a toast.
 */
export function SyncIndicator() {
  const {
    pendingCount,
    blockedCount,
    rejectedCount,
    storage,
    online,
    lastSyncedAt,
    syncing,
    flushNow,
    resumeBlocked,
  } = useOutbox();
  const [open, setOpen] = useState(false);

  const needsAttention = blockedCount > 0 || rejectedCount > 0;

  const tone = needsAttention
    ? 'bg-danger-container text-on-danger-container'
    : pendingCount > 0
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-success-container text-on-success-container';

  const label = needsAttention
    ? blockedCount > 0
      ? 'Sync paused'
      : 'Needs attention'
    : pendingCount > 0
      ? `${pendingCount} queued`
      : 'Synced';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={`Sync status: ${label}`}
        className={cn(
          'inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors',
          tone,
        )}
      >
        {needsAttention ? (
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        ) : pendingCount > 0 ? (
          <CloudOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">
          {syncing ? 'Syncing…' : label}
        </span>
      </button>

      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-gray-200 bg-surface p-4 shadow-lg">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Connection</dt>
              <dd className="font-medium text-on-surface">{online ? 'online' : 'offline'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Queued writes</dt>
              <dd className="font-medium text-on-surface">{pendingCount}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Last synced</dt>
              <dd className="font-medium text-on-surface">{relativeTime(lastSyncedAt)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Queue storage</dt>
              <dd className="font-medium text-on-surface">
                {storage === 'indexeddb' ? 'this browser' : 'this tab only'}
              </dd>
            </div>
          </dl>

          {storage === 'memory' ? (
            <p className="mt-3 text-xs text-on-surface-variant">
              This browser does not allow offline storage here, so queued work is
              lost if the tab closes.
            </p>
          ) : null}

          {pendingCount > 0 ? (
            <p className="mt-3 text-xs text-on-surface-variant">
              Queued work is discarded when you sign out.
            </p>
          ) : null}

          <div className="mt-3 flex gap-2">
            {blockedCount > 0 ? (
              <Button variant="secondary" onClick={() => void resumeBlocked()}>
                <RefreshCw className="mr-1 h-4 w-4" aria-hidden="true" />
                Resume
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={syncing || !online || pendingCount === 0}
                onClick={() => void flushNow()}
              >
                Sync now
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
