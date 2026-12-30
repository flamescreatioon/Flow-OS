<?php

namespace App\Enums;

/**
 * The direction of a payment (ADR 0045).
 *
 * `in` is money received from a customer, `out` is money paid to a supplier.
 * The direction is a property of the payment, not of the document it settles:
 * the same allocation row records a sale receipt and a supplier payment.
 */
enum PaymentDirection: string
{
    case In = 'in';

    case Out = 'out';
}
