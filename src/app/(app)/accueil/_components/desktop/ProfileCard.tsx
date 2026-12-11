import { AvatarUploader } from "../AvatarUploader";
import { EditableField } from "../EditableField";
import { dayOfYear, daysInYear, daysUntilYear, type CalendarDate } from "@/lib/dates";
import type { Profile } from "@/types/database";

const eyebrow = "text-[11px] font-medium tracking-[0.2em] text-text-muted uppercase";
const YEAR = 2027;

function yearProgress(today: CalendarDate) {
  const total = daysInYear(YEAR);
  if (today.year < YEAR) {
    const days = daysUntilYear(today, YEAR);
    return { label: days === 1 ? "commence demain" : `commence dans ${days} jours`, progress: 0 };
  }
  if (today.year === YEAR) {
    const n = dayOfYear(today);
    return { label: `Jour ${n} / ${total}`, progress: n / total };
  }
  return { label: `Jour ${total} / ${total}`, progress: 1 };
}

type ProfileCardProps = {
  userId: string;
  profile: Profile | null;
  avatarUrl: string | null;
  today: CalendarDate;
};

/** Profile card laid on the left of the vision board banner (desktop). */
export function ProfileCard({ userId, profile, avatarUrl, today }: ProfileCardProps) {
  const { label, progress } = yearProgress(today);

  return (
    <div className="flex h-full min-h-0 flex-col rounded-card bg-background p-6 shadow-sm xl:p-7 short:p-5">
      <div className="flex items-center gap-4 xl:gap-5">
        <AvatarUploader variant="compact" userId={userId} avatarUrl={avatarUrl} />
        <div className="min-w-0 flex-1">
          <p className={eyebrow}>Bonjour</p>
          <EditableField
            as="h1"
            field="first_name"
            label="Mon prénom"
            value={profile?.first_name ?? null}
            placeholder="[Ton prénom]"
            maxLength={40}
            className="font-display text-3xl font-semibold text-text xl:text-4xl short:text-2xl"
            displayClassName="truncate"
          />
        </div>
      </div>

      <div className="mt-4 flex items-baseline gap-3 short:mt-3">
        <p className={`${eyebrow} shrink-0`}>Mot de l&apos;année</p>
        <div className="min-w-0 flex-1">
          <EditableField
            field="word_of_year"
            label="Mon mot de l'année"
            value={profile?.word_of_year ?? null}
            placeholder="Choisis ton mot"
            maxLength={40}
            className="font-display text-2xl text-accent-text short:text-xl"
            displayClassName="truncate"
          />
        </div>
      </div>

      {/* Takes the leftover height and clips, so it can never overlap the year bar. */}
      <div className="mt-2 min-h-0 flex-1 overflow-hidden">
        <EditableField
          field="intention"
          label="Mon intention"
          value={profile?.intention ?? null}
          placeholder="Écris ton intention pour 2027…"
          maxLength={200}
          multiline
          quoted
          className="font-display text-base text-text/80 italic xl:text-lg short:text-sm"
          displayClassName="line-clamp-3 short:line-clamp-2"
        />
      </div>

      <div className="shrink-0 pt-4 short:pt-3">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold text-text">Mon année 2027</span>
          <span className="text-text-muted">{label}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Avancement de l'année 2027"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="mt-2 h-2 overflow-hidden rounded-full bg-border"
        >
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${Math.max(progress * 100, 2)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
