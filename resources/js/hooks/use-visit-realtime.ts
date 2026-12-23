import { usePage } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import { useCallback } from 'react';

export function useVisitRealtime(onChange: () => void) {
    const { auth } = usePage().props;
    const channel =
        auth.user?.role === 'admin'
            ? 'admin.visits'
            : `department.${auth.user?.department_id}`;
    const handler = useCallback(() => onChange(), [onChange]);

    useEcho(channel, ['VisitCheckedIn', 'VisitStatusChanged', 'QueueChanged'], handler);
}
