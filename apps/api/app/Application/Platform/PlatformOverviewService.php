<?php

namespace App\Application\Platform;

use App\Enums\InvoiceStatus;
use App\Enums\MembershipStatus;
use App\Enums\OrganizationStatus;
use App\Enums\PlatformRole;
use App\Enums\UserStatus;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\WaitlistSubscription;

/**
 * Read-only platform metrics. Counts are aggregate and never expose tenant
 * business records.
 */
final class PlatformOverviewService
{
    /**
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $since = now()->subDays(7);

        return [
            'organizations' => [
                'total' => Organization::query()->count(),
                'active' => Organization::query()->where('status', OrganizationStatus::Active)->count(),
                'suspended' => Organization::query()->where('status', OrganizationStatus::Suspended)->count(),
                'closed' => Organization::query()->where('status', OrganizationStatus::Closed)->count(),
                'created_last_7_days' => Organization::query()->where('created_at', '>=', $since)->count(),
            ],
            'users' => [
                'total' => User::query()->count(),
                'active' => User::query()->where('status', UserStatus::Active)->count(),
                'suspended' => User::query()->where('status', UserStatus::Suspended)->count(),
                'disabled' => User::query()->where('status', UserStatus::Disabled)->count(),
                'created_last_7_days' => User::query()->where('created_at', '>=', $since)->count(),
            ],
            'memberships' => [
                'active' => OrganizationMembership::query()->where('status', MembershipStatus::Active)->count(),
            ],
            'invoices' => [
                'total' => Invoice::query()->count(),
                'issued' => Invoice::query()->where('status', InvoiceStatus::Issued)->count(),
            ],
            'waitlist' => [
                'total' => WaitlistSubscription::query()->count(),
                'created_last_7_days' => WaitlistSubscription::query()->where('created_at', '>=', $since)->count(),
            ],
            'platform_admins' => [
                'active' => PlatformAdmin::query()->active()->count(),
                'super_admins' => PlatformAdmin::query()->active()->where('role', PlatformRole::SuperAdmin)->count(),
            ],
            'recent_organizations' => Organization::query()
                ->latest()
                ->limit(5)
                ->get(['id', 'name', 'slug', 'status', 'created_at'])
                ->map(fn (Organization $organization) => [
                    'id' => $organization->id,
                    'name' => $organization->name,
                    'slug' => $organization->slug,
                    'status' => $organization->status?->value,
                    'created_at' => $organization->created_at?->toISOString(),
                ])
                ->all(),
            'recent_users' => User::query()
                ->latest()
                ->limit(5)
                ->get(['id', 'name', 'email', 'status', 'created_at'])
                ->map(fn (User $user) => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'status' => $user->status?->value,
                    'created_at' => $user->created_at?->toISOString(),
                ])
                ->all(),
        ];
    }
}
