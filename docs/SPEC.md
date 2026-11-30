# STMX 브랜드 클라이언트 예제 앱 (stmx-brand)

## 배경과 목적
STMX는 브랜드(외부 업체)에 다음 흐름을 제공합니다.
- 상품 목록 CSV를 제출하면 `job_id`를 받습니다.
- 처리 상태를 실시간으로 받습니다(SSE).
- Style ID 추출이 끝나면 웹훅이 옵니다.

브랜드가 자기 서버에 그대로 붙여 볼 수 있도록, 이 흐름의 참고 구현을 stmx-brand 저장소 루트에 독립 Next.js 앱으로 만듭니다. 로컬에서 유료 API나 실 DB 없이 한 사이클을 시험할 수 있도록 STMX를 흉내 내는 Mock 서버도 같은 저장소에 둡니다.

현재 저장소에는 `README.md`(3줄: 상품 등록 / 상태 모니터링 stream receiver / webhook 등록·점검)만 있습니다. `docs/COMPONENTS.md`는 없습니다.

STMX 계약의 출처는 vtron HEAD `851f70a4`의 코드입니다. 예전 초안(`/v1/style-id/batches`, `style_id_job`)은 따르지 않습니다. vtron 코드는 고치지 않고 vtron 로그인·세션도 쓰지 않습니다.

## 범위
### 하는 것
- 저장소 루트에 둘 것
  - Next.js(App Router) + TypeScript 앱, Node.js 20+, npm
  - Prisma + SQLite
  - `.env.example`
  - `.gitignore`(`.env*`는 무시하고 `!.env.example`만 예외, `*.db` 무시)
  - README
- `src/middleware.ts`: HTTP 기본 인증으로 앱 접근을 막습니다.
- 업로드 페이지 `/`와 서버 프록시 `POST /api/stmx/jobs`
- 작업 페이지 `/jobs/[jobId]`와 서버 라우트
  - SSE 중계 `GET /api/stmx/jobs/[jobId]/stream`
  - 폴링·결과 CSV `GET /api/stmx/jobs/[jobId]`
- 웹훅 수신 `POST /api/stmx-webhook`(별칭 `/api/webhooks/stmx`): 서명 검증, 타임스탬프 창, 멱등 처리, DB 저장, 스트림 푸시
- 설정 페이지 `/settings`와 웹훅 등록 프록시 `GET|PUT|DELETE /api/stmx/webhook`
- Mock STMX 서버 `mock-stmx/` (`npm run mock:stmx`, 기본 포트 4010)
- `sample-products.csv`를 저장소 루트에 두고 업로드 화면에서 내려받을 수 있게 합니다.
- 단위 테스트와 통합/E2E 테스트(Mock만 사용)
- 이 스펙 문서를 `docs/SPEC.md`로 복사하고 README가 가리키게 합니다.

### 하지 않는 것
- vtron 저장소 수정 전부: 페이지, 라우트, `proxy.ts`, `/trend-track`
- 점수 엔진·프롬프트·파트너 API 계약·`webhookUrlProblem` 변경
- vtron(Supabase) 로그인·세션 재사용, 회원 표·세션 쿠키·로그인 화면
- 브랜드 포털 기능(청구, 캠페인, 크리에이터 검색)
- 동기 단건 API `POST /api/v1/style-id` 예제
- JSON 입력(`application/json`) 업로드 UI
- 공인 HTTPS 터널, 실 STMX·유료 Vision 호출, 실 이미지 다운로드
- `Idempotency-Key` 헤더 사용

## 변경할 동작

### 1. 디렉터리 구조
```
README.md  docs/SPEC.md  .env.example  .gitignore  package.json
prisma/schema.prisma  sample-products.csv
mock-stmx/server.ts  mock-stmx/sign.ts  mock-stmx/csv.ts
src/middleware.ts
src/app/page.tsx                          # 업로드
src/app/jobs/[jobId]/page.tsx             # 스트림 UI
src/app/settings/page.tsx                 # 웹훅 등록
src/app/sample-products.csv/route.ts      # 샘플 다운로드(루트 파일을 읽어 text/csv로 응답)
src/app/api/stmx/jobs/route.ts
src/app/api/stmx/jobs/[jobId]/route.ts
src/app/api/stmx/jobs/[jobId]/stream/route.ts
src/app/api/stmx/webhook/route.ts
src/app/api/stmx-webhook/route.ts
src/app/api/webhooks/stmx/route.ts (별칭)
src/lib/webhook-handler.ts
scripts/register-webhook.ts (npm run webhook:register)
src/lib/stmx-client.ts      # 서버 전용(import 'server-only')
src/lib/webhook-verify.ts   # 서명·타임스탬프 창(순수 함수)
src/lib/csv-validate.ts     # 클라이언트·서버 공통 선행 검사(순수 함수)
src/lib/basic-auth.ts       # 기본 인증 판정(순수 함수, Edge 호환)
src/lib/job-events.ts       # 프로세스 내 pub/sub(webhook_received 푸시)
src/lib/db.ts
test/...
```

### 2. 환경 변수
모두 서버 전용이고 `NEXT_PUBLIC_` 접두는 쓰지 않습니다. `.env.example`에는 이름과 주석만 둡니다.

예제 앱:
- `STMX_API_BASE_URL`: 끝 슬래시 없는 STMX 오리진
- `STMX_API_KEY`: `stmx_live_…`
- `STMX_WEBHOOK_SECRET`: `whsec_…`
- `STMX_WEBHOOK_TOLERANCE_SEC`: 기본 30000
- `PUBLIC_BASE_URL`
- `DEMO_BASIC_AUTH_USER`, `DEMO_BASIC_AUTH_PASSWORD`
- `DATABASE_URL`: 예 `file:./dev.db`

Mock:
- `MOCK_STMX_PORT`: 기본 4010
- `MOCK_STMX_API_KEY`: 없거나 `*`이면 `stmx_live_` 접두만 확인합니다.
- `MOCK_STMX_WEBHOOK_SECRET`
- 시험용 선택 변수
  - `MOCK_STMX_ITEM_DELAY_MS`: 행 간격. 기본은 500~2000ms 무작위이고, 값을 주면 그 값으로 고정합니다.
  - `MOCK_STMX_FAIL_FIRST_WEBHOOK=1`: 첫 웹훅 시도를 실패로 간주합니다.
  - `MOCK_STMX_WEBHOOK_BACKOFF_MS`: Mock 재시도 간격. 기본은 STMX와 같은 1분→5분→15분→1시간→3시간이고, 값을 주면 그 값으로 고정합니다.

### 3. 접근 제어 (`src/middleware.ts`)
- 보호 대상은 모든 페이지, `/api/stmx/*`, `/sample-products.csv`입니다. 예외는 `/api/stmx-webhook`, 별칭 `/api/webhooks/stmx`와 `_next/static`·`_next/image`·`favicon.ico`뿐입니다.
- `Authorization: Basic …`을 디코드해 `DEMO_BASIC_AUTH_USER`·`DEMO_BASIC_AUTH_PASSWORD`와 비교합니다.
  - 비교는 상수 시간으로 합니다. Edge 런타임이므로 길이를 맞춘 바이트 XOR 누적 비교를 씁니다.
  - 실패하면 401과 `WWW-Authenticate: Basic realm="stmx-brand-demo"`를 돌려줍니다.
- 두 변수 중 하나라도 비어 있으면 보호 경로 전부 503입니다. 로그에는 `basic auth not configured`만 남깁니다. 개발 모드에서도 같습니다.
- 판정 로직은 `src/lib/basic-auth.ts`의 순수 함수 `checkBasicAuth(header, user, pass) => 'ok' | 'unauthorized' | 'not_configured'`로 두어 단위 테스트합니다.

### 4. STMX 클라이언트 (`src/lib/stmx-client.ts`, 서버 전용)
- 모든 호출은 `STMX_API_BASE_URL + 경로`로만 보내고 `Authorization: Bearer ${STMX_API_KEY}`를 붙입니다.
- 경로는 `/api/v1/` 접두로 시작하는 상대 경로만 받습니다. 절대 URL을 넘기면 예외를 던집니다(SSRF 방지).
- 응답의 `status_url`·`stream_url`·`result_url`은 상대 경로이므로 BASE를 앞에 붙여 씁니다.
- 키는 로그·오류 메시지에 넣지 않습니다.

### 5. CSV 선행 검사 (`src/lib/csv-validate.ts`)
`validateCsv(file: { name, size, text })`가 `{ ok: true, rows } | { ok: false, error }`를 돌려줍니다.

검사 규칙:
- 확장자는 `.csv`(대소문자 무시)여야 합니다.
- `size`가 10MB(10 * 1024 * 1024 바이트)를 넘으면 거부합니다.
- UTF-8로 읽고 선두 BOM을 제거합니다.
- 따옴표 인용(RFC 4180), CRLF/LF를 처리하는 파서로 행을 셉니다.
- 첫 줄은 머리글입니다. 머리글은 trim 후 소문자로 맞춥니다.
- 머리글에 `image_url`·`original_image_url`·`상품이미지url`·`이미지url`·`product` 중 하나가 없으면 거부합니다.
- 데이터 행이 0개이거나 1000개를 넘으면(헤더 제외, 빈 줄 제외) 거부합니다.
- 오류 문구는 한국어입니다.

같은 함수를 업로드 페이지(클라이언트)와 `POST /api/stmx/jobs`(서버)가 함께 씁니다. 행 단위 상세 검증(URL 사설 IP 등)은 STMX에 맡깁니다.

### 6. 업로드 흐름 (`/`, `POST /api/stmx/jobs`)
- 페이지 구성: 파일 선택, 선행 검사 결과 표시, 업로드 버튼, `/sample-products.csv` 다운로드 링크, 최근 작업 목록(로컬 DB의 Job 최근 20개와 `/jobs/{id}` 링크).
- 선행 검사에 실패하면 요청을 보내지 않고 오류를 표시합니다.
- 브라우저는 `multipart/form-data` 필드 `csv`로 예제 서버 `POST /api/stmx/jobs`에만 보냅니다.
- 서버 라우트 처리 순서
  1. 선행 검사를 다시 합니다. 실패하면 400 `{ ok:false, error }`, 10MB 초과는 413입니다.
  2. 원본 파일명을 유지해 새 FormData 필드 `csv`로 STMX `POST /api/v1/style-id/jobs`에 전달합니다.
  3. 202를 받으면 DB에 Job을 upsert합니다(`id=job_id`, `status`, `total`, `webhook`). 그런 다음 STMX 응답 JSON을 202로 그대로 돌려줍니다.
  4. STMX가 4xx를 돌려주면 그 상태 코드와 본문을 그대로 돌려주고 Job을 만들지 않습니다.
  5. STMX 5xx·네트워크 오류는 502 `{ ok:false, error:"잠시 후 다시 시도해 주세요.", request_id? }`입니다.
- 업로드 파일은 디스크에 저장하지 않습니다(메모리만).
- 클라이언트는 202를 받으면 `/jobs/{job_id}`로 이동합니다. 4xx면 `error`를, 5xx면 '잠시 후 다시 시도'와 `request_id`를 표시합니다.

### 7. 작업 페이지 (`/jobs/[jobId]`)
**화면 구성**
- 상단: 상태 배지(`job.status`)와 진행 막대(`(done+failed)/total`)
- 본문: 채팅형 버블 목록. 새 버블은 아래에 붙고 자동 스크롤됩니다.
- 하단: 행 오류 목록(실패한 item의 `ref`/`#seq`와 `error`)
- 종결 후: 결과 CSV 다운로드 버튼(`/api/stmx/jobs/{jobId}?format=csv`)

**전송: SSE 기본**
- `EventSource('/api/stmx/jobs/{jobId}/stream')`로 연결하고 named event `job`·`item`·`done`·`timeout`·`webhook_received`를 듣습니다.
- 클라이언트는 화면에 그린 `seq` 집합을 유지합니다. 같은 `seq`의 item은 다시 그리지 않습니다.
- 마지막으로 받은 item의 `id`(finished_at)를 기억합니다.
- `timeout`을 받으면:
  1. '재연결 중' 시스템 버블을 하나 표시합니다.
  2. 현재 EventSource를 닫습니다.
  3. `/api/stmx/jobs/{jobId}/stream?last_event_id=<마지막 id>`로 새로 연결합니다.
- 브라우저 자동 재연결도 `Last-Event-ID` 헤더를 보냅니다. 중계 라우트는 헤더와 쿼리를 둘 다 받습니다.
- SSE 오류(onerror)가 연속 3회 나거나 연결 자체가 실패하면(예: 4xx 응답) SSE를 닫고 폴링으로 바꿉니다.

**전송: 폴링 폴백**
- `GET /api/stmx/jobs/{jobId}?offset=<받은 item 수>&limit=500`을 호출합니다.
- 간격은 2초에서 시작해 응답마다 2초씩 늘리고 최대 10초입니다.
- 이미 본 `seq`는 건너뜁니다. 응답 `job`으로 진행 막대를 갱신합니다.
- `job.finished_at`이 있으면 멈추고 완료 버블을 그립니다. 집계는 `job.done`·`job.failed`·`job.total`과, 받은 item으로 계산한 `style_id_count`입니다.

**버블 규칙**
- `job`(queued/priming/running): 시스템 버블에 상태와 `done/failed/pending/total`을 적고 진행 막대를 갱신합니다.
- `item` `done`: 상품 버블
  - `ref`(없으면 `#seq`), 대표 `style_id`
  - `style_ids`가 2개 이상이면 후보 전부
  - `candidates[].style.name`이 있으면 유형명. `definition`은 `<details>`로 접어 둡니다.
- `item` `failed`: 오류 버블에 `ref`와 `error`를 적고 행 오류 목록에 누적합니다.
- `done`: 완료 버블에 `status`·`style_id_count`·`error_count`·`total`을 적고 스트림을 닫습니다.
- `webhook_received`
  - 아직 `done`을 보지 않았다면 'STMX 웹훅을 수신했습니다'와 집계를 표시합니다.
  - 이미 `done`을 봤다면 완료 배너를 다시 띄우지 않고 '웹훅 수신: <시각>'만 표시합니다.
- `: ping` 주석은 무시합니다.
- 종결 상태(`done`/`partial`/`failed`)가 되면 SSE와 폴링을 모두 멈춥니다.
- 페이지를 열 때 DB에 `webhookReceivedAt`이 있으면 웹훅 수신 시각을 함께 표시합니다. 서버 컴포넌트가 DB에서 읽습니다.
- 화면에는 공개 필드만 렌더합니다: `seq, ref, status, prime_group, style_id, style_ids, candidates(style_id, style.name/sub_title/definition), axes 글자, error, elapsed_ms, finished_at`. 그 밖의 필드(관찰 원문, 점수, 프롬프트, 이미지 경로 등)는 받아도 렌더·저장하지 않습니다.

### 8. SSE 중계 (`GET /api/stmx/jobs/[jobId]/stream`)
- `runtime='nodejs'`, `dynamic='force-dynamic'`입니다.
- `jobId`가 UUID가 아니면 404입니다.
- STMX `GET /api/v1/job-stream/{jobId}`를 호출할 때 붙이는 것: Bearer, 그리고 들어온 `Last-Event-ID` 헤더 또는 `last_event_id` 쿼리를 `Last-Event-ID` 헤더로.
- STMX가 200 `text/event-stream`이 아니면 그 상태 코드와 JSON 본문을 그대로 돌려줍니다(404/401/403 등).
- 정상이면 응답 헤더를 STMX와 같게 둡니다: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`.
- STMX 바이트는 변형 없이 그대로 흘립니다.
- 같은 응답 스트림에 `job-events`의 해당 jobId 구독을 합칩니다. 웹훅이 오면 이벤트 경계(빈 줄) 사이에 아래 블록을 끼워 넣습니다.
  ```
  event: webhook_received
  data: {...}
  
  ```
  - STMX 청크를 줄 단위로 버퍼링해 `\n\n` 경계 뒤에만 삽입합니다.
- STMX 스트림이 끝나면(`done` 뒤 종료) 응답도 닫고 구독을 해제합니다. 클라이언트가 끊으면(`request.signal` abort) 상류 fetch를 abort하고 구독을 해제합니다.
- 중계 로그에 키·이벤트 본문을 남기지 않습니다.

### 9. 작업 조회 프록시 (`GET /api/stmx/jobs/[jobId]`)
- 쿼리 `offset`·`limit`·`status`·`format`을 STMX `GET /api/v1/style-id/jobs/{jobId}`에 그대로 넘깁니다.
- `format=csv`이면 STMX의 CSV 본문과 Content-Type을 그대로 전달합니다. `Content-Disposition: attachment; filename="style-id-<jobId>.csv"`를 붙입니다.
- JSON이면 STMX 응답을 그대로 돌려주되, 최상위에 로컬 필드 `local: { webhook_received_at: string|null }`를 더합니다.
- 상태 코드는 STMX 그대로입니다. 5xx·네트워크 오류는 502입니다.
- JSON 응답에 item이 있으면 DB JobItem에 공개 필드만 upsert하고 Job 수치를 갱신합니다.

### 10. 웹훅 수신 (`POST /api/stmx-webhook`, 별칭 `/api/webhooks/stmx`)
- `runtime='nodejs'`이고 기본 인증 대상이 아닙니다.

처리 순서:
1. `STMX_WEBHOOK_SECRET`이 없으면 503 `{ ok:false, error:"webhook secret not configured" }`이고, 로그도 이 문구만 남깁니다.
2. `await req.text()`로 raw body를 읽습니다. 검증 전에는 JSON을 파싱하거나 재직렬화하지 않습니다.
3. `verifyWebhook({ secret, timestamp, signature, rawBody, nowSec, toleranceSec })`로 검사합니다.
   - `X-STMX-Signature`가 없거나, `sha256=` + 64 hex 형식이 아니거나, `HMAC-SHA256(secret, `${timestamp}.${rawBody}`)` hex와 timing-safe 비교(`crypto.timingSafeEqual`, 길이가 다르면 즉시 불일치)로 불일치하면 401입니다.
   - `X-STMX-Timestamp`가 없거나 정수가 아니거나 `|now - ts| > STMX_WEBHOOK_TOLERANCE_SEC`(기본 30000)이면 401입니다. 경계값(정확히 tolerance)은 허용합니다.
   - 실패 로그에는 사유 코드만 남기고 시크릿·서명 값은 남기지 않습니다.
4. JSON을 파싱합니다. 파싱이 실패하거나 `event !== 'style_id.job.finished'`이거나 `job_id`가 UUID가 아니면 400입니다.
5. 멱등 키는 `(job_id, event, finished_at)`입니다. `X-STMX-Delivery`는 감사용으로만 저장하고 키로 쓰지 않습니다.
   - DB에 같은 키의 WebhookEvent가 있으면 저장하지 않고 즉시 200 `{ ok:true, duplicate:true }`입니다.
6. 없으면 즉시 200 `{ ok:true }`를 돌려줍니다(2초 이내). 나머지 작업은 `next/server`의 `after()`로 비동기로 합니다.
   - Job을 upsert합니다(없으면 body로 생성). `status`·`total`·`styleIdCount`·`errorCount`·`createdAt`·`finishedAt`·`webhookReceivedAt=now`를 씁니다.
   - WebhookEvent를 생성합니다(payload = 요약 body JSON 문자열, deliveryId). unique 충돌이면 조용히 무시합니다(경쟁 시 중복 방지).
   - `result_url`을 검사합니다. `/api/v1/style-id/jobs/<같은 job_id>` 형태(상대 경로, 또는 STMX_API_BASE_URL과 같은 오리진)만 허용합니다.
   - 허용되면 Bearer로 조회합니다. offset을 늘려 가며 limit=500으로 전부 받아 JobItem에 공개 필드만 upsert합니다. 허용되지 않으면 조회하지 않습니다.
   - `job-events.publish(job_id, { type:'webhook_received', job_id, status, total, style_id_count, error_count, finished_at, received_at })`를 호출합니다.
7. `finished_at`이 다른 두 번째 완료(resume 후)는 새 WebhookEvent로 저장합니다.

### 11. 웹훅 등록 (`/settings`, `/api/stmx/webhook`)
- `/api/stmx/webhook`은 GET·PUT·DELETE를 STMX `/api/v1/webhook`에 Bearer로 중계합니다.
- PUT 본문 `{ rotate_secret?: boolean }`을 받으면 서버가 `webhook_url = PUBLIC_BASE_URL + '/api/stmx-webhook'`로 채워 보냅니다. `PUBLIC_BASE_URL`이 없으면 400입니다.
- 설정 페이지 표시 내용
  - 현재 `webhook_url`과 `has_secret`
  - 등록/시크릿 교체/삭제 버튼
  - PUT 응답의 `webhook_secret`은 이 응답 직후 한 번만 화면에 보여 주고 '`STMX_WEBHOOK_SECRET`에 넣고 서버를 재시작하세요'라고 안내합니다.
- 시크릿은 디스크·DB·로그에 저장하지 않습니다.
- STMX 400 오류(예: localhost 거부)는 `error`를 그대로 보여 줍니다.

### 12. 데이터 모델 (`prisma/schema.prisma`, SQLite)
요구사항 §11의 모델 Job / JobItem / WebhookEvent를 그대로 씁니다.
- `WebhookEvent`에 `@@unique([jobId, event, finishedAt])`를 둡니다.
- `JobItem`의 기본 키는 `@@id([jobId, seq])`입니다.
- `styleIds`는 JSON 배열 문자열, `axes`는 글자만 담은 JSON 객체 문자열입니다.
- 후보 유형명을 저장하려면 `candidates` 열(JSON: `[{style_id, name}]`)을 추가로 둡니다. definition 전문은 저장하지 않습니다.
- `npm run db:push`(prisma db push)로 로컬 DB를 만듭니다.

### 13. Mock STMX (`mock-stmx/server.ts`)
Node HTTP 서버(또는 경량 프레임워크)입니다. tsx로 실행합니다(`npm run mock:stmx`). 상태는 메모리에만 둡니다.

**인증**
- 모든 `/api/v1/*`는 Bearer를 검사합니다.
  - `MOCK_STMX_API_KEY`가 있고 `*`이 아니면 정확히 일치해야 합니다.
  - 그 밖에는 `stmx_live_` 접두만 봅니다.
- 실패하면 401 `{ request_id, ok:false, error }`입니다.

**경로와 스키마** (§API 계약과 동일)
- `GET /api/v1/me`
- `POST /api/v1/style-id/jobs`: multipart 필드 `csv`|`file`, 또는 `text/csv`
  - 10MB 초과는 413입니다.
  - 한글/영문 별칭으로 머리글을 정규화합니다. 이미지 열이 없으면 400(`CSV 1행: …` 형태)입니다.
  - 각 행의 `image_url`이 `http(s)` URL 형식이 아니거나, localhost·사설 IP·자격 증명 포함이면 400 `CSV <n>행: …`이고 작업 전체를 거부합니다.
  - 데이터 0행은 400, 1000행 초과는 413 `한 번에 1000개까지 받습니다 (n개).`입니다.
  - 그 밖의 Content-Type은 415입니다.
- `GET /api/v1/style-id/jobs?limit=`
- `GET /api/v1/style-id/jobs/:id`: offset/limit/status/`format=csv`. 없는 id·UUID가 아님은 404 `작업을 찾을 수 없습니다.`입니다.
- `GET /api/v1/job-stream/:id`: SSE, `retry: 3000`, 연결 직후 순서, 2초 갱신, 15초 무소식 시 `: ping`, `Last-Event-ID` 처리
- `GET|PUT|DELETE /api/v1/webhook`
  - Mock만 `https://` 외에 `http://localhost[:port]`와 `http://127.0.0.1[:port]`를 허용합니다. 그 밖의 http나 사설 IP는 400입니다.
  - 처음 PUT이거나 `rotate_secret`이면 `MOCK_STMX_WEBHOOK_SECRET`(없으면 무작위 `whsec_`+hex64)을 돌려줍니다.

**동작**
1. 접수하면 `queued`입니다. 약 1초 뒤 `priming`(item은 `prime` 상태), 다시 약 1초 뒤 `running`이 됩니다.
2. 행마다 `MOCK_STMX_ITEM_DELAY_MS` 간격(기본 500~2000ms 무작위)으로 결과를 만듭니다.
   - 결정적 규칙: `seq % 7 === 0`인 행은 `failed`이고 `error:"이미지를 불러오지 못했습니다."`, `prime_group:'not_found'`입니다.
   - 나머지는 `done`, `prime_group:'found'`입니다.
   - `style_id`는 고정 샘플 목록(예: `ECSM`, `ICSR`, `ETDM`, `ITCR`)에서 seq로 고릅니다. 일부 행은 `style_ids` 후보를 2개 둡니다.
   - `candidates[].style`은 고정 샘플 이름 또는 `null`입니다.
   - 실 엔진·이미지 다운로드는 하지 않습니다.
3. 모든 행이 끝나면 `finished_at`을 기록합니다. 상태는 failed가 0이면 `done`, 일부면 `partial`, 전부면 `failed`입니다.
4. 웹훅 URL이 등록되어 있으면 운영과 같은 방식으로 POST합니다.
   - 헤더: `Content-Type: application/json`, `User-Agent: STMX-Webhook/1`, `X-STMX-Event`, 매 시도 새 UUID `X-STMX-Delivery`, `X-STMX-Timestamp`, `X-STMX-Signature: sha256=<HMAC-SHA256(secret, ts + '.' + body) hex>`
   - 서명 함수는 `mock-stmx/sign.ts`의 `signWebhook`입니다.
   - 타임아웃 10초, `redirect:'manual'`입니다.
   - 2xx가 아니면 최대 6회까지 재시도합니다. 백오프는 1분/5분/15분/1시간/3시간 ±10%이고, `MOCK_STMX_WEBHOOK_BACKOFF_MS`가 있으면 그 값입니다.
   - `MOCK_STMX_FAIL_FIRST_WEBHOOK=1`이거나 접수 요청 쿼리 `?fail_webhook=1`이면 첫 시도를 보내지 않고 실패로 기록한 뒤 재시도합니다.
5. SSE `done`과 웹훅 body의 `style_id_count`·`error_count`는 jobSummary 규칙으로 셉니다.
   - `style_id_count`: `done`이면서 빈 문자열이 아닌 style_id가 있는 수
   - `error_count`: `failed` 수

### 14. 샘플 CSV
저장소 루트 `sample-products.csv`는 카드 부록 B와 바이트 단위로 같은 내용입니다. 선두 UTF-8 BOM과 25개 데이터 행을 포함합니다.

`GET /sample-products.csv`(기본 인증 필요)가 이 파일을 다음 헤더로 돌려줍니다.
- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="sample-products.csv"`

### 15. README
기존 3줄(예제 목록)을 유지하고 확장합니다. 적을 내용:
- 로컬 실행 순서: `npm i`, `.env` 작성, `npm run db:push`, `npm run mock:stmx`, `npm run dev`, Mock에 웹훅 등록
- 로컬 vtron을 `STMX_API_BASE_URL`로 쓰는 방법
- 환경 변수 이름 표
- 공인 HTTPS 터널은 범위 밖이라는 점
- 로컬 vtron·운영 STMX는 localhost·사설 IP·http 웹훅 URL을 거부하고 Mock만 허용한다는 점
- 테스트 실행 방법
- `docs/SPEC.md` 링크

### 16. 테스트
Vitest로 단위·통합 테스트를, Playwright로 브라우저 E2E를 작성합니다. `npm test`, `npm run test:e2e` 스크립트를 둡니다. 모든 테스트는 Mock만 쓰고 외부 네트워크를 호출하지 않습니다.

## API 계약
다른 프로젝트 코드를 바꾸지 않습니다. 이 앱이 호출하는 STMX(vtron, Mock 동일) 계약은 아래를 그대로 따릅니다.

### 공통
- 인증은 `Authorization: Bearer stmx_live_…`입니다. 401(없음·형식·폐기), 403(정지).
- 오류 본문은 `{ request_id, ok:false, error }`입니다.
- `job_id`는 UUID이고 `request_id`와 같습니다.

### POST /api/v1/style-id/jobs
- 요청: `multipart/form-data`(필드 `csv` 또는 `file`) 또는 `text/csv`
- 202 응답:
  ```
  { request_id, ok:true, job_id, status:"queued", total, max_items:1000,
    status_url:"/api/v1/style-id/jobs/<id>", stream_url:"/api/v1/job-stream/<id>", webhook:boolean }
  ```
- 오류: 400·413·415. 한 행이라도 틀리면 작업 전체를 거부합니다.

### GET /api/v1/style-id/jobs/{id}
- 쿼리: `offset`(0), `limit`(100, 최대 500), `status`, `format=csv`
- 응답: `{ request_id, job: jobView, items: itemView[] }`
  - `jobView = { job_id, status: queued|priming|running|done|partial|failed, total, done, failed, pending, created_at, finished_at|null }`
  - `itemView` 공개 필드: `seq, ref, status(prime|queued|running|done|failed), prime_group(found|not_found|no_product), style_id|null, style_ids[], candidates[{style_id, style:{name,sub_title,definition}|null}], axes?, error?, elapsed_ms, finished_at`
- CSV 열: `seq,ref,status,prime_group,prime_target,style_id,candidates,error`
- 404: `작업을 찾을 수 없습니다.`

### GET /api/v1/style-id/jobs?limit=
- 기본 20, 최대 100
- 응답: `{ request_id, jobs: jobView[] }`

### GET /api/v1/job-stream/{id}
- 헤더: Bearer, 선택 `Last-Event-ID`(또는 `?last_event_id=`)
- 첫 줄은 `retry: 3000`입니다.

이벤트:
- `job`: id 없음, data는 jobView
- `item`: `id:`는 `finished_at`, data는 itemView
- `done`: data는 `{ job_id, status, total, style_id_count, error_count, finished_at }`. 이어서 연결을 종료합니다.
- `timeout`: data는 `{ "reconnect": true }`
- 주석 `: ping`

`Last-Event-ID`를 주면 `finished_at >=` 그 값인 item부터 다시 보냅니다. 따라서 경계의 item이 중복될 수 있고, 클라이언트가 `seq`로 거릅니다.

### GET|PUT|DELETE /api/v1/webhook
- GET 응답: `{ request_id, webhook_url, has_secret }`
- PUT 요청: `{ webhook_url, rotate_secret? }`. 응답: `{ request_id, webhook_url, webhook_secret }`
- DELETE 응답: `{ request_id, ok:true }`
- 실 STMX는 https만, 2048자 이하, localhost·사설 IP 불가(400)입니다.

### 웹훅 POST (STMX → 이 앱 `POST /api/stmx-webhook`)
- 헤더: `Content-Type: application/json`, `User-Agent: STMX-Webhook/1`, `X-STMX-Event: style_id.job.finished`, `X-STMX-Delivery: <uuid, 시도마다 새 값>`, `X-STMX-Timestamp: <unix sec>`, `X-STMX-Signature: sha256=<hex(HMAC-SHA256(secret, ts + '.' + rawBody))>`
- body:
  ```
  { event:"style_id.job.finished", job_id, status: done|partial|failed, total, style_id_count, error_count,
    created_at, finished_at, result_url:"/api/v1/style-id/jobs/<id>", stream_url:"/api/v1/job-stream/<id>" }
  ```
- 응답 규칙(이 앱)
  - 200: 처리했거나 중복
  - 401: 서명·타임스탬프 오류
  - 400: 스키마 오류
  - 503: 시크릿 미설정
- STMX 재시도는 최대 6회, 1분→5분→15분→1시간→3시간 ±10%입니다.

### 이 앱 내부 라우트 (브라우저 ↔ 예제 서버, 기본 인증 필요)
- `POST /api/stmx/jobs`
  - 요청: multipart 필드 `csv`
  - 응답: STMX 202 본문 그대로. 선행 검사 실패는 400/413 `{ok:false,error}`, STMX 4xx는 그대로, 5xx·네트워크는 502.
- `GET /api/stmx/jobs/{jobId}`
  - 쿼리: STMX 조회와 같습니다.
  - 응답: STMX JSON + `local:{webhook_received_at}`. `format=csv`이면 CSV 첨부입니다.
- `GET /api/stmx/jobs/{jobId}/stream`: STMX SSE 바이트 그대로 + 내부 이벤트
  ```
  event: webhook_received
  data: { type:"webhook_received", job_id, status, total, style_id_count, error_count, finished_at, received_at }
  ```
- `GET|PUT|DELETE /api/stmx/webhook`
  - PUT 요청: `{ rotate_secret? }`. URL은 서버가 `PUBLIC_BASE_URL + /api/stmx-webhook`로 채웁니다.
- `GET /sample-products.csv`

## 수용 기준

### 저장소·설정
1. 저장소 루트에 `package.json`(Next.js App Router + TypeScript, Node 20+)이 있습니다. `npm run dev`, `npm run build`, `npm run mock:stmx`, `npm run db:push`, `npm test`, `npm run test:e2e` 스크립트가 있습니다.
2. 다음 파일이 있습니다: `.env.example`, `prisma/schema.prisma`, `mock-stmx/server.ts`, `mock-stmx/sign.ts`, `src/middleware.ts`, `src/lib/webhook-verify.ts`, `src/lib/csv-validate.ts`, `src/lib/stmx-client.ts`, 그리고 §변경할 동작 1의 페이지·라우트 파일.
3. `.env.example`에 §변경할 동작 2의 변수 이름이 모두 있고 값은 비어 있거나 자리표시자입니다.
4. `.gitignore`가 `.env*`(`.env.example` 제외)와 SQLite DB 파일을 무시합니다.
5. 커밋된 파일 어디에도 실제 `stmx_live_`·`whsec_` 값이 없습니다. 문서·테스트의 명백한 더미 값(예: `stmx_live_test`)은 예외입니다.
6. 소스 어디에도 `NEXT_PUBLIC_STMX` 접두 변수가 없습니다. `STMX_API_KEY`·`STMX_WEBHOOK_SECRET`은 `src/app/api/**`, `src/lib/stmx-client.ts`, `src/lib/webhook-verify.ts` 호출부(서버 코드)에서만 읽습니다.
7. `npm run build` 결과의 클라이언트 번들(`.next/static`)에 `STMX_API_KEY` 값 문자열이 없습니다.
8. `sample-products.csv`가 카드 부록 B와 같은 내용입니다: 선두 BOM, 머리글 `brand,model_id,product_name,product_category,image_url,catalog_url,prime_target,jev_confidence,jev_model`, 데이터 25행.
9. README에 다음이 적혀 있습니다: 로컬 실행 절차(예제 + Mock, 로컬 vtron 대안), 환경 변수 이름, '공인 HTTPS 터널은 범위 밖', '로컬 vtron·운영은 localhost 웹훅 URL을 거부하고 Mock만 허용', `docs/SPEC.md` 링크. 기존 README의 3개 항목도 남아 있습니다.
10. vtron 저장소의 파일을 수정·추가하지 않습니다.

### 기본 인증
11. 두 변수가 설정된 상태에서 자격 증명 없이 요청하면 `/`, `/jobs/<uuid>`, `/settings`, `/api/stmx/jobs`, `/sample-products.csv`가 401과 `WWW-Authenticate: Basic realm="stmx-brand-demo"`를 돌려줍니다. 틀린 자격 증명도 401입니다.
12. 올바른 자격 증명이면 위 경로가 401이 아닌 응답을 돌려줍니다.
13. `DEMO_BASIC_AUTH_USER` 또는 `DEMO_BASIC_AUTH_PASSWORD`가 없으면 위 보호 경로가 503입니다.
14. `POST /api/stmx-webhook`는 자격 증명 없이도 기본 인증 401/503을 받지 않고 서명 검사로 넘어갑니다. 서명이 없으면 401이지만 `WWW-Authenticate` 헤더가 없습니다.

### CSV 선행 검사 (단위)
15. `validateCsv`가 다음을 허용합니다: 한글 머리글(`상품번호,상품명,카테고리,상품이미지url`) 1행, `이미지url` 머리글, `product` 머리글, BOM이 있는 파일, 정확히 1000행.
16. `validateCsv`가 다음을 거부합니다: 이미지 열 없음, 데이터 0행, 1001행, 10MB+1바이트, 확장자 `.txt`.
17. 업로드 화면에서 선행 검사에 실패하면 네트워크 요청 없이 오류 문구가 보입니다.

### 업로드 프록시
18. 인증한 상태에서 `sample-products.csv`를 `POST /api/stmx/jobs`(multipart `csv`)로 보내면 Mock을 거쳐 202, 그리고 UUID `job_id`와 `stream_url`이 담긴 JSON을 받습니다. DB에 해당 Job 행이 생깁니다.
19. Mock이 400을 돌려주는 CSV(예: 한 행의 image_url이 `http://localhost/a.jpg`)를 보내면 같은 400과 `error`(`CSV <n>행` 포함)가 전달되고 Job 행이 생기지 않습니다.
20. 업로드 페이지에서 성공하면 브라우저가 `/jobs/<job_id>`로 이동합니다.
21. 브라우저가 보낸 요청과 받은 응답 어디에도 `STMX_API_KEY` 값이 없습니다. Playwright로 요청·응답 헤더와 본문을 검사합니다.

### 작업 페이지·스트림
22. `/jobs/<job_id>`가 Mock 스트림의 `job`·`item` 이벤트마다 버블을 아래에 추가하고, 진행 막대 값이 `(done+failed)/total`과 같습니다.
23. `done` item 버블에 `ref`와 대표 `style_id`가 보입니다. `failed` item은 오류 버블과 행 오류 목록에 `ref`와 `error`로 보입니다.
24. 작업이 끝나면 `status`·`style_id_count`·`error_count`·`total`을 담은 완료 버블이 정확히 한 번 보이고 SSE 연결이 닫힙니다.
25. `GET /api/stmx/jobs/<id>/stream` 응답 헤더가 `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`입니다. 본문에는 STMX 이벤트 이름 `job`/`item`/`done`이 그대로 있습니다.
26. 중계 라우트에 `Last-Event-ID` 헤더 또는 `?last_event_id=`를 주면 Mock에 `Last-Event-ID`가 전달됩니다. 결과로 `finished_at >=` 그 값인 item부터 옵니다.
27. 진행 중에 SSE를 끊고 마지막 item id로 재연결해도 같은 `seq` 버블이 두 번 그려지지 않습니다.
28. Mock이 `timeout`을 보내면 '재연결 중' 안내가 보이고 재연결 후 남은 item을 받아 종결까지 갑니다. Mock은 시험용으로 짧은 시간 예산 설정을 둡니다.
29. SSE를 쓸 수 없게 하면(예: 중계 라우트를 막거나 EventSource 오류를 강제) 폴링으로 전환해 종결 상태와 완료 버블에 도달합니다. 이 경우에도 `seq` 중복 표시가 없습니다.
30. 없는 UUID는 `/api/stmx/jobs/<id>`와 `/stream` 모두 404와 STMX 오류 JSON입니다. UUID가 아닌 id는 404입니다.
31. 종결 후 결과 CSV 버튼이 `seq,ref,status,prime_group,prime_target,style_id,candidates,error` 머리글의 CSV를 내려받습니다.
32. 화면 DOM과 DB에 itemView 공개 필드 외의 키 값(예: Mock이 일부러 넣은 `result.observation`·`score`·`prompt` 같은 필드)이 나타나지 않습니다.

### 웹훅 (단위·통합)
33. `verifyWebhook`가 `sha256=` + `hex(HMAC-SHA256(secret, ts + '.' + rawBody))`에서만 통과합니다. 다음은 실패합니다: 시크릿이 다름, 본문 1바이트 변조, `sha256=` 접두 없음, 서명 헤더 없음.
34. tolerance 30000 기준으로 `now-10800`(3시간 전)과 `now-30000`(경계)은 허용, `now-30001`과 `now+30001`은 401입니다. 타임스탬프가 없거나 숫자가 아니면 401입니다.
35. `STMX_WEBHOOK_SECRET`이 없으면 `POST /api/webhooks/stmx`가 503이고 로그에 시크릿 값이 없습니다.
36. 올바른 서명이지만 `event`가 다르면 400입니다.
37. 올바른 웹훅을 처음 보내면 200이고, 이어서 WebhookEvent 1행 생성, Job의 `status`·`styleIdCount`·`errorCount`·`webhookReceivedAt` 갱신, `result_url` 조회로 JobItem의 `styleId`가 Mock 결과와 일치합니다.
38. 같은 body를 `X-STMX-Delivery`만 바꿔 다시 보내면 200이고 WebhookEvent 행 수가 늘지 않습니다.
39. `finished_at`만 다른 body를 보내면 200이고 WebhookEvent가 새로 1행 생깁니다.
40. `result_url`이 다른 job_id 경로이거나 다른 오리진의 절대 URL이면 조회하지 않습니다. 외부 요청이 없음을 테스트로 확인합니다.
41. 웹훅 응답은 DB 저장·result_url 조회가 끝나기를 기다리지 않습니다. result_url 조회가 5초 걸리도록 지연을 넣어도 응답 시간이 2초 미만입니다.
42. 작업 페이지가 열린 동안 웹훅이 오면 스트림에 `event: webhook_received`가 오고 'STMX 웹훅을 수신했습니다'(또는 done 이후면 웹훅 수신 시각)가 표시됩니다. 완료 배너는 중복되지 않습니다.

### Mock STMX
43. Mock이 Bearer가 없거나 형식이 틀리면 401을 돌려줍니다.
44. Mock이 다음을 처리합니다: `GET /api/v1/me`, CSV 접수(multipart·text/csv, 한글 별칭, 이미지 열 없음 400, 10MB 초과 413, 1000행 초과 413, 기타 Content-Type 415), 작업 목록·조회(JSON·csv), SSE(`retry: 3000`, `job`→`item`→`done` 순서, 15초 무소식 `: ping`, `Last-Event-ID`).
45. Mock 웹훅 등록이 `http://localhost:<port>/api/webhooks/stmx`를 허용하고 `http://10.0.0.1/...`은 400입니다.
46. Mock이 작업 종결 후 등록 URL로 보내는 웹훅의 헤더 6종과 서명이 `src/lib/webhook-verify.ts` 검증을 통과합니다. body 필드는 §API 계약과 같습니다.
47. `MOCK_STMX_FAIL_FIRST_WEBHOOK=1`(또는 `?fail_webhook=1`)이면 첫 시도가 실패하고, 재시도가 새 `X-STMX-Delivery`로 오며, 예제 앱이 이를 한 번만 저장합니다.
48. Mock은 외부 네트워크(이미지 URL 등)를 호출하지 않습니다.

### E2E
49. 예제 앱과 Mock만 띄운 상태(`STMX_API_BASE_URL=http://localhost:4010`)에서 Playwright E2E가 통과합니다: 인증 → 웹훅 등록 → 샘플 업로드 → 스트림 버블 → 완료 버블 → 웹훅 수신 표시 → DB의 style_id가 화면 항목과 일치. 실 STMX나 유료 API를 호출하지 않습니다.
50. `npm test`(단위·통합)가 네트워크 없이 통과합니다.

## 가정
- 저장소가 비어 있으므로(README만 있음) 앱을 저장소 루트에 새로 만들고 기존 README 내용은 유지하며 확장한다고 가정했습니다.
- 패키지 매니저는 npm, 단위 테스트는 Vitest, 브라우저 E2E는 Playwright, Mock 실행은 tsx로 정했습니다.
- 요구사항이 `src/middleware.ts`를 지정하므로 middleware.ts를 지원하는 Next.js 버전(15.x)을 쓴다고 가정했습니다. 16 이상을 쓰면 같은 로직을 해당 버전의 미들웨어 파일 규약에 둡니다.
- 웹훅 시크릿 미설정 응답 코드는 요구사항이 둘 중 하나를 고르라고 한 것 중 503으로 고정했습니다.
- `webhook_received` 내부 이벤트는 단일 Next 서버 프로세스 안의 메모리 pub/sub으로 SSE 중계 응답에 끼워 넣는다고 가정했습니다. 다중 인스턴스 배포는 범위 밖입니다.
- 폴링 응답에 로컬 웹훅 수신 시각을 알리기 위해 STMX JSON 최상위에 `local.webhook_received_at` 필드를 더한다고 정했습니다.
- 폴링 간격은 2초에서 응답마다 2초씩 늘려 최대 10초로, SSE→폴링 전환 조건은 연속 오류 3회 또는 연결 실패로 정했습니다.
- 웹훅 2xx 이후의 비동기 처리는 Next.js `after()`로 한다고 가정했습니다.
- 웹훅이 로컬 DB에 없는 job_id로 오면 body로 Job 행을 새로 만든다고 가정했습니다.
- 멱등 중복 확인은 2xx 전에 DB 조회 한 번으로 하고, 경쟁 상황은 unique 제약 충돌을 무시하는 것으로 막는다고 정했습니다.
- 설정 페이지의 웹훅 등록은 서버 프록시 `/api/stmx/webhook`이 `PUBLIC_BASE_URL + /api/stmx-webhook`를 채워 보내는 방식으로 정했습니다.
- 샘플 CSV 다운로드는 루트 파일을 읽는 route handler `/sample-products.csv`(기본 인증 대상)로 제공한다고 정했습니다.
- Mock의 실패 행 규칙(`seq % 7 === 0`), Style ID 샘플 목록, 단계 지연(약 1초), 시험용 env(`MOCK_STMX_ITEM_DELAY_MS`, `MOCK_STMX_FAIL_FIRST_WEBHOOK`, `MOCK_STMX_WEBHOOK_BACKOFF_MS`, 짧은 timeout 예산)는 시험 편의를 위해 정했습니다.
- 후보 유형명 표시를 위해 JobItem에 `candidates`(style_id와 name만) 열을 추가하고 definition 전문은 저장하지 않는다고 정했습니다.
- 스펙 문서는 `docs/SPEC.md`로 복사해 README에서 링크한다고 정했습니다.
## 부록: 웹훅 URL 이름·포트 8930·등록 CLI (#22)
- 수신 경로는 `POST /api/stmx-webhook`이며 `/api/webhooks/stmx`는 호환 별칭입니다(공용 `handleStmxWebhook`). 서비스 포트는 8930입니다(product-crop 기본 포트와 충돌 주의).
- 등록 절차: `STMX_API_BASE_URL`, `STMX_API_KEY`('쿨라 주식회사' 키), `PUBLIC_BASE_URL`(공개 https 주소)을 `.env`에 넣고 `npm run webhook:register [--rotate|--check|--delete]`를 실행합니다. 출력된 `webhook_secret`을 `STMX_WEBHOOK_SECRET`에 넣고 재시작합니다. API 키는 출력하지 않습니다. stmx-biz는 https 공개 주소만 받으므로 localhost는 Mock에만 등록됩니다.
