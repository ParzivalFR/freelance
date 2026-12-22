-- CreateTable
CREATE TABLE "social_groups" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "promo_allowed" BOOLEAN NOT NULL DEFAULT true,
    "min_days_between" INTEGER NOT NULL DEFAULT 7,
    "notes" TEXT,
    "last_posted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_posts" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "variants" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_schedules" (
    "id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "recurrence" TEXT NOT NULL,
    "weekday" INTEGER,
    "day_of_month" INTEGER,
    "once_date" TEXT,
    "time" TEXT NOT NULL DEFAULT '18:30',
    "group_ids" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "run_count" INTEGER NOT NULL DEFAULT 0,
    "next_run_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_tasks" (
    "id" TEXT NOT NULL,
    "schedule_id" TEXT,
    "group_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "variant_index" INTEGER NOT NULL DEFAULT 0,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "done_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "social_schedules_enabled_next_run_at_idx" ON "social_schedules"("enabled", "next_run_at");

-- CreateIndex
CREATE INDEX "social_tasks_status_due_at_idx" ON "social_tasks"("status", "due_at");

-- AddForeignKey
ALTER TABLE "social_schedules" ADD CONSTRAINT "social_schedules_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_tasks" ADD CONSTRAINT "social_tasks_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "social_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_tasks" ADD CONSTRAINT "social_tasks_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "social_schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;
