import type { Order, Product } from '@/types'

// Mock catalog for visual development ONLY. Replace with
// GET /api/products (public, paged) once the API layer is wired.
// Image URLs use picsum.photos placeholders — swap for real assets later.

export const MOCK_PRODUCTS: Product[] = [
  {
    id: 1,
    name: 'Aurora Wireless Headphones',
    description: 'Over-ear ANC headphones with 40h battery and USB-C fast charge.',
    price: 12999,
    stockQuantity: 24,
    category: 'Electronics',
    imageUrl: 'https://picsum.photos/seed/headphones/600/600',
  },
  {
    id: 2,
    name: 'Nomad Mechanical Keyboard',
    description: 'Hot-swappable 75% mechanical keyboard, gasket mount, PBT keycaps.',
    price: 8499,
    stockQuantity: 41,
    category: 'Electronics',
    imageUrl: 'https://picsum.photos/seed/keyboard/600/600',
  },
  {
    id: 3,
    name: 'Lumen Desk Lamp',
    description: 'Dimmable LED desk lamp with wireless charging base.',
    price: 3999,
    stockQuantity: 8,
    category: 'Home',
    imageUrl: 'https://picsum.photos/seed/lamp/600/600',
  },
  {
    id: 4,
    name: 'Atlas Travel Backpack',
    description: '40L carry-on backpack, laptop sleeve, water-resistant shell.',
    price: 5499,
    stockQuantity: 17,
    category: 'Fashion',
    imageUrl: 'https://picsum.photos/seed/backpack/600/600',
  },
  {
    id: 5,
    name: 'Pulse Smart Watch',
    description: 'AMOLED display, heart-rate + SpO2, 10-day battery.',
    price: 9999,
    stockQuantity: 33,
    category: 'Electronics',
    imageUrl: 'https://picsum.photos/seed/watch/600/600',
  },
  {
    id: 6,
    name: 'Ember Ceramic Mug Set',
    description: 'Set of 4 matte-finish stoneware mugs, dishwasher safe.',
    price: 1799,
    stockQuantity: 52,
    category: 'Home',
    imageUrl: 'https://picsum.photos/seed/mugs/600/600',
  },
  {
    id: 7,
    name: 'Stride Running Shoes',
    description: 'Lightweight knit runners with responsive foam midsole.',
    price: 6999,
    stockQuantity: 0,
    category: 'Fashion',
    imageUrl: 'https://picsum.photos/seed/shoes/600/600',
  },
  {
    id: 8,
    name: 'Orbit Bluetooth Speaker',
    description: '360° sound, IPX7 waterproof, 24h playtime.',
    price: 4999,
    stockQuantity: 29,
    category: 'Electronics',
    imageUrl: 'https://picsum.photos/seed/speaker/600/600',
  },
]

export const MOCK_CATEGORIES = ['All', 'Electronics', 'Home', 'Fashion']

export const MOCK_ORDERS: Order[] = [
  {
    id: 'ord_mock_1',
    userEmail: 'demo@example.com',
    status: 'DELIVERED',
    totalAmount: 12596,
    createdAt: '2026-12-01T10:00:00',
    updatedAt: '2026-12-05T14:30:00',
    items: [
      { productId: 3, productName: 'Lumen Desk Lamp', unitPrice: 3999, quantity: 1, subtotal: 3999 },
      { productId: 6, productName: 'Ember Ceramic Mug Set', unitPrice: 1799, quantity: 2, subtotal: 3598 },
      { productId: 8, productName: 'Orbit Bluetooth Speaker', unitPrice: 4999, quantity: 1, subtotal: 4999 },
    ],
  },
  {
    id: 'ord_mock_2',
    userEmail: 'demo@example.com',
    status: 'SHIPPED',
    totalAmount: 8499,
    createdAt: '2026-12-15T09:15:00',
    updatedAt: '2026-12-16T11:00:00',
    items: [
      { productId: 2, productName: 'Nomad Mechanical Keyboard', unitPrice: 8499, quantity: 1, subtotal: 8499 },
    ],
  },
]

export const MOCK_RECOMMENDATIONS: Product[] = MOCK_PRODUCTS.slice(0, 4)
