# 드롭릿(brand.stmx.ai) 배포 이미지.
#
# Next standalone 출력을 쓰지 않고 node_modules 와 scripts 를 함께 넣는다. 상품 맞추기
# (demo:import-cafe24), QR 생성(codes:generate), 웹훅 등록(webhook:register), prisma db push 를
# 운영 DB(볼륨 안의 SQLite)를 상대로 컨테이너 안에서 돌려야 하기 때문이다.
FROM node:22-alpine AS base
# Prisma 엔진이 openssl 을 찾는다
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# 비밀 값은 이미지에 넣지 않는다. DATABASE_URL 도 실행할 때 compose 가 넣는다.
RUN npx prisma generate && npm run build && rm -rf .next/cache

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 --ingroup nodejs nextjs \
  && mkdir -p /data && chown nextjs:nodejs /data
COPY --from=builder --chown=nextjs:nodejs /app ./
USER nextjs
# 새 볼륨은 이 폴더의 소유자(1001)를 물려받는다
VOLUME /data
EXPOSE 8930
CMD ["node_modules/.bin/next", "start", "-p", "8930", "-H", "0.0.0.0"]
