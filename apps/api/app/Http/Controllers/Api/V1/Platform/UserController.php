<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Platform\PlatformUserService;
use App\Enums\PlatformAdminStatus;
use App\Enums\PlatformPermission;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use App\Http\Requests\Platform\ListPlatformUsersRequest;
use App\Http\Resources\Platform\PlatformUserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use LogicException;

class UserController
{
    use AuthorizesPlatform;

    public function index(ListPlatformUsersRequest $request)
    {
        $this->allow($request, PlatformPermission::View);
        $filters = $request->validated();

        $query = User::query()->with('platformAdmin')->withCount('memberships');

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (($filters['platform'] ?? null) === 'yes') {
            $query->whereHas('platformAdmin', fn ($q) => $q->where('status', PlatformAdminStatus::Active));
        } elseif (($filters['platform'] ?? null) === 'no') {
            $query->whereDoesntHave('platformAdmin', fn ($q) => $q->where('status', PlatformAdminStatus::Active));
        }

        if (! empty($filters['q'])) {
            $query->search($filters['q'], ['name', 'email']);
        }

        $sort = $filters['sort'] ?? 'created_at';
        $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $query->orderBy(ltrim($sort, '-'), $direction);

        return PlatformUserResource::collection($query->paginate($request->perPage()));
    }

    public function show(Request $request, User $user)
    {
        $this->allow($request, PlatformPermission::View);

        $user->load(['platformAdmin', 'memberships.organization'])->loadCount('memberships');

        return new PlatformUserResource($user);
    }

    public function suspend(Request $request, User $user, PlatformUserService $service)
    {
        return $this->transition($request, $user, $service, 'suspend');
    }

    public function activate(Request $request, User $user, PlatformUserService $service)
    {
        return $this->transition($request, $user, $service, 'activate');
    }

    public function disable(Request $request, User $user, PlatformUserService $service)
    {
        return $this->transition($request, $user, $service, 'disable');
    }

    public function revokeSessions(Request $request, User $user, PlatformUserService $service): JsonResponse
    {
        $this->allow($request, PlatformPermission::UsersManage);

        try {
            $revoked = $service->revokeSessions($request->user(), $user);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return response()->json(['data' => ['tokens_revoked' => $revoked]]);
    }

    public function resetMfa(Request $request, User $user, PlatformUserService $service)
    {
        $this->allow($request, PlatformPermission::UsersManage);

        try {
            $service->resetMfa($request->user(), $user);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        $user->load(['platformAdmin', 'memberships.organization'])->loadCount('memberships');

        return new PlatformUserResource($user);
    }

    private function transition(Request $request, User $user, PlatformUserService $service, string $action)
    {
        $this->allow($request, PlatformPermission::UsersManage);

        try {
            $service->{$action}($request->user(), $user);
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        $user->load(['platformAdmin', 'memberships.organization'])->loadCount('memberships');

        return new PlatformUserResource($user);
    }
}
