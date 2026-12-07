import { useConnectionStatus } from '@laravel/echo-react';
const statusLabels: Record<string, string> = {
    connected: 'Realtime terhubung',
    connecting: 'Menghubungkan realtime',
    reconnecting: 'Menyambung ulang realtime',
    disconnected: 'Realtime terputus',
    failed: 'Realtime gagal',
};

export default function RealtimeStatus() {
    const status = useConnectionStatus();
    const isConnected = status === 'connected';

    return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
                className={`size-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-amber-500'}`}
            />
            {statusLabels[status] ?? status}
        </div>
    );
}
