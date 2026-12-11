CREATE TABLE "experience_tag" (
	"experienceId" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"important" boolean DEFAULT false NOT NULL,
	"model" text,
	"promptVersion" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "experience_tag_experienceId_name_pk" PRIMARY KEY("experienceId","name")
);
--> statement-breakpoint
ALTER TABLE "experience_tag" ADD CONSTRAINT "experience_tag_experienceId_experience_id_fk" FOREIGN KEY ("experienceId") REFERENCES "public"."experience"("id") ON DELETE cascade ON UPDATE no action;