CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"agency_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"email" text,
	"phone" text,
	"notes" text,
	"whatsapp_opt_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clients_id_agency_id_unique" UNIQUE("id","agency_id"),
	CONSTRAINT "clients_full_name_check" CHECK (char_length(trim("clients"."full_name")) BETWEEN 1 AND 120),
	CONSTRAINT "clients_email_check" CHECK ("clients"."email" IS NULL OR (char_length(trim("clients"."email")) BETWEEN 3 AND 254 AND "clients"."email" = lower(trim("clients"."email")))),
	CONSTRAINT "clients_phone_check" CHECK ("clients"."phone" IS NULL OR char_length(trim("clients"."phone")) BETWEEN 1 AND 40),
	CONSTRAINT "clients_notes_check" CHECK ("clients"."notes" IS NULL OR char_length(trim("clients"."notes")) BETWEEN 1 AND 2000)
);
--> statement-breakpoint
ALTER TABLE "clients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clients_agency_id_created_at_idx" ON "clients" USING btree ("agency_id","created_at");--> statement-breakpoint
CREATE INDEX "clients_agency_id_lower_email_idx" ON "clients" USING btree ("agency_id",lower("email"));
--> statement-breakpoint
REVOKE ALL ON TABLE public.clients FROM PUBLIC, anon, authenticated, service_role;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clients TO app_api;
--> statement-breakpoint
CREATE POLICY app_api_access ON public.clients FOR ALL TO app_api USING (true) WITH CHECK (true);
