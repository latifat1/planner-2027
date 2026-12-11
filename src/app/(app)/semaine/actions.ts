"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/errors";
import { isTileColor } from "@/lib/goals";
import { safeTimezone } from "@/lib/dates";
import { nextRunAt as computeNextRun } from "@/lib/reminder-schedule";

export type WeekActionResult = { error?: string; id?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SESSION_EXPIRED = "Ta session a expiré. Reconnecte-toi.";
const MAX_ACTIVE_HABITS = 6;

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub };
}

function logDev(scope: string, error: { code?: string; message: string }) {
  if (process.env.NODE_ENV === "development") console.error(`[week:${scope}]`, error.code, error.message);
}

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const isRealDate = (s: unknown): s is string =>
  typeof s === "string" && ISO_DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const isMonday = (s: string) => new Date(`${s}T00:00:00Z`).getUTCDay() === 1;

// ===========================================================================
// Top 3 de la semaine
// ===========================================================================

export async function savePriority(
  weekStart: string,
  position: number,
  patch: { title?: string; isDone?: boolean },
): Promise<WeekActionResult> {
  if (!isRealDate(weekStart) || !isMonday(weekStart)) return { error: "Semaine invalide." };
  if (![1, 2, 3].includes(position)) return { error: "Priorité invalide." };
  const row: { title?: string; is_done?: boolean } = {};
  if (patch.title !== undefined) {
    const title = clean(patch.title);
    if (title.length > 120) return { error: "120 caractères maximum." };
    row.title = title;
  }
  if (patch.isDone !== undefined) {
    if (typeof patch.isDone !== "boolean") return { error: "Valeur invalide." };
    row.is_done = patch.isDone;
  }

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { error } = await supabase
    .from("week_priorities")
    .upsert(
      { user_id: userId, week_start: weekStart, position: position as 1 | 2 | 3, ...row },
      { onConflict: "user_id,week_start,position" },
    );
  if (error) {
    logDev("priority", error);
    return { error: userError("La priorité n'a pas pu être enregistrée.", error) };
  }
  refresh();
  return {};
}

// ===========================================================================
// Habitudes
// ===========================================================================

export async function addHabit(rawTitle: string, color: string): Promise<WeekActionResult> {
  const title = clean(rawTitle);
  if (!title) return { error: "Donne un nom à ton habitude." };
  if (title.length > 40) return { error: "40 caractères maximum." };
  if (!isTileColor(color)) return { error: "Couleur invalide." };

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data: active } = await supabase
    .from("habits")
    .select("position")
    .eq("user_id", userId)
    .eq("is_active", true);
  if ((active?.length ?? 0) >= MAX_ACTIVE_HABITS) {
    return { error: "6 habitudes actives maximum. Archive-en une pour en ajouter." };
  }
  const position = Math.max(-1, ...(active ?? []).map((h) => h.position)) + 1;

  const { data, error } = await supabase
    .from("habits")
    .insert({ title, color, position, user_id: userId, is_active: true })
    .select("id")
    .single();
  if (error) {
    logDev("habit:add", error);
    return { error: userError("L'habitude n'a pas pu être ajoutée.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function renameHabit(id: string, rawTitle: string): Promise<WeekActionResult> {
  if (!UUID.test(id)) return { error: "Habitude invalide." };
  const title = clean(rawTitle);
  if (!title) return { error: "Le nom ne peut pas être vide." };
  if (title.length > 40) return { error: "40 caractères maximum." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("habits").update({ title }).eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("habit:rename", error);
    return { error: userError("L'habitude n'a pas pu être renommée.", error) };
  }
  refresh();
  return {};
}

/** Hides the habit and keeps its history. */
export async function archiveHabit(id: string): Promise<WeekActionResult> {
  if (!UUID.test(id)) return { error: "Habitude invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("habits").update({ is_active: false }).eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("habit:archive", error);
    return { error: userError("L'habitude n'a pas pu être archivée.", error) };
  }
  refresh();
  return {};
}

export async function setHabitDone(habitId: string, date: string, done: boolean): Promise<WeekActionResult> {
  if (!UUID.test(habitId) || !isRealDate(date) || typeof done !== "boolean") return { error: "Valeur invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { error } = done
    ? await supabase
        .from("habit_logs")
        .upsert({ habit_id: habitId, date, user_id: userId }, { onConflict: "habit_id,date", ignoreDuplicates: true })
    : await supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("date", date).eq("user_id", userId);
  if (error) {
    logDev("habit:log", error);
    return { error: userError("Le suivi n'a pas pu être enregistré.", error) };
  }
  refresh();
  return {};
}

// ===========================================================================
// "+ Planifier une tâche avec rappel"
// ===========================================================================

export type PlanInput = {
  goalId: string;
  title: string;
  category: string;
  date: string;
  time: string;
  remind: boolean;
};

export async function planTaskWithReminder(input: PlanInput): Promise<WeekActionResult> {
  const title = clean(input.title);
  if (!title) return { error: "Donne un titre à ta tâche." };
  if (title.length > 120) return { error: "Titre : 120 caractères maximum." };
  if (input.category !== "work" && input.category !== "personal") return { error: "Catégorie invalide." };
  if (!isRealDate(input.date)) return { error: "Date invalide." };
  const goalId = input.goalId || null;
  if (goalId && !UUID.test(goalId)) return { error: "Objectif invalide." };
  if (input.remind && !TIME.test(input.time)) return { error: "Heure invalide." };

  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  // The reminder time is local to the profile timezone.
  let nextRunAt: string | null = null;
  if (input.remind) {
    const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
    nextRunAt = computeNextRun({ type: "once", at: `${input.date}T${input.time}` }, safeTimezone(profile?.timezone));
    if (!nextRunAt) {
      return { error: "Choisis une date et une heure à venir pour le rappel." };
    }
  }

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .insert({
      title,
      category: input.category,
      due_date: input.date,
      goal_id: goalId,
      user_id: userId,
      is_done: false,
    })
    .select("id")
    .single();
  if (taskError) {
    logDev("plan:task", taskError);
    return { error: userError("La tâche n'a pas pu être créée.", taskError) };
  }

  if (input.remind && nextRunAt) {
    const { error: reminderError } = await supabase.from("reminders").insert({
      user_id: userId,
      title,
      schedule: { type: "once", at: `${input.date}T${input.time}` },
      channels: ["email"], // real sending comes later
      is_insistent: false,
      is_active: true,
      next_run_at: nextRunAt,
      goal_id: goalId,
      task_id: task.id,
    });
    if (reminderError) {
      logDev("plan:reminder", reminderError);
      refresh();
      return {
        id: task.id,
        error: userError("La tâche est créée, mais le rappel n'a pas pu être programmé.", reminderError),
      };
    }
  }

  refresh();
  return { id: task.id };
}
