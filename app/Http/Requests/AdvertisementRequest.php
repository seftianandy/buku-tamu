<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AdvertisementRequest extends FormRequest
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
        $isCreating = $this->isMethod('POST');

        return [
            'title' => ['required', 'string', 'max:255'],
            'file' => [
                $isCreating ? 'required' : 'prohibited',
                'file',
                'mimes:jpg,jpeg,png,webp,gif,mp4,webm',
                'max:51200',
            ],
            'duration_seconds' => ['required', 'integer', 'min:3', 'max:300'],
            'sort_order' => ['required', 'integer', 'min:0', 'max:65535'],
            'is_active' => ['required', 'boolean'],
        ];
    }
}
