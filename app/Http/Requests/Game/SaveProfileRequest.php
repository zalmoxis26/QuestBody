<?php

namespace App\Http\Requests\Game;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('alias'))) {
            $this->merge(['alias' => trim($this->input('alias'))]);
        }
    }

    public function rules(): array
    {
        return [
            'alias' => ['required', 'string', 'min:2', 'max:30'],
            'goal' => ['required', Rule::in(['fuerza', 'resistencia', 'bienestar'])],
            'timezone' => ['required', 'string', 'max:64', 'timezone'],
            'unit' => ['required', Rule::in(['kg', 'lb'])],
        ];
    }

    public function messages(): array
    {
        return [
            'alias.required' => 'Escribe tu alias.',
            'alias.min' => 'Tu alias debe tener al menos 2 caracteres.',
            'alias.max' => 'Tu alias no puede superar 30 caracteres.',
            'goal.in' => 'Selecciona un objetivo válido.',
            'timezone.timezone' => 'Selecciona una zona horaria IANA válida.',
            'unit.in' => 'Selecciona kg o lb.',
        ];
    }
}
