ALTER TABLE "questions" ADD COLUMN "source" varchar(16) DEFAULT 'seed' NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "day_key" varchar(10);--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "status" varchar(16) DEFAULT 'approved' NOT NULL;--> statement-breakpoint
CREATE INDEX "questions_day_key_idx" ON "questions" USING btree ("day_key");