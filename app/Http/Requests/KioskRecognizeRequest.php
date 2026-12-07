<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class KioskRecognizeRequest extends FormRequest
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
            'descriptor' => ['required', 'array', 'size:128'],
            'descriptor.*' => ['required', 'numeric'],
        ];
    }
}
