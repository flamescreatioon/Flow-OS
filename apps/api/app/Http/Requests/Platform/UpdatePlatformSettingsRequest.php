<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePlatformSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'signup_enabled' => ['sometimes', 'boolean'],
            'waitlist_enabled' => ['sometimes', 'boolean'],
            'maintenance_mode' => ['sometimes', 'boolean'],
            'support_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'announcement' => ['sometimes', 'nullable', 'string', 'max:500'],

            // Landing-page copy. Nested so a partial save only touches the
            // fields the operator edited.
            'landing_content' => ['sometimes', 'nullable', 'array'],
            'landing_content.hero' => ['sometimes', 'array'],
            'landing_content.hero.eyebrow' => ['sometimes', 'nullable', 'string', 'max:120'],
            'landing_content.hero.title' => ['sometimes', 'nullable', 'string', 'max:200'],
            'landing_content.hero.subtitle' => ['sometimes', 'nullable', 'string', 'max:600'],
            'landing_content.hero.primary_cta_label' => ['sometimes', 'nullable', 'string', 'max:60'],
            'landing_content.hero.primary_cta_href' => ['sometimes', 'nullable', 'string', 'max:255'],
            'landing_content.hero.secondary_cta_label' => ['sometimes', 'nullable', 'string', 'max:60'],
            'landing_content.hero.secondary_cta_href' => ['sometimes', 'nullable', 'string', 'max:255'],
            'landing_content.hero.social_proof' => ['sometimes', 'nullable', 'string', 'max:255'],
            'landing_content.trusted_by' => ['sometimes', 'array', 'max:12'],
            'landing_content.trusted_by.*' => ['string', 'max:60'],
            'landing_content.features' => ['sometimes', 'array'],
            'landing_content.features.title' => ['sometimes', 'nullable', 'string', 'max:200'],
            'landing_content.features.items' => ['sometimes', 'array', 'max:6'],
            'landing_content.features.items.*.title' => ['required_with:landing_content.features.items', 'string', 'max:120'],
            'landing_content.features.items.*.body' => ['required_with:landing_content.features.items', 'string', 'max:400'],
            'landing_content.pricing' => ['sometimes', 'array'],
            'landing_content.pricing.title' => ['sometimes', 'nullable', 'string', 'max:200'],
            'landing_content.pricing.subtitle' => ['sometimes', 'nullable', 'string', 'max:400'],
            'landing_content.pricing.plans' => ['sometimes', 'array', 'max:6'],
            'landing_content.pricing.plans.*.name' => ['required_with:landing_content.pricing.plans', 'string', 'max:60'],
            'landing_content.pricing.plans.*.monthly' => ['nullable', 'integer', 'min:0'],
            'landing_content.pricing.plans.*.yearly' => ['nullable', 'integer', 'min:0'],
            'landing_content.pricing.plans.*.blurb' => ['nullable', 'string', 'max:200'],
            'landing_content.pricing.plans.*.features' => ['sometimes', 'array', 'max:12'],
            'landing_content.pricing.plans.*.features.*' => ['string', 'max:120'],
            'landing_content.pricing.plans.*.featured' => ['sometimes', 'boolean'],
            'landing_content.pricing.plans.*.cta_label' => ['nullable', 'string', 'max:60'],
            'landing_content.pricing.plans.*.cta_href' => ['nullable', 'string', 'max:255'],
            'landing_content.faq' => ['sometimes', 'array'],
            'landing_content.faq.title' => ['sometimes', 'nullable', 'string', 'max:200'],
            'landing_content.faq.subtitle' => ['sometimes', 'nullable', 'string', 'max:400'],
            'landing_content.faq.items' => ['sometimes', 'array', 'max:20'],
            'landing_content.faq.items.*.q' => ['required_with:landing_content.faq.items', 'string', 'max:200'],
            'landing_content.faq.items.*.a' => ['required_with:landing_content.faq.items', 'string', 'max:1000'],
            'landing_content.footer' => ['sometimes', 'array'],
            'landing_content.footer.tagline' => ['sometimes', 'nullable', 'string', 'max:200'],
            'landing_content.footer.support_email' => ['sometimes', 'nullable', 'email', 'max:255'],
        ];
    }
}
