CREATE TYPE "public"."download_status" AS ENUM('success', 'failed', 'pending');--> statement-breakpoint
CREATE TABLE "download" (
	"id" uuid PRIMARY KEY NOT NULL,
	"file_id" uuid NOT NULL,
	"downloads" integer DEFAULT 0,
	"user_id" text NOT NULL,
	"status" "download_status" DEFAULT 'pending',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "file" DROP CONSTRAINT "file_pkey";--> statement-breakpoint
ALTER TABLE "file" ADD COLUMN "id" uuid PRIMARY KEY NOT NULL;--> statement-breakpoint
ALTER TABLE "file" ADD COLUMN "allow_unkown" boolean DEFAULT true;--> statement-breakpoint
ALTER TABLE "download" ADD CONSTRAINT "download_file_id_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."file"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "download" ADD CONSTRAINT "download_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_name_unique" UNIQUE("name");