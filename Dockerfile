FROM node:22-bookworm-slim

WORKDIR /app

# Install dependencies first for better Docker layer caching
COPY package.json package-lock.json* bun.lock* ./
RUN npm install --no-audit --no-fund

# Copy application source and build frontend
COPY . .
RUN npm run build

# Ensure persistent SQLite data directory exists
RUN mkdir -p /data

ENV NODE_ENV=production
ENV PORT=8080
ENV SQLITE_DB_PATH=/data/labelsense.sqlite

EXPOSE 8080

CMD ["node", "--no-warnings=ExperimentalWarning", "server.ts"]
