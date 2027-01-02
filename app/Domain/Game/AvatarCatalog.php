<?php

namespace App\Domain\Game;

class AvatarCatalog
{
    public static function options(): array
    {
        return [
            'bases' => [
                ['key' => 'athlete', 'label' => 'Atleta', 'portrait_key' => 'athlete'],
            ],
            'skins' => [
                ['key' => 'light', 'label' => 'Claro', 'color' => '#f2c5a3'],
                ['key' => 'golden', 'label' => 'Dorado', 'color' => '#d9a275'],
                ['key' => 'medium', 'label' => 'Medio', 'color' => '#b67a51'],
                ['key' => 'brown', 'label' => 'Moreno', 'color' => '#875238'],
                ['key' => 'deep', 'label' => 'Oscuro', 'color' => '#593629'],
            ],
            'shirts' => [
                ['key' => 'lime', 'label' => 'Lima', 'color' => '#b9ec65'],
                ['key' => 'blue', 'label' => 'Azul', 'color' => '#6697ef'],
                ['key' => 'violet', 'label' => 'Violeta', 'color' => '#a68aee'],
                ['key' => 'red', 'label' => 'Rojo', 'color' => '#e76e70'],
                ['key' => 'graphite', 'label' => 'Grafito', 'color' => '#465366'],
            ],
        ];
    }

    public static function keys(string $group): array
    {
        return array_column(self::options()[$group], 'key');
    }
}
