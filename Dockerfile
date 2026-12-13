FROM node:24-alpine AS client-build
WORKDIR /app
COPY client/package*.json ./client/
RUN npm install --prefix client
COPY client/ ./client/
RUN npm run build --prefix client

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY server/package*.json ./server/
RUN npm install --prefix server --omit=dev
COPY server/ ./server/
COPY --from=client-build /app/client/dist ./client/dist
EXPOSE 5000
CMD ["node", "server/src/index.js"]
