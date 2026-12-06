'use client';

import type { ProductVideo } from '@ehans/shared';
import { useEffect, useRef, useState } from 'react';
import {
  uploadProductVideo,
  uploadProductVideoPoster,
} from '@/app/admin/(panel)/products/form-actions';
import { AdminIcon } from './icon';
import { MediaPicker } from './media-picker';

const MAX_VIDEOS = 2;
const MAX_MB = 40;
const POSTER_MAX_BYTES = 2 * 1024 * 1024;
const POSTER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/webm'];

/**
 * A still from a random moment of the video (between 15 % and 75 % of it), taken in the browser
 * with a canvas: no video tools on the server. null when the browser can't read the video.
 */
async function randomFrame(src: string): Promise<Blob | null> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = src;
  const once = (event: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 15_000);
      video.addEventListener(
        event,
        () => {
          window.clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      video.addEventListener('error', () => reject(new Error('unreadable')), { once: true });
    });
  try {
    await once('loadedmetadata');
    const duration = Number.isFinite(video.duration) ? video.duration : 1;
    video.currentTime = duration * (0.15 + Math.random() * 0.6);
    await once('seeked');
    const w = video.videoWidth || 720;
    const h = video.videoHeight || 1280;
    // at most 1080 px on the long side
    const scale = Math.min(1, 1080 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85),
    );
  } catch {
    return null;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

async function uploadPoster(file: Blob, name: string): Promise<string | null> {
  const fd = new FormData();
  fd.set('image', file, name);
  const r = await uploadProductVideoPoster(fd).catch(() => null);
  return r?.ok ? r.path : null;
}

/**
 * Product form: the videos shown under the product page tabs ("ভিডিওতে দেখুন", client demo), in
 * the same grid style as the images: drop or pick files, drag to reorder, remove. Each video has
 * a cover: a frame taken at random when it is uploaded, another random frame, or your own picture.
 * Files are uploaded as soon as they are picked; the product keeps them once the form is saved.
 */
export function ProductVideos({
  value,
  disabled,
  onChange,
}: {
  value: ProductVideo[];
  disabled: boolean;
  onChange: (videos: ProductVideo[]) => void;
}) {
  const coverInput = useRef<HTMLInputElement>(null);
  const [coverFor, setCoverFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // the list as it is right now (uploads finish one after another)
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const update = (next: ProductVideo[]) => {
    latest.current = next;
    onChange(next);
  };

  const addFiles = async (files: FileList | File[]) => {
    setError(null);
    const room = MAX_VIDEOS - latest.current.length;
    const list = [...files].slice(0, Math.max(0, room));
    if (files.length > list.length) setError(`At most ${MAX_VIDEOS} videos.`);
    for (const file of list) {
      if (!VIDEO_TYPES.includes(file.type)) {
        setError('Use an MP4 or WebM video.');
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        setError(`The video may not be greater than ${MAX_MB} MB.`);
        continue;
      }
      setBusy(`Uploading ${file.name}…`);
      const fd = new FormData();
      fd.set('video', file, file.name);
      const r = await uploadProductVideo(fd).catch(() => ({
        ok: false as const,
        errors: ['The upload failed. Try again.'],
      }));
      if (!r.ok) {
        setError(r.errors.join(' '));
        continue;
      }
      // the cover: a random frame from the file just picked (read locally, no download)
      setBusy('Taking a cover from the video…');
      const local = URL.createObjectURL(file);
      const frame = await randomFrame(local);
      URL.revokeObjectURL(local);
      const poster = frame ? await uploadPoster(frame, 'cover.jpg') : null;
      update([...latest.current, { src: r.path, poster }]);
    }
    setBusy(null);
  };

  // videos already in Content → Files: added as they are, with a random frame as the cover
  const fromFiles = async (paths: string[]) => {
    setError(null);
    for (const src of paths) {
      if (latest.current.length >= MAX_VIDEOS || latest.current.some((v) => v.src === src))
        continue;
      setBusy('Taking a cover from the video…');
      const frame = await randomFrame(src);
      const poster = frame ? await uploadPoster(frame, 'cover.jpg') : null;
      update([...latest.current, { src, poster }]);
    }
    setBusy(null);
  };

  const newFrame = async (src: string) => {
    setError(null);
    setBusy('Taking a new cover from the video…');
    const frame = await randomFrame(src);
    const poster = frame ? await uploadPoster(frame, 'cover.jpg') : null;
    setBusy(null);
    if (!poster)
      return setError('Could not take a picture from this video. Upload a cover instead.');
    update(latest.current.map((v) => (v.src === src ? { ...v, poster } : v)));
  };

  const ownCover = async (file: File | undefined, src: string | null) => {
    if (!file || !src) return;
    setError(null);
    if (!POSTER_TYPES.includes(file.type) || file.size > POSTER_MAX_BYTES) {
      return setError('Use a JPG, PNG or WebP picture up to 2 MB.');
    }
    setBusy('Uploading the cover…');
    const poster = await uploadPoster(file, file.name);
    setBusy(null);
    if (!poster) return setError('The cover could not be uploaded. Try again.');
    update(latest.current.map((v) => (v.src === src ? { ...v, poster } : v)));
  };

  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    update(next);
  };

  const off = disabled || busy !== null;

  return (
    <div className="mt-5 border-t border-ink-600 pt-4">
      <p className="mb-3 text-sm font-medium text-slate-200">
        Product videos{' '}
        <span className="font-normal text-slate-500">
          · up to {MAX_VIDEOS}, MP4 or WebM, {MAX_MB} MB each
        </span>
      </p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {value.map((v, index) => (
          <div key={v.src} className="space-y-1.5">
            <div
              className={`group relative aspect-[9/16] overflow-hidden rounded-xl border border-ink-600 bg-black ${dragging === index ? 'ring-2 ring-blue-500' : ''}`}
              draggable={!off}
              onDragStart={() => setDragging(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging !== null) move(dragging, index);
                setDragging(null);
              }}
              onDragEnd={() => setDragging(null)}
            >
              {v.poster ? (
                <img src={v.poster} alt="" className="size-full cursor-move object-cover" />
              ) : (
                <video src={v.src} className="size-full object-cover" preload="metadata" muted />
              )}
              <a
                href={v.src}
                target="_blank"
                rel="noopener"
                className="absolute inset-0 m-auto grid size-10 place-items-center rounded-full bg-black/55 text-white"
                aria-label={`Play video ${index + 1}`}
                title="Play"
              >
                <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </a>
              <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {v.poster ? 'Cover set' : 'No cover'}
              </span>
              <button
                type="button"
                className="absolute top-2 right-2 hidden size-6 place-items-center rounded-full bg-black/60 text-white group-hover:grid hover:bg-red-600"
                aria-label={`Remove video ${index + 1}`}
                title="Remove video"
                disabled={off}
                onClick={() => update(value.filter((x) => x.src !== v.src))}
              >
                <AdminIcon name="x" className="size-3.5" />
              </button>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                className="admin-btn-secondary flex-1 justify-center px-1.5 py-1 text-[11px]"
                disabled={off}
                title="Upload your own cover picture"
                onClick={() => {
                  setCoverFor(v.src);
                  coverInput.current?.click();
                }}
              >
                Upload cover
              </button>
              <button
                type="button"
                className="admin-btn-secondary flex-1 justify-center px-1.5 py-1 text-[11px]"
                disabled={off}
                title="Take a still from a random moment of the video"
                onClick={() => void newFrame(v.src)}
              >
                Random frame
              </button>
            </div>
          </div>
        ))}
        {value.length < MAX_VIDEOS ? (
          <button
            type="button"
            className="flex aspect-[9/16] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink-500 p-2 text-center text-xs text-slate-400 transition hover:border-slate-400 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={off}
            onClick={() => setPicking(true)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!off && e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
            }}
          >
            <AdminIcon name="plus" className="size-5" />
            <span className="font-semibold text-slate-200">Add video</span>
            <span>or drop files</span>
          </button>
        ) : null}
      </div>
      {picking ? (
        <MediaPicker
          kind="video"
          max={MAX_VIDEOS - value.length}
          taken={value.map((v) => v.src)}
          onPick={(files) => void fromFiles(files.map((f) => f.path))}
          onClose={() => setPicking(false)}
        />
      ) : null}
      <input
        ref={coverInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          void ownCover(e.target.files?.[0], coverFor);
          e.target.value = '';
        }}
      />
      {busy ? <p className="mt-2 text-xs text-blue-400">{busy}</p> : null}
      {error ? <p className="mt-2 text-xs text-red-400">{error}</p> : null}
      <p className="mt-3 text-xs text-slate-500">
        Shown on the product page under “ভিডিওতে দেখুন”. Drag to reorder. Each new video gets a cover
        taken at random from it; use Random frame for another one, or Upload cover for your own
        picture (JPG, PNG or WebP up to 2 MB). Removed videos and old covers stay in Content →
        Files.
      </p>
    </div>
  );
}
