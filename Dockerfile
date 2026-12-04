# Stage 1: Install production dependencies
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# Stage 2: Minimal non-root runtime image
FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY package*.json server.js db.js ./
COPY public ./public

RUN chown -R node:node /app
USER node

EXPOSE 3000
CMD ["node", "server.js"]
