import imageCompression from 'browser-image-compression';
import { isTeamChatVideoFile } from '@housekeeping/shared';
import { compressChatVideo } from '@/lib/compress-chat-video';

const PHOTO_COMPRESS_MS = 20_000;
const VIDEO_COMPRESS_MS = 180_000;

export const CHAT_MEDIA_ACCEPT =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,video/mp4,video/quicktime,video/webm,video/*,.mp4,.mov,.webm,.m4v';

function withTimeout<T>(promise: Promise<T>, ms: number, error: Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(error), ms);
    promise.then(
      (value) => {
        clearTimeout(id);
        resolve(value);
      },
      (err) => {
        clearTimeout(id);
        reject(err);
      },
    );
  });
}

type MediaText = (key: 'videoCompressFailed' | 'videoTooLarge' | 'photoUploadFailed') => string;

/** Makes a photo or video small enough for the chat, in a format that every device can show. */
export async function prepareChatMedia(
  file: File,
  t: MediaText,
): Promise<{ blob: Blob; contentType: string; isVideo: boolean }> {
  const isVideo = isTeamChatVideoFile(file);
  let compressed: File | Blob = file;
  if (isVideo) {
    try {
      compressed = await withTimeout(
        compressChatVideo(file),
        VIDEO_COMPRESS_MS,
        new Error(t('videoCompressFailed')),
      );
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'VIDEO_TOO_LARGE_AFTER_COMPRESS') {
        throw new Error(t('videoTooLarge'));
      }
      throw new Error(t('videoCompressFailed'));
    }
  } else {
    const skipCompress =
      file.size <= 500_000 && /image\/(jpeg|jpg|png|webp)/i.test(file.type);
    compressed = skipCompress
      ? file
      : await withTimeout(
          imageCompression(file, {
            maxSizeMB: 0.6,
            maxWidthOrHeight: 1600,
            useWebWorker: true,
          }),
          PHOTO_COMPRESS_MS,
          new Error(t('photoUploadFailed')),
        );
  }
  const rawType = compressed.type || file.type || (isVideo ? 'video/webm' : 'image/jpeg');
  let contentType: string;
  if (isVideo) {
    contentType = rawType.startsWith('video/') ? rawType.split(';')[0]! : 'video/webm';
    if (!contentType.includes('webm') && !contentType.includes('mp4')) {
      contentType = 'video/webm';
    }
  } else {
    contentType =
      rawType.startsWith('image/') && !/heic|heif/i.test(rawType) ? rawType : 'image/jpeg';
  }
  return { blob: compressed, contentType, isVideo };
}
