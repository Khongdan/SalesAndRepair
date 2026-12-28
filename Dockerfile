# =====================================================================
# SALES & REPAIR — UNIFIED SINGLE APP IMAGE (Frontend + Backend)
# Stage 1: Build React/Vite frontend
# Stage 2: Express backend phục vụ đồng thời API, uploads và React SPA
# =====================================================================

FROM node:22-alpine AS frontend-build

WORKDIR /frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./

ARG VITE_BASE_PATH=/shop/
ENV VITE_BASE_PATH=$VITE_BASE_PATH

ARG VITE_API_BASE_URL=/shop/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm run build


FROM node:22-alpine AS app

WORKDIR /app

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/ ./
COPY --from=frontend-build /frontend/dist ./public/frontend

RUN mkdir -p /app/public/uploads

ENV NODE_ENV=production
ENV PORT=5000
ENV APP_BASE_PATH=/shop

EXPOSE 5000

CMD ["node", "src/server.js"]
