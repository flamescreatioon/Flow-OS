<?php

namespace App\Application\Sync;

use InvalidArgumentException;

/**
 * The opaque pull cursor (ADR 0044, `docs/offline/sync-cursors.md`).
 *
 * A cursor is a server-issued marker of progress, not a timestamp and not
 * something a client may construct, sort, or edit. It encodes the organization
 * it belongs to and the last sequence delivered, base64url-encoded so it reads
 * as an opaque token. The encoding is deliberately not signed: a cursor grants
 * nothing on its own, and the pull endpoint still authorizes the caller and
 * refuses a cursor that belongs to another organization.
 */
final class SyncCursor
{
    private function __construct(
        public readonly string $organizationId,
        public readonly int $sequence,
    ) {}

    public static function start(string $organizationId): self
    {
        return new self($organizationId, 0);
    }

    public static function encode(string $organizationId, int $sequence): string
    {
        $payload = json_encode(['o' => $organizationId, 's' => $sequence], JSON_THROW_ON_ERROR);

        return rtrim(strtr(base64_encode($payload), '+/', '-_'), '=');
    }

    /**
     * @throws InvalidArgumentException when the cursor is malformed.
     */
    public static function decode(string $cursor): self
    {
        $padded = strtr($cursor, '-_', '+/');
        $padded .= str_repeat('=', (4 - strlen($padded) % 4) % 4);
        $decoded = base64_decode($padded, true);

        if ($decoded === false) {
            throw new InvalidArgumentException('The cursor is malformed.');
        }

        try {
            $payload = json_decode($decoded, true, 4, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new InvalidArgumentException('The cursor is malformed.');
        }

        if (! is_array($payload) || ! isset($payload['o'], $payload['s'])
            || ! is_string($payload['o']) || ! is_int($payload['s']) || $payload['s'] < 0) {
            throw new InvalidArgumentException('The cursor is malformed.');
        }

        return new self($payload['o'], $payload['s']);
    }
}
