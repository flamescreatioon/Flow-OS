<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Authorization\AuthorizationService;
use App\Application\Sales\PosCatalogService;
use App\Enums\PermissionKey;
use App\Http\Requests\Sales\ListPosCatalogRequest;
use App\Http\Resources\PosCatalogProductResource;
use App\Models\Organization;
use Illuminate\Http\Request;
use LogicException;

class PosCatalogController
{
    public function index(ListPosCatalogRequest $request, Organization $organization, PosCatalogService $service)
    {
        $this->permission($request, $organization, PermissionKey::SaleView->value);

        try {
            $products = $service->list($organization, $request->validated());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return PosCatalogProductResource::collection($products);
    }

    private function permission(Request $request, Organization $organization, string $permission): void
    {
        abort_unless(app(AuthorizationService::class)->allows($request->user(), $organization, $permission), 403);
    }
}
