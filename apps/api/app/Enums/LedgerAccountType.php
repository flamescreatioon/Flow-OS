<?php

namespace App\Enums;

/**
 * The five account classes of the double-entry ledger (ADR 0046).
 */
enum LedgerAccountType: string
{
    case Asset = 'asset';

    case Liability = 'liability';

    case Equity = 'equity';

    case Income = 'income';

    case Expense = 'expense';
}
