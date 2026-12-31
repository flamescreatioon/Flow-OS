<?php

use App\Http\Controllers\Api\V1\AuditEventController;
use App\Http\Controllers\Api\V1\Auth\CurrentUserController;
use App\Http\Controllers\Api\V1\Auth\EmailOtpController;
use App\Http\Controllers\Api\V1\Auth\EmailVerificationController;
use App\Http\Controllers\Api\V1\Auth\MfaController;
use App\Http\Controllers\Api\V1\Auth\PasswordResetController;
use App\Http\Controllers\Api\V1\Auth\RegisterController;
use App\Http\Controllers\Api\V1\Auth\SessionController;
use App\Http\Controllers\Api\V1\Auth\TokenController;
use App\Http\Controllers\Api\V1\BranchController;
use App\Http\Controllers\Api\V1\CashSessionController;
use App\Http\Controllers\Api\V1\CatalogueController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\DashboardSummaryController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\ExpenseCategoryController;
use App\Http\Controllers\Api\V1\ExpenseController;
use App\Http\Controllers\Api\V1\GoodsReceiptController;
use App\Http\Controllers\Api\V1\InventoryLocationController;
use App\Http\Controllers\Api\V1\InvitationController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\LedgerController;
use App\Http\Controllers\Api\V1\MembershipController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\Platform\AuditEventController as PlatformAuditEventController;
use App\Http\Controllers\Api\V1\Platform\OrganizationController as PlatformOrganizationController;
use App\Http\Controllers\Api\V1\Platform\OverviewController as PlatformOverviewController;
use App\Http\Controllers\Api\V1\Platform\PlatformAdminController;
use App\Http\Controllers\Api\V1\Platform\PlatformInvitationController;
use App\Http\Controllers\Api\V1\Platform\SettingsController as PlatformSettingsController;
use App\Http\Controllers\Api\V1\Platform\UserController as PlatformUserController;
use App\Http\Controllers\Api\V1\Platform\WaitlistController as PlatformWaitlistController;
use App\Http\Controllers\Api\V1\PosCatalogController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\PublicController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\SaleController;
use App\Http\Controllers\Api\V1\SaleReturnController;
use App\Http\Controllers\Api\V1\StockController;
use App\Http\Controllers\Api\V1\SupplierController;
use App\Http\Controllers\Api\V1\SyncController;
use App\Http\Controllers\Api\V1\TaxSettingsController;
use App\Http\Controllers\Api\V1\WaitlistController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', function () {
        return response()->json([
            'status' => 'ok',
            'service' => 'flowos-api',
        ]);
    })->name('health');

    Route::post('/auth/register', RegisterController::class)->middleware('throttle:auth-login');
    Route::post('/auth/login', [SessionController::class, 'store'])->middleware('throttle:auth-login');
    Route::post('/auth/token', [TokenController::class, 'store'])->middleware('throttle:auth-token');
    Route::post('/auth/forgot-password', [PasswordResetController::class, 'sendLink'])->middleware('throttle:auth-password-reset');
    Route::post('/auth/reset-password', [PasswordResetController::class, 'reset']);
    Route::get('/auth/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])->middleware(['signed', 'throttle:6,1'])->name('verification.verify');

    // The multi-factor challenge is redeemed for the credential it was issued
    // for, so it is exchanged outside the authenticated group.
    Route::post('/auth/mfa/verify', [MfaController::class, 'verify'])->middleware('throttle:mfa-verify');

    // Public landing-page newsletter signup. No auth, no tenant scope.
    // Throttled as a public write endpoint; idempotent on email.
    Route::post('/waitlist', [WaitlistController::class, 'store'])->middleware('throttle:6,1');

    // Public reads for the marketing site. `status` is how the site learns
    // that maintenance mode is on, so both stay reachable while it is.
    Route::get('/status', [PublicController::class, 'status']);
    Route::get('/landing', [PublicController::class, 'landing']);

    // Emailed platform-admin invitation link. The recipient has no session
    // yet, so these sit outside the authenticated group.
    Route::get('/platform-invitations/{token}', [PlatformInvitationController::class, 'show'])->middleware('throttle:6,1');
    Route::post('/platform-invitations/{token}/accept', [PlatformInvitationController::class, 'accept'])->middleware('throttle:6,1');

    Route::middleware(['auth:sanctum', 'active-user', 'throttle:api-standard'])->group(function () {
        Route::get('/auth/me', CurrentUserController::class);
        Route::post('/auth/logout', [SessionController::class, 'destroy']);
        Route::post('/auth/logout-all', [SessionController::class, 'destroyAll']);
        Route::post('/auth/email/verification-notification', [EmailVerificationController::class, 'sendNotification'])->middleware('throttle:auth-verification-resend');
        // In-house email one-time codes. The code is the credential, so it is
        // issued and redeemed by the authenticated account it belongs to.
        Route::post('/auth/email/otp', [EmailOtpController::class, 'send'])->middleware('throttle:auth-verification-resend');
        Route::post('/auth/email/otp/verify', [EmailOtpController::class, 'verify'])->middleware('throttle:auth-otp-verify');
        Route::post('/auth/mfa/enroll', [MfaController::class, 'enroll'])->middleware(['verified-writes', 'throttle:mfa-enrollment']);
        Route::post('/auth/mfa/confirm', [MfaController::class, 'confirm'])->middleware(['verified-writes', 'throttle:mfa-enrollment']);
        Route::post('/auth/mfa/disable', [MfaController::class, 'disable'])->middleware(['verified-writes', 'throttle:mfa-enrollment']);
        Route::get('/invitations/{token}', [InvitationController::class, 'inspect']);
        Route::post('/invitations/{token}/accept', [InvitationController::class, 'accept']);
        Route::post('/invitations/{token}/decline', [InvitationController::class, 'decline']);

        Route::get('/devices', [DeviceController::class, 'index']);
        Route::post('/devices', [DeviceController::class, 'store'])->middleware('verified-writes');
        Route::post('/devices/{device}/revoke', [DeviceController::class, 'revoke']);

        Route::get('/organizations', [OrganizationController::class, 'index']);
        Route::get('/organizations/{organization}', [OrganizationController::class, 'show']);
        Route::get('/organizations/{organization}/invitations', [InvitationController::class, 'index']);
        Route::get('/organizations/{organization}/memberships', [MembershipController::class, 'index']);
        Route::get('/organizations/{organization}/memberships/{membership}', [MembershipController::class, 'show']);
        Route::get('/organizations/{organization}/permissions', [RoleController::class, 'permissions']);
        Route::get('/organizations/{organization}/roles', [RoleController::class, 'index']);
        Route::get('/organizations/{organization}/roles/{role}', [RoleController::class, 'show']);
        Route::get('/organizations/{organization}/me/permissions', [RoleController::class, 'effective']);
        Route::get('/organizations/{organization}/audit-events', [AuditEventController::class, 'index']);

        Route::middleware(['verified-writes'])->group(function () {
            Route::post('/organizations', [OrganizationController::class, 'store'])->middleware('idempotency');
            Route::patch('/organizations/{organization}', [OrganizationController::class, 'update']);
            Route::post('/organizations/{organization}/suspend', [OrganizationController::class, 'suspend']);
            Route::post('/organizations/{organization}/activate', [OrganizationController::class, 'activate']);
            Route::post('/organizations/{organization}/close', [OrganizationController::class, 'close']);
            Route::post('/organizations/{organization}/invitations', [InvitationController::class, 'store'])->middleware('idempotency');
            Route::post('/organizations/{organization}/invitations/{invitation}/resend', [InvitationController::class, 'resend']);
            Route::post('/organizations/{organization}/invitations/{invitation}/cancel', [InvitationController::class, 'cancel']);
            Route::post('/organizations/{organization}/memberships/{membership}/suspend', [MembershipController::class, 'suspend']);
            Route::post('/organizations/{organization}/memberships/{membership}/activate', [MembershipController::class, 'activate']);
            Route::post('/organizations/{organization}/memberships/{membership}/revoke', [MembershipController::class, 'revoke']);
            Route::post('/organizations/{organization}/roles', [RoleController::class, 'store']);
            Route::patch('/organizations/{organization}/roles/{role}', [RoleController::class, 'update']);
            Route::delete('/organizations/{organization}/roles/{role}', [RoleController::class, 'destroy']);
            Route::put('/organizations/{organization}/memberships/{membership}/roles', [RoleController::class, 'assign']);
        });

        Route::prefix('organizations/{organization}')->middleware('tenant')->group(function () {
            Route::get('/branches', [BranchController::class, 'index']);
            Route::get('/branches/{branch}', [BranchController::class, 'show']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/branches', [BranchController::class, 'store']);
                Route::patch('/branches/{branch}', [BranchController::class, 'update']);
                Route::post('/branches/{branch}/activate', [BranchController::class, 'activate']);
                Route::post('/branches/{branch}/deactivate', [BranchController::class, 'deactivate']);
                Route::post('/branches/{branch}/close', [BranchController::class, 'close']);
                Route::post('/branches/{branch}/make-primary', [BranchController::class, 'makePrimary']);
            });
        });

        // Catalogue and inventory. The organization in the path is the scope
        // and the permission check is the authority.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/products', [ProductController::class, 'index']);
            Route::get('/products/{product}', [ProductController::class, 'show']);
            Route::get('/categories', [CatalogueController::class, 'listCategories']);
            Route::get('/unit-of-measures', [CatalogueController::class, 'listUnitOfMeasures']);
            Route::get('/inventory-locations', [InventoryLocationController::class, 'index']);
            Route::get('/inventory-locations/{location}', [InventoryLocationController::class, 'show']);
            Route::get('/stock-movements', [StockController::class, 'indexMovements']);
            Route::get('/stock-balances', [StockController::class, 'indexBalances']);
            Route::get('/low-stock', [StockController::class, 'indexLowStock']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/products', [ProductController::class, 'store']);
                Route::patch('/products/{product}', [ProductController::class, 'update']);
                Route::post('/products/{product}/archive', [ProductController::class, 'archive']);
                Route::post('/products/{product}/restore', [ProductController::class, 'restore']);
                Route::post('/categories', [CatalogueController::class, 'storeCategory']);
                Route::patch('/categories/{category}', [CatalogueController::class, 'updateCategory']);
                Route::post('/unit-of-measures', [CatalogueController::class, 'storeUnitOfMeasure']);
                Route::post('/inventory-locations', [InventoryLocationController::class, 'store']);
                Route::patch('/inventory-locations/{location}', [InventoryLocationController::class, 'update']);
                Route::post('/inventory-locations/{location}/archive', [InventoryLocationController::class, 'archive']);
                Route::post('/stock-movements', [StockController::class, 'storeMovement'])->middleware('idempotency');
                Route::post('/stock-counts', [StockController::class, 'storeCount'])->middleware('idempotency');
                Route::post('/stock-transfers', [StockController::class, 'storeTransfer'])->middleware('idempotency');
            });
        });

        // Purchasing. The organization in the path is the scope and the
        // permission check is the authority. A goods receipt is finalized on
        // creation (ADR 0035), so it has no update or delete path.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/suppliers', [SupplierController::class, 'index']);
            Route::get('/suppliers/{supplier}', [SupplierController::class, 'show']);
            Route::get('/goods-receipts', [GoodsReceiptController::class, 'index']);
            Route::get('/goods-receipts/{receipt}', [GoodsReceiptController::class, 'show']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/suppliers', [SupplierController::class, 'store']);
                Route::patch('/suppliers/{supplier}', [SupplierController::class, 'update']);
                Route::post('/suppliers/{supplier}/archive', [SupplierController::class, 'archive']);
                Route::post('/goods-receipts', [GoodsReceiptController::class, 'store'])->middleware('idempotency');
            });
        });
        // Sales / POS (ADR 0040). The organization in the path is the scope
        // and the permission check is the authority. A sale is finalized on
        // creation: the money and the stock effect complete in one
        // transaction, void is terminal, and there is no update or delete
        // path.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/pos/catalog', [PosCatalogController::class, 'index']);
            Route::get('/sales', [SaleController::class, 'index']);
            Route::get('/sales/{sale}', [SaleController::class, 'show']);
            Route::get('/sales/{sale}/returns', [SaleReturnController::class, 'index']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/sales', [SaleController::class, 'store'])->middleware('idempotency');
                Route::post('/sales/{sale}/void', [SaleController::class, 'void'])->middleware('idempotency');
                Route::post('/sales/{sale}/returns', [SaleReturnController::class, 'store'])->middleware('idempotency');
            });
        });

        // Payments (ADR 0045). A payment settles documents by allocation and is
        // recorded on creation; void is terminal. It carries no stock effect and
        // never rewrites the settled document.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/payments', [PaymentController::class, 'index']);
            Route::get('/payments/settleable', [PaymentController::class, 'settleable']);
            Route::get('/payments/{payment}', [PaymentController::class, 'show']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/payments', [PaymentController::class, 'store'])->middleware('idempotency');
                Route::post('/payments/{payment}/void', [PaymentController::class, 'void'])->middleware('idempotency');
            });
        });

        // Cash sessions (ADR 0046). A session opens with a float and closes
        // once with counted cash; expected cash and variance are derived from
        // the cash movements in the session window.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/cash-sessions', [CashSessionController::class, 'index']);
            Route::get('/cash-sessions/{cashSession}', [CashSessionController::class, 'show']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/cash-sessions', [CashSessionController::class, 'store'])->middleware('idempotency');
                Route::post('/cash-sessions/{cashSession}/close', [CashSessionController::class, 'close'])->middleware('idempotency');
            });
        });

        // Ledger (ADR 0046). Journal entries are posted by the domains that
        // raise them; this surface is read-only.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/ledger/accounts', [LedgerController::class, 'accounts']);
            Route::get('/journal-entries', [LedgerController::class, 'entries']);
            Route::get('/journal-entries/{journalEntry}', [LedgerController::class, 'show']);
        });

        // Invoicing. The organization in the path is the scope and the
        // permission check is the authority. An issued invoice is immutable
        // (ADR 0036): drafts edit freely, issue snapshots, void is terminal,
        // and delivery never determines correctness.
        Route::prefix('organizations/{organization}')->group(function () {
            Route::get('/customers', [CustomerController::class, 'index']);
            Route::get('/customers/{customer}', [CustomerController::class, 'show']);
            Route::get('/invoices', [InvoiceController::class, 'index']);
            Route::get('/invoices/{invoice}', [InvoiceController::class, 'show']);
            Route::get('/invoices/{invoice}/deliveries', [InvoiceController::class, 'deliveries']);
            Route::get('/tax-settings', [TaxSettingsController::class, 'show']);
            Route::get('/expense-categories', [ExpenseCategoryController::class, 'index']);
            Route::get('/expense-categories/{category}', [ExpenseCategoryController::class, 'show']);
            Route::get('/expenses', [ExpenseController::class, 'index']);
            Route::get('/expenses/{expense}', [ExpenseController::class, 'show']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/expense-categories', [ExpenseCategoryController::class, 'store']);
                Route::patch('/expense-categories/{category}', [ExpenseCategoryController::class, 'update']);
                Route::post('/expense-categories/{category}/archive', [ExpenseCategoryController::class, 'archive']);
                Route::post('/expenses', [ExpenseController::class, 'store'])->middleware('idempotency');
                Route::patch('/expenses/{expense}', [ExpenseController::class, 'update']);
                Route::post('/expenses/{expense}/void', [ExpenseController::class, 'void'])->middleware('idempotency');
            });
            Route::get('/dashboard-summary', [DashboardSummaryController::class, 'show']);

            // Pull sync (ADR 0044). A read of the organization's own change
            // feed, so it is not behind `verified-writes`. The cursor decides
            // what is returned; `sync.pull` decides whether anything is.
            Route::get('/sync/changes', [SyncController::class, 'changes']);

            Route::middleware(['verified-writes'])->group(function () {
                Route::post('/customers', [CustomerController::class, 'store']);
                Route::patch('/customers/{customer}', [CustomerController::class, 'update']);
                Route::post('/customers/{customer}/archive', [CustomerController::class, 'archive']);
                Route::post('/invoices', [InvoiceController::class, 'store']);
                Route::patch('/invoices/{invoice}', [InvoiceController::class, 'update']);
                Route::post('/invoices/{invoice}/issue', [InvoiceController::class, 'issue'])->middleware('idempotency');
                Route::post('/invoices/{invoice}/void', [InvoiceController::class, 'void'])->middleware('idempotency');
                Route::post('/invoices/{invoice}/send', [InvoiceController::class, 'send'])->middleware('idempotency');
                Route::patch('/tax-settings', [TaxSettingsController::class, 'update']);
            });
        });

    });

    // Platform back office (ADR 0043). Platform authority is separate from
    // organization membership: this group never establishes tenant context and
    // never relaxes a tenant query. `platform` admits active grants only.
    Route::prefix('platform')->middleware(['auth:sanctum', 'active-user', 'platform'])->group(function () {
        Route::get('/overview', [PlatformOverviewController::class, 'show']);

        Route::get('/organizations', [PlatformOrganizationController::class, 'index']);
        Route::post('/organizations', [PlatformOrganizationController::class, 'store']);
        Route::get('/organizations/{organization}', [PlatformOrganizationController::class, 'show']);
        Route::post('/organizations/{organization}/suspend', [PlatformOrganizationController::class, 'suspend']);
        Route::post('/organizations/{organization}/activate', [PlatformOrganizationController::class, 'activate']);
        Route::post('/organizations/{organization}/close', [PlatformOrganizationController::class, 'close']);

        Route::get('/users', [PlatformUserController::class, 'index']);
        Route::get('/users/{user}', [PlatformUserController::class, 'show']);
        Route::post('/users/{user}/suspend', [PlatformUserController::class, 'suspend']);
        Route::post('/users/{user}/activate', [PlatformUserController::class, 'activate']);
        Route::post('/users/{user}/disable', [PlatformUserController::class, 'disable']);
        Route::post('/users/{user}/revoke-sessions', [PlatformUserController::class, 'revokeSessions']);
        Route::post('/users/{user}/reset-mfa', [PlatformUserController::class, 'resetMfa']);

        Route::get('/admins', [PlatformAdminController::class, 'index']);
        Route::post('/admins', [PlatformAdminController::class, 'store']);
        Route::patch('/admins/{platformAdmin}', [PlatformAdminController::class, 'update']);
        Route::delete('/admins/{platformAdmin}', [PlatformAdminController::class, 'destroy']);

        Route::get('/audit-events', [PlatformAuditEventController::class, 'index']);
        Route::get('/waitlist', [PlatformWaitlistController::class, 'index']);

        Route::get('/settings', [PlatformSettingsController::class, 'index']);
        Route::patch('/settings', [PlatformSettingsController::class, 'update']);
    });

    // API routes will be added here
    // Route::apiResource('organizations', OrganizationController::class);
    // Route::apiResource('branches', BranchController::class);
    // etc.
});

Route::fallback(function () {
    return response()->json(['error' => [
        'code' => 'RESOURCE_NOT_FOUND',
        'message' => 'Resource not found.',
    ]], 404);
});
