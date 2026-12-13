import type * as FaceApi from '@vladmandic/face-api';

export type FaceApiModule = typeof FaceApi;

let loading: Promise<FaceApiModule> | null = null;

/**
 * Loads face-api (and TensorFlow.js) on demand. The library is ~1.2 MB, so it
 * is kept out of the initial kiosk bundle and only fetched once, when the
 * kiosk is idle or the camera is about to be used.
 */
export function loadFaceApi(): Promise<FaceApiModule> {
    loading ??= import('@vladmandic/face-api').catch((error: unknown) => {
        loading = null;

        throw error;
    });

    return loading;
}
