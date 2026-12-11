"use client";

import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { ImageValidationError, prepareAvatar } from "@/lib/image";
import { saveAvatarPath } from "@/app/(app)/profile-actions";
import { userError } from "@/lib/errors";
import { ensureFreshSession } from "@/lib/supabase/session";
import { UserIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/Button";

const AVATAR_BUCKET = "avatars";

type AvatarUploaderProps = {
  userId: string;
  avatarUrl: string | null;
  /** "compact": clickable photo without the pill button (desktop card). */
  variant?: "default" | "compact";
};

export function AvatarUploader({ userId, avatarUrl, variant = "default" }: AvatarUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow picking the same file again
    if (!file) return;
    setError(null);

    startTransition(async () => {
      let prepared;
      try {
        prepared = await prepareAvatar(file);
      } catch (e) {
        setError(
          e instanceof ImageValidationError
            ? e.message
            : "Impossible de préparer cette photo. Réessaie avec une autre image.",
        );
        return;
      }

      // Unique name per upload so no cache can serve the previous photo.
      const path = `${userId}/avatar-${Date.now()}.${prepared.ext}`;
      const supabase = createClient();
      await ensureFreshSession(supabase); // absorbs local clock skew
      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, prepared.blob, {
          contentType: prepared.contentType,
          cacheControl: "31536000", // immutable: the name changes on every upload
          upsert: false,
        });

      if (uploadError) {
        if (process.env.NODE_ENV === "development") {
          console.error("[avatar:upload]", uploadError);
        }
        setError(userError("L'envoi de la photo a échoué. Vérifie ta connexion et réessaie.", uploadError));
        return;
      }

      const result = await saveAvatarPath(path);
      if (result.error) {
        // Don't leave an orphan file behind.
        await supabase.storage.from(AVATAR_BUCKET).remove([path]);
        setError(result.error);
      }
      // On success, the action calls refresh(): the new signed URL comes from the server.
    });
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={onFileChange}
    />
  );

  if (variant === "compact") {
    // Desktop profile card: the photo itself is the button.
    return (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={pending}
          aria-label={avatarUrl ? "Changer ma photo" : "Ajouter ma photo"}
          className="group relative block size-20 overflow-hidden rounded-full border-[3px] border-accent bg-surface-muted xl:size-24 short:size-16"
        >
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL, already resized
            <img src={avatarUrl} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-text-muted">
              <UserIcon strokeWidth={1.5} className="size-8 short:size-7" />
            </span>
          )}
          <span
            className={`absolute inset-0 flex items-center justify-center bg-scrim/50 text-xs font-medium text-white transition-opacity ${
              pending ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            }`}
          >
            {pending ? "Envoi…" : avatarUrl ? "Changer" : "Ajouter"}
          </span>
        </button>
        {fileInput}
        {error && (
          <p
            role="alert"
            className="absolute top-full left-0 z-10 mt-2 w-60 rounded-field bg-surface p-2 text-xs text-accent-text shadow-md"
          >
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex shrink-0 flex-col items-center gap-4 lg:gap-3">
      <div className="relative size-40 overflow-hidden rounded-full border-4 border-accent bg-surface-muted sm:size-56 lg:size-32 xl:size-40">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL, already resized to 512px
          <img src={avatarUrl} alt="Ma photo de profil" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-text-muted">
            <UserIcon strokeWidth={1.5} className="size-16 lg:size-12 xl:size-14" />
          </div>
        )}
        {pending && (
          <div className="absolute inset-0 flex items-center justify-center bg-scrim/40 text-sm font-medium text-white">
            Envoi…
          </div>
        )}
      </div>

      {fileInput}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={pending}
        className={buttonClasses("dark", "lg:px-4 lg:py-2 lg:text-xs xl:px-5 xl:py-2.5 xl:text-sm")}
      >
        {pending ? "Envoi en cours…" : avatarUrl ? "Changer ma photo" : "Ajouter ma photo"}
      </button>

      {error && (
        <p role="alert" className="max-w-56 text-center text-sm text-accent-text">
          {error}
        </p>
      )}
    </div>
  );
}
