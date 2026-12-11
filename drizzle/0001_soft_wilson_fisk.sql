CREATE TYPE "public"."claim_status" AS ENUM('unconfirmed', 'correct', 'exact_value', 'narrative_only', 'unknown');--> statement-breakpoint
CREATE TABLE "derived_view" (
	"experienceId" text NOT NULL,
	"kind" text NOT NULL,
	"content" jsonb NOT NULL,
	"model" text NOT NULL,
	"promptVersion" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "derived_view_experienceId_kind_pk" PRIMARY KEY("experienceId","kind")
);
--> statement-breakpoint
CREATE TABLE "experience" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"sourceId" text,
	"title" text NOT NULL,
	"organization" text,
	"startMonth" text,
	"endMonth" text,
	"role" text,
	"actions" text,
	"results" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "field_provenance" (
	"experienceId" text NOT NULL,
	"field" text NOT NULL,
	"model" text NOT NULL,
	"promptVersion" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"confirmedAt" timestamp,
	CONSTRAINT "field_provenance_experienceId_field_pk" PRIMARY KEY("experienceId","field")
);
--> statement-breakpoint
CREATE TABLE "numeric_claim" (
	"id" text PRIMARY KEY NOT NULL,
	"experienceId" text NOT NULL,
	"field" text NOT NULL,
	"claim" text NOT NULL,
	"status" "claim_status" DEFAULT 'unconfirmed' NOT NULL,
	"exactValue" text,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "numeric_claim_experienceId_field_claim_unique" UNIQUE("experienceId","field","claim")
);
--> statement-breakpoint
CREATE TABLE "source" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"kind" text NOT NULL,
	"fileName" text,
	"content" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "derived_view" ADD CONSTRAINT "derived_view_experienceId_experience_id_fk" FOREIGN KEY ("experienceId") REFERENCES "public"."experience"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experience" ADD CONSTRAINT "experience_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experience" ADD CONSTRAINT "experience_sourceId_source_id_fk" FOREIGN KEY ("sourceId") REFERENCES "public"."source"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_provenance" ADD CONSTRAINT "field_provenance_experienceId_experience_id_fk" FOREIGN KEY ("experienceId") REFERENCES "public"."experience"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "numeric_claim" ADD CONSTRAINT "numeric_claim_experienceId_experience_id_fk" FOREIGN KEY ("experienceId") REFERENCES "public"."experience"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source" ADD CONSTRAINT "source_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;