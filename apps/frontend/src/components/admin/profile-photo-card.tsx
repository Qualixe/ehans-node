'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { AvatarResult } from '@/app/admin/(panel)/account/actions';
import { FaceAvatar } from './cartoon-face';
import { FormErrors } from './feedback';

const MAX_BYTES = 2 * 1024 * 1024;

/** My account → profile photo: upload / remove; without a photo the demo's cartoon face is shown. */
export function ProfilePhotoCard({
  name,
  avatar,
  upload,
  remove,
}: {
  name: string;
  avatar: string | null;
  upload: (form: FormData) => Promise<AvatarResult>;
  remove: () => Promise<AvatarResult>;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(avatar);
  const [errors, setErrors] = useState<string[]>();
  const [pending, startTransition] = useTransition();

  const done = (result: AvatarResult) => {
    if (!result.ok) return setErrors(result.errors);
    setErrors(undefined);
    setPhoto(result.avatar);
    router.refresh(); // the sidebar avatar
  };

  const onFile = (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      return setErrors(['The photo must be a JPG, PNG or WebP image.']);
    }
    if (file.size > MAX_BYTES) return setErrors(['The photo may not be larger than 2 MB.']);
    const form = new FormData();
    form.set('image', file, file.name);
    startTransition(async () => done(await upload(form)));
  };

  return (
    <section className="admin-card space-y-4 p-6">
      <h2 className="font-bold text-fg">Profile photo</h2>
      <FormErrors errors={errors} />
      <div className="flex flex-wrap items-center gap-5">
        <FaceAvatar name={name} src={photo} size={88} />
        <div className="space-y-2">
          <p className="text-sm text-slate-400">
            {photo
              ? 'Shown in the sidebar and next to your work in the panel.'
              : 'No photo yet, so you get a cartoon face. JPG, PNG or WebP, up to 2 MB.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className="admin-btn-primary"
              disabled={pending}
              aria-busy={pending}
              onClick={() => input.current?.click()}
            >
              {photo ? 'Change photo' : 'Upload photo'}
            </button>
            {photo ? (
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={pending}
                onClick={() => startTransition(async () => done(await remove()))}
              >
                Remove photo
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
