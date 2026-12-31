<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * One debit or credit line of a journal entry (ADR 0046).
 *
 * Amounts are unsigned integers at the unit price scale; exactly one of
 * debit and credit is non-zero. Journal totals are validated by
 * LedgerService before the entry is written.
 */
class JournalLine extends Model
{
    use HasFactory;

    protected $table = 'journal_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'journal_entry_id',
        'ledger_account_id',
        'debit',
        'credit',
    ];

    protected $casts = [
        'debit' => 'integer',
        'credit' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
        });
    }

    public function entry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(LedgerAccount::class, 'ledger_account_id');
    }
}
