import { cache } from "react";
import { getViewer } from "@/lib/profile";
import { isTileColor } from "@/lib/goals";
import type { DayLabel } from "@/types/database";

export type DayLabelInfo = Pick<DayLabel, "id" | "name" | "color" | "position">;

export type DayLabelsData = {
  labels: DayLabelInfo[];
  /** label id per "YYYY-MM-DD" (only marked days in the range). */
  marks: Record<string, string>;
  /** Marked days per label, all dates (delete confirmation). */
  usage: Record<string, number>;
  /** False until migration 20261210000000_day_labels is applied: the UI hides labels. */
  ready: boolean;
};

/** Creates the default labels once (first visit), then lists them. Deduplicated per request. */
const getLabels = cache(async (): Promise<{ labels: DayLabelInfo[]; usage: Record<string, number>; ready: boolean }> => {
  const { supabase, userId } = await getViewer();
  await supabase.rpc("ensure_default_day_labels");
  const [{ data, error }, { data: all }] = await Promise.all([
    supabase
      .from("day_labels")
      .select("id, name, color, position")
      .eq("user_id", userId)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("day_marks").select("label_id").eq("user_id", userId),
  ]);
  if (error) return { labels: [], usage: {}, ready: false };
  const usage: Record<string, number> = {};
  for (const m of all ?? []) usage[m.label_id] = (usage[m.label_id] ?? 0) + 1;
  return { labels: data.filter((l) => isTileColor(l.color)), usage, ready: true };
});

/** Labels + marks between two dates (inclusive). Call after `await connection()`. */
export async function getDayLabels(from: string, to: string): Promise<DayLabelsData> {
  const { supabase, userId } = await getViewer();
  const [{ labels, usage, ready }, marksRes] = await Promise.all([
    getLabels(),
    supabase.from("day_marks").select("date, label_id").eq("user_id", userId).gte("date", from).lte("date", to),
  ]);
  const marks: Record<string, string> = {};
  for (const m of marksRes.data ?? []) marks[m.date] = m.label_id;
  return { labels, marks, usage, ready };
}
