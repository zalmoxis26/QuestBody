export class GameError extends Error {
    status: number;
    errors: Record<string, string[]>;

    constructor(status: number, message: string, errors: Record<string, string[]> = {}) {
        super(message);
        this.status = status;
        this.errors = errors;
    }
}

// Laravel's encrypted XSRF cookie is deliberately read right before each request.
export async function gameRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const csrf = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))?.slice(11);
    const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(csrf ? { 'X-XSRF-TOKEN': decodeURIComponent(csrf) } : {}),
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        const messages: Record<number, string> = {
            401: 'Tu sesión terminó. Vuelve a iniciar sesión.',
            419: 'La sesión de seguridad caducó. Recarga la página.',
            422: 'Revisa los campos señalados.',
        };
        throw new GameError(response.status, messages[response.status] ?? 'No pudimos guardar los cambios.', payload?.errors);
    }
    if (payload === null) throw new Error('Respuesta inesperada del servidor.');
    return payload as T;
}
