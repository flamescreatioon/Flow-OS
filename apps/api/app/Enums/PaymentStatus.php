<?php

namespace App\Enums;

/**
 * The lifecycle state of a payment (ADR 0045).
 *
 * A payment is recorded on creation and kept as evidence. Void is terminal and
 * is retained as a correcting reversal; the payment is never deleted and the
 * document it settled keeps its own totals.
 */
enum PaymentStatus: string
{
    case Recorded = 'recorded';

    case Voided = 'voided';
}
