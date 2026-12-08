<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Platform\PlatformAdminService;
use App\Enums\PlatformPermission;
use App\Enums\PlatformRole;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use App\Http\Requests\Platform\ListPlatformAdminsRequest;
use App\Http\Requests\Platform\StorePlatformAdminRequest;
use App\Http\Requests\Platform\UpdatePlatformAdminRequest;
use App\Http\Resources\Platform\PlatformAdminResource;
use App\Models\PlatformAdmin;
use App\Models\User;
use Illuminate\Http\Request;
use LogicException;

class PlatformAdminController
{
    use AuthorizesPlatform;

    public function index(ListPlatformAdminsRequest $request)
    {
        $this->allow($request, PlatformPermission::AdminsManage);
        $filters = $request->validated();

        $query = PlatformAdmin::query()->with(['user', 'grantedBy']);

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['role'])) {
            $query->where('role', $filters['role']);
        }

        if (! empty($filters['q'])) {
            $query->whereHas('user', fn ($q) => $q->search($filters['q'], ['name', 'email']));
        }

        return PlatformAdminResource::collection(
            $query->orderByDesc('granted_at')->paginate($request->perPage())
        );
    }

    public function store(StorePlatformAdminRequest $request, PlatformAdminService $service)
    {
        $this->allow($request, PlatformPermission::AdminsManage);
        $data = $request->validated();

        $target = User::query()->where('email', $data['email'])->firstOrFail();

        try {
            $admin = $service->grant($request->user(), $target, PlatformRole::from($data['role']), $data['notes'] ?? null);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return (new PlatformAdminResource($admin->load(['user', 'grantedBy'])))->response()->setStatusCode(201);
    }

    public function update(UpdatePlatformAdminRequest $request, PlatformAdmin $platformAdmin, PlatformAdminService $service)
    {
        $this->allow($request, PlatformPermission::AdminsManage);
        $data = $request->validated();

        try {
            $admin = $service->updateRole($request->user(), $platformAdmin, PlatformRole::from($data['role']), $data['notes'] ?? null);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return new PlatformAdminResource($admin->load(['user', 'grantedBy']));
    }

    public function destroy(Request $request, PlatformAdmin $platformAdmin, PlatformAdminService $service)
    {
        $this->allow($request, PlatformPermission::AdminsManage);

        try {
            $admin = $service->revoke($request->user(), $platformAdmin);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return new PlatformAdminResource($admin->load(['user', 'grantedBy']));
    }
}
