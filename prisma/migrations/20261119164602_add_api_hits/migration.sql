-- CreateTable
CREATE TABLE "api_hits" (
    "id" TEXT NOT NULL,
    "hitAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_hits_pkey" PRIMARY KEY ("id")
);
