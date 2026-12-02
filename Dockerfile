# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies for native modules
RUN apk add --no-cache python3 make g++ libc6-compat

# Copy package files
COPY package*.json ./

# Install dependencies (with native module compilation)
RUN npm ci

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Production stage
FROM node:20-alpine AS runner

WORKDIR /app

# Install runtime dependencies for native modules
RUN apk add --no-cache libc6-compat

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy package files
COPY package*.json ./

# Install production dependencies (with native modules from builder)
RUN npm ci --omit=dev

# Copy built files and native modules from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/@discordjs/opus ./node_modules/@discordjs/opus
COPY --from=builder /app/node_modules/@discordjs/voice ./node_modules/@discordjs/voice
COPY --from=builder /app/node_modules/opus ./node_modules/opus
COPY --from=builder /app/node_modules/node-addon-api ./node_modules/node-addon-api
COPY --from=builder /app/node_modules/bindings ./node_modules/bindings
COPY --from=builder /app/node_modules/prebuild-install ./node_modules/prebuild-install
COPY --from=builder /app/node_modules/npm-run-path ./node_modules/npm-run-path

# Copy dashboard static assets (not emitted by tsc)
COPY --from=builder /app/src/web/public ./dist/src/web/public

# Copy config template
COPY config/example.env ./config.example.env

# Create directories for data and logs (only these need write access)
RUN mkdir -p /app/data /app/logs && \
    chown -R nodejs:nodejs /app/data /app/logs

USER nodejs

EXPOSE 6655

ENV NODE_ENV=production

CMD ["node", "dist/src/bot/index.js"]