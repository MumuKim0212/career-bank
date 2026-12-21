import { boolean, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import type { VerifiedSentence } from "@/llm/verify/verify";

// Auth.js tables (Drizzle adapter default shape).
export const users = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  llmConsentAt: timestamp("llmConsentAt", { mode: "date" }), // null = no consent to send data to the LLM
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// ---- Career DB ----

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const owner = () => text("userId").notNull().references(() => users.id, { onDelete: "cascade" });
const createdAt = () => timestamp("createdAt", { mode: "date" }).notNull().defaultNow();

// Original input (resume text, chat). Canonical; never rewritten by AI.
export const sources = pgTable("source", {
  id: id(),
  userId: owner(),
  kind: text("kind", { enum: ["resume", "chat"] }).notNull(),
  fileName: text("fileName"),
  content: text("content").notNull(),
  lastError: text("lastError"), // last LLM failure for this import, cleared by the next success
  createdAt: createdAt(),
});

// One experience. Field values are user input unless field_provenance says otherwise.
export const experiences = pgTable("experience", {
  id: id(),
  userId: owner(),
  sourceId: text("sourceId").references(() => sources.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  organization: text("organization"),
  project: text("project"), // parent project/product name, for at-a-glance context
  startMonth: text("startMonth"), // YYYY-MM
  endMonth: text("endMonth"),
  role: text("role"),
  situation: text("situation"), // problem/background (STAR S+T)
  actions: text("actions"), // what I did
  results: text("results"),
  createdAt: createdAt(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).notNull().defaultNow(),
});

export const EXPERIENCE_FIELDS = ["title", "organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results"] as const;
export type ExperienceField = (typeof EXPERIENCE_FIELDS)[number];

// Only fields the AI wrote or changed. confirmedAt null = draft awaiting user confirmation.
export const fieldProvenance = pgTable(
  "field_provenance",
  {
    experienceId: text("experienceId").notNull().references(() => experiences.id, { onDelete: "cascade" }),
    field: text("field").$type<ExperienceField>().notNull(),
    model: text("model").notNull(),
    promptVersion: text("promptVersion").notNull(),
    createdAt: createdAt(),
    confirmedAt: timestamp("confirmedAt", { mode: "date" }),
  },
  (t) => [primaryKey({ columns: [t.experienceId, t.field] })],
);

export const claimStatus = pgEnum("claim_status", ["unconfirmed", "correct", "exact_value", "narrative_only", "unknown"]);

// Numbers/scales in AI output that do not appear verbatim in the source. Only correct/exact_value feed generation.
export const numericClaims = pgTable(
  "numeric_claim",
  {
    id: id(),
    experienceId: text("experienceId").notNull().references(() => experiences.id, { onDelete: "cascade" }),
    field: text("field").$type<ExperienceField>().notNull(),
    claim: text("claim").notNull(),
    status: claimStatus("status").notNull().default("unconfirmed"),
    exactValue: text("exactValue"),
    updatedAt: timestamp("updatedAt", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.experienceId, t.field, t.claim)],
);

// Regenerable views (STAR, summary). Never canonical.
export const derivedViews = pgTable(
  "derived_view",
  {
    experienceId: text("experienceId").notNull().references(() => experiences.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["star", "summary"] }).notNull(),
    content: jsonb("content").notNull(),
    model: text("model").notNull(),
    promptVersion: text("promptVersion").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.experienceId, t.kind] })],
);

// Keywords. Tech names are normalized via src/lib/tech-dictionary.ts. model null = user-added.
export const experienceTags = pgTable(
  "experience_tag",
  {
    experienceId: text("experienceId").notNull().references(() => experiences.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["tech", "free"] }).notNull(),
    important: boolean("important").notNull().default(false),
    model: text("model"),
    promptVersion: text("promptVersion"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.experienceId, t.name] })],
);

// Reusable story for one appeal angle; several per experience. Empty actions = draft, excluded from recommendation/conversion.
export const stories = pgTable("story", {
  id: id(),
  userId: owner(),
  experienceId: text("experienceId").notNull().references(() => experiences.id, { onDelete: "cascade" }),
  angle: text("angle").notNull(), // appeal direction, e.g. 문제 해결, 협업
  situation: text("situation"),
  actions: text("actions"),
  results: text("results"),
  bestFor: text("bestFor"), // user-written question types this story suits
  createdAt: createdAt(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).notNull().defaultNow(),
});

// One cover-letter question and its generated answer. The LangGraph thread holds recommendation/selection state.
export const coverLetters = pgTable("cover_letter", {
  id: id(),
  userId: owner(),
  question: text("question").notNull(),
  charLimit: integer("charLimit").notNull(),
  posting: text("posting"), // optional job posting text
  content: text("content"),
  model: text("model"),
  promptVersion: text("promptVersion"),
  verification: jsonb("verification").$type<VerifiedSentence[]>(), // per sentence: grounded, claims, user decision
  completedAt: timestamp("completedAt", { mode: "date" }), // user marked it as used for a real application
  selection: jsonb("selection").$type<{ picked: string[]; selected: string[] }>(), // recommended vs chosen candidate ids
  followUp: jsonb("followUp").$type<{ question: string; answer: string }[]>(), // pre-generation questions; empty answer = skipped
  lastError: text("lastError"), // last LLM failure for this letter, cleared by the next success
  createdAt: createdAt(),
});
