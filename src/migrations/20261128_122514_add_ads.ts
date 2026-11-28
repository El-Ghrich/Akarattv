import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_ads_identity_status" AS ENUM('draft', 'active', 'paused');
  CREATE TYPE "public"."enum_ads_identity_slot" AS ENUM('top-banner', 'in-article-1', 'article-end', 'sidebar', 'home-between-sections', 'mobile-bottom-bar', 'popup');
  CREATE TYPE "public"."enum_ads_targeting_locale" AS ENUM('ar', 'fr');
  CREATE TABLE "advertisers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"contact" varchar,
  	"logo_id" integer,
  	"notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "ads" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"internal_name" varchar NOT NULL,
  	"identity_advertiser_id" integer NOT NULL,
  	"identity_status" "enum_ads_identity_status" DEFAULT 'draft' NOT NULL,
  	"identity_slot" "enum_ads_identity_slot" NOT NULL,
  	"creatives_desktop_creative_id" integer NOT NULL,
  	"creatives_mobile_creative_id" integer NOT NULL,
  	"delivery_destination_url" varchar NOT NULL,
  	"delivery_start_date" timestamp(3) with time zone NOT NULL,
  	"delivery_end_date" timestamp(3) with time zone NOT NULL,
  	"delivery_weight" numeric DEFAULT 1 NOT NULL,
  	"targeting_locale" "enum_ads_targeting_locale",
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "ads_locales" (
  	"delivery_label_text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "ads_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"categories_id" integer,
  	"regions_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "advertisers_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "ads_id" integer;
  ALTER TABLE "advertisers" ADD CONSTRAINT "advertisers_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ads" ADD CONSTRAINT "ads_identity_advertiser_id_advertisers_id_fk" FOREIGN KEY ("identity_advertiser_id") REFERENCES "public"."advertisers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ads" ADD CONSTRAINT "ads_creatives_desktop_creative_id_media_id_fk" FOREIGN KEY ("creatives_desktop_creative_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ads" ADD CONSTRAINT "ads_creatives_mobile_creative_id_media_id_fk" FOREIGN KEY ("creatives_mobile_creative_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ads_locales" ADD CONSTRAINT "ads_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."ads"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ads_rels" ADD CONSTRAINT "ads_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."ads"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ads_rels" ADD CONSTRAINT "ads_rels_categories_fk" FOREIGN KEY ("categories_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ads_rels" ADD CONSTRAINT "ads_rels_regions_fk" FOREIGN KEY ("regions_id") REFERENCES "public"."regions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "advertisers_logo_idx" ON "advertisers" USING btree ("logo_id");
  CREATE INDEX "advertisers_updated_at_idx" ON "advertisers" USING btree ("updated_at");
  CREATE INDEX "advertisers_created_at_idx" ON "advertisers" USING btree ("created_at");
  CREATE INDEX "ads_identity_identity_advertiser_idx" ON "ads" USING btree ("identity_advertiser_id");
  CREATE INDEX "ads_creatives_creatives_desktop_creative_idx" ON "ads" USING btree ("creatives_desktop_creative_id");
  CREATE INDEX "ads_creatives_creatives_mobile_creative_idx" ON "ads" USING btree ("creatives_mobile_creative_id");
  CREATE INDEX "ads_updated_at_idx" ON "ads" USING btree ("updated_at");
  CREATE INDEX "ads_created_at_idx" ON "ads" USING btree ("created_at");
  CREATE UNIQUE INDEX "ads_locales_locale_parent_id_unique" ON "ads_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "ads_locales_parent_id_idx" ON "ads_locales" USING btree ("_parent_id");
  CREATE INDEX "ads_rels_order_idx" ON "ads_rels" USING btree ("order");
  CREATE INDEX "ads_rels_parent_idx" ON "ads_rels" USING btree ("parent_id");
  CREATE INDEX "ads_rels_path_idx" ON "ads_rels" USING btree ("path");
  CREATE INDEX "ads_rels_categories_id_idx" ON "ads_rels" USING btree ("categories_id");
  CREATE INDEX "ads_rels_regions_id_idx" ON "ads_rels" USING btree ("regions_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_advertisers_fk" FOREIGN KEY ("advertisers_id") REFERENCES "public"."advertisers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_ads_fk" FOREIGN KEY ("ads_id") REFERENCES "public"."ads"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_advertisers_id_idx" ON "payload_locked_documents_rels" USING btree ("advertisers_id");
  CREATE INDEX "payload_locked_documents_rels_ads_id_idx" ON "payload_locked_documents_rels" USING btree ("ads_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "advertisers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ads" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ads_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ads_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "advertisers" CASCADE;
  DROP TABLE "ads" CASCADE;
  DROP TABLE "ads_locales" CASCADE;
  DROP TABLE "ads_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_advertisers_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_ads_fk";
  
  DROP INDEX "payload_locked_documents_rels_advertisers_id_idx";
  DROP INDEX "payload_locked_documents_rels_ads_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "advertisers_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "ads_id";
  DROP TYPE "public"."enum_ads_identity_status";
  DROP TYPE "public"."enum_ads_identity_slot";
  DROP TYPE "public"."enum_ads_targeting_locale";`)
}
