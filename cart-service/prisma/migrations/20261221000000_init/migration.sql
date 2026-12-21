-- CreateTable
CREATE TABLE "cart_items" (
    "id" TEXT NOT NULL,
    "userEmail" TEXT NOT NULL,
    "productId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_userEmail_productId_key" ON "cart_items"("userEmail", "productId");

-- CreateIndex
CREATE INDEX "cart_items_userEmail_idx" ON "cart_items"("userEmail");
