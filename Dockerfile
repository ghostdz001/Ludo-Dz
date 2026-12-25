# Ludo DZ — single-service production image (PWA frontend + game server).
# The server serves dist/ itself (server.ts serveStatic), so one container
# hosts the web app AND the Socket.IO realtime server on the same origin.
# See docs/DEPLOY.md (Arabic step-by-step for Render's free tier).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
# tsx (devDependency) runs the server at runtime — include dev deps.
RUN npm ci --include=dev
COPY server ./server
COPY src ./src
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production
EXPOSE 4000
CMD ["npm", "run", "server"]
