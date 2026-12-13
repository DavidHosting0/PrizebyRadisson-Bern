-- CreateTable
CREATE TABLE "TeamChatAnnouncement" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(2000) NOT NULL DEFAULT '',
    "authorId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "pollMultiple" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamChatAnnouncement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamChatAnnouncementOption" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "TeamChatAnnouncementOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamChatAnnouncementVote" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamChatAnnouncementVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamChatAnnouncementSeen" (
    "announcementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamChatAnnouncementSeen_pkey" PRIMARY KEY ("announcementId","userId")
);

-- CreateIndex
CREATE INDEX "TeamChatAnnouncement_expiresAt_idx" ON "TeamChatAnnouncement"("expiresAt");

-- CreateIndex
CREATE INDEX "TeamChatAnnouncementOption_announcementId_idx" ON "TeamChatAnnouncementOption"("announcementId");

-- CreateIndex
CREATE INDEX "TeamChatAnnouncementVote_announcementId_userId_idx" ON "TeamChatAnnouncementVote"("announcementId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamChatAnnouncementVote_optionId_userId_key" ON "TeamChatAnnouncementVote"("optionId", "userId");

-- CreateIndex
CREATE INDEX "TeamChatAnnouncementSeen_userId_idx" ON "TeamChatAnnouncementSeen"("userId");

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncement" ADD CONSTRAINT "TeamChatAnnouncement_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncementOption" ADD CONSTRAINT "TeamChatAnnouncementOption_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "TeamChatAnnouncement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncementVote" ADD CONSTRAINT "TeamChatAnnouncementVote_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "TeamChatAnnouncement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncementVote" ADD CONSTRAINT "TeamChatAnnouncementVote_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "TeamChatAnnouncementOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncementVote" ADD CONSTRAINT "TeamChatAnnouncementVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncementSeen" ADD CONSTRAINT "TeamChatAnnouncementSeen_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "TeamChatAnnouncement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamChatAnnouncementSeen" ADD CONSTRAINT "TeamChatAnnouncementSeen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

