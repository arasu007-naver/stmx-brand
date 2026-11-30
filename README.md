brand 제공 기능 테스트 예제 모음 프로젝트

1. 상품 등록
2. 상품 등록 상태 모니터링 stream receiver
3. brand webhook 등록 및 webhook call 점검

자세한 설계는 [docs/SPEC.md](docs/SPEC.md)를 봅니다.

## 구성
- Next.js(App Router) 예제 앱: CSV 업로드 → 작업 진행(SSE, 폴링 폴백) → 웹훅 수신
- `mock-stmx/`: 유료 API·실 DB 없이 한 사이클을 시험하는 Mock STMX 서버 (기본 포트 4010)
- `sample-products.csv`: 샘플 25행 (업로드 화면에서도 내려받을 수 있음)

## 로컬 실행 (예제 + Mock)
```bash
npm i
cp .env.example .env      # 값을 채운다 (아래 표 참고)
npm run db:push           # SQLite DB 생성
npm run mock:stmx         # 터미널 1: Mock STMX (http://localhost:4010)
npm run dev               # 터미널 2: 예제 앱 (http://localhost:8930)
```
`.env` 예시 값(모두 더미):
```
STMX_API_BASE_URL=http://localhost:4010
STMX_API_KEY=stmx_live_local_dummy
STMX_WEBHOOK_SECRET=whsec_local_dummy
MOCK_STMX_WEBHOOK_SECRET=whsec_local_dummy
PUBLIC_BASE_URL=http://localhost:8930
DEMO_BASIC_AUTH_USER=demo
DEMO_BASIC_AUTH_PASSWORD=change-me
DATABASE_URL=file:./dev.db
```
1. 브라우저에서 `http://localhost:8930`을 열고 기본 인증으로 로그인합니다.
2. `/settings`에서 **등록**을 눌러 Mock에 웹훅 URL(`PUBLIC_BASE_URL/api/stmx-webhook`)을 등록합니다. 응답으로 받은 `webhook_secret`은 한 번만 표시되므로 `STMX_WEBHOOK_SECRET`에 넣고 서버를 재시작합니다. (Mock은 `MOCK_STMX_WEBHOOK_SECRET`이 있으면 그 값을 돌려줍니다.)
3. `/`에서 `sample-products.csv`를 올리면 `/jobs/<job_id>`로 이동해 진행 상황이 채팅 버블로 보입니다.

`.env`는 `.gitignore` 대상이며 커밋하지 않습니다. Mock에서 웹훅 첫 시도를 일부러 실패시키려면 `MOCK_STMX_FAIL_FIRST_WEBHOOK=1` 또는 접수 요청에 `?fail_webhook=1`을 줍니다.

## 로컬 vtron을 STMX로 쓰는 방법
Mock 대신 로컬에서 vtron을 띄운 경우 `STMX_API_BASE_URL`에 그 오리진(예: `http://localhost:3001`)을, `STMX_API_KEY`에 vtron이 발급한 `stmx_live_…` 키를 넣습니다. 이 저장소는 vtron 코드를 수정하지 않으며 vtron 로그인·세션을 쓰지 않습니다.

## 웹훅 URL 제한
- 공인 HTTPS 터널(ngrok 등)은 이 예제의 **범위 밖**입니다.
- 로컬 vtron과 운영 STMX는 localhost·사설 IP·http 웹훅 URL을 **거부**합니다(https 공개 주소만 허용). `http://localhost:<port>`는 **Mock만 허용**합니다. 따라서 웹훅 수신 점검은 Mock으로 합니다.

## 환경 변수
모두 서버 전용이며 `NEXT_PUBLIC_` 접두는 쓰지 않습니다.

| 이름 | 설명 |
| --- | --- |
| `STMX_API_BASE_URL` | STMX 오리진(끝 슬래시 없음) |
| `STMX_API_KEY` | `stmx_live_…` API 키 |
| `STMX_WEBHOOK_SECRET` | `whsec_…` 웹훅 서명 시크릿 (없으면 웹훅 수신 503) |
| `STMX_WEBHOOK_TOLERANCE_SEC` | 타임스탬프 허용 오차(초), 기본 30000 |
| `PUBLIC_BASE_URL` | 이 앱의 외부 접근 주소 (웹훅 등록 URL 생성용) |
| `DEMO_BASIC_AUTH_USER` / `DEMO_BASIC_AUTH_PASSWORD` | HTTP 기본 인증. 하나라도 비면 보호 경로 503 |
| `DATABASE_URL` | 예 `file:./dev.db` |
| `MOCK_STMX_PORT` | Mock 포트, 기본 4010 |
| `MOCK_STMX_API_KEY` | 없거나 `*`이면 `stmx_live_` 접두만 확인 |
| `MOCK_STMX_WEBHOOK_SECRET` | Mock 웹훅 서명 시크릿 (없으면 무작위) |
| `MOCK_STMX_ITEM_DELAY_MS` | 행 간격 고정(기본 500~2000ms 무작위) |
| `MOCK_STMX_FAIL_FIRST_WEBHOOK` | `1`이면 첫 웹훅 시도를 실패로 처리 |
| `MOCK_STMX_WEBHOOK_BACKOFF_MS` | Mock 웹훅 재시도 간격 고정 |
| `MOCK_STMX_STREAM_BUDGET_MS` | SSE 연결 시간 예산(초과 시 `timeout` 이벤트), 기본 270000 |
| `MOCK_STMX_STAGE_DELAY_MS` / `MOCK_STMX_STREAM_POLL_MS` / `MOCK_STMX_PING_MS` | 시험용: 단계 지연(기본 1000), 스트림 갱신 주기(기본 2000), ping 간격(기본 15000) |

## 테스트
```bash
npm test             # Vitest 단위·통합 (Mock만 사용, 외부 네트워크 없음)
npx playwright install chromium   # 처음 한 번
npm run test:e2e     # Playwright E2E (예제 앱 + Mock을 자동으로 띄움)
```

## 웹훅 수신 경로와 포트
- 웹훅 수신 경로는 `POST /api/stmx-webhook`입니다. 기존 `POST /api/webhooks/stmx`는 호환 별칭으로 남아 있으며 같은 처리를 합니다. 두 경로 모두 기본 인증 예외입니다.
- 서비스 포트는 8930입니다(`npm run dev`, `npm run start`). 주의: vtron의 product-crop 서비스 기본 주소(`PRODUCT_CROP_API_URL` 기본 `http://127.0.0.1:8930`)와 포트가 겹칩니다. 같은 머신에서 둘을 함께 띄우면 product-crop 쪽 포트나 `PRODUCT_CROP_API_URL`을 바꿔야 합니다.

## '쿨라 주식회사' 웹훅 등록
stmx-biz는 https 공개 주소만 받습니다. 따라서 `http://localhost:8930`으로는 Mock에만 등록할 수 있습니다.
1. stmx-biz 관리자가 /admin/api-mng에서 '쿨라 주식회사'에 발급한 `stmx_live_…` 키를 `STMX_API_KEY`에 넣습니다.
2. `STMX_API_BASE_URL`에 stmx-biz 오리진을 넣습니다.
3. `PUBLIC_BASE_URL`에 8930 포트로 띄운 stmx-brand의 공개 https 주소를 넣습니다.
4. `npm run webhook:register`(또는 `/settings`의 등록 버튼)를 실행합니다. 옵션: `-- --rotate`(시크릿 재발급), `-- --check`(조회만), `-- --delete`(삭제).
5. 출력된 `webhook_secret`을 `STMX_WEBHOOK_SECRET`에 넣고 서버를 재시작합니다.

대안: stmx-biz 관리자가 업체 상세 모달(BusinessDetailModal)에서 같은 URL(`<공개 https 주소>/api/stmx-webhook`)을 직접 입력하고, 표시되는 secret을 복사합니다.
