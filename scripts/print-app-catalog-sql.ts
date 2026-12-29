// 사용: npm run -s demo:app-sql > ../stmx-web/sqls/replace_rosak_with_cafe24_products.sql
// 모바일 앱의 ROSA.K 상품(공유 Supabase)을 src/data/rosak-products.json 과 같게 맞추는 SQL 을 출력한다.
// DB 에 접속하지 않는다. 출력한 SQL 은 Supabase SQL Editor 에서 사람이 실행한다.
import { catalog } from '../src/lib/rosak-catalog';
import { buildAppSql } from './app-catalog-sql';

process.stdout.write(buildAppSql(catalog));
