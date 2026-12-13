import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { ShallowRef } from 'vue';
import { connectCameraStream } from '@/lib/camera-stream';
import { loadFaceApi } from '@/lib/face-api';
import type { FaceApiModule } from '@/lib/face-api';
import { evaluateFaceGuide } from '@/lib/face-guide';
import {
    averageDescriptors,
    CAPTURE_INPUT_SIZE,
    faceBrightness,
    GUIDE_INPUT_SIZE,
    MIN_CAPTURE_SCORE,
    MIN_FACE_BRIGHTNESS,
    warmUpFaceModels,
} from '@/lib/face-scan';

/** Lama wajah harus diam di dalam panduan sebelum pemindaian otomatis. */
export const FACE_HOLD_DURATION_MS = 1_500;
/** Jeda antar-deteksi posisi wajah per backend; CPU jauh lebih lambat dari GPU. */
const FACE_POSITION_CHECK_INTERVAL_MS = { webgl: 200, cpu: 650 } as const;
/** Ukuran input detektor posisi wajah; diperkecil di CPU agar tidak membebani. */
const GUIDE_INPUT_SIZE_BY_BACKEND = {
    webgl: GUIDE_INPUT_SIZE,
    cpu: 160,
} as const;
/** Kamera kembali ke layar awal jika tidak ada wajah selama durasi ini. */
const CAMERA_IDLE_TIMEOUT_MS = 45_000;
const CAPTURE_FRAME_GAP_MS = 120;

const MODEL_ERROR_MESSAGE =
    'Pengenalan wajah gagal dimuat. Kamera tetap bisa dinyalakan, tetapi pemindaian belum tersedia. Muat ulang halaman untuk mencoba lagi.';

export type FaceBackend = 'webgl' | 'cpu';

export type FaceGuideHandlers = {
    /** Dipanggil setiap ada petunjuk posisi wajah yang perlu ditampilkan. */
    onHint: (hint: string) => void;
    /** Dipanggil sekali saat wajah sudah ditahan cukup lama di dalam panduan. */
    onLocked: () => void;
    /** Dipanggil saat tidak ada wajah terlihat terlalu lama. */
    onIdle: () => void;
};

export function wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function cameraErrorMessage(error: unknown): string {
    const name = error instanceof Error ? error.name : '';

    switch (name) {
        case 'NotAllowedError':
        case 'SecurityError':
            return 'Izin kamera diblokir. Klik ikon kamera di address bar, pilih Izinkan, lalu coba lagi.';
        case 'NotFoundError':
        case 'DevicesNotFoundError':
            return 'Kamera tidak ditemukan. Hubungkan kamera lalu coba lagi.';
        case 'NotReadableError':
        case 'TrackStartError':
            return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
        case 'OverconstrainedError':
            return 'Kamera tidak mendukung pengaturan yang diminta.';
        default:
            return error instanceof Error
                ? error.message
                : 'Kamera tidak dapat diakses.';
    }
}

type FaceTf = {
    setBackend(name: string): Promise<boolean>;
    getBackend(): string;
    ready(): Promise<void>;
};

async function loadFaceModels(faceapi: FaceApiModule): Promise<void> {
    await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri('/models/face-api'),
        faceapi.nets.faceLandmark68Net.loadFromUri('/models/face-api'),
        faceapi.nets.faceRecognitionNet.loadFromUri('/models/face-api'),
    ]);
}

/**
 * Memuat library, memilih backend WebGL bila tersedia (CPU sebagai cadangan),
 * memuat model, lalu melakukan pemanasan agar pemindaian pertama tidak lambat.
 */
async function initializeFaceRecognition(): Promise<FaceBackend> {
    const faceapi = await loadFaceApi();
    const faceTf = faceapi.tf as unknown as FaceTf;
    let usingWebGl = false;

    try {
        await faceTf.setBackend('webgl');
        await faceTf.ready();
        usingWebGl = faceTf.getBackend() === 'webgl';
    } catch {
        usingWebGl = false;
    }

    if (!usingWebGl) {
        await faceTf.setBackend('cpu');
        await faceTf.ready();
    }

    try {
        await loadFaceModels(faceapi);
    } catch (error) {
        if (!usingWebGl) {
            throw error;
        }

        await faceTf.setBackend('cpu');
        await faceTf.ready();
        await loadFaceModels(faceapi);
    }

    await warmUpFaceModels();

    return faceTf.getBackend() === 'webgl' ? 'webgl' : 'cpu';
}

/** Model hanya dimuat sekali per tab, meski halaman kiosk dibuka ulang. */
let faceRecognition: Promise<FaceBackend> | null = null;

function ensureFaceRecognition(): Promise<FaceBackend> {
    faceRecognition ??= initializeFaceRecognition().catch((error: unknown) => {
        faceRecognition = null;

        throw error;
    });

    return faceRecognition;
}

/**
 * Menunda pekerjaan berat (kompilasi shader WebGL, pemanasan model) sampai
 * browser selesai menggambar halaman, agar tampilan awal tidak tersendat.
 */
function whenBrowserIdle(callback: () => void): () => void {
    if (typeof window.requestIdleCallback === 'function') {
        const handle = window.requestIdleCallback(callback, { timeout: 1_500 });

        return () => window.cancelIdleCallback(handle);
    }

    const handle = globalThis.setTimeout(callback, 300);

    return () => globalThis.clearTimeout(handle);
}

/**
 * Mesin pemindai wajah kiosk: memuat model face-api, mengelola kamera, memandu
 * posisi wajah, serta mengambil descriptor dan foto wajah.
 */
export function useFaceScanner(
    video: Readonly<ShallowRef<HTMLVideoElement | null>>,
    canvas: Readonly<ShallowRef<HTMLCanvasElement | null>>,
) {
    const modelsReady = ref(false);
    const modelError = ref<string | null>(null);
    const cameraReady = ref(false);
    const cameraError = ref<string | null>(null);
    const holdProgress = ref(0);
    const backend = ref<FaceBackend | null>(null);
    /** Lama muat library + model + pemanasan (ms); null sebelum siap. */
    const initMs = ref<number | null>(null);
    /** Lama pengambilan descriptor terakhir (ms); null sebelum ada pemindaian. */
    const lastScanMs = ref<number | null>(null);
    const stream = shallowRef<MediaStream | null>(null);

    let holdStartedAt: number | null = null;
    let disposed = false;
    let cancelIdleStart: (() => void) | undefined;

    onMounted(() => {
        cancelIdleStart = whenBrowserIdle(() => {
            const initStartedAt = performance.now();

            ensureFaceRecognition()
                .then((activeBackend) => {
                    if (!disposed) {
                        backend.value = activeBackend;
                        initMs.value = Math.round(
                            performance.now() - initStartedAt,
                        );
                        modelsReady.value = true;
                        modelError.value = null;
                    }
                })
                .catch(() => {
                    if (!disposed) {
                        modelError.value = MODEL_ERROR_MESSAGE;
                    }
                });
        });
    });

    onBeforeUnmount(() => {
        disposed = true;
        cancelIdleStart?.();
        stopCamera();
    });

    watch(
        [video, stream],
        ([element, activeStream], _previous, onCleanup) => {
            if (!element || !activeStream) {
                return;
            }

            if (element.srcObject === activeStream && element.readyState >= 2) {
                cameraReady.value = true;

                return;
            }

            let cancelled = false;

            onCleanup(() => {
                cancelled = true;
            });

            connectCameraStream(element, activeStream)
                .then(() => {
                    if (!cancelled) {
                        cameraReady.value = true;
                    }
                })
                .catch((error: unknown) => {
                    if (!cancelled) {
                        cameraError.value = cameraErrorMessage(error);
                    }
                });
        },
        { flush: 'post' },
    );

    function resetHold(): void {
        holdStartedAt = null;
        holdProgress.value = 0;
    }

    /** Meminta akses kamera depan. Mengembalikan false bila gagal. */
    async function openCamera(): Promise<boolean> {
        cameraError.value = null;

        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error(
                    'Kamera memerlukan koneksi aman (HTTPS atau localhost).',
                );
            }

            const isPortraitScreen = window.innerHeight > window.innerWidth;

            stream.value = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: 'user',
                    // Detektor hanya memakai 224-416 px; resolusi lebih tinggi
                    // hanya menambah beban decode dan ukuran foto.
                    width: { ideal: isPortraitScreen ? 480 : 640 },
                    height: { ideal: isPortraitScreen ? 640 : 480 },
                },
                audio: false,
            });
            resetHold();

            return true;
        } catch (error) {
            cameraError.value = cameraErrorMessage(error);

            return false;
        }
    }

    function stopCamera(): void {
        stream.value?.getTracks().forEach((track) => track.stop());
        stream.value = null;

        if (video.value) {
            video.value.srcObject = null;
        }

        cameraReady.value = false;
    }

    function clearCameraError(): void {
        cameraError.value = null;
    }

    /**
     * Memantau posisi wajah secara berkala sampai wajah ditahan cukup lama.
     * Mengembalikan fungsi untuk menghentikan pemantauan.
     */
    function startFaceGuide(handlers: FaceGuideHandlers): () => void {
        let cancelled = false;
        let timer: number | undefined;
        let lastFaceSeenAt = Date.now();

        const checkFacePosition = async (): Promise<void> => {
            const element = video.value;

            if (element && element.readyState >= 2 && !document.hidden) {
                const faceapi = await loadFaceApi();
                const detections = await faceapi.detectAllFaces(
                    element,
                    new faceapi.TinyFaceDetectorOptions({
                        inputSize:
                            GUIDE_INPUT_SIZE_BY_BACKEND[
                                backend.value ?? 'webgl'
                            ],
                        scoreThreshold: 0.5,
                    }),
                );

                if (cancelled) {
                    return;
                }

                const now = Date.now();
                const viewport =
                    element.clientWidth > 0 && element.clientHeight > 0
                        ? {
                              width: element.clientWidth,
                              height: element.clientHeight,
                          }
                        : undefined;
                const feedback = evaluateFaceGuide(
                    detections.map((detection) => detection.box),
                    { width: element.videoWidth, height: element.videoHeight },
                    viewport,
                );

                if (detections.length > 0) {
                    lastFaceSeenAt = now;
                }

                if (!feedback.ok) {
                    resetHold();
                    handlers.onHint(feedback.hint);

                    if (now - lastFaceSeenAt > CAMERA_IDLE_TIMEOUT_MS) {
                        handlers.onIdle();

                        return;
                    }
                } else {
                    const startedAt = holdStartedAt ?? now;
                    holdStartedAt = startedAt;
                    const elapsed = now - startedAt;

                    holdProgress.value = Math.min(
                        1,
                        elapsed / FACE_HOLD_DURATION_MS,
                    );

                    if (elapsed < FACE_HOLD_DURATION_MS) {
                        handlers.onHint(
                            'Wajah terdeteksi. Tahan posisi sebentar...',
                        );
                    } else {
                        handlers.onLocked();

                        return;
                    }
                }
            }

            if (!cancelled) {
                // Dijadwalkan setelah inferensi selesai, sehingga tidak pernah menumpuk di perangkat lambat.
                timer = window.setTimeout(
                    () => void checkFacePosition(),
                    FACE_POSITION_CHECK_INTERVAL_MS[backend.value ?? 'webgl'],
                );
            }
        };

        void checkFacePosition();

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }

    /** Mengambil descriptor wajah; beberapa frame dirata-rata agar lebih stabil. */
    async function captureDescriptor(frames = 1): Promise<number[]> {
        const faceapi = await loadFaceApi();
        const startedAt = performance.now();
        const samples: Float32Array[] = [];
        let lastError = 'Wajah tidak terdeteksi. Hadapkan wajah ke kamera.';

        for (
            let attempt = 0;
            attempt < frames * 2 && samples.length < frames;
            attempt++
        ) {
            const element = video.value;

            if (!element || element.readyState < 2) {
                throw new Error('Kamera belum siap. Tunggu sebentar.');
            }

            const detections = await faceapi
                .detectAllFaces(
                    element,
                    new faceapi.TinyFaceDetectorOptions({
                        inputSize: CAPTURE_INPUT_SIZE,
                        scoreThreshold: 0.5,
                    }),
                )
                .withFaceLandmarks()
                .withFaceDescriptors();

            if (detections.length === 0) {
                lastError = 'Wajah tidak terdeteksi. Hadapkan wajah ke kamera.';
            } else if (detections.length > 1) {
                lastError = 'Pastikan hanya satu wajah di depan kamera.';
            } else if (detections[0].detection.score < MIN_CAPTURE_SCORE) {
                lastError = 'Wajah kurang jelas. Hadap lurus ke kamera.';
            } else if (
                faceBrightness(element, detections[0].detection.box) <
                MIN_FACE_BRIGHTNESS
            ) {
                lastError =
                    'Pencahayaan kurang terang. Pindah ke tempat yang lebih terang.';
            } else {
                samples.push(detections[0].descriptor);

                if (samples.length < frames) {
                    await wait(CAPTURE_FRAME_GAP_MS);
                }

                continue;
            }

            await wait(CAPTURE_FRAME_GAP_MS);
        }

        if (samples.length === 0) {
            throw new Error(lastError);
        }

        lastScanMs.value = Math.round(performance.now() - startedAt);

        return samples.length === 1
            ? Array.from(samples[0])
            : averageDescriptors(samples);
    }

    /** Mengambil foto JPEG dari frame kamera saat ini. */
    async function capturePhoto(): Promise<Blob> {
        const element = video.value;
        const target = canvas.value;

        if (!element || !target) {
            throw new Error('Kamera belum siap.');
        }

        target.width = element.videoWidth || 640;
        target.height = element.videoHeight || 480;
        target
            .getContext('2d')
            ?.drawImage(element, 0, 0, target.width, target.height);

        return new Promise((resolve, reject) => {
            target.toBlob(
                (blob) => {
                    if (blob) {
                        resolve(blob);
                    } else {
                        reject(new Error('Foto wajah gagal diambil.'));
                    }
                },
                'image/jpeg',
                0.85,
            );
        });
    }

    return {
        backend,
        initMs,
        lastScanMs,
        modelsReady,
        modelError,
        cameraReady,
        cameraError,
        holdProgress,
        openCamera,
        stopCamera,
        clearCameraError,
        resetHold,
        startFaceGuide,
        captureDescriptor,
        capturePhoto,
    };
}
