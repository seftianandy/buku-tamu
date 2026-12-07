import { Form, Head, Link } from "@inertiajs/react";
import { ArrowLeft, ArrowRight, KeyRound, ScanFace, ShieldCheck } from "lucide-react";
import InputError from "@/components/input-error";
import PasskeyVerify from "@/components/passkey-verify";
import PasswordInput from "@/components/password-input";
import TextLink from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { home } from "@/routes";
import { store } from "@/routes/login";
import { request } from "@/routes/password";

type Props = {
    status?: string;
    canResetPassword: boolean;
};

const fieldClassName =
    "h-11 rounded-xl border-[#0b2b2a]/20 bg-white/85 px-3.5 text-[#0b2b2a] placeholder:text-[#0b2b2a]/40 focus-visible:border-[#0b2b2a] focus-visible:ring-[#0b2b2a]/15";

export default function Login({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title="Masuk Petugas" />

            <div className="relative min-h-dvh overflow-hidden bg-[#0b2b2a] text-[#f4f1e6]">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(242,193,78,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(242,193,78,0.05)_1px,transparent_1px)] bg-[size:48px_48px]" />
                <div className="pointer-events-none absolute -top-32 -right-24 size-96 rounded-full bg-[#f2c14e]/10 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-32 -left-24 size-80 rounded-full bg-[#f2c14e]/5 blur-3xl" />

                <header className="relative z-10 flex items-center justify-between border-b border-[#f4f1e6]/15 px-6 py-5 md:px-10">
                    <Link href={home()} className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-full border border-[#f2c14e]/60 bg-[#f2c14e] text-[#0b2b2a]">
                            <ScanFace className="size-5" />
                        </span>
                        <div>
                            <p className="font-mono text-[11px] tracking-[0.32em] text-[#f2c14e] uppercase">
                                Buku Tamu
                            </p>
                            <p className="text-sm text-[#f4f1e6]/60">Portal petugas meja depan</p>
                        </div>
                    </Link>

                    <Link
                        href={home()}
                        className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-[#f4f1e6]/65 uppercase transition hover:text-[#f2c14e]"
                    >
                        <ArrowLeft className="size-3.5" />
                        Kembali ke Kiosk
                    </Link>
                </header>

                <main className="relative z-10 mx-auto grid min-h-[calc(100dvh-81px)] max-w-[1320px] items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-10">
                    <section className="hidden flex-col gap-6 lg:flex">
                        <div>
                            <p className="font-mono text-xs tracking-[0.28em] text-[#f2c14e] uppercase">
                                Meja depan
                            </p>
                            <h1 className="mt-4 max-w-xl text-5xl leading-[0.98] font-semibold tracking-[-0.04em] text-balance xl:text-6xl">
                                Kelola antrean
                                <br />
                                &amp; kunjungan tamu.
                            </h1>
                            <p className="mt-6 max-w-md text-base leading-relaxed text-[#f4f1e6]/65">
                                Masuk ke dashboard petugas untuk memanggil nomor antrean, memantau
                                tamu yang sedang berkunjung, dan mengatur pos layanan.
                            </p>
                        </div>

                        <div className="grid max-w-md grid-cols-3 gap-4 font-mono text-[10px] tracking-[0.16em] uppercase">
                            {[
                                ["ANTREAN", "Panggil & layani"],
                                ["KUNJUNGAN", "Pantau riwayat"],
                                ["LOKET", "Kelola pos aktif"],
                            ].map(([tag, caption]) => (
                                <div key={tag} className="border-t border-[#f4f1e6]/20 pt-3">
                                    <span className="text-[#f2c14e]">{tag}</span>
                                    <p className="mt-1 text-[#f4f1e6]/55">{caption}</p>
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#f4f1e6]/50">
                            <ShieldCheck className="size-4 text-[#f2c14e]" />
                            Akses terbatas untuk petugas dan administrator terdaftar.
                        </div>
                    </section>

                    <section className="mx-auto w-full max-w-md lg:mr-0 lg:ml-auto">
                        <div className="relative overflow-hidden rounded-[2rem] border border-[#f4f1e6]/20 bg-[#f4f1e6] p-6 text-[#0b2b2a] shadow-[0_30px_80px_rgba(0,0,0,0.35)] md:p-8">
                            <div className="flex items-center justify-between border-b border-dashed border-[#0b2b2a]/25 pb-5">
                                <div>
                                    <p className="font-mono text-[10px] tracking-[0.25em] text-[#0b2b2a]/65 uppercase">
                                        Akses petugas
                                    </p>
                                    <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em]">
                                        Masuk ke akun
                                    </h2>
                                </div>
                                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#0b2b2a] text-[#f2c14e]">
                                    <KeyRound className="size-5" />
                                </span>
                            </div>

                            <div className="mt-6">
                                {status && (
                                    <div className="mb-5 rounded-xl border border-[#0b2b2a]/15 bg-[#0b2b2a]/5 px-4 py-3 text-sm font-medium text-[#0b2b2a]">
                                        {status}
                                    </div>
                                )}

                                <PasskeyVerify
                                    label="Masuk dengan Passkey"
                                    loadingLabel="Memverifikasi passkey..."
                                    separator="Atau masuk dengan email"
                                    buttonClassName="h-11 rounded-xl border-[#0b2b2a]/20 bg-white/85 text-[#0b2b2a] hover:bg-white hover:text-[#0b2b2a] focus-visible:border-[#0b2b2a] focus-visible:ring-[#0b2b2a]/15"
                                    separatorClassName="bg-[#f4f1e6] text-[#0b2b2a]/55 font-mono text-[10px] tracking-[0.16em]"
                                    separatorLineClassName="bg-[#0b2b2a]/15"
                                />

                                <Form
                                    {...store.form()}
                                    resetOnSuccess={["password"]}
                                    className="flex flex-col gap-5"
                                >
                                    {({ processing, errors }) => (
                                        <>
                                            <div className="grid gap-2">
                                                <Label
                                                    htmlFor="email"
                                                    className="text-sm font-medium text-[#0b2b2a]"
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
                                                        className="text-sm font-medium text-[#0b2b2a]"
                                                    >
                                                        Kata sandi
                                                    </Label>
                                                    {canResetPassword && (
                                                        <TextLink
                                                            href={request()}
                                                            className="ml-auto text-xs font-medium text-[#0b2b2a]/70 decoration-[#0b2b2a]/35 hover:text-[#0b2b2a]"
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
                                                    toggleClassName="text-[#0b2b2a]/50 hover:text-[#0b2b2a] focus-visible:ring-[#0b2b2a]/20"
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
                                                    className="border-[#0b2b2a]/35 bg-white/85 data-[state=checked]:border-[#0b2b2a] data-[state=checked]:bg-[#0b2b2a] data-[state=checked]:text-[#f2c14e] focus-visible:border-[#0b2b2a] focus-visible:ring-[#0b2b2a]/20"
                                                />
                                                <Label
                                                    htmlFor="remember"
                                                    className="cursor-pointer text-sm text-[#0b2b2a]/80"
                                                >
                                                    Ingat saya di perangkat ini
                                                </Label>
                                            </div>

                                            <Button
                                                type="submit"
                                                className="mt-2 h-11 w-full rounded-xl bg-[#0b2b2a] text-[#f4f1e6] shadow-none hover:bg-[#0b2b2a]/90 focus-visible:ring-[#0b2b2a]/25"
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
