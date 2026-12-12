# user-service

User profile microservice for the AI e-commerce platform. Built with
Node.js, Express, PostgreSQL and Prisma ORM.

Manages user **profile data only** — authentication (credentials, JWT
issuance) lives in `auth-service`. The link between the two services is
the user's email, taken from the verified JWT subject — never from the
request body.

## API

All endpoints require `Authorization: Bearer <JWT>` issued by auth-service.

| Method | Path              | Description                                   |
|--------|-------------------|-----------------------------------------------|
| POST   | /api/users/profile| Create profile (201)                          |
| GET    | /api/users/me     | Get own profile (200)                         |
| PUT    | /api/users/me     | Update own profile (200)                      |
| DELETE | /api/users/me     | Deactivate own profile — soft delete (204)    |
| GET    | /api/users/:id    | Get profile by id — full data for owner/ADMIN, public subset otherwise |

Profile fields: `fullName` (required), `phone`, `address`, `city`,
`state`, `country`, `postalCode`, `imageUrl`.

## Setup

```powershell
cd user-service
npm install
# create .env from .env.example and fill in real values
npx prisma migrate dev   # creates tables in ecommerce_user
npm start                # listens on :8083, registers with Eureka
npm test                 # run unit tests
```

## Environment variables

| Variable             | Purpose                                            |
|----------------------|----------------------------------------------------|
| PORT                 | HTTP port (default 8083)                           |
| DATABASE_URL         | PostgreSQL connection string                       |
| JWT_SECRET           | Same secret used by auth-service to sign JWTs      |
| EUREKA_HOST/PORT     | Eureka server location                             |
| EUREKA_INSTANCE_HOST/IP | Hostname/IP advertised to Eureka (set in Docker) |

## Project structure

```
user-service/
├── prisma/schema.prisma   # data model (single source of truth)
├── src/
│   ├── config/            # prisma client, eureka client
│   ├── controllers/       # thin HTTP handlers
│   ├── middleware/        # JWT auth, error handler
│   ├── routes/            # route definitions
│   ├── services/          # business logic
│   ├── app.js             # express app
│   └── server.js          # entry point
└── tests/                 # node:test unit tests
```
