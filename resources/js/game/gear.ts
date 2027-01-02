import type { CSSProperties } from 'react';
import catalog from './gear.json';

type Gear = { kind: string; name: string; light: string; dark: string; level: number };
const items: Record<string, Gear> = {
    violet_wraps: { kind: 'wrap', name: 'Vendas violetas', light: '#ad83ff', dark: '#6945b5', level: 0 },
    ...catalog,
};
export function gearFor(code?: string | null) {
    return code && Object.hasOwn(items, code) ? items[code] : undefined;
}
export function gearStyle(gear?: Gear) {
    return { '--gear-light': gear?.light, '--gear-dark': gear?.dark } as CSSProperties;
}
