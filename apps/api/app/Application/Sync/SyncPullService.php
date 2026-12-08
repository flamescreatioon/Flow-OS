<?php

namespace App\Application\Sync;

use App\Enums\SyncResource;
use App\Models\Organization;
use App\Models\SyncChange;
use App\Models\SyncSequence;
use InvalidArgumentException;

/**
 * Incremental server-to-client pull (ADR 0044, `docs/offline/pull-sync.md`).
 *
 * Returns changes strictly after the cursor in sequence order, bounded by
 * `limit`, plus the next cursor. A cursor that belongs to another organization,
 * is malformed, or points past the organization's current head is refused with
 * `REBASE_REQUIRED` rather than interpreted leniently: a gap must never be
 * silently skipped.
 */
final class SyncPullService
{
    public const DEFAULT_LIMIT = 100;

    public const MAX_LIMIT = 500;

    /**
     * @return array{changes: list<SyncChange>, next_cursor: string, has_more: bool, head: int}
     *
     * @throws RebaseRequiredException
     */
    public function pull(
        Organization $organization,
        ?string $cursor,
        int $limit = self::DEFAULT_LIMIT,
        ?SyncResource $resource = null,
    ): array {
        $limit = max(1, min(self::MAX_LIMIT, $limit));
        $head = $this->head($organization->id);

        $position = $this->resolveCursor($organization->id, $cursor, $head);

        $query = SyncChange::query()
            ->where('organization_id', $organization->id)
            ->where('sequence', '>', $position)
            ->orderBy('sequence');

        if ($resource !== null) {
            $query->where('resource', $resource);
        }

        // One extra row tells us whether another page exists without a count.
        $rows = $query->limit($limit + 1)->get();
        $hasMore = $rows->count() > $limit;
        $changes = $hasMore ? $rows->slice(0, $limit) : $rows;

        $lastSequence = $changes->isEmpty() ? $position : (int) $changes->last()->sequence;

        return [
            'changes' => $changes->all(),
            'next_cursor' => SyncCursor::encode($organization->id, $lastSequence),
            'has_more' => $hasMore,
            'head' => $head,
        ];
    }

    public function head(string $organizationId): int
    {
        return (int) (SyncSequence::query()->whereKey($organizationId)->value('last_sequence') ?? 0);
    }

    /**
     * @throws RebaseRequiredException
     */
    private function resolveCursor(string $organizationId, ?string $cursor, int $head): int
    {
        if ($cursor === null || $cursor === '') {
            return 0;
        }

        try {
            $decoded = SyncCursor::decode($cursor);
        } catch (InvalidArgumentException $exception) {
            throw new RebaseRequiredException($exception->getMessage());
        }

        if ($decoded->organizationId !== $organizationId) {
            throw new RebaseRequiredException('The cursor belongs to another organization.');
        }

        if ($decoded->sequence > $head) {
            throw new RebaseRequiredException('The cursor is ahead of the change feed.');
        }

        return $decoded->sequence;
    }
}
