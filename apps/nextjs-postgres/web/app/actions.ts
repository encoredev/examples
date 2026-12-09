"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/** The guestbook form's Server Action: it sends the entry to the guestbook service. */
export async function sign(form: FormData): Promise<void> {
  // Imported on first use: see "Building" in the README.
  const { addEntry } = await import("@/guestbook");
  const error = await addEntry(String(form.get("name") ?? ""), String(form.get("message") ?? ""));
  if (error) {
    redirect(`/?error=${encodeURIComponent(error)}`);
  }
  revalidatePath("/");
  redirect("/");
}
