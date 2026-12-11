import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

// Single place that picks the LLM provider. To switch providers, change only this file.
export const MODEL_NAME = process.env.LLM_MODEL ?? "gemini-2.5-flash";

export function getModel(): BaseChatModel {
  return new ChatGoogleGenerativeAI({ model: MODEL_NAME, temperature: 0 });
}
