<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Organizations\OrganizationLifecycleService;
use App\Application\Platform\PlatformAuditLogger;
use App\Enums\OrganizationStatus;
use App\Enums\PlatformPermission;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use App\Http\Requests\Platform\ListPlatformOrganizationsRequest;
use App\Http\Requests\Platform\StorePlatformOrganizationRequest;
use App\Http\Resources\Platform\PlatformOrganizationResource;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Http\Request;
use LogicException;

class OrganizationController
{
    use AuthorizesPlatform;

    public function index(ListPlatformOrganizationsRequest $request)
    {
        $this->allow($request, PlatformPermission::View);
        $filters = $request->validated();

        $query = Organization::query()->withCount(['memberships', 'branches', 'invoices']);

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['q'])) {
            $query->search($filters['q'], ['name', 'slug', 'legal_name']);
        }

        $sort = $filters['sort'] ?? 'name';
        $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $query->orderBy(ltrim($sort, '-'), $direction);

        return PlatformOrganizationResource::collection($query->paginate($request->perPage()));
    }

    /**
     * Create an organisation on behalf of a customer. The named owner must
     * already have an account; the owner role is bootstrapped exactly as it is
     * for self-service signup.
     */
    public function store(StorePlatformOrganizationRequest $request, OrganizationLifecycleService $service)
    {
        $this->allow($request, PlatformPermission::OrganizationsManage);
        $data = $request->validated();

        $owner = User::query()->where('email', $data['owner_email'])->firstOrFail();
        unset($data['owner_email']);

        $organization = $service->create($owner, $data);

        app(PlatformAuditLogger::class)->record(
            $request->user(),
            'platform.organization.created',
            'organization',
            $organization->getKey(),
            ['organization_id' => $organization->getKey(), 'owner_user_id' => $owner->getKey()],
            $organization->getKey(),
        );

        // The status column defaults in the database, so the freshly created
        // model has to be re-read before it can be serialized.
        $organization->refresh()->loadCount(['memberships', 'branches', 'invoices']);

        return (new PlatformOrganizationResource($organization))->response()->setStatusCode(201);
    }

    public function show(Request $request, Organization $organization)
    {
        $this->allow($request, PlatformPermission::View);

        $organization->loadCount(['memberships', 'branches', 'invoices']);

        return new PlatformOrganizationResource($organization);
    }

    public function suspend(Request $request, Organization $organization, OrganizationLifecycleService $service)
    {
        return $this->transition($request, $organization, $service, OrganizationStatus::Suspended);
    }

    public function activate(Request $request, Organization $organization, OrganizationLifecycleService $service)
    {
        return $this->transition($request, $organization, $service, OrganizationStatus::Active);
    }

    public function close(Request $request, Organization $organization, OrganizationLifecycleService $service)
    {
        return $this->transition($request, $organization, $service, OrganizationStatus::Closed);
    }

    private function transition(
        Request $request,
        Organization $organization,
        OrganizationLifecycleService $service,
        OrganizationStatus $target,
    ) {
        $this->allow($request, PlatformPermission::OrganizationsManage);

        try {
            $service->transition($organization, $target, $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        app(PlatformAuditLogger::class)->record(
            $request->user(),
            'platform.organization.'.$target->value,
            'organization',
            $organization->getKey(),
            ['organization_id' => $organization->getKey(), 'to' => $target->value],
            $organization->getKey(),
        );

        $organization->loadCount(['memberships', 'branches', 'invoices']);

        return new PlatformOrganizationResource($organization);
    }
}
