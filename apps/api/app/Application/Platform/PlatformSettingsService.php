<?php

namespace App\Application\Platform;

use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Platform-wide switches. Keys are a closed allowlist; unknown keys are
 * ignored rather than stored. Values are cached briefly because maintenance
 * mode is read on every API request.
 */
final class PlatformSettingsService
{
    public const SIGNUP_ENABLED = 'signup_enabled';

    public const WAITLIST_ENABLED = 'waitlist_enabled';

    public const MAINTENANCE_MODE = 'maintenance_mode';

    public const SUPPORT_EMAIL = 'support_email';

    public const ANNOUNCEMENT = 'announcement';

    /**
     * Editable landing-page copy. The shape is owned by LandingContentService;
     * this key only carries the operator's overrides.
     */
    public const LANDING_CONTENT = 'landing_content';

    private const CACHE_KEY = 'platform:settings';

    private const CACHE_TTL_SECONDS = 60;

    /**
     * @return array<string, mixed>
     */
    public function defaults(): array
    {
        return [
            self::SIGNUP_ENABLED => true,
            self::WAITLIST_ENABLED => true,
            self::MAINTENANCE_MODE => false,
            self::SUPPORT_EMAIL => 'support@flowos.ng',
            self::ANNOUNCEMENT => null,
            self::LANDING_CONTENT => null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        $stored = Cache::remember(self::CACHE_KEY, self::CACHE_TTL_SECONDS, function (): array {
            return PlatformSetting::query()
                ->get()
                ->mapWithKeys(fn (PlatformSetting $setting) => [$setting->key => $setting->value])
                ->all();
        });

        return array_merge($this->defaults(), $stored);
    }

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->all()[$key] ?? $default;
    }

    public function signupEnabled(): bool
    {
        return (bool) $this->get(self::SIGNUP_ENABLED, true);
    }

    public function waitlistEnabled(): bool
    {
        return (bool) $this->get(self::WAITLIST_ENABLED, true);
    }

    public function maintenanceMode(): bool
    {
        return (bool) $this->get(self::MAINTENANCE_MODE, false);
    }

    /**
     * @param  array<string, mixed>  $settings
     * @return array<string, mixed>
     */
    public function update(User $actor, array $settings): array
    {
        $allowed = array_keys($this->defaults());
        $changed = [];

        DB::transaction(function () use ($actor, $settings, $allowed, &$changed) {
            foreach ($settings as $key => $value) {
                if (! in_array($key, $allowed, true)) {
                    continue;
                }

                $previous = $this->get($key);

                if ($previous === $value) {
                    continue;
                }

                PlatformSetting::updateOrCreate(
                    ['key' => $key],
                    ['value' => $value, 'updated_by_user_id' => $actor->getKey()],
                );

                $changed[] = $key;
            }
        });

        Cache::forget(self::CACHE_KEY);

        if ($changed !== []) {
            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.settings.updated',
                'platform_settings',
                null,
                ['changed' => implode(',', $changed)],
            );
        }

        return $this->all();
    }
}
