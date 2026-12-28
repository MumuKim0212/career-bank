import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CharLimitUnit } from "./count";

// Empty in production: the Worker (worker.js) forwards /api and /auth on the page's own address.
export const API = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8000" : "");

export const LOGIN = `${API}/auth/google/login`;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// The session is an httpOnly cookie; locally the API is on another port, so every request sends credentials.
export async function api<T = void>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    credentials: "include",
    ...(body instanceof FormData
      ? { body }
      : body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    throw new ApiError(res.status, typeof detail === "string" ? detail : res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

// The query key is the path, so any page that reads the same path shares the cache.
export function useApi<T>(path: string, refetchInterval?: (data: T | undefined) => number | false) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: () => api<T>(path),
    refetchInterval: refetchInterval && ((q) => refetchInterval(q.state.data)),
  });
}

// Runs a change, then refreshes what is on screen. With `leave`, goes there instead of refreshing the page being left.
export function useAction<V = void, R = void>(run: (v: V) => Promise<R>, leave?: (result: R) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (result) => {
      await qc.invalidateQueries({ refetchType: leave ? "none" : "active" });
      leave?.(result);
    },
  });
}

// null = signed out.
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () =>
      api<Me>("/api/me").catch((e) => {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }),
  });
}

export type Me = { id: string; name: string | null; email: string | null; llmConsent: boolean; termsAccepted: boolean; notice: string };

export type ExperienceField =
  | "title"
  | "organization"
  | "project"
  | "startMonth"
  | "endMonth"
  | "role"
  | "situation"
  | "actions"
  | "results";
export type ExperienceItem = { id: string } & Record<"organization" | "project" | "startMonth" | "endMonth", string | null> & {
    title: string;
  };
export type Experience = { id: string; updatedAt: string; title: string } & Record<Exclude<ExperienceField, "title">, string | null> & {
    provenance: { field: ExperienceField; confirmedAt: string | null }[];
    tags: { name: string; kind: "tech" | "free"; important: boolean; model: string | null }[];
  };

export type StoryFields = Record<"situation" | "actions" | "results" | "bestFor", string | null> & { angle: string };
export type Story = StoryFields & { id: string; experienceId: string; updatedAt: string };

export type Claim = {
  id: string;
  experienceId: string;
  experienceTitle: string;
  claim: string;
  sentence: string;
  status: string;
  exactValue: string | null;
};

export type UnfinishedImport = { id: string; name: string; status: "running" | "questions" | "failed" };
export type ImportState = {
  status: "running" | "questions" | "done" | "failed";
  questions: { key: string; field: string; text: string }[];
  experiences: { id: string; title: string }[];
};

export type Decision = "delete" | "evidence" | "keep";
export type CoverLetter = {
  id: string;
  question: string;
  content: string | null;
  charLimit: number;
  charLimitUnit: CharLimitUnit;
  posting: string | null;
  completedAt: string | null;
  verification:
    | {
        text: string;
        grounded: boolean;
        claims: { text: string; source: string; quote: string; supported: boolean }[];
        decision?: Decision;
        evidence?: string;
      }[]
    | null;
  selection: { selected?: string[] } | null; // the sources of the answer: "E:<experience>" and "S:<story>"
};
export type Guide = Record<"type" | "asks" | "flow" | "tip" | "avoid", string>;
export type Unused = { name: string; experiences: { id: string; title: string }[] };
export type CoverPending = {
  status: "running" | "choose" | "answer" | "done" | "failed";
  choice: {
    picks: { id: string; reason: string; requirements?: string[]; evidence?: string | null }[];
    options: { id: string; label: string; drafts: number }[];
    requirements?: string[];
  } | null;
  questions: string[];
};
