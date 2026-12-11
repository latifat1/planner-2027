// Loading placeholders that keep the final layout (no jump when data arrives).

const pulse = "animate-pulse rounded-full bg-border";

export function ProfileSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-10 lg:items-start lg:gap-6 xl:gap-8"
    >
      <div className="flex shrink-0 flex-col items-center gap-4 lg:gap-3">
        <div className="size-40 animate-pulse rounded-full border-4 border-border bg-surface-muted sm:size-56 lg:size-32 xl:size-40" />
        <div className={`${pulse} h-10 w-40 lg:h-8 lg:w-32 xl:h-10 xl:w-40`} />
      </div>
      <div className="flex w-full flex-1 flex-col items-center gap-3 sm:items-start">
        <div className={`${pulse} h-3 w-20`} />
        <div className={`${pulse} h-11 w-56 lg:h-9 xl:h-11`} />
        <div className={`${pulse} h-3 w-32`} />
        <div className={`${pulse} h-7 w-28`} />
        <div className={`${pulse} h-5 w-full max-w-sm`} />
      </div>
    </div>
  );
}

export function YearBannerSkeleton() {
  return (
    <div aria-hidden className="rounded-card bg-inverse px-5 py-5 sm:px-6">
      <div className="flex justify-between">
        <div className="h-4 w-28 animate-pulse rounded-full bg-inverse-text/20" />
        <div className="h-4 w-20 animate-pulse rounded-full bg-inverse-text/20" />
      </div>
      <div className="mt-3 h-2.5 rounded-full bg-inverse-text/20" />
      <div className="mt-3 h-4 w-56 animate-pulse rounded-full bg-inverse-text/20" />
    </div>
  );
}
