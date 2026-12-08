<?php

namespace App\Http\Requests\Sync;

use App\Application\Sync\SyncPullService;
use App\Enums\SyncResource;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PullChangesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Opaque server-issued marker. Its content is validated by the
            // service, which answers REBASE_REQUIRED rather than a 422.
            'cursor' => ['sometimes', 'nullable', 'string', 'max:512'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:'.SyncPullService::MAX_LIMIT],
            'resource' => ['sometimes', 'nullable', 'string', Rule::in(SyncResource::values())],
        ];
    }

    public function cursor(): ?string
    {
        $cursor = $this->validated()['cursor'] ?? null;

        return $cursor === '' ? null : $cursor;
    }

    public function limit(): int
    {
        return (int) ($this->validated()['limit'] ?? SyncPullService::DEFAULT_LIMIT);
    }

    public function resource(): ?SyncResource
    {
        $resource = $this->validated()['resource'] ?? null;

        return $resource === null ? null : SyncResource::from($resource);
    }
}
