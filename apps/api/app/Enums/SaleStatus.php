<?php

namespace App\Enums;

/**
 * The lifecycle state of a sale (ADR 0040).
 *
 * A POS sale is finalized on creation: the terminal completes the money and
 * the stock effect in one transaction. Void is terminal and retained as
 * evidence; returns and refunds are a later design.
 */
enum SaleStatus: string
{
    case Finalized = 'finalized';

    case Voided = 'voided';
}
