import { Head, Link, router } from '@inertiajs/react';
import { Download, KeyRound, Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    edit as configuration,
    printerToken as regeneratePrinterToken,
} from '@/routes/configuration';
import { download, index } from '@/routes/printer-agent';

type Platform = 'windows' | 'macos' | 'linux';

const platforms: { id: Platform; label: string }[] = [
    { id: 'windows', label: 'Windows' },
    { id: 'macos', label: 'macOS' },
    { id: 'linux', label: 'Linux' },
];

function Code({ children }: { children: string }) {
    return (
        <pre className="overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs leading-relaxed">
            {children}
        </pre>
    );
}

const tutorials: Record<Platform, { title: string; body: React.ReactNode }[]> = {
    windows: [
        {
            title: 'Pasang Node.js',
            body: (
                <p>
                    Unduh Node.js LTS (versi 18 atau lebih baru) dari
                    nodejs.org lalu pasang. Cek dengan{' '}
                    <code>node -v</code> di PowerShell.
                </p>
            ),
        },
        {
            title: 'Pasang printer thermal',
            body: (
                <>
                    <p>
                        Pasang driver printer (atau pakai driver "Generic /
                        Text Only"), lalu bagikan printer: Settings → Printers
                        → pilih printer → Printer properties → tab Sharing →
                        centang "Share this printer" dengan share name tanpa
                        spasi, misalnya <code>THERMAL</code>.
                    </p>
                    <p>
                        Jika printer berjaringan (LAN/Ethernet), lewati langkah
                        ini dan pakai type <code>network</code>.
                    </p>
                </>
            ),
        },
        {
            title: 'Ekstrak dan atur config.json',
            body: (
                <>
                    <p>
                        Ekstrak <code>printer-agent.zip</code> ke{' '}
                        <code>C:\printer-agent</code>. Buka{' '}
                        <code>config.json</code> dan ubah bagian printer:
                    </p>
                    <Code>{`"printer": { "type": "system", "name": "THERMAL", "paperWidth": 32 }`}</Code>
                </>
            ),
        },
        {
            title: 'Uji cetak dan jalankan',
            body: (
                <Code>{`cd C:\\printer-agent
node agent.js --test      # cetak struk uji
node agent.js             # jalankan agent`}</Code>
            ),
        },
        {
            title: 'Pasang sebagai service (otomatis saat boot)',
            body: (
                <>
                    <p>Buka PowerShell sebagai Administrator:</p>
                    <Code>{`cd C:\\printer-agent
powershell -ExecutionPolicy Bypass -File .\\install-windows.ps1`}</Code>
                    <p>
                        Hapus service:{' '}
                        <code>Unregister-ScheduledTask BukuTamuPrinterAgent</code>
                    </p>
                </>
            ),
        },
    ],
    macos: [
        {
            title: 'Pasang Node.js',
            body: (
                <Code>{`brew install node     # atau unduh dari nodejs.org
node -v               # harus 18 atau lebih baru`}</Code>
            ),
        },
        {
            title: 'Pasang printer thermal',
            body: (
                <>
                    <p>
                        Tambahkan printer di System Settings → Printers &
                        Scanners (driver "Generic"), atau pakai CUPS di{' '}
                        <code>http://localhost:631</code>. Catat nama printer:
                    </p>
                    <Code>lpstat -p</Code>
                </>
            ),
        },
        {
            title: 'Ekstrak dan atur config.json',
            body: (
                <Code>{`unzip printer-agent.zip -d ~/printer-agent
cd ~/printer-agent
# edit config.json:
# "printer": { "type": "system", "name": "NAMA_DARI_LPSTAT", "paperWidth": 32 }`}</Code>
            ),
        },
        {
            title: 'Uji cetak dan jalankan',
            body: (
                <Code>{`node agent.js --test
node agent.js`}</Code>
            ),
        },
        {
            title: 'Pasang sebagai service (otomatis saat login)',
            body: (
                <>
                    <Code>./install-macos.sh</Code>
                    <p>
                        Log: <code>~/Library/Logs/buku-tamu-printer.log</code>.
                        Hapus: <code>launchctl unload</code> pada file{' '}
                        <code>~/Library/LaunchAgents/com.bukutamu.printer.plist</code>.
                    </p>
                </>
            ),
        },
    ],
    linux: [
        {
            title: 'Pasang Node.js',
            body: (
                <Code>{`# Debian/Ubuntu
sudo apt install -y nodejs npm   # pastikan node -v >= 18
# jika terlalu lama, gunakan NodeSource atau nvm`}</Code>
            ),
        },
        {
            title: 'Pasang printer thermal',
            body: (
                <>
                    <p>
                        USB: pasang CUPS (<code>sudo apt install cups</code>),
                        tambahkan printer di <code>http://localhost:631</code>{' '}
                        dengan driver "Raw Queue" atau "Generic Text-Only", lalu
                        catat namanya:
                    </p>
                    <Code>lpstat -p</Code>
                    <p>
                        Printer jaringan: gunakan type <code>network</code>{' '}
                        dengan host dan port 9100.
                    </p>
                </>
            ),
        },
        {
            title: 'Ekstrak dan atur config.json',
            body: (
                <Code>{`unzip printer-agent.zip -d ~/printer-agent
cd ~/printer-agent
# edit config.json:
# "printer": { "type": "system", "name": "NAMA_DARI_LPSTAT", "paperWidth": 32 }`}</Code>
            ),
        },
        {
            title: 'Uji cetak dan jalankan',
            body: (
                <Code>{`node agent.js --test
node agent.js`}</Code>
            ),
        },
        {
            title: 'Pasang sebagai service systemd',
            body: (
                <>
                    <Code>sudo ./install-linux.sh</Code>
                    <p>
                        Log: <code>journalctl -u buku-tamu-printer -f</code>.
                        Hapus:{' '}
                        <code>sudo systemctl disable --now buku-tamu-printer</code>
                        .
                    </p>
                </>
            ),
        },
    ],
};

function formatDate(value: string | null): string {
    return value ? new Date(value).toLocaleString('id-ID') : 'Belum pernah';
}

export default function PrinterAgentIndex({
    tokenConfigured,
    serverUrl,
    lastSeenAt,
    agentOnline,
    pendingJobs,
}: {
    tokenConfigured: boolean;
    serverUrl: string;
    lastSeenAt: string | null;
    agentOnline: boolean;
    pendingJobs: number;
}) {
    const [platform, setPlatform] = useState<Platform>('windows');

    return (
        <>
            <Head title="Printer agent" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Administrasi
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Printer agent
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                        Aplikasi server berjalan di container sehingga tidak
                        terhubung langsung ke printer thermal. Agent ini
                        dipasang di komputer kiosk, mengambil antrean cetak dari
                        server, lalu mencetak secara lokal.
                    </p>
                </section>

                <section className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                        <p className="text-xs text-muted-foreground">
                            Status agent
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-lg font-semibold">
                            <span
                                className={`size-2.5 rounded-full ${agentOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            />
                            {agentOnline ? 'Terhubung' : 'Tidak terhubung'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Terakhir terlihat: {formatDate(lastSeenAt)}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                        <p className="text-xs text-muted-foreground">
                            Antrean cetak tertunda
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                            {pendingJobs}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                        <p className="text-xs text-muted-foreground">
                            Alamat server untuk agent
                        </p>
                        <p className="mt-1 font-mono text-sm break-all">
                            {serverUrl}
                        </p>
                    </div>
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                    <h2 className="font-semibold">1. Token printer</h2>
                    {tokenConfigured ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                            Token sudah dibuat. File unduhan sudah berisi token
                            dan alamat server. Token dapat dilihat atau dibuat
                            ulang di halaman{' '}
                            <Link
                                href={configuration()}
                                className="underline underline-offset-4"
                            >
                                Konfigurasi
                            </Link>
                            .
                        </p>
                    ) : (
                        <div className="mt-2 grid gap-3 text-sm">
                            <p className="text-amber-700 dark:text-amber-300">
                                Token belum dibuat, unduhan dinonaktifkan.
                            </p>
                            <div>
                                <Button
                                    className="rounded-xl"
                                    onClick={() =>
                                        router.post(
                                            regeneratePrinterToken.url(),
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <KeyRound className="size-4" />
                                    Buat token
                                </Button>
                            </div>
                        </div>
                    )}
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                    <h2 className="font-semibold">2. Unduh agent</h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Satu paket untuk Windows, macOS, dan Linux. Butuh
                        Node.js 18 atau lebih baru di komputer kiosk. Komputer
                        kiosk harus dapat membuka alamat server di atas.
                    </p>
                    <div className="mt-3">
                        {tokenConfigured ? (
                            <Button asChild className="rounded-xl">
                                <a href={download.url()}>
                                    <Download className="size-4" />
                                    Unduh printer-agent.zip
                                </a>
                            </Button>
                        ) : (
                            <Button disabled className="rounded-xl">
                                <Download className="size-4" />
                                Unduh printer-agent.zip
                            </Button>
                        )}
                    </div>
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                    <h2 className="font-semibold">3. Panduan pemasangan</h2>
                    <div className="mt-3 flex gap-2">
                        {platforms.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setPlatform(item.id)}
                                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                                    platform === item.id
                                        ? 'bg-foreground text-background'
                                        : 'bg-muted text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <ol className="mt-4 grid gap-4">
                        {tutorials[platform].map((step, position) => (
                            <li key={step.title} className="flex gap-3">
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0b2b2a] font-mono text-xs text-[#f2c14e]">
                                    {position + 1}
                                </span>
                                <div className="grid min-w-0 flex-1 gap-2 text-sm">
                                    <p className="font-medium">{step.title}</p>
                                    {step.body}
                                </div>
                            </li>
                        ))}
                    </ol>

                    <div className="mt-6 grid gap-2 border-t border-sidebar-border/70 pt-4 text-sm dark:border-sidebar-border">
                        <p className="flex items-center gap-2 font-medium">
                            <Printer className="size-4" />
                            Referensi config.json
                        </p>
                        <ul className="grid gap-1 text-muted-foreground">
                            <li>
                                <code>type: "network"</code> — printer LAN, isi{' '}
                                <code>host</code> dan <code>port</code> (9100).
                            </li>
                            <li>
                                <code>type: "system"</code> — printer terpasang
                                di OS, isi <code>name</code>.
                            </li>
                            <li>
                                <code>type: "console"</code> — uji tanpa printer
                                (struk tampil di terminal).
                            </li>
                            <li>
                                <code>paperWidth</code> — 32 untuk kertas 58 mm,
                                48 untuk 80 mm.
                            </li>
                        </ul>
                        <p className="text-muted-foreground">
                            Pemecahan masalah: status di atas berubah menjadi
                            "Terhubung" dalam 30 detik setelah agent berjalan.
                            Jika tetap tidak terhubung, periksa alamat server,
                            token (kode 401), dan firewall.
                        </p>
                    </div>
                </section>
            </div>
        </>
    );
}

PrinterAgentIndex.layout = {
    breadcrumbs: [
        {
            title: 'Printer agent',
            href: index(),
        },
    ],
};
