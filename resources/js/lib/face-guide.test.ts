import { describe, expect, it } from 'vitest';
import { isFaceInsidePortraitGuide } from './face-guide';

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
