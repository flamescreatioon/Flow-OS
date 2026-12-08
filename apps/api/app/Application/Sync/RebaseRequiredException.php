<?php

namespace App\Application\Sync;

use RuntimeException;

/**
 * The client's cursor predates retained history, or is not usable at all
 * (ADR 0044). The client must protect unsynced outbox work, rebootstrap the
 * scope, and resume incremental pull. It must never skip the gap.
 */
final class RebaseRequiredException extends RuntimeException {}
