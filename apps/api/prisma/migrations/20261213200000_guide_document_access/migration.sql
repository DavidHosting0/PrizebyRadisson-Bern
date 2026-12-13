-- CreateTable
CREATE TABLE "GuideDocumentAccess" (
    "code" TEXT NOT NULL,
    "everyone" BOOLEAN NOT NULL DEFAULT false,
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuideDocumentAccess_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "GuideDocumentAccessRole" (
    "code" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "GuideDocumentAccessRole_pkey" PRIMARY KEY ("code","roleId")
);

-- CreateIndex
CREATE INDEX "GuideDocumentAccessRole_roleId_idx" ON "GuideDocumentAccessRole"("roleId");

-- AddForeignKey
ALTER TABLE "GuideDocumentAccessRole" ADD CONSTRAINT "GuideDocumentAccessRole_code_fkey" FOREIGN KEY ("code") REFERENCES "GuideDocumentAccess"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuideDocumentAccessRole" ADD CONSTRAINT "GuideDocumentAccessRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
