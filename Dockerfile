FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN sed -i 's/ bookworm-updates//g' /etc/apt/sources.list.d/debian.sources && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && apt-get clean
ENV DATABASE_URL=file:/data/bidora.db DATA_DIR=/data CHECKPOINT_DISABLE=1
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY backend/prisma/schema.prisma backend/prisma/
RUN npx prisma generate
FROM deps
COPY . .
RUN node blockchain/compile.js
RUN npm run build
CMD ["node","backend/server.js"]
