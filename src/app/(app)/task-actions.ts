"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/errors";

export type TaskActionResult = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marks a task as done / not done. RLS guarantees it belongs to the user. */
export async function toggleTask(taskId: string, isDone: boolean): Promise<TaskActionResult> {
  if (!UUID.test(taskId) || typeof isDone !== "boolean") {
    return { error: "Tâche invalide." };
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Ta session a expiré. Reconnecte-toi." };

  const { data, error } = await supabase
    .from("tasks")
    .update({ is_done: isDone })
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("id");

  if (error || !data?.length) {
    if (process.env.NODE_ENV === "development" && error) {
      console.error("[tasks:toggle]", error.code, error.message);
    }
    return { error: userError("La tâche n'a pas pu être mise à jour.", error) };
  }

  refresh();
  return {};
}
