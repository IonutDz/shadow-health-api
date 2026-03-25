# shadow-health-api

REST API middleware for ShadowHealth.

## Stack
- **Runtime:** Node.js
- **Framework:** Fastify
- **ORM:** Prisma
- **DB:** PostgreSQL (Supabase)
- **Auth:** JWT

## Structure
```
src/
├── routes/        # Route definitions
├── controllers/   # Request handlers
├── services/      # Business logic
├── middleware/    # Auth, validation, etc.
├── utils/         # Helpers
└── config/        # App config, env
prisma/
├── schema.prisma  # DB schema (migrated from Turso)
tests/
```

## Setup
```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run dev
```
