"use server";

// Task mutations shared by /accueil, /calendrier and /semaine.

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/errors";
import type { TaskCategory } from "@/types/database";

export type TaskActionResult = { error?: string; id?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SESSION_EXPIRED = "Ta session a expiré. Reconnecte-toi.";
const TITLE_MAX = 120;

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub };
}

function logDev(scope: string, error: { code?: string; message: string }) {
  if (process.env.NODE_ENV === "development") console.error(`[tasks:${scope}]`, error.code, error.message);
}

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const isCategory = (v: unknown): v is TaskCategory => v === "work" || v === "personal";

/** null = no date ("À planifier"); otherwise a real YYYY-MM-DD date. */
function parseDueDate(v: unknown): { value: string | null } | { error: string } {
  if (v === null || v === undefined || v === "") return { value: null };
  const s = String(v);
  if (!ISO_DATE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) return { error: "Date invalide." };
  return { value: s };
}

/** Marks a task as done / not done. RLS guarantees it belongs to the user. */
export async function toggleTask(taskId: string, isDone: boolean): Promise<TaskActionResult> {
  if (!UUID.test(taskId) || typeof isDone !== "boolean") return { error: "Tâche invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data, error } = await supabase
    .from("tasks")
    .update({ is_done: isDone })
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("id");

  if (error || !data?.length) {
    if (error) logDev("toggle", error);
    return { error: userError("La tâche n'a pas pu être mise à jour.", error) };
  }
  refresh();
  return {};
}

export type TaskInput = {
  title: string;
  category: string;
  dueDate: string | null;
  goalId?: string | null;
};

function validateTask(input: TaskInput) {
  const title = clean(input.title);
  if (!title) return { error: "Donne un titre à ta tâche." } as const;
  if (title.length > TITLE_MAX) return { error: `Titre : ${TITLE_MAX} caractères maximum.` } as const;
  if (!isCategory(input.category)) return { error: "Catégorie invalide." } as const;
  const due = parseDueDate(input.dueDate);
  if ("error" in due) return due;
  const goalId = input.goalId ? String(input.goalId) : null;
  if (goalId && !UUID.test(goalId)) return { error: "Objectif invalide." } as const;
  // goal_id ownership is also enforced by the check_linked_ownership trigger.
  return { value: { title, category: input.category, due_date: due.value, goal_id: goalId } } as const;
}

export async function createTask(input: TaskInput): Promise<TaskActionResult> {
  const v = validateTask(input);
  if ("error" in v) return { error: v.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data, error } = await supabase
    .from("tasks")
    .insert({ ...v.value, user_id: userId, is_done: false })
    .select("id")
    .single();
  if (error) {
    logDev("create", error);
    return { error: userError("La tâche n'a pas pu être ajoutée.", error) };
  }
  refresh();
  return { id: data.id };
}

export async function updateTask(id: string, input: TaskInput): Promise<TaskActionResult> {
  if (!UUID.test(id)) return { error: "Tâche invalide." };
  const v = validateTask(input);
  if ("error" in v) return { error: v.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data, error } = await supabase
    .from("tasks")
    .update(v.value)
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) {
    if (error) logDev("update", error);
    return { error: userError("La tâche n'a pas pu être modifiée.", error) };
  }
  refresh();
  return { id };
}

/** Drag & drop: new day (or null = "À planifier") and/or category. */
export async function moveTask(
  id: string,
  dueDate: string | null,
  category: string,
): Promise<TaskActionResult> {
  if (!UUID.test(id)) return { error: "Tâche invalide." };
  if (!isCategory(category)) return { error: "Catégorie invalide." };
  const due = parseDueDate(dueDate);
  if ("error" in due) return { error: due.error };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };

  const { data, error } = await supabase
    .from("tasks")
    .update({ due_date: due.value, category })
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data?.length) {
    if (error) logDev("move", error);
    return { error: userError("La tâche n'a pas pu être déplacée.", error) };
  }
  refresh();
  return { id };
}

export async function deleteTask(id: string): Promise<TaskActionResult> {
  if (!UUID.test(id)) return { error: "Tâche invalide." };
  const { supabase, userId } = await requireUser();
  if (!userId) return { error: SESSION_EXPIRED };
  const { error } = await supabase.from("tasks").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    logDev("delete", error);
    return { error: userError("La tâche n'a pas pu être supprimée.", error) };
  }
  refresh();
  return {};
}
