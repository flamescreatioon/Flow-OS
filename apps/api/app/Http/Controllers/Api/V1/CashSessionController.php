<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Authorization\AuthorizationService;
use App\Application\Finance\CashSessionService;
use App\Enums\PermissionKey;
use App\Http\Requests\Finance\CloseCashSessionRequest;
use App\Http\Requests\Finance\StoreCashSessionRequest;
use App\Http\Resources\CashSessionResource;
use App\Models\CashSession;
use App\Models\Organization;
use Illuminate\Http\Request;
use InvalidArgumentException;
use LogicException;

class CashSessionController
{
    public function index(Request $request, Organization $organization)
    {
        $this->permission($request, $organization, PermissionKey::CashSessionView->value);

        $query = $organization->cashSessions();

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        return CashSessionResource::collection(
            $query->orderByDesc('opened_at')->orderByDesc('id')->paginate((int) $request->integer('per_page', 25))
        );
    }

    public function show(Request $request, Organization $organization, CashSession $cashSession)
    {
        $this->permission($request, $organization, PermissionKey::CashSessionView->value);
        $this->assertBelongsToOrganization($cashSession, $organization);

        return new CashSessionResource($cashSession);
    }

    public function store(StoreCashSessionRequest $request, Organization $organization, CashSessionService $service)
    {
        $this->permission($request, $organization, PermissionKey::CashSessionOpen->value);

        try {
            $session = $service->open($organization, $request->validated(), $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        } catch (InvalidArgumentException $exception) {
            abort(422, $exception->getMessage());
        }

        return (new CashSessionResource($session))->response()->setStatusCode(201);
    }

    public function close(
        CloseCashSessionRequest $request,
        Organization $organization,
        CashSession $cashSession,
        CashSessionService $service
    ) {
        $this->permission($request, $organization, PermissionKey::CashSessionClose->value);
        $this->assertBelongsToOrganization($cashSession, $organization);

        try {
            $session = $service->close($organization, $cashSession, $request->validated(), $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        } catch (InvalidArgumentException $exception) {
            abort(422, $exception->getMessage());
        }

        return new CashSessionResource($session);
    }

    private function assertBelongsToOrganization(CashSession $cashSession, Organization $organization): void
    {
        abort_unless($cashSession->organization_id === $organization->id, 404);
    }

    private function permission(Request $request, Organization $organization, string $permission): void
    {
        abort_unless(app(AuthorizationService::class)->allows($request->user(), $organization, $permission), 403);
    }
}
