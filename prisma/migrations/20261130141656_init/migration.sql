-- CreateEnum
CREATE TYPE "JourneyMode" AS ENUM ('DATE', 'DAILY');

-- CreateEnum
CREATE TYPE "JourneyStatus" AS ENUM ('PLANNED', 'ACTIVE');

-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'SENDING', 'ACCEPTED', 'DELIVERED', 'FAILED', 'BOUNCED');

-- CreateTable
CREATE TABLE "KhatamJourney" (
    "id" UUID NOT NULL,
    "khatamId" TEXT NOT NULL,
    "mode" "JourneyMode" NOT NULL,
    "displayName" TEXT NOT NULL,
    "isAnonymous" BOOLEAN NOT NULL,
    "email" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "targetDate" DATE NOT NULL,
    "totalVerses" INTEGER NOT NULL,
    "versesPerDay" INTEGER NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "versesRead" INTEGER NOT NULL DEFAULT 0,
    "status" "JourneyStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KhatamJourney_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreationReceipt" (
    "id" UUID NOT NULL,
    "keyDigest" TEXT NOT NULL,
    "payloadDigest" TEXT NOT NULL,
    "sessionDigest" TEXT NOT NULL,
    "journeyId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreationReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailOutbox" (
    "id" UUID NOT NULL,
    "journeyId" UUID NOT NULL,
    "templateType" TEXT NOT NULL DEFAULT 'KHATAM_ID',
    "status" "EmailStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "leaseUntil" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "providerMessageId" TEXT,
    "lastErrorCode" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailEvent" (
    "id" UUID NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "providerMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "KhatamJourney_khatamId_key" ON "KhatamJourney"("khatamId");

-- CreateIndex
CREATE UNIQUE INDEX "CreationReceipt_keyDigest_key" ON "CreationReceipt"("keyDigest");

-- CreateIndex
CREATE UNIQUE INDEX "CreationReceipt_journeyId_key" ON "CreationReceipt"("journeyId");

-- CreateIndex
CREATE INDEX "CreationReceipt_sessionDigest_createdAt_idx" ON "CreationReceipt"("sessionDigest", "createdAt");

-- CreateIndex
CREATE INDEX "EmailOutbox_status_nextAttemptAt_idx" ON "EmailOutbox"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "EmailOutbox_providerMessageId_idx" ON "EmailOutbox"("providerMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailOutbox_journeyId_templateType_key" ON "EmailOutbox"("journeyId", "templateType");

-- CreateIndex
CREATE UNIQUE INDEX "EmailEvent_providerEventId_key" ON "EmailEvent"("providerEventId");

-- AddForeignKey
ALTER TABLE "CreationReceipt" ADD CONSTRAINT "CreationReceipt_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "KhatamJourney"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailOutbox" ADD CONSTRAINT "EmailOutbox_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "KhatamJourney"("id") ON DELETE CASCADE ON UPDATE CASCADE;
