import { describe, expect, it, vi } from 'vitest';
import { connectCameraStream } from './camera-stream';

describe('connectCameraStream', () => {
    it('attaches an existing stream when video mounts after permission is granted', async () => {
        const stream = {} as MediaStream;
        const play = vi.fn().mockResolvedValue(undefined);
        const video = { play, srcObject: null } as unknown as HTMLVideoElement;

        await connectCameraStream(video, stream);

        expect(video.srcObject).toBe(stream);
        expect(play).toHaveBeenCalledOnce();
    });
});
