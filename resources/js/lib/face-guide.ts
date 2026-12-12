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

type VisibleRegion = {
    x: number;
    y: number;
    width: number;
    height: number;
};

/**
 * Menghitung area frame video yang benar-benar terlihat di layar saat memakai object-cover.
 */
export function computeVisibleVideoRegion(
    video: VideoSize,
    viewport?: VideoSize,
): VisibleRegion {
    if (
        !viewport ||
        viewport.width <= 0 ||
        viewport.height <= 0 ||
        video.width <= 0 ||
        video.height <= 0
    ) {
        return { x: 0, y: 0, width: video.width, height: video.height };
    }

    const videoAspect = video.width / video.height;
    const viewportAspect = viewport.width / viewport.height;

    if (videoAspect > viewportAspect) {
        const visibleWidth = video.height * viewportAspect;

        return {
            x: (video.width - visibleWidth) / 2,
            y: 0,
            width: visibleWidth,
            height: video.height,
        };
    }

    if (videoAspect < viewportAspect) {
        const visibleHeight = video.width / viewportAspect;

        return {
            x: 0,
            y: (video.height - visibleHeight) / 2,
            width: video.width,
            height: visibleHeight,
        };
    }

    return { x: 0, y: 0, width: video.width, height: video.height };
}

/**
 * Menilai posisi wajah terhadap panduan dan memberi petunjuk yang spesifik.
 */
export function evaluateFaceGuide(
    faces: FaceBox[],
    video: VideoSize,
    viewport?: VideoSize,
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

    if (!viewport) {
        if (
            face.width < video.width * 0.15 ||
            face.height < video.height * 0.2
        ) {
            return { ok: false, hint: 'Dekatkan wajah ke kamera.' };
        }

        if (
            face.width > video.width * 0.45 ||
            face.height > video.height * 0.58
        ) {
            return { ok: false, hint: 'Mundur sedikit dari kamera.' };
        }

        if (!isFaceInsidePortraitGuide(face, video)) {
            return { ok: false, hint: 'Geser wajah ke tengah panduan.' };
        }

        return { ok: true, hint: 'Wajah terdeteksi.' };
    }

    const visible = computeVisibleVideoRegion(video, viewport);
    const minSide = Math.min(visible.width, visible.height);
    const faceSize = Math.max(face.width, face.height);

    if (faceSize < minSide * 0.2) {
        return { ok: false, hint: 'Dekatkan wajah ke kamera.' };
    }

    if (faceSize > minSide * 0.72) {
        return { ok: false, hint: 'Mundur sedikit dari kamera.' };
    }

    const centerX = face.x + face.width / 2;
    const centerY = face.y + face.height / 2;
    const relX = (centerX - visible.x) / visible.width;
    const relY = (centerY - visible.y) / visible.height;

    if (relX < 0.25 || relX > 0.75 || relY < 0.2 || relY > 0.68) {
        return { ok: false, hint: 'Geser wajah ke tengah panduan.' };
    }

    return { ok: true, hint: 'Wajah terdeteksi.' };
}
