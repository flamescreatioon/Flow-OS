<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Authorization\AuthorizationService;
use App\Application\Sales\SaleReturnService;
use App\Enums\PermissionKey;
use App\Http\Requests\Sales\StoreSaleReturnRequest;
use App\Http\Resources\SaleReturnResource;
use App\Models\Organization;
use App\Models\Sale;
use Illuminate\Http\Request;
use InvalidArgumentException;
use LogicException;

class SaleReturnController
{
    public function index(Request $request, Organization $organization, Sale $sale)
    {
        $this->permission($request, $organization, PermissionKey::SaleReturnView->value);
        $this->assertBelongsToOrganization($sale, $organization);

        return SaleReturnResource::collection(
            $sale->returns()->with('lines')->orderByDesc('created_at')->orderByDesc('id')->get()
        );
    }

    public function store(
        StoreSaleReturnRequest $request,
        Organization $organization,
        Sale $sale,
        SaleReturnService $service
    ) {
        $this->permission($request, $organization, PermissionKey::SaleReturnCreate->value);
        $this->assertBelongsToOrganization($sale, $organization);

        try {
            $return = $service->create($organization, $sale, $request->validated(), $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        } catch (InvalidArgumentException $exception) {
            abort(422, $exception->getMessage());
        }

        return (new SaleReturnResource($return))->response()->setStatusCode(201);
    }

    private function assertBelongsToOrganization(Sale $sale, Organization $organization): void
    {
        abort_unless($sale->organization_id === $organization->id, 404);
    }

    private function permission(Request $request, Organization $organization, string $permission): void
    {
        abort_unless(app(AuthorizationService::class)->allows($request->user(), $organization, $permission), 403);
    }
}
