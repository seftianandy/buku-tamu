import { describe, expect, it } from 'vitest';
import {
    computeVisibleVideoRegion,
    evaluateFaceGuide,
    isFaceInsidePortraitGuide,
} from './face-guide';

describe('isFaceInsidePortraitGuide', () => {
    const video = { width: 1280, height: 720 };

    it('accepts a centered face with suitable portrait size', () => {
        expect(
            isFaceInsidePortraitGuide(
                { x: 490, y: 170, width: 300, height: 300 },
                video,
            ),
        ).toBe(true);
    });

    it('rejects a face outside the portrait guide', () => {
        expect(
            isFaceInsidePortraitGuide(
                { x: 80, y: 170, width: 300, height: 300 },
                video,
            ),
        ).toBe(false);
    });
});

describe('evaluateFaceGuide with mobile fullscreen viewport', () => {
    it('evaluates centered face inside portrait cropped landscape video', () => {
        const video = { width: 1280, height: 720 };
        const mobileViewport = { width: 390, height: 844 };
        const visible = computeVisibleVideoRegion(video, mobileViewport);

        expect(visible.width).toBeLessThan(video.width);

        const result = evaluateFaceGuide(
            [{ x: 550, y: 220, width: 180, height: 180 }],
            video,
            mobileViewport,
        );

        expect(result.ok).toBe(true);
    });

    it('evaluates centered face inside native portrait video', () => {
        const video = { width: 720, height: 1280 };
        const mobileViewport = { width: 390, height: 844 };

        const result = evaluateFaceGuide(
            [{ x: 200, y: 360, width: 320, height: 320 }],
            video,
            mobileViewport,
        );

        expect(result.ok).toBe(true);
    });
});
