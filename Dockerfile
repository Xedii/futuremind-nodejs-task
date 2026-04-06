FROM node:22-alpine AS base

WORKDIR /app

FROM base AS dependencies

COPY package*.json ./
RUN npm ci

FROM dependencies AS development

COPY . .

CMD ["npm", "run", "start:dev"]

FROM dependencies AS build

COPY . .
RUN npm run build

FROM base AS production

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && apk add --no-cache su-exec

COPY --from=build /app/dist ./dist
RUN chown -R node:node /app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --retries=5 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/health/ready').then((res)=>process.exit(res.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["sh", "-c", "mkdir -p /app/storage && chown -R node:node /app/storage && exec su-exec node npm run start:prod:docker"]
