FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
FROM deps AS build
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
COPY . .
RUN npm run build
RUN npm run build:jobs && test -f dist/jobs/etf-score.js && test -f dist/jobs/eodhd-market-bars.js && test -f dist/scripts/select-universe.js && test -f dist/scripts/universe-change.js \
    && test -f dist/jobs/horizon-labels.js && test -f dist/jobs/reconcile.js && test -f dist/jobs/daily.js && test -f dist/jobs/prices.js && test -f dist/jobs/digest.js && test -f dist/jobs/weekly.js && test -f dist/jobs/portfolio.js \
    && test -f dist/jobs/collect.js && test -f dist/jobs/detect.js && test -f dist/jobs/retention.js && test -f dist/jobs/discovery.js && test -f dist/jobs/backfill.js && test -f dist/jobs/companyfacts.js && test -f dist/jobs/earnings-calendar.js && test -f dist/jobs/macro-calendar.js && test -f dist/jobs/master-refresh.js && test -f dist/jobs/thirteenf.js
RUN ./node_modules/.bin/esbuild scripts/migrate.ts --bundle --platform=node --format=cjs --target=node22 --packages=external --outfile=dist/migrate.js \
    && printf '%s\n' \
      'const { migrate } = require("./migrate.js");' \
      'const url = process.env.DATABASE_URL;' \
      'if (!url) throw new Error("DATABASE_URL is required");' \
      'migrate(url).catch((error) => { console.error(error); process.exitCode = 1; });' \
      > dist/migrate-runner.js
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN apk add --no-cache postgresql-client restic openssh-client
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/dist ./dist
COPY --from=build /app/migrations ./migrations
COPY --from=build /app/scanner/gate-db.mjs /app/scanner/run-scan.mjs /app/scanner/trading-calendar.mjs /app/scanner/validate.mjs ./scanner/
COPY --from=build /app/scanner/schema ./scanner/schema
RUN npm pkg set 'scripts.migrate=node dist/migrate-runner.js'
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
USER node
EXPOSE 3000
CMD ["node", "server.js"]
