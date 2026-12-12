import { Form, Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    KeyRound,
    ScanFace,
    ShieldCheck,
} from 'lucide-react';
import InputError from '@/components/input-error';
import PasskeyVerify from '@/components/passkey-verify';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { home } from '@/routes';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

const fieldClassName =
    'h-11 rounded-xl border-slate-300 bg-white px-3.5 dark:bg-white text-slate-900 placeholder:text-slate-900/40 focus-visible:border-forest-500 focus-visible:ring-forest-500/20';

export default function Login({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title="Masuk Petugas" />

            <div className="relative min-h-dvh overflow-hidden bg-forest-50 text-slate-900">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(37,82,56,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(37,82,56,0.07)_1px,transparent_1px)] bg-[size:48px_48px]" />
                <div className="pointer-events-none absolute -top-32 -right-24 size-96 rounded-full bg-forest-400/30 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-32 -left-24 size-80 rounded-full bg-lime-600/25 blur-3xl" />

                <header className="relative z-10 flex items-center justify-between border-b border-slate-200 px-6 py-5 md:px-10">
                    <Link href={home()} className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-full border border-forest-500/30 bg-gradient-to-b from-forest-500 to-forest-700 text-white shadow-[0_8px_20px_-8px_rgba(46,102,68,0.6)]">
                            <ScanFace className="size-5" />
                        </span>
                        <div>
                            <p className="font-mono text-[11px] tracking-[0.32em] text-forest-700 uppercase">
                                Buku Tamu
                            </p>
                            <p className="text-sm text-slate-500">
                                Portal petugas meja depan
                            </p>
                        </div>
                    </Link>

                    <Link
                        href={home()}
                        className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-slate-500 uppercase transition hover:text-forest-700"
                    >
                        <ArrowLeft className="size-3.5" />
                        Kembali ke Kiosk
                    </Link>
                </header>

                <main className="relative z-10 mx-auto grid min-h-[calc(100dvh-81px)] max-w-[1320px] items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-10">
                    <section className="hidden flex-col gap-6 lg:flex">
                        <div>
                            <p className="font-mono text-xs tracking-[0.28em] text-forest-700 uppercase">
                                Meja depan
                            </p>
                            <h1 className="mt-4 max-w-xl text-5xl leading-[0.98] font-semibold tracking-[-0.04em] text-balance xl:text-6xl">
                                Kelola antrean
                                <br />
                                &amp; kunjungan tamu.
                            </h1>
                            <p className="mt-6 max-w-md text-base leading-relaxed text-slate-500">
                                Masuk ke dashboard petugas untuk memanggil nomor
                                antrean, memantau tamu yang sedang berkunjung,
                                dan mengatur pos layanan.
                            </p>
                        </div>

                        <div className="grid max-w-md grid-cols-3 gap-4 font-mono text-[10px] tracking-[0.16em] uppercase">
                            {[
                                ['ANTREAN', 'Panggil & layani'],
                                ['KUNJUNGAN', 'Pantau riwayat'],
                                ['LOKET', 'Kelola pos aktif'],
                            ].map(([tag, caption]) => (
                                <div
                                    key={tag}
                                    className="border-t border-slate-200 pt-3"
                                >
                                    <span className="text-forest-700">
                                        {tag}
                                    </span>
                                    <p className="mt-1 text-slate-500">
                                        {caption}
                                    </p>
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-500">
                            <ShieldCheck className="size-4 text-forest-700" />
                            Akses terbatas untuk petugas dan administrator
                            terdaftar.
                        </div>
                    </section>

                    <section className="mx-auto w-full max-w-md lg:mr-0 lg:ml-auto">
                        <div className="relative overflow-hidden rounded-[2rem] border border-slate-200 bg-white p-6 text-slate-900 shadow-[0_40px_120px_-50px_rgba(37,82,56,0.35),0_1px_2px_rgba(15,23,42,0.04)] md:p-8">
                            <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-5">
                                <div>
                                    <p className="font-mono text-[10px] tracking-[0.25em] text-slate-900/65 uppercase">
                                        Akses petugas
                                    </p>
                                    <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em]">
                                        Masuk ke akun
                                    </h2>
                                </div>
                                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-forest-500 to-forest-700 text-white">
                                    <KeyRound className="size-5" />
                                </span>
                            </div>

                            <div className="mt-6">
                                {status && (
                                    <div className="mb-5 rounded-xl border border-slate-200 bg-forest-500/5 px-4 py-3 text-sm font-medium text-slate-900">
                                        {status}
                                    </div>
                                )}

                                <PasskeyVerify
                                    label="Masuk dengan Passkey"
                                    loadingLabel="Memverifikasi passkey..."
                                    separator="Atau masuk dengan email"
                                    buttonClassName="h-11 rounded-xl border-slate-300 bg-white/85 text-slate-900 hover:bg-white hover:text-slate-900 focus-visible:border-forest-500 focus-visible:ring-forest-500/20"
                                    separatorClassName="bg-white text-slate-900/55 font-mono text-[10px] tracking-[0.16em]"
                                    separatorLineClassName="bg-slate-200"
                                />

                                <Form
                                    {...store.form()}
                                    resetOnSuccess={['password']}
                                    className="flex flex-col gap-5"
                                >
                                    {({ processing, errors }) => (
                                        <>
                                            <div className="grid gap-2">
                                                <Label
                                                    htmlFor="email"
                                                    className="text-sm font-medium text-slate-900"
                                                >
                                                    Alamat email
                                                </Label>
                                                <Input
                                                    id="email"
                                                    type="email"
                                                    name="email"
                                                    required
                                                    autoFocus
                                                    tabIndex={1}
                                                    autoComplete="email"
                                                    placeholder="petugas@instansi.go.id"
                                                    className={fieldClassName}
                                                />
                                                <InputError
                                                    message={errors.email}
                                                    className="text-red-700 dark:text-red-700"
                                                />
                                            </div>

                                            <div className="grid gap-2">
                                                <div className="flex items-center">
                                                    <Label
                                                        htmlFor="password"
                                                        className="text-sm font-medium text-slate-900"
                                                    >
                                                        Kata sandi
                                                    </Label>
                                                    {canResetPassword && (
                                                        <TextLink
                                                            href={request()}
                                                            className="ml-auto text-xs font-medium text-slate-900/70 decoration-slate-400 hover:text-slate-900"
                                                            tabIndex={5}
                                                        >
                                                            Lupa kata sandi?
                                                        </TextLink>
                                                    )}
                                                </div>
                                                <PasswordInput
                                                    id="password"
                                                    name="password"
                                                    required
                                                    tabIndex={2}
                                                    autoComplete="current-password"
                                                    placeholder="Masukkan kata sandi"
                                                    className={fieldClassName}
                                                    toggleClassName="text-slate-900/50 hover:text-slate-900 focus-visible:ring-forest-500/20"
                                                />
                                                <InputError
                                                    message={errors.password}
                                                    className="text-red-700 dark:text-red-700"
                                                />
                                            </div>

                                            <div className="flex items-center gap-2.5 pt-1">
                                                <Checkbox
                                                    id="remember"
                                                    name="remember"
                                                    tabIndex={3}
                                                    className="border-slate-300 bg-white/85 focus-visible:border-forest-500 focus-visible:ring-forest-500/20 data-[state=checked]:border-forest-600 data-[state=checked]:bg-forest-600 data-[state=checked]:text-white"
                                                />
                                                <Label
                                                    htmlFor="remember"
                                                    className="cursor-pointer text-sm text-slate-900/80"
                                                >
                                                    Ingat saya di perangkat ini
                                                </Label>
                                            </div>

                                            <Button
                                                type="submit"
                                                className="mt-2 h-11 w-full rounded-xl bg-gradient-to-r from-forest-500 to-forest-700 text-white shadow-[0_12px_30px_-12px_rgba(46,102,68,0.6)] hover:from-forest-400 hover:to-forest-600 focus-visible:ring-forest-500/25"
                                                tabIndex={4}
                                                disabled={processing}
                                                data-test="login-button"
                                            >
                                                {processing ? (
                                                    <>
                                                        <Spinner />
                                                        Memproses...
                                                    </>
                                                ) : (
                                                    <>
                                                        Masuk
                                                        <ArrowRight className="size-4" />
                                                    </>
                                                )}
                                            </Button>
                                        </>
                                    )}
                                </Form>
                            </div>
                        </div>
                    </section>
                </main>
            </div>
        </>
    );
}
