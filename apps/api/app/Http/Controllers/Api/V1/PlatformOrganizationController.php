<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Organizations\OrganizationLifecycleService;
use App\Enums\OrganizationStatus;
use App\Http\Requests\Organizations\ListOrganizationsRequest;
use App\Http\Resources\PlatformOrganizationResource;
use App\Models\Organization;
use Illuminate\Http\Request;
use LogicException;

/**
 * Platform back office (ADR 0038). Access is guarded by the
 * platform-admin middleware, which checks the user's platform role —
 * membership-based authorization deliberately does not apply here, and a
 * platform admin needs no membership in the organizations they manage.
 */
class PlatformOrganizationController
{
    public function index(ListOrganizationsRequest $request)
    {
        $filters = $request->validated();

        $query = Organization::query()->withCount('memberships');

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['q'])) {
            $query->search($filters['q'], ['name', 'slug']);
        }

        $sort = $filters['sort'] ?? '-created_at';
        $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $column = ltrim($sort, '-');
        $query->orderBy($column === 'created_at' ? 'created_at' : 'name', $direction);

        return PlatformOrganizationResource::collection($query->paginate($request->perPage()));
    }

    public function show(Request $request, Organization $organization)
    {
        return new PlatformOrganizationResource(
            $organization->loadCount(['memberships', 'branches'])
        );
    }

    public function suspend(Request $request, Organization $organization, OrganizationLifecycleService $service)
    {
        return $this->transition($request, $organization, $service, OrganizationStatus::Suspended);
    }

    public function activate(Request $request, Organization $organization, OrganizationLifecycleService $service)
    {
        return $this->transition($request, $organization, $service, OrganizationStatus::Active);
    }

    private function transition(Request $request, Organization $organization, OrganizationLifecycleService $service, OrganizationStatus $target)
    {
        try {
            return new PlatformOrganizationResource(
                $service->transition($organization, $target, $request->user(), ['via' => 'platform'])
            );
        } catch (LogicException) {
            abort(422, 'Invalid organization lifecycle transition.');
        }
    }
}
