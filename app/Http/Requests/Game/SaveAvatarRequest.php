<?php

namespace App\Http\Requests\Game;

use App\Domain\Game\AvatarCatalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveAvatarRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'base_key' => ['required', 'string', Rule::in(AvatarCatalog::keys('bases'))],
            'skin_key' => ['required', 'string', Rule::in(AvatarCatalog::keys('skins'))],
            'shirt_key' => ['required', 'string', Rule::in(AvatarCatalog::keys('shirts'))],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                foreach (array_diff(array_keys($this->all()), array_keys($this->rules())) as $field) {
                    $validator->errors()->add($field, 'Este campo no se puede modificar desde el editor.');
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            'base_key.in' => 'Elige un personaje disponible.',
            'skin_key.in' => 'Elige un tono disponible.',
            'shirt_key.in' => 'Elige una camiseta disponible.',
        ];
    }
}
