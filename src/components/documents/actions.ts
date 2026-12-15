"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { setFavorite } from "@/lib/documents";

export async function toggleFavorite(id: string, favorite: boolean) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");
  await setFavorite(user.id, id, favorite);
  refresh();
}
