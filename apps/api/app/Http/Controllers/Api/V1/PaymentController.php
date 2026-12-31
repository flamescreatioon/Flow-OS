<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Authorization\AuthorizationService;
use App\Application\Payments\PaymentService;
use App\Enums\PaymentDirection;
use App\Enums\PermissionKey;
use App\Http\Requests\Payments\StorePaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Models\Organization;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use InvalidArgumentException;
use LogicException;

class PaymentController
{
    public function index(Request $request, Organization $organization)
    {
        $this->permission($request, $organization, PermissionKey::PaymentView->value);

        $query = $organization->payments()->with('allocations');

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        if ($request->filled('direction')) {
            $query->where('direction', $request->string('direction')->toString());
        }

        return PaymentResource::collection(
            $query->orderByDesc('created_at')->orderByDesc('id')->paginate((int) $request->integer('per_page', 25))
        );
    }

    public function settleable(Request $request, Organization $organization, PaymentService $service)
    {
        $this->permission($request, $organization, PermissionKey::PaymentView->value);

        $validated = $request->validate([
            'direction' => ['sometimes', Rule::enum(PaymentDirection::class)],
        ]);

        $direction = isset($validated['direction'])
            ? PaymentDirection::from($validated['direction'])
            : null;

        return response()->json(['data' => $service->settleable($organization, $direction)]);
    }

    public function store(StorePaymentRequest $request, Organization $organization, PaymentService $service)
    {
        $this->permission($request, $organization, PermissionKey::PaymentCreate->value);

        try {
            $payment = $service->create($organization, $request->validated(), $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        } catch (InvalidArgumentException $exception) {
            abort(422, $exception->getMessage());
        }

        return (new PaymentResource($payment))->response()->setStatusCode(201);
    }

    public function show(Request $request, Organization $organization, Payment $payment)
    {
        $this->permission($request, $organization, PermissionKey::PaymentView->value);
        $this->assertBelongsToOrganization($payment, $organization);

        return new PaymentResource($payment->load(['allocations', 'customer', 'supplier']));
    }

    public function void(Request $request, Organization $organization, Payment $payment, PaymentService $service)
    {
        $this->permission($request, $organization, PermissionKey::PaymentVoid->value);
        $this->assertBelongsToOrganization($payment, $organization);

        try {
            $payment = $service->void($organization, $payment, $request->user());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return new PaymentResource($payment);
    }

    private function assertBelongsToOrganization(Payment $payment, Organization $organization): void
    {
        abort_unless($payment->organization_id === $organization->id, 404);
    }

    private function permission(Request $request, Organization $organization, string $permission): void
    {
        abort_unless(app(AuthorizationService::class)->allows($request->user(), $organization, $permission), 403);
    }
}
