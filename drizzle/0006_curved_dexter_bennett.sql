CREATE TABLE "cover_letter" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"question" text NOT NULL,
	"charLimit" integer NOT NULL,
	"posting" text,
	"content" text,
	"model" text,
	"promptVersion" text,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cover_letter" ADD CONSTRAINT "cover_letter_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;