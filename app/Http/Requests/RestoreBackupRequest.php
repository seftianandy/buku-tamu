<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RestoreBackupRequest extends FormRequest
{
    /**
     * The phrase admins must type to confirm that all current data is replaced.
     */
    public const CONFIRMATION_PHRASE = 'PULIHKAN';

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
            'confirmation' => ['required', 'string', Rule::in([self::CONFIRMATION_PHRASE])],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'confirmation.required' => 'Ketik '.self::CONFIRMATION_PHRASE.' untuk melanjutkan.',
            'confirmation.in' => 'Ketik '.self::CONFIRMATION_PHRASE.' persis untuk melanjutkan.',
        ];
    }
}
