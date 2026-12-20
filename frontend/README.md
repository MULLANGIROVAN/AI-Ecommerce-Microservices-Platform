# AI Commerce — Frontend

React SPA for the AI E-Commerce Microservices Platform. Talks to the
backend **only through the API Gateway** (`VITE_API_BASE_URL`).

## Stack

React 19 · Vite · TypeScript · Tailwind CSS v4 · shadcn/ui-style
primitives · React Router 7 · Axios · React Context · React Hook Form ·
Zod · Lucide icons

## Setup

```bash
npm install
cp .env.example .env   # VITE_API_BASE_URL=http://localhost:8080
npm run dev            # http://localhost:5173
```

The backend must be running (at minimum: Eureka + API Gateway on :8080).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with HMR |
| `npm run build` | TypeScript check + production build → `dist/` |
| `npm run lint` | oxlint |
| `npm run preview` | Preview production build |

## Structure

```
src/
├── components/
│   ├── common/      Logo, SearchBar, CartButton, UserMenu, ProductCard,
│   │                Loading, ErrorState, SectionHeading
│   ├── layout/      Navbar, Footer
│   └── ui/          Button, Input (shadcn-style primitives)
├── context/         AuthContext (JWT), CartContext (localStorage)
├── data/mock.ts     Mock catalog/orders — visual development only
├── hooks/           useDebouncedValue
├── pages/           Home, Login, Register, Products, ProductDetails,
│                    Cart, Checkout, Orders, Profile, Admin, NotFound
├── routes/          AppRoutes (layout + route table)
├── services/api.ts  Axios instance: base URL, JWT interceptor,
│                    normalized error handling
├── types/           API contract types mirroring backend DTOs
└── utils/format.ts  Price/date formatting (INR)
```

## Phase status

- **Phase 1 (this commit):** UI foundation, routing, mock data, cart state,
  API client prepared for JWT. Auth/checkout/orders are placeholders.
- **Phase 2:** wire `/api/auth/*`, real catalog, profile, orders.
- **Phase 3:** order creation (Idempotency-Key), payment initiate/verify
  (Razorpay checkout.js when keys arrive), recommendations widgets.
- **Phase 4:** admin panel backed by real admin endpoints.

## Conventions

- All API calls go through `src/services/api.ts` — never hardcode URLs.
- JWT is attached automatically by the request interceptor from
  `localStorage["ecom.auth.token"]`.
- Mock data lives only in `src/data/mock.ts` — pages must not embed it.
