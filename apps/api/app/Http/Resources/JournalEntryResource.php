<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class JournalEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'entry_number' => $this->entry_number,
            'document_number' => $this->document_number,
            'source_type' => $this->source_type,
            'source_id' => $this->source_id,
            'reverses_journal_entry_id' => $this->reverses_journal_entry_id,
            'memo' => $this->memo,
            'posted_at' => $this->posted_at?->toISOString(),
            'posted_by' => $this->posted_by,
            'lines' => JournalLineResource::collection($this->whenLoaded('lines')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
