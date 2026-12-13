import { loadFaceApi } from '@/lib/face-api';

/** Ukuran input detektor untuk pengecekan posisi (lebih kecil = lebih cepat). */
export const GUIDE_INPUT_SIZE = 224;
/** Ukuran input detektor untuk pengambilan descriptor (lebih akurat). */
export const CAPTURE_INPUT_SIZE = 416;
/** Skor minimum deteksi wajah untuk descriptor yang dipakai. */
export const MIN_CAPTURE_SCORE = 0.6;
/** Kecerahan rata-rata minimum (0-255) area wajah. */
export const MIN_FACE_BRIGHTNESS = 45;

type Box = { x: number; y: number; width: number; height: number };

/**
 * Menjalankan satu inferensi kosong agar shader WebGL dan bobot model sudah
 * dikompilasi sebelum tamu pertama memindai (scan pertama tidak lagi lambat).
 */
export async function warmUpFaceModels(): Promise<void> {
    try {
        const faceapi = await loadFaceApi();
        const canvas = document.createElement('canvas');
        canvas.width = CAPTURE_INPUT_SIZE;
        canvas.height = CAPTURE_INPUT_SIZE;
        const context = canvas.getContext('2d');

        if (context) {
            context.fillStyle = '#808080';
            context.fillRect(0, 0, canvas.width, canvas.height);
        }

        await faceapi.detectAllFaces(
            canvas,
            new faceapi.TinyFaceDetectorOptions({
                inputSize: GUIDE_INPUT_SIZE,
                scoreThreshold: 0.5,
            }),
        );
        await faceapi.detectAllFaces(
            canvas,
            new faceapi.TinyFaceDetectorOptions({
                inputSize: CAPTURE_INPUT_SIZE,
                scoreThreshold: 0.5,
            }),
        );

        const aligned = document.createElement('canvas');
        aligned.width = 150;
        aligned.height = 150;
        await faceapi.computeFaceDescriptor(aligned);
    } catch {
        // Pemanasan hanya optimasi; kegagalan tidak boleh menghalangi kiosk.
    }
}

/** Rata-rata beberapa descriptor menjadi satu yang lebih stabil. */
export function averageDescriptors(descriptors: ArrayLike<number>[]): number[] {
    const length = descriptors[0].length;
    const mean = Array.from({ length }, () => 0);

    for (const descriptor of descriptors) {
        for (let index = 0; index < length; index++) {
            mean[index] += descriptor[index] / descriptors.length;
        }
    }

    return mean;
}

/** Kecerahan rata-rata (0-255) pada area wajah. */
export function faceBrightness(video: HTMLVideoElement, box: Box): number {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return 255;
    }

    context.drawImage(
        video,
        Math.max(0, box.x),
        Math.max(0, box.y),
        box.width,
        box.height,
        0,
        0,
        size,
        size,
    );

    const { data } = context.getImageData(0, 0, size, size);
    let total = 0;

    for (let index = 0; index < data.length; index += 4) {
        total +=
            0.299 * data[index] +
            0.587 * data[index + 1] +
            0.114 * data[index + 2];
    }

    return total / (size * size);
}
