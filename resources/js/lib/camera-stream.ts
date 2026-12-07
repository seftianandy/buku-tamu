export async function connectCameraStream(
    video: HTMLVideoElement,
    stream: MediaStream,
): Promise<void> {
    video.srcObject = stream;
    await video.play();
}
