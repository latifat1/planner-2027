"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { ImageValidationError, prepareVisionImage } from "@/lib/image";
import { videoUrlError } from "@/lib/video";
import { userError } from "@/lib/errors";
import { ensureFreshSession } from "@/lib/supabase/session";
import { TILE_BG, TILE_COLORS, TILE_COLOR_LABELS } from "@/lib/goals";
import type { VisionTile } from "@/lib/vision";
import type { TileColor, VisionItemType } from "@/types/database";
import {
  createVisionItem,
  deleteVisionItem,
  updateVisionItem,
} from "../actions";
import { Button } from "@/components/ui/Button";
import { Field, Select, Textarea, fieldClasses } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/FormMessage";

const VISION_BUCKET = "vision"; // same as VISION_BUCKET in src/lib/vision.ts (server-only module)

export type GoalOption = { id: string; title: string };

type ItemFormProps = {
  userId: string;
  goals: GoalOption[];
  type: VisionItemType;
  /** Present when editing. */
  tile?: VisionTile;
  onDone: () => void;
};

const DEFAULT_COLOR: Record<VisionItemType, TileColor | null> = {
  image: null,
  video: null,
  link: "ocean",
  note: "clay",
};

export function ItemForm({ userId, goals, type, tile, onDone }: ItemFormProps) {
  const isEdit = Boolean(tile);
  const id = useId();
  const [content, setContent] = useState(tile?.word ?? "");
  const [url, setUrl] = useState(type === "video" || type === "link" ? (tile?.mediaUrl ?? "") : "");
  const [color, setColor] = useState<TileColor | null>(tile?.color ?? DEFAULT_COLOR[type]);
  const [goalId, setGoalId] = useState(tile?.goalId ?? "");
  const [targetDate, setTargetDate] = useState(tile?.targetDate ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  // Revoke the local preview URL when it changes or on unmount.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function pickFile(next: File | null) {
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);

    if (type === "video") {
      const err = videoUrlError(url);
      if (err) return setError(err);
    }

    startTransition(async () => {
      let storagePath: string | undefined;
      const supabase = createClient();

      if (type === "image" && file) {
        let prepared;
        try {
          prepared = await prepareVisionImage(file);
        } catch (err) {
          setError(
            err instanceof ImageValidationError
              ? err.message
              : userError("Impossible de préparer cette image. Réessaie avec une autre.", err as Error),
          );
          return;
        }
        const path = `${userId}/${crypto.randomUUID()}.${prepared.ext}`;
        await ensureFreshSession(supabase); // absorbs local clock skew
        const { error: uploadError } = await supabase.storage
          .from(VISION_BUCKET)
          .upload(path, prepared.blob, {
            contentType: prepared.contentType,
            cacheControl: "31536000",
            upsert: false,
          });
        if (uploadError) {
          if (process.env.NODE_ENV === "development") console.error("[vision:upload]", uploadError);
          setError(userError("L'envoi de l'image a échoué. Vérifie ta connexion et réessaie.", uploadError));
          return;
        }
        storagePath = path;
      } else if (type === "image" && !isEdit) {
        setError("Choisis une image.");
        return;
      }

      const input = {
        type,
        content,
        url,
        storagePath,
        color: color ?? undefined,
        goalId,
        targetDate,
      };
      const result = tile
        ? await updateVisionItem(tile.id, input)
        : await createVisionItem(input);

      if (result.error) {
        // Don't leave an orphan file behind.
        if (storagePath) await supabase.storage.from(VISION_BUCKET).remove([storagePath]);
        setError(result.error);
        return;
      }
      onDone();
    });
  }

  function remove() {
    if (!tile) return;
    startTransition(async () => {
      const result = await deleteVisionItem(tile.id);
      if (result.error) return setError(result.error);
      onDone();
    });
  }

  const wordLabel =
    type === "note" ? "Texte de la note" : type === "link" ? "Titre du lien" : "Mot affiché";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormMessage error={error} />

      {type === "image" && (
        <Field
          label={isEdit ? "Changer l'image" : "Image"}
          htmlFor={`${id}-file`}
          hint="JPG, PNG ou WebP · 10 Mo maximum · redimensionnée automatiquement"
        >
          {(preview || tile?.imageUrl) && (
            // eslint-disable-next-line @next/next/no-img-element -- local preview / signed URL
            <img
              src={preview ?? tile?.imageUrl ?? ""}
              alt=""
              className="h-40 w-full rounded-field object-cover"
            />
          )}
          <input
            id={`${id}-file`}
            type="file"
            accept="image/*"
            required={!isEdit}
            disabled={pending}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="text-sm text-text-muted file:mr-3 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-sm file:font-medium file:text-on-secondary hover:file:bg-secondary/85"
          />
        </Field>
      )}

      {(type === "video" || type === "link") && (
        <Field
          label={type === "video" ? "Lien de la vidéo" : "Adresse du lien"}
          htmlFor={`${id}-url`}
          hint={type === "video" ? "YouTube ou TikTok (lien complet)" : undefined}
        >
          <input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            required
            placeholder={type === "video" ? "https://youtube.com/watch?v=…" : "https://…"}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className={fieldClasses}
          />
        </Field>
      )}

      <Field
        label={wordLabel}
        htmlFor={`${id}-content`}
        hint={type === "note" ? "140 caractères maximum" : "Optionnel pour une image ou une vidéo"}
      >
        {type === "note" ? (
          <Textarea
            id={`${id}-content`}
            rows={3}
            required
            maxLength={140}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        ) : (
          <input
            id={`${id}-content`}
            required={type === "link"}
            maxLength={60}
            placeholder={type === "link" ? "Mon inspiration" : "Audace"}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className={fieldClasses}
          />
        )}
      </Field>

      {(type === "note" || type === "link") && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium text-text">Couleur</legend>
          <div className="flex flex-wrap gap-2">
            {TILE_COLORS.map((c) => (
              <label key={c} className="cursor-pointer" title={TILE_COLOR_LABELS[c]}>
                <input
                  type="radio"
                  name={`${id}-color`}
                  value={c}
                  checked={color === c}
                  onChange={() => setColor(c)}
                  className="peer sr-only"
                />
                <span className="sr-only">{TILE_COLOR_LABELS[c]}</span>
                <span
                  aria-hidden
                  className={`block size-8 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-text peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${TILE_BG[c]}`}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <Field label="Objectif lié" htmlFor={`${id}-goal`} hint="Optionnel">
        <Select id={`${id}-goal`} value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">Aucun</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Date cible" htmlFor={`${id}-date`} hint="Optionnelle">
        <input
          id={`${id}-date`}
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          className={fieldClasses}
        />
      </Field>

      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? "Enregistrement…" : isEdit ? "Enregistrer" : "Ajouter au vision board"}
      </Button>

      {isEdit &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-field bg-accent/10 p-4">
            <p className="text-sm text-accent-text">Supprimer cet élément définitivement ?</p>
            <div className="flex gap-2">
              <Button type="button" onClick={remove} disabled={pending}>
                Oui, supprimer
              </Button>
              <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
            Supprimer l&apos;élément
          </Button>
        ))}
    </form>
  );
}
