-- CreateEnum
CREATE TYPE "ReadingSource" AS ENUM ('MANUAL', 'VOICE');

-- AlterEnum
ALTER TYPE "JourneyStatus" ADD VALUE 'COMPLETED';

-- AlterTable
ALTER TABLE "KhatamJourney" ADD COLUMN     "baselineAyah" INTEGER,
ADD COLUMN     "baselineSurah" INTEGER,
ADD COLUMN     "baselineVersesRead" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "lastReadAyah" INTEGER,
ADD COLUMN     "lastReadSurah" INTEGER,
ADD COLUMN     "metadataVersion" TEXT NOT NULL DEFAULT 'tanzil-hafs-6236-v1',
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ReadingLog" (
    "id" UUID NOT NULL,
    "journeyId" UUID NOT NULL,
    "previousGlobalIndex" INTEGER NOT NULL,
    "newGlobalIndex" INTEGER NOT NULL,
    "surahNumber" INTEGER NOT NULL,
    "ayahNumber" INTEGER NOT NULL,
    "deltaVerses" INTEGER NOT NULL,
    "source" "ReadingSource" NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readingDate" DATE NOT NULL,
    "requestKeyDigest" TEXT NOT NULL,
    "payloadDigest" TEXT NOT NULL,
    "resultingVersion" INTEGER NOT NULL,

    CONSTRAINT "ReadingLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackerSession" (
    "id" UUID NOT NULL,
    "journeyId" UUID NOT NULL,
    "tokenDigest" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackerSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessChallenge" (
    "id" UUID NOT NULL,
    "journeyId" UUID,
    "sessionDigest" TEXT NOT NULL,
    "codeHmac" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReadingLog_journeyId_recordedAt_id_idx" ON "ReadingLog"("journeyId", "recordedAt", "id");

-- CreateIndex
CREATE INDEX "ReadingLog_journeyId_readingDate_idx" ON "ReadingLog"("journeyId", "readingDate");

-- CreateIndex
CREATE UNIQUE INDEX "ReadingLog_journeyId_requestKeyDigest_key" ON "ReadingLog"("journeyId", "requestKeyDigest");

-- CreateIndex
CREATE UNIQUE INDEX "TrackerSession_tokenDigest_key" ON "TrackerSession"("tokenDigest");

-- CreateIndex
CREATE INDEX "TrackerSession_journeyId_idx" ON "TrackerSession"("journeyId");

-- CreateIndex
CREATE INDEX "AccessChallenge_sessionDigest_createdAt_idx" ON "AccessChallenge"("sessionDigest", "createdAt");

-- AddForeignKey
ALTER TABLE "ReadingLog" ADD CONSTRAINT "ReadingLog_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "KhatamJourney"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackerSession" ADD CONSTRAINT "TrackerSession_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "KhatamJourney"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessChallenge" ADD CONSTRAINT "AccessChallenge_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "KhatamJourney"("id") ON DELETE CASCADE ON UPDATE CASCADE;
