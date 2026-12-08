<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The sequence allocator for one organization's change log (ADR 0044).
 *
 * Kept in its own row so the allocation is a single locked increment rather than
 * a `MAX(sequence)` scan, and so two concurrent writers in the same organization
 * cannot receive the same number.
 */
class SyncSequence extends Model
{
    protected $table = 'sync_sequences';

    protected $primaryKey = 'organization_id';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'last_sequence',
    ];

    protected $casts = [
        'last_sequence' => 'integer',
    ];

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}
