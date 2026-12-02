# Build stage
FROM node:20-bookworm AS builder

WORKDIR /app

# Install build dependencies for native modules
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*

# Copy package files
COPY package*.json ./

# Install dependencies (with native module compilation)
RUN npm ci

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Production stage
FROM node:20-bookworm-slim AS runner

WORKDIR /app

# Install runtime dependencies for native modules
RUN apt-get update && apt-get install -y libc6 && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -g 1001 nodejs && \
    useradd -u 1001 -g 1001 -m -s /bin/bash nodejs

# Copy ALL node_modules from builder (includes compiled native modules)
COPY --from=builder /app/node_modules ./node_modules

# Copy built files
COPY --from=builder /app/dist ./dist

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