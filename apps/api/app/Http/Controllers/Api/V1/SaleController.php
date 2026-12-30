<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Authorization\AuthorizationService;
use App\Application\Sales\SaleService;
use App\Enums\PermissionKey;
use App\Http\Requests\Sales\ListSalesRequest;
use App\Http\Requests\Sales\StoreSaleRequest;
use App\Http\Resources\SaleResource;
use App\Models\Organization;
use App\Models\Sale;
use Illuminate\Http\Request;
use InvalidArgumentException;
use LogicException;

class SaleController
{
    public function index(ListSalesRequest $request, Organization $organization)
    {
        $this->permission($request, $organization, PermissionKey::SaleView->value);
        $filters = $request->validated();

        $query = $organization->sales()->with(['customer', 'location']);

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['payment_method'])) {
            $query->where('payment_method', $filters['payment_method']);
        }

        if (! empty($filters['sold_on'])) {
            // whereDate keeps the day comparison portable: the stored value
            // carries a time component on some drivers.
            $query->whereDate('sold_on', $filters['sold_on']);
        }

        return SaleResource::collection(
            $query->orderByDesc('created_at')->orderByDesc('id')->paginate($request->perPage())
        );
    }

    public function store(StoreSaleRequest $request, Organization $organization, SaleService $service)
    {
        $this->permission($request, $organization, PermissionKey::SaleCreate->value);

        try {
            $sale = $service->create($organization, $request->validated(), $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        } catch (InvalidArgumentException $exception) {
            abort(422, $exception->getMessage());
        }

        return (new SaleResource($sale->load(['lines', 'customer', 'cashier', 'location'])))->response()->setStatusCode(201);
    }

    public function show(Request $request, Organization $organization, Sale $sale)
    {
        $this->permission($request, $organization, PermissionKey::SaleView->value);
        $this->assertBelongsToOrganization($sale, $organization);

        return new SaleResource($sale->load(['lines', 'customer', 'cashier', 'location', 'returns.lines']));
    }

    public function void(Request $request, Organization $organization, Sale $sale, SaleService $service)
    {
        $this->permission($request, $organization, PermissionKey::SaleVoid->value);
        $this->assertBelongsToOrganization($sale, $organization);

        try {
            $sale = $service->void($organization, $sale, $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return new SaleResource($sale);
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
