import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "ads" ALTER COLUMN "creatives_desktop_creative_id" DROP NOT NULL;
  ALTER TABLE "ads" ALTER COLUMN "creatives_mobile_creative_id" DROP NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "ads" ALTER COLUMN "creatives_desktop_creative_id" SET NOT NULL;
  ALTER TABLE "ads" ALTER COLUMN "creatives_mobile_creative_id" SET NOT NULL;`)
}
