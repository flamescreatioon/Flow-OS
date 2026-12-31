<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Accounting\LedgerService;
use App\Application\Authorization\AuthorizationService;
use App\Enums\PermissionKey;
use App\Http\Resources\JournalEntryResource;
use App\Models\JournalEntry;
use App\Models\Organization;
use Illuminate\Http\Request;

class LedgerController
{
    public function accounts(Request $request, Organization $organization, LedgerService $service)
    {
        $this->permission($request, $organization, PermissionKey::LedgerView->value);

        return response()->json(['data' => $service->accountBalances($organization)]);
    }

    public function entries(Request $request, Organization $organization)
    {
        $this->permission($request, $organization, PermissionKey::LedgerView->value);

        $query = JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->with(['lines.account']);

        if ($request->filled('source_type')) {
            $query->where('source_type', $request->string('source_type')->toString());
        }

        if ($request->filled('source_id')) {
            $query->where('source_id', $request->string('source_id')->toString());
        }

        return JournalEntryResource::collection(
            $query->orderByDesc('posted_at')->orderByDesc('id')->paginate((int) $request->integer('per_page', 25))
        );
    }

    public function show(Request $request, Organization $organization, JournalEntry $journalEntry)
    {
        $this->permission($request, $organization, PermissionKey::LedgerView->value);
        abort_unless($journalEntry->organization_id === $organization->id, 404);

        return new JournalEntryResource($journalEntry->load(['lines.account']));
    }

    private function permission(Request $request, Organization $organization, string $permission): void
    {
        abort_unless(app(AuthorizationService::class)->allows($request->user(), $organization, $permission), 403);
    }
}
