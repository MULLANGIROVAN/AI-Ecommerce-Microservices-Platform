-- CreateTable
CREATE TABLE "wishlist_items" (
    "id" TEXT NOT NULL,
    "userEmail" TEXT NOT NULL,
    "productId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_items_userEmail_productId_key" ON "wishlist_items"("userEmail", "productId");

-- CreateIndex
CREATE INDEX "wishlist_items_userEmail_idx" ON "wishlist_items"("userEmail");
