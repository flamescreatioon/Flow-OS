<?php

namespace Tests\Feature\Sync;

use App\Application\Sync\SyncCursor;
use App\Models\Device;
use App\Models\Organization;
use App\Models\Product;
use App\Models\SyncChange;
use App\Models\SyncSequence;
use App\Models\UnitOfMeasure;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class SyncChangeFeedTest extends TestCase
{
    use WithRbac;

    /** @var array<string, UnitOfMeasure> */
    private array $units = [];

    /**
     * @return array{0: Organization, 1: User}
     */
    protected function context(string $role = 'admin'): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);

        if ($role === 'admin') {
            $this->createOrganizationAdmin($organization, $user);
        } else {
            $this->createOrganizationMember($organization, $user);
        }

        Sanctum::actingAs($user);

        return [$organization, $user];
    }

    /**
     * A second organization the *same* user belongs to, for cross-tenant checks.
     */
    protected function siblingOrganization(User $user): Organization
    {
        $organization = Organization::factory()->create();
        $this->createOrganizationAdmin($organization, $user);

        return $organization;
    }

    protected function product(Organization $organization, string $name = 'Milo 500g'): Product
    {
        // The unit is itself a syncable resource, so it is created once per
        // organization to keep the change counts about products.
        $unit = $this->units[$organization->id] ??= UnitOfMeasure::factory()
            ->for($organization)
            ->withPrecision(3)
            ->create();

        return Product::factory()->for($organization)->withUnit($unit)->create(['name' => $name]);
    }

    protected function pull(Organization $organization, array $query = [])
    {
        return $this->getJson("/api/v1/organizations/{$organization->id}/sync/changes?".http_build_query($query));
    }

    /**
     * @return list<array<string, mixed>>
     */
    protected function productChanges(Organization $organization, array $query = []): array
    {
        $changes = $this->pull($organization, $query)->assertOk()->json('data');

        return array_values(array_filter($changes, fn (array $change) => $change['resource'] === 'product'));
    }

    public function test_a_created_product_is_published_to_the_change_feed(): void
    {
        [$organization] = $this->context();

        $product = $this->product($organization);

        $changes = $this->productChanges($organization);

        $this->assertCount(1, $changes);
        $this->assertSame($product->id, $changes[0]['resource_id']);
        $this->assertSame('created', $changes[0]['operation']);
        $this->assertSame('Milo 500g', $changes[0]['payload']['name']);
        $this->assertIsInt($changes[0]['sequence']);
    }

    public function test_an_update_and_a_delete_are_published_in_order(): void
    {
        [$organization] = $this->context();
        $product = $this->product($organization);

        $product->update(['name' => 'Milo 1kg']);
        $product->delete();

        $changes = $this->productChanges($organization);

        $this->assertSame(['created', 'updated', 'deleted'], array_column($changes, 'operation'));
        $sequences = array_column($changes, 'sequence');
        $this->assertSame($sequences, array_values(array_unique($sequences)));
        $sorted = $sequences;
        sort($sorted);
        $this->assertSame($sorted, $sequences);
        // A tombstone carries no payload: the row it describes is gone.
        $this->assertNull($changes[2]['payload']);
    }

    public function test_the_cursor_returns_only_changes_after_it(): void
    {
        [$organization] = $this->context();
        $this->product($organization, 'First');
        $this->product($organization, 'Second');
        $this->product($organization, 'Third');

        $first = $this->pull($organization, ['limit' => 2]);
        $first->assertOk();
        $this->assertCount(2, $first->json('data'));
        $this->assertTrue($first->json('has_more'));

        $second = $this->pull($organization, ['cursor' => $first->json('next_cursor')]);
        $second->assertOk();
        $this->assertFalse($second->json('has_more'));

        // Every change is delivered exactly once across the two pages.
        $delivered = array_merge(
            array_column($first->json('data'), 'sequence'),
            array_column($second->json('data'), 'sequence'),
        );
        $this->assertSame($delivered, array_values(array_unique($delivered)));
        $this->assertCount(4, $delivered);

        // A cursor at the head returns nothing and stays put.
        $third = $this->pull($organization, ['cursor' => $second->json('next_cursor')]);
        $this->assertCount(0, $third->json('data'));
        $this->assertSame($second->json('next_cursor'), $third->json('next_cursor'));
    }

    public function test_the_cursor_is_opaque_and_never_a_timestamp(): void
    {
        [$organization] = $this->context();
        $this->product($organization);

        $cursor = $this->pull($organization)->json('next_cursor');

        $this->assertIsString($cursor);
        // Opaque: no ISO-8601 timestamp and no raw sequence a client could edit.
        $this->assertDoesNotMatchRegularExpression('/\d{4}-\d{2}-\d{2}T/', $cursor);
        $this->assertStringNotContainsString(':', $cursor);
        $this->assertStringNotContainsString('sequence', $cursor);
        $this->assertSame($organization->id, SyncCursor::decode($cursor)->organizationId);
        $this->assertSame(
            (int) SyncSequence::query()->whereKey($organization->id)->value('last_sequence'),
            SyncCursor::decode($cursor)->sequence,
        );
    }

    public function test_a_cursor_from_another_organization_requires_a_rebase(): void
    {
        [$organization, $user] = $this->context();
        $sibling = $this->siblingOrganization($user);
        $this->product($sibling);

        $foreign = $this->pull($sibling)->json('next_cursor');

        $response = $this->pull($organization, ['cursor' => $foreign]);

        $response->assertStatus(409);
        $this->assertSame('REBASE_REQUIRED', $response->json('error.code'));
    }

    public function test_a_malformed_cursor_requires_a_rebase(): void
    {
        [$organization] = $this->context();

        $response = $this->pull($organization, ['cursor' => 'not-a-cursor']);

        $response->assertStatus(409);
        $this->assertSame('REBASE_REQUIRED', $response->json('error.code'));
    }

    public function test_a_cursor_ahead_of_the_feed_requires_a_rebase(): void
    {
        [$organization] = $this->context();
        $this->product($organization);

        $ahead = SyncCursor::encode($organization->id, 99);

        $response = $this->pull($organization, ['cursor' => $ahead]);

        $response->assertStatus(409);
        $this->assertSame('REBASE_REQUIRED', $response->json('error.code'));
    }

    public function test_organizations_never_see_each_others_changes(): void
    {
        [$organization, $user] = $this->context();
        $sibling = $this->siblingOrganization($user);
        $this->product($sibling, 'Other tenant product');

        $response = $this->pull($organization);

        $response->assertOk();
        $this->assertCount(0, $response->json('data'));
        $this->assertNull(SyncSequence::query()->whereKey($organization->id)->value('last_sequence'));
    }

    public function test_a_member_may_pull(): void
    {
        [$organization] = $this->context('member');
        $this->product($organization);

        $this->pull($organization)->assertOk();
    }

    public function test_a_non_member_is_forbidden(): void
    {
        [$organization] = $this->context();
        $outsider = User::factory()->create(['email_verified_at' => now()]);
        Sanctum::actingAs($outsider);

        $this->pull($organization)->assertStatus(403);
    }

    public function test_the_feed_can_be_filtered_by_resource(): void
    {
        [$organization] = $this->context();
        $this->product($organization);

        $response = $this->pull($organization, ['resource' => 'invoice']);

        $response->assertOk();
        $this->assertCount(0, $response->json('data'));

        $products = $this->pull($organization, ['resource' => 'product']);
        $this->assertCount(1, $products->json('data'));
    }

    public function test_an_unknown_resource_filter_is_rejected(): void
    {
        [$organization] = $this->context();

        $this->pull($organization, ['resource' => 'secrets'])->assertStatus(422);
    }

    public function test_a_pull_records_the_device_progress(): void
    {
        [$organization, $user] = $this->context();
        $device = Device::factory()->for($user)->create();
        $this->product($organization);

        $this->withHeader('X-Device-ID', $device->id)->pull($organization)->assertOk();

        $device->refresh();
        $this->assertSame(
            (int) SyncSequence::query()->whereKey($organization->id)->value('last_sequence'),
            $device->last_synced_sequence,
        );
        $this->assertNotNull($device->last_synced_at);
    }

    public function test_a_revoked_device_is_not_credited(): void
    {
        [$organization, $user] = $this->context();
        $device = Device::factory()->for($user)->create(['revoked_at' => now()]);
        $this->product($organization);

        $this->withHeader('X-Device-ID', $device->id)->pull($organization)->assertOk();

        $this->assertNull($device->fresh()->last_synced_sequence);
    }

    public function test_a_rolled_back_write_consumes_no_sequence(): void
    {
        [$organization] = $this->context();
        $this->product($organization);
        $before = (int) SyncSequence::query()->whereKey($organization->id)->value('last_sequence');

        try {
            DB::transaction(function () use ($organization) {
                $this->product($organization, 'Rolled back');
                throw new RuntimeException('rollback');
            });
        } catch (RuntimeException) {
            // expected
        }

        $this->assertSame($before, (int) SyncSequence::query()->whereKey($organization->id)->value('last_sequence'));
        $this->assertSame(
            $before,
            SyncChange::query()->where('organization_id', $organization->id)->count(),
        );
    }
}
