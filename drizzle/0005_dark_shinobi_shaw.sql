CREATE TABLE "story" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"experienceId" text NOT NULL,
	"angle" text NOT NULL,
	"situation" text,
	"actions" text,
	"results" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "story" ADD CONSTRAINT "story_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story" ADD CONSTRAINT "story_experienceId_experience_id_fk" FOREIGN KEY ("experienceId") REFERENCES "public"."experience"("id") ON DELETE cascade ON UPDATE no action;