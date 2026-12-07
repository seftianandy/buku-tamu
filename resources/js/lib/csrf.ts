export function csrfToken(): string {
    return (
        document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
            ?.content ?? ''
    );
}

export function csrfHeaders(): Record<string, string> {
    return {
        Accept: 'application/json',
        'X-CSRF-TOKEN': csrfToken(),
    };
}
