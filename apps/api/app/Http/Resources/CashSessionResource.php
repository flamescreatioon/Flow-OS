<?php

namespace App\Http\Resources;

use App\Application\Finance\CashSessionService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CashSessionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $expected = $this->expected_cash ?? app(CashSessionService::class)->expectedCash($this->resource);

        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'branch_id' => $this->branch_id,
            'session_number' => $this->session_number,
            'document_number' => $this->document_number,
            'status' => $this->status?->value,
            'opening_float' => UnitPrice::of((int) $this->opening_float)->toString(),
            'expected_cash' => UnitPrice::of((int) $expected)->toString(),
            'counted_cash' => $this->counted_cash === null
                ? null
                : UnitPrice::of((int) $this->counted_cash)->toString(),
            'variance' => $this->variance === null
                ? null
                : UnitPrice::of((int) $this->variance)->toString(),
            'opened_by' => $this->opened_by,
            'closed_by' => $this->closed_by,
            'opened_at' => $this->opened_at?->toISOString(),
            'closed_at' => $this->closed_at?->toISOString(),
            'note' => $this->note,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
