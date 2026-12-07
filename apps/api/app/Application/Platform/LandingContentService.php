<?php

namespace App\Application\Platform;

/**
 * Editable landing-page copy. The defaults mirror the shipped design, so an
 * empty setting renders the original page and a partial setting only overrides
 * the fields an operator actually changed.
 *
 * Stored as a single JSON value under the `landing_content` platform setting.
 */
final class LandingContentService
{
    public const SETTING_KEY = 'landing_content';

    /**
     * @return array<string, mixed>
     */
    public function defaults(): array
    {
        return [
            'hero' => [
                'eyebrow' => 'BUILT FOR NIGERIAN BUSINESS',
                'title' => 'Sell every day, with or without internet.',
                'subtitle' => "flowOS is your shop's operating system — POS, inventory, invoicing, and reports in one place. Sell through network downtime, sync when you're back, and know your stock and cash to the kobo.",
                'primary_cta_label' => 'Get Started Now',
                'primary_cta_href' => '/register',
                'secondary_cta_label' => 'See How It Works',
                'secondary_cta_href' => '#solutions',
                'social_proof' => 'Trusted by 500+ shops, pharmacies, and restaurants across Nigeria.',
            ],
            'trusted_by' => ['Retail', 'Restaurant', 'Wholesale', 'Factories', 'Services'],
            'features' => [
                'title' => 'Everything you need to run the whole shop',
                'items' => [
                    [
                        'title' => 'Fast offline POS',
                        'body' => 'Ring up sales in seconds with zero network. Cash, transfer, discounts, and receipts, all queued and synced automatically.',
                    ],
                    [
                        'title' => 'Stock you can trust',
                        'body' => 'Every sale, purchase, and transfer is a tracked movement. Low-stock alerts and per-branch levels, no guesswork.',
                    ],
                    [
                        'title' => 'Money accurate to the kobo',
                        'body' => 'No float rounding, ever. Cashier closures, expenses, and profit reports that balance every time.',
                    ],
                ],
            ],
            'pricing' => [
                'title' => 'Simple pricing in naira. No surprises.',
                'subtitle' => 'Start with one shop, scale to many branches. Every plan includes offline POS, cloud backup, and support.',
                'plans' => [
                    [
                        'name' => 'Basic',
                        'monthly' => 2500000,
                        'yearly' => 25000000,
                        'blurb' => 'For single shops getting organized.',
                        'features' => [
                            'Single branch POS',
                            'Inventory management',
                            'Customizable invoices',
                            'Transparent pricing structure',
                        ],
                        'featured' => false,
                        'cta_label' => null,
                        'cta_href' => null,
                    ],
                    [
                        'name' => 'Premium',
                        'monthly' => 4950000,
                        'yearly' => 45000000,
                        'blurb' => 'For growing businesses.',
                        'features' => [
                            'Everything in Basic',
                            'Multi-branch support',
                            'Purchasing and suppliers',
                            'Expenses and reporting',
                            'Transparent pricing structure',
                        ],
                        'featured' => true,
                        'cta_label' => null,
                        'cta_href' => null,
                    ],
                    [
                        'name' => 'Enterprise',
                        'monthly' => null,
                        'yearly' => null,
                        'blurb' => 'For chains and franchises.',
                        'features' => [
                            'Everything in Premium',
                            'Unlimited staff seats',
                            'Custom roles and approvals',
                            'Priority support',
                            'Transparent pricing structure',
                        ],
                        'featured' => false,
                        'cta_label' => 'Contact Us',
                        'cta_href' => '#waitlist',
                    ],
                ],
            ],
            'faq' => [
                'title' => 'Frequently Asked Questions',
                'subtitle' => 'Answers about offline sales, stock, pricing, and getting started.',
                'items' => [
                    [
                        'q' => 'What is flowOS?',
                        'a' => 'flowOS is an offline-capable business operating system for Nigerian businesses — POS, inventory, sales, purchasing, invoicing, expenses and reporting in one place.',
                    ],
                    [
                        'q' => 'How does flowOS help my business?',
                        'a' => 'Yes — flowOS saves sales on-device first and syncs later, so downtime never stops you. You get stock truth, money accuracy in kobo, and reports per branch, cashier and day.',
                    ],
                    [
                        'q' => 'Is my data secure on your platform?',
                        'a' => 'Yes. Every organisation’s data is isolated by organisation, access is role-based, and sensitive values are never logged or exposed.',
                    ],
                    [
                        'q' => 'What industries do you cater to?',
                        'a' => 'Retail shops, supermarkets, pharmacies, restaurants, wholesalers and service businesses — anywhere that sells, stocks or invoices.',
                    ],
                    [
                        'q' => 'Can I customize the software to my business needs?',
                        'a' => 'Yes — branches, staff roles, taxes, receipts, and pricing plans adapt to how you already operate.',
                    ],
                ],
            ],
            'footer' => [
                'tagline' => 'The operating system for Nigerian businesses.',
                'support_email' => 'support@flowos.ng',
            ],
        ];
    }

    /**
     * Defaults with the stored overrides applied.
     *
     * @return array<string, mixed>
     */
    public function all(): array
    {
        $stored = app(PlatformSettingsService::class)->get(self::SETTING_KEY, []);

        return $this->merge($this->defaults(), is_array($stored) ? $stored : []);
    }

    /**
     * Deep-merge maps, but replace lists wholesale: an operator who removes a
     * feature card or a plan expects it gone, not merged by index.
     *
     * @param  array<string, mixed>  $defaults
     * @param  array<string, mixed>  $stored
     * @return array<string, mixed>
     */
    private function merge(array $defaults, array $stored): array
    {
        foreach ($stored as $key => $value) {
            if (
                is_array($value)
                && isset($defaults[$key])
                && is_array($defaults[$key])
                && ! array_is_list($value)
            ) {
                $defaults[$key] = $this->merge($defaults[$key], $value);

                continue;
            }

            $defaults[$key] = $value;
        }

        return $defaults;
    }
}
