import { connection } from "next/server";
import { getViewer } from "@/lib/profile";
import { AvatarUploader } from "./AvatarUploader";
import { EditableField } from "./EditableField";

const eyebrow = "text-xs font-medium tracking-[0.2em] text-text-muted uppercase";

export async function ProfileBlock() {
  await connection(); // CLAUDE.md rule: Supabase server read below
  const { userId, profile, avatarUrl } = await getViewer();

  return (
    <section
      id="profil"
      aria-label="Mon profil"
      className="flex scroll-mt-6 flex-col items-center gap-6 text-center sm:flex-row sm:items-center sm:gap-10 sm:text-left lg:items-start lg:gap-6 xl:gap-8"
    >
      <AvatarUploader userId={userId} avatarUrl={avatarUrl} />

      <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-1 sm:items-start">
        <p className={eyebrow}>Bonjour</p>
        <EditableField
          as="h1"
          field="first_name"
          label="Mon prénom"
          value={profile?.first_name ?? null}
          placeholder="[Ton prénom]"
          maxLength={40}
          className="font-display text-4xl font-semibold text-text sm:text-5xl lg:text-4xl xl:text-5xl"
        />

        <p className={`${eyebrow} mt-3 lg:mt-2 xl:mt-3`}>Mon mot de l&apos;année</p>
        <EditableField
          field="word_of_year"
          label="Mon mot de l'année"
          value={profile?.word_of_year ?? null}
          placeholder="Choisis ton mot de l'année"
          maxLength={40}
          className="font-display text-2xl text-accent-text lg:text-xl xl:text-2xl"
        />

        <div className="mt-3 w-full">
          <EditableField
            field="intention"
            label="Mon intention"
            value={profile?.intention ?? null}
            placeholder="Écris ton intention pour 2027…"
            maxLength={200}
            multiline
            quoted
            className="font-display text-lg text-text/80 italic lg:text-base xl:text-lg"
          />
        </div>
      </div>
    </section>
  );
}
