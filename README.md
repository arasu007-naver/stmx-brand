STMX가 브랜드에 제공하는 브랜드 페이지 서비스 (brand.stmx.ai). 브랜드 담당자가 로그인하면 자기 브랜드의 상품 목록이 열리고, 상품을 누르면 그 상품의 판매 페이지로 갑니다.

아래의 상품 등록 API 예제도 함께 들어 있습니다.

1. 상품 등록
2. 상품 등록 상태 모니터링 stream receiver
3. brand webhook 등록 및 webhook call 점검

자세한 설계는 [docs/SPEC.md](docs/SPEC.md)를 봅니다.

## 브랜드 페이지
| 경로 | 볼 수 있는 사람 | 내용 |
| --- | --- | --- |
| `/login` | 모두 | 첫 화면. 등록된 브랜드를 칩으로 고르고 그 브랜드의 상품을 24개씩 본다(`?brand=<slug>&page=<n>`). 오른쪽 위 로그인 버튼이 담당자 로그인 모달을 연다. `/`는 로그인 여부에 따라 `/shop` 또는 `/login`으로 간다 |
| `/shop` | 담당자 | 자기 브랜드의 상품 목록. 검색·분류·정렬한 결과를 24개씩 본다 |
| `/shop/logs` | 담당자 | 자기 브랜드 상품의 클릭·주문 로그 (상품이 없는 클릭은 나오지 않는다) |
| `/shop/products/<id>` | 모두 | 상품 판매 페이지. 귀속 상태는 그 브랜드의 담당자에게만 보인다 |

- 계정은 공유 Supabase의 이메일·비밀번호 계정입니다. 이메일이 `brands.contact_email`과 같으면 그 브랜드의 담당자입니다(stmx-biz와 같은 기준). 관리자(`is_admin`)라도 담당자로 적혀 있지 않으면 들어올 수 없습니다.
- 로그인은 12시간 유지됩니다. 상태는 SQLite의 `BrandSession`에 있습니다. `contact_email`을 바꿔도 이미 로그인한 사람은 만료될 때까지 남으므로, 바로 끊으려면 그 행을 지웁니다.
- 목록의 상품 링크는 `biz@stmx.ai`가 크리에이터로 발행한 제휴 링크(`stmx.ai/go/…`)이고 새 탭에서 쇼핑몰 상품 페이지를 엽니다. 링크가 없는 상품은 `/shop/products/<id>`로 갑니다. 상품을 추가하면 stmx-web의 `sqls/issue_biz_creator_links.sql`을 다시 실행해 링크를 발행합니다.
- 첫 화면의 브랜드는 `brands.contact_email`이 있는 브랜드이고 먼저 등록된 것이 앞입니다. 브랜드와 제휴 링크는 서버가 60초 동안 기억하므로 바꾼 내용이 최대 1분 늦게 보입니다.
- 첫 화면의 상품은 `DemoProduct.updatedAt` 최신순이고, 갱신일이 같거나 비어 있으면 `no` 순(판매 중 먼저, 최근 등록순)입니다. `demo:import-cafe24`는 내용이 바뀐 상품만 갱신일을 새로 적습니다.
- 상품은 `DemoProduct.brandSlug`로 브랜드에 묶입니다. 값은 `brands.slug`와 같아야 합니다.

### 브랜드 추가
1. 공유 Supabase에 담당자 계정을 만들고 `brands.contact_email`에 적습니다. ROSA.K는 stmx-web의 `sqls/register_rosak_brand_account.sql`입니다.
2. 그 브랜드의 상품을 `brandSlug`를 적어 `DemoProduct`에 넣습니다. 지금 있는 가져오기 스크립트는 ROSA.K 전용이라 새 브랜드에는 따로 만들어야 합니다. 상품이 없으면 빈 목록이 보입니다.

### 이 버전으로 올릴 때
칼럼과 표가 늘었으므로 새 이미지를 띄우기 전에 `prisma db push`를 한 번 실행합니다(기존 상품은 모두 `rosa-k`가 됩니다). 명령은 stmx-web `docker-deploy.md` §10에 있습니다.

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
Mock 대신 로컬에서 vtron을 띄운 경우 `STMX_API_BASE_URL`에 그 오리진(예: `http://localhost:3001`)을, `STMX_API_KEY`에 vtron이 발급한 `stmx_live_…` 키를 넣습니다. 이 저장소는 vtron 코드를 수정하지 않으며 vtron 세션을 쓰지 않습니다(계정만 같습니다).

## 웹훅 URL 제한
- 공인 HTTPS 터널(ngrok 등)은 이 예제의 **범위 밖**입니다.
- 로컬 vtron과 운영 STMX는 localhost·사설 IP·http 웹훅 URL을 **거부**합니다(https 공개 주소만 허용). `http://localhost:<port>`는 **Mock만 허용**합니다. 따라서 웹훅 수신 점검은 Mock으로 합니다.

## 환경 변수
모두 서버 전용입니다. `NEXT_PUBLIC_` 접두가 붙은 둘은 stmx-biz와 `.env`를 같이 쓰려고 이름만 맞춘 것입니다.

| 이름 | 설명 |
| --- | --- |
| `STMX_API_BASE_URL` | STMX 오리진(끝 슬래시 없음) |
| `STMX_API_KEY` | `stmx_live_…` API 키 |
| `STMX_WEBHOOK_SECRET` | `whsec_…` 웹훅 서명 시크릿 (없으면 웹훅 수신 503) |
| `STMX_WEBHOOK_TOLERANCE_SEC` | 타임스탬프 허용 오차(초), 기본 30000 |
| `PUBLIC_BASE_URL` | 이 앱의 외부 접근 주소 (웹훅 등록 URL 생성용) |
| `DEMO_BASIC_AUTH_USER` / `DEMO_BASIC_AUTH_PASSWORD` | HTTP 기본 인증. 하나라도 비면 보호 경로 503 |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 브랜드 로그인. stmx-biz와 같은 이름·값이며 서버에서만 읽는다 |
| `SUPABASE_SERVICE_ROLE_KEY` | 브랜드 로그인(담당 브랜드 조회)과 시드 스크립트. 서버·스크립트에서만 사용, 커밋 금지 |
| `SUPABASE_URL` | 시드 스크립트(`npm run demo:seed`) |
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

## 가상 브랜드 데모(가상상점)
모바일 앱에서 브랜드 상품 링크 생성·추적을 시험하기 위한 가상 브랜드 **가상상점**(slug `stmx-demo-brand`)과 상품 20개, 가상 구매 페이지(`/shop`)입니다. 상품명·이미지는 STMX에 이미 등록된 `products`에서 가져옵니다.

### 시드 실행
```bash
npm run db:push     # 로컬 SQLite에 DemoProduct/DemoOrder 반영
npm run demo:seed
```
필요한 env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`(공유 Supabase, 시드 전용), `PUBLIC_BASE_URL`, 선택 `STMX_API_BASE_URL`·`STMX_API_KEY`(있으면 현재 키의 업체에 `business_user.brand_id`를 연결, 실패하면 경고만 출력).
- **`PUBLIC_BASE_URL`은 공개 https 주소여야 `stmx.ai/go` 리다이렉트가 동작합니다**(위 웹훅 제한과 같은 이유). https가 아니면 경고만 출력하고 계속합니다.
- 원본 상품 후보가 20개 미만이면 아무것도 쓰지 않고 종료 코드 1로 끝납니다. 다시 실행해도 행이 늘지 않습니다(upsert).

### 추적 흐름 (ShopMy 방식)
1. 크리에이터가 앱에서 LOOX 게시물에 가상 상품을 붙이면 `https://stmx.ai/go/{code}` 링크가 생깁니다.
2. 클릭하면 STMX가 클릭을 기록하고 `<PUBLIC_BASE_URL>/shop/products/stmxdemo-NN?stmx_click_id=…&utm_*`로 302 보냅니다.
3. 이 앱이 `stmx_click_id`를 1st-party 쿠키(HttpOnly, 7일, last-click 덮어쓰기)에 보관합니다. utm은 저장하지 않습니다.
4. `구매하기`를 누르면 서버가 `POST {STMX_API_BASE_URL}/api/v1/commerce/orders`로 전환을 보고합니다(쿠키가 없으면 보고하지 않음). STMX 키는 서버에서만 쓰입니다.
5. STMX가 크리에이터에게 주문과 커미션을 귀속하고, 결과는 `/shop/orders/{주문번호}`에 표시됩니다.

`/shop` 아래에는 기본 인증이 없습니다. 담당자 화면(`/shop`, `/shop/logs`)은 브랜드 로그인이 필요하고 첫 화면(`/login`)과 판매 페이지는 공개입니다.

### 데모 확인 절차
1. 시드를 실행하고 앱을 띄웁니다(`npm run dev`).
2. 모바일 앱의 상품 검색에서 **초성 검색어 `ㄱㅅㅅㅈ`**(가상상점)를 입력합니다. 전체 이름 `가상상점`으로도 찾을 수 있고, 상품명 초성을 덧붙여(예: `ㄱㅅㅅㅈ ㅂㄹㅇㅈ`) 좁힐 수 있습니다.
3. 가상 상품을 LOOX 게시물에 붙여 링크를 만들고 클릭합니다.
4. 상품 페이지가 열리면 `구매하기`를 누르고 주문 페이지에서 `귀속됨`과 STMX 주문 id를 확인합니다.

오프라인 시험: `npm run mock:stmx`를 `STMX_API_BASE_URL=http://localhost:4010`로 쓰면 Mock이 `POST /api/v1/commerce/orders`에 계약대로 응답합니다(uuid click_id → 201 귀속, 같은 주문 id → 200 중복, click_id 없음 → `no_click_id`, 그 밖 → `click_not_found`, 필수 필드 누락 → 400).

## ROSA.K 상품을 쇼핑몰 내용으로 맞추기
상점의 상품은 Cafe24 쇼핑몰 `rosakfashion`의 공개 상품입니다.
```bash
npm run demo:fetch-cafe24    # 쇼핑몰을 읽어 src/data/rosak-products.json 을 다시 만든다
npm run demo:import-cafe24   # 그 파일을 로컬 SQLite(DemoProduct)에 반영한다 (-- --dry-run 은 확인만)
npm run -s demo:app-sql > ../stmx-web/sqls/replace_rosak_with_cafe24_products.sql   # 모바일 앱(공유 Supabase)용 SQL. 실행은 SQL Editor 에서
```
- 이름·가격은 DB에, 추가 사진·상세 이미지·옵션·품절 여부는 `src/data/rosak-products.json`에 있습니다.
- 상품 id(`DEMO-NNN`)는 품번으로 이어받습니다. 크리에이터 링크와 주문이 이 id에 걸려 있으므로 손으로 바꾸지 않습니다.
- 구매 버튼은 rosakfashion 상품 페이지로 이동합니다. 이 구매는 아직 STMX 전환으로 보고되지 않습니다(Cafe24 주문 웹훅 필요). 쇼핑몰 상품이 아닌 시드 상품(`stmxdemo-NN`)은 결제 시뮬레이션을 그대로 씁니다.
- 앱의 제휴 링크는 이 상점을 거치지 않고 rosakfashion 상세페이지로 바로 갑니다(위 앱용 SQL이 정합니다).
- 쇼핑몰에서 사라진 상품은 `retired`에 남고 목록에서만 빠집니다. DB에 행이 있으면 상세페이지는 열리지만 살 수 없고, DB에서 지운 상품은 404입니다. `retired`의 id는 다시 쓰지 않도록 지우지 않습니다.
- `demo:seed-local`과 `demo:update-images`는 예전 행사 상품 100개용입니다. 실행하면 상품이 옛 내용으로 돌아갑니다.

## 상품 QR 코드·바코드 생성
로컬 SQLite의 `DemoProduct` 상품마다 QR 코드와 바코드(Code128) PNG를 만들어 `ProductCode` 테이블에 저장합니다. 공유 Supabase는 읽거나 쓰지 않습니다.

- 선행 조건: `npm run db:push`(ProductCode 테이블 반영), 상품 시드(`DemoProduct` 행 존재)
- 실행:
```bash
npm run codes:generate                      # 전체 상품
npm run codes:generate -- --id stmxdemo-01  # 한 상품만
```
- 필요한 env: `PUBLIC_BASE_URL`(없으면 종료 코드 1). `.env`, `.env.local`을 읽습니다.
- 저장 위치와 형식: `ProductCode` 테이블(`productId` 1:1). `qrPng`, `barcodePng`는 `data:image/png;base64,...` 문자열입니다. 다시 실행하면 upsert로 덮어씁니다(`generatedAt` 갱신).
- 담기는 내용
  - QR: `<PUBLIC_BASE_URL>/shop/products/<id>`(상품 판매 페이지 URL, 오류 정정 M)
  - 바코드: 상품 id 그대로(Code128, 사내 식별용이며 GS1 등록 코드가 아닙니다)
- 한 상품이 실패해도 나머지는 계속 처리하고, 실패가 1건 이상이면 종료 코드 1입니다.
