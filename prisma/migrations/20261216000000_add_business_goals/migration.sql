-- CreateTable
CREATE TABLE "BusinessGoal" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "cantinaId" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "scope" TEXT,
    "month" INTEGER,
    "value" DECIMAL(15,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessGoal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusinessGoal_companyId_idx" ON "BusinessGoal"("companyId");

-- CreateIndex
CREATE INDEX "BusinessGoal_cantinaId_idx" ON "BusinessGoal"("cantinaId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessGoal_companyId_cantinaId_metric_key" ON "BusinessGoal"("companyId", "cantinaId", "metric");

-- AddForeignKey
ALTER TABLE "BusinessGoal" ADD CONSTRAINT "BusinessGoal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessGoal" ADD CONSTRAINT "BusinessGoal_cantinaId_fkey" FOREIGN KEY ("cantinaId") REFERENCES "Cantina"("id") ON DELETE CASCADE ON UPDATE CASCADE;
