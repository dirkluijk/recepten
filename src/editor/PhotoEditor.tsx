import { Camera, Image as ImageIcon } from "lucide-react";
import { useId, useState } from "react";
import type { Recipe } from "../../shared/types.ts";
import { iconProps } from "../components/icons.ts";
import { Photo } from "../components/Photo.tsx";
import { useReloadBook } from "../data/book.tsx";
import { AiPhoto } from "./AiPhoto.tsx";
import { resizeImage } from "./resize.ts";

async function check(response: Response) {
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Deze foto kan niet worden geüpload.");
  }
}

/** Photo of a saved recipe: take one, pick one from the album, replace or remove it. */
export function PhotoEditor({ recipe, online }: { recipe: Recipe | null; online: boolean }) {
  const reload = useReloadBook();
  const cameraId = useId();
  const albumId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!recipe) {
    return (
      <div className="photo-editor empty">
        <ImageIcon {...iconProps} size={24} />
        <p>Een foto kun je toevoegen nadat je het recept hebt bewaard.</p>
      </div>
    );
  }

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await reload();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Deze foto kan niet worden geüpload.");
    } finally {
      setBusy(false);
    }
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      const image = await resizeImage(file);
      await check(
        await fetch(`/api/edit/recipes/${recipe.slug}/photo`, {
          method: "PUT",
          headers: { "content-type": image.type || "image/jpeg" },
          body: image,
        }),
      );
    });
  };

  const remove = () =>
    run(async () =>
      check(await fetch(`/api/edit/recipes/${recipe.slug}/photo`, { method: "DELETE" })),
    );

  const disabled = !online || busy;

  return (
    <div className="photo-editor" aria-busy={busy}>
      {recipe.photoKey ? (
        <Photo
          photoKey={recipe.photoKey}
          source={recipe.photoSource}
          alt={`Foto van ${recipe.title}`}
        />
      ) : (
        <p className="photo-editor-empty">
          <ImageIcon {...iconProps} size={24} />
          Nog geen foto
        </p>
      )}
      <div className="photo-actions">
        <label htmlFor={cameraId} className="button small" data-disabled={disabled || undefined}>
          <Camera {...iconProps} size={16} />
          {recipe.photoKey ? "Andere foto" : "Maak foto"}
        </label>
        <input
          id={cameraId}
          className="visually-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          disabled={disabled}
          onChange={(event) => upload(event.target.files?.[0])}
        />
        <label htmlFor={albumId} className="button small" data-disabled={disabled || undefined}>
          Kies uit album
        </label>
        <input
          id={albumId}
          className="visually-hidden"
          type="file"
          accept="image/*"
          disabled={disabled}
          onChange={(event) => upload(event.target.files?.[0])}
        />
        {recipe.photoKey && (
          <button type="button" className="link-button" disabled={disabled} onClick={remove}>
            Verwijder foto
          </button>
        )}
      </div>
      <AiPhoto recipe={recipe} online={online} />
      {busy && <p role="status">Bezig met de foto…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
