<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ConfigurationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'institution_name' => ['required', 'string', 'max:100'],
            'ticket_return_seconds' => ['required', 'integer', 'min:3', 'max:60'],
            'kiosk_screensaver_seconds' => ['required', 'integer', 'min:10', 'max:3600'],
            'voice_enabled' => ['required', 'boolean'],
            'face_threshold' => ['required', 'numeric', 'min:0.3', 'max:0.7'],
        ];
    }
}
