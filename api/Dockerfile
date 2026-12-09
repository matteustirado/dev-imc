FROM node:20-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json prisma.config* ./
RUN npm ci

COPY prisma ./prisma
RUN DATABASE_URL="mysql://build:build@localhost:3306/build" npx prisma generate

COPY src ./src

RUN chown -R node:node /app
USER node

ENV NODE_ENV=production
ENV PORT=3000
ENV TZ=America/Sao_Paulo

EXPOSE 3000

CMD ["node", "src/server.js"]