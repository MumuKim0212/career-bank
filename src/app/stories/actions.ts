"use server";

import { redirect } from "next/navigation";
import { requireUserId } from "@/auth";
import { createStory, deleteStory, getStory, updateStory, type StoryInput } from "@/db/stories";

const MAX_LEN = 10_000;

// Trust boundary: form data comes from the client. Blank actions stay null, which marks the story as a draft.
function parse(form: FormData): StoryInput {
  const get = (k: string) => {
    const v = String(form.get(k) ?? "").trim();
    if (v.length > MAX_LEN) throw new Error(`${k} too long`);
    return v || null;
  };
  const angle = get("angle");
  if (!angle) throw new Error("angle required");
  return { angle, situation: get("situation"), actions: get("actions"), results: get("results"), bestFor: get("bestFor") };
}

export async function createStoryAction(experienceId: string, form: FormData) {
  const userId = await requireUserId();
  const id = await createStory(userId, experienceId, parse(form));
  redirect(id ? `/stories/${id}` : "/experiences");
}

export async function updateStoryAction(id: string, form: FormData) {
  const userId = await requireUserId();
  await updateStory(userId, id, parse(form));
  redirect(`/stories/${id}`);
}

export async function deleteStoryAction(id: string) {
  const userId = await requireUserId();
  const story = await getStory(userId, id);
  await deleteStory(userId, id);
  redirect(story ? `/experiences/${story.experienceId}` : "/experiences");
}
