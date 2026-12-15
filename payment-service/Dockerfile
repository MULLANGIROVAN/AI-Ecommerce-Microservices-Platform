# ---- Dependencies stage ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# ---- Build stage: generate Prisma client ----
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate

# ---- Runtime stage ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
COPY --from=build /app/package*.json ./

EXPOSE 8085
# Apply pending migrations, then start the service.
# Requires DATABASE_URL (plus JWT_SECRET, provider keys, etc.) supplied at
# runtime via environment / docker-compose — see .env.example. Migrations
# run automatically on every container start; `migrate deploy` is a no-op
# when the database is already up to date.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
