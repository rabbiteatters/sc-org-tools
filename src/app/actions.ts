"use server";

import { revalidatePath } from "next/cache";
import {
  createMiningEntry,
  deleteMiningEntry,
  updateMiningEntry,
  type MiningInput,
} from "@/lib/mining";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function readForm(formData: FormData): MiningInput {
  const quantity = Number(formData.get("quantity"));
  const oreQuality = Number(formData.get("quality"));
  return {
    materialName: String(formData.get("materialName") ?? ""),
    materialType: String(formData.get("materialType") ?? ""),
    quantity,
    oreQuality,
    location: String(formData.get("location") ?? ""),
    sessionName: String(formData.get("sessionName") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    minedAt: String(formData.get("minedAt") ?? ""),
  };
}

export async function addMiningEntryAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await createMiningEntry(readForm(formData));
    revalidatePath("/");
    revalidatePath("/craft");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not save entry.",
    };
  }
}

export async function updateMiningEntryAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const updated = await updateMiningEntry(id, readForm(formData));
    if (!updated) {
      return { ok: false, error: "Entry not found." };
    }
    revalidatePath("/");
    revalidatePath("/craft");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not update entry.",
    };
  }
}

export async function deleteMiningEntryAction(
  id: string,
): Promise<ActionResult> {
  try {
    const deleted = await deleteMiningEntry(id);
    if (!deleted) {
      return { ok: false, error: "Entry not found." };
    }
    revalidatePath("/");
    revalidatePath("/craft");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not delete entry.",
    };
  }
}
