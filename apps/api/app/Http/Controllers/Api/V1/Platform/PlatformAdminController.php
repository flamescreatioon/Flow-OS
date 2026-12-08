<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Platform\PlatformAdminInvitationService;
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
use App\Notifications\PlatformAccessGrantedNotification;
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

    /**
     * Grant platform access. An existing account is granted immediately and
     * emailed; an unknown address is invited to set up an account first, so
     * the grant is only written when the invitation is accepted.
     */
    public function store(
        StorePlatformAdminRequest $request,
        PlatformAdminService $service,
        PlatformAdminInvitationService $invitations,
    ) {
        $this->allow($request, PlatformPermission::AdminsManage);
        $data = $request->validated();
        $role = PlatformRole::from($data['role']);

        $target = User::query()->where('email', $data['email'])->first();

        if ($target === null) {
            $invitation = $invitations->invite($request->user(), $data['email'], $role, $data['notes'] ?? null);

            return response()->json(['data' => [
                'status' => 'invited',
                'email' => $invitation->email,
                'role' => $invitation->role->value,
                'expires_at' => $invitation->expires_at->toISOString(),
            ]], 202);
        }

        try {
            $admin = $service->grant($request->user(), $target, $role, $data['notes'] ?? null);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        $target->notify(new PlatformAccessGrantedNotification($role));

        return response()->json(['data' => [
            'status' => 'granted',
            'admin' => new PlatformAdminResource($admin->load(['user', 'grantedBy'])),
        ]], 201);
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
