FROM node:22-slim

WORKDIR /app

# Install dependencies (including vite & esbuild needed for production build)
COPY package.json ./
RUN npm install --include=dev --no-audit --no-fund

# Copy project source (excludes secrets, .env, node_modules, and android/ via .dockerignore)
COPY . .

# Build frontend dist/ and compile Express server.ts -> server.mjs
RUN npm run build && npm run build:server

ENV NODE_ENV=production
EXPOSE 3000

# Listens on 0.0.0.0:${PORT:-3000} (honors Railway/cloud PORT env var automatically)
CMD ["node", "server.mjs"]
