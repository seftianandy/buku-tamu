type FaceBox = {
    x: number;
    y: number;
    width: number;
    height: number;
};

type VideoSize = {
    width: number;
    height: number;
};

export function isFaceInsidePortraitGuide(
    face: FaceBox,
    video: VideoSize,
): boolean {
    const centerX = face.x + face.width / 2;
    const centerY = face.y + face.height / 2;

    return (
        centerX >= video.width * 0.36 &&
        centerX <= video.width * 0.64 &&
        centerY >= video.height * 0.25 &&
        centerY <= video.height * 0.58 &&
        face.width >= video.width * 0.15 &&
        face.width <= video.width * 0.45 &&
        face.height >= video.height * 0.2 &&
        face.height <= video.height * 0.58
    );
}

export type GuideFeedback = {
    ok: boolean;
    hint: string;
};

/**
 * Menilai posisi wajah terhadap panduan dan memberi petunjuk yang spesifik.
 */
export function evaluateFaceGuide(
    faces: FaceBox[],
    video: VideoSize,
): GuideFeedback {
    if (faces.length === 0) {
        return {
            ok: false,
            hint: 'Wajah belum terlihat. Hadapkan wajah ke kamera.',
        };
    }

    if (faces.length > 1) {
        return {
            ok: false,
            hint: 'Pastikan hanya satu wajah di depan kamera.',
        };
    }

    const face = faces[0];

    if (face.width < video.width * 0.15 || face.height < video.height * 0.2) {
        return { ok: false, hint: 'Dekatkan wajah ke kamera.' };
    }

    if (face.width > video.width * 0.45 || face.height > video.height * 0.58) {
        return { ok: false, hint: 'Mundur sedikit dari kamera.' };
    }

    if (!isFaceInsidePortraitGuide(face, video)) {
        return { ok: false, hint: 'Geser wajah ke tengah panduan.' };
    }

    return { ok: true, hint: 'Wajah terdeteksi.' };
}
