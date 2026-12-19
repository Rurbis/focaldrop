CREATE TABLE "galleries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"agency_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"title" text NOT NULL,
	"event_date" date,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"decision_deadline_at" timestamp with time zone,
	"purge_after" timestamp with time zone,
	"first_viewed_at" timestamp with time zone,
	"cover_file_id" uuid,
	"file_count" integer DEFAULT 0 NOT NULL,
	"total_bytes" bigint DEFAULT 0 NOT NULL,
	"downloaded_file_count" integer DEFAULT 0 NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "galleries_id_agency_id_unique" UNIQUE("id","agency_id"),
	CONSTRAINT "galleries_title_check" CHECK (char_length(trim("galleries"."title")) BETWEEN 1 AND 120),
	CONSTRAINT "galleries_status_check" CHECK ("galleries"."status" IN ('draft', 'active', 'pending_decision', 'pending_deletion', 'deleting')),
	CONSTRAINT "galleries_active_timestamps_check" CHECK ("galleries"."status" <> 'active' OR ("galleries"."published_at" IS NOT NULL AND "galleries"."expires_at" IS NOT NULL)),
	CONSTRAINT "galleries_pending_decision_check" CHECK ("galleries"."status" <> 'pending_decision' OR "galleries"."decision_deadline_at" IS NOT NULL),
	CONSTRAINT "galleries_pending_deletion_check" CHECK ("galleries"."status" <> 'pending_deletion' OR "galleries"."purge_after" IS NOT NULL),
	CONSTRAINT "galleries_counters_check" CHECK ("galleries"."file_count" >= 0 AND "galleries"."total_bytes" >= 0 AND "galleries"."downloaded_file_count" >= 0 AND "galleries"."downloaded_file_count" <= "galleries"."file_count" AND "galleries"."download_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "galleries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gallery_recipients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"gallery_id" uuid NOT NULL,
	"agency_id" uuid NOT NULL,
	"name" text,
	"email" text NOT NULL,
	CONSTRAINT "gallery_recipients_name_check" CHECK ("gallery_recipients"."name" IS NULL OR char_length(trim("gallery_recipients"."name")) BETWEEN 1 AND 120),
	CONSTRAINT "gallery_recipients_email_check" CHECK (char_length(trim("gallery_recipients"."email")) BETWEEN 3 AND 254 AND "gallery_recipients"."email" = lower(trim("gallery_recipients"."email")))
);
--> statement-breakpoint
ALTER TABLE "gallery_recipients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_client_id_agency_id_clients_fk" FOREIGN KEY ("client_id","agency_id") REFERENCES "public"."clients"("id","agency_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_recipients" ADD CONSTRAINT "gallery_recipients_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_recipients" ADD CONSTRAINT "gallery_recipients_gallery_id_agency_id_galleries_fk" FOREIGN KEY ("gallery_id","agency_id") REFERENCES "public"."galleries"("id","agency_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "galleries_agency_id_status_created_at_idx" ON "galleries" USING btree ("agency_id","status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "galleries_agency_id_client_id_idx" ON "galleries" USING btree ("agency_id","client_id");--> statement-breakpoint
CREATE INDEX "galleries_status_expires_at_idx" ON "galleries" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "galleries_status_decision_deadline_at_idx" ON "galleries" USING btree ("status","decision_deadline_at");--> statement-breakpoint
CREATE INDEX "galleries_status_purge_after_idx" ON "galleries" USING btree ("status","purge_after");--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_recipients_gallery_id_lower_email_idx" ON "gallery_recipients" USING btree ("gallery_id",lower("email"));--> statement-breakpoint
CREATE INDEX "gallery_recipients_agency_id_gallery_id_idx" ON "gallery_recipients" USING btree ("agency_id","gallery_id");
--> statement-breakpoint
REVOKE ALL ON TABLE public.galleries FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
REVOKE ALL ON TABLE public.gallery_recipients FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.galleries TO app_api;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gallery_recipients TO app_api;
--> statement-breakpoint
CREATE POLICY app_api_access ON public.galleries FOR ALL TO app_api USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY app_api_access ON public.gallery_recipients FOR ALL TO app_api USING (true) WITH CHECK (true);