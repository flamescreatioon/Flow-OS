<?php

namespace App\Enums;

/**
 * The lifecycle of a cash session (ADR 0046).
 *
 * A session opens with a counted float and closes once, when the cashier
 * states the counted cash. Closing derives the expected cash and the
 * variance; there is no reopen or edit path.
 */
enum CashSessionStatus: string
{
    case Open = 'open';

    case Closed = 'closed';
}
