/**
 * 네이버 검색 → 쇼핑탭 → 캐탈로그 → 지정 상품 클릭 → 상품 페이지 진입
 *
 * 실행: npx tsx rank-check/test/navigate-to-catalog.ts
 */

import { connect } from 'puppeteer-real-browser';
import { humanType, humanClick, humanClickWithWander, humanScroll } from '../utils/humanBehavior.js';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';

const KEYWORD = '장난감';
const CATALOG_NVMID = '58023816980';
const CATALOG_CATID = ''; // 선택: catId=50004642 등으로 보조 검색
const TARGET_PRODUCT_ID = '386706735'; // 보리보리 m.boribori.co.kr/product/386706735

function getProfilePath(): string {
  const p = path.join(os.tmpdir(), 'prb-catalog-price-rank');
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  return p;
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔍 캐탈로그 → 지정 상품 페이지 진입 테스트');
  console.log('   키워드:', KEYWORD);
  console.log('   캐탈로그 nvMid:', CATALOG_NVMID);
  console.log('   클릭할 상품 ID:', TARGET_PRODUCT_ID);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const connection = await connect({
    headless: false,
    turnstile: true,
    fingerprint: true,
    customConfig: { userDataDir: getProfilePath() },
  });
  const browser = connection.browser;
  const page = connection.page;

  try {
    await page.setViewport({ width: 1920, height: 1080 });

    // 1. m.naver.com 메인 진입
    console.log('🧭 m.naver.com 진입 (키워드 검색 → 모바일 쇼핑탭)');
    await page.goto('https://m.naver.com/', { waitUntil: 'domcontentloaded', timeout: 25000 });
    await delay(1000 + Math.random() * 800);

    // 2. 검색창(MM_SEARCH_FAKE) 포커스 → 키워드 직접 타이핑 → 엔터
    const inputSelector = '#MM_SEARCH_FAKE';
    try {
      await page.waitForSelector(inputSelector, { timeout: 5000 });
    } catch {
      console.log('❌ 검색 입력창(MM_SEARCH_FAKE) 없음');
      return;
    }
    await page.focus(inputSelector);
    await delay(400 + Math.random() * 300);
    await humanType(page, KEYWORD);
    await delay(250 + Math.random() * 200);
    await page.keyboard.press('Enter');

    console.log('⏳ 검색 결과 대기 (m.search.naver.com)...');
    try {
      await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 12000 });
    } catch {}
    await delay(1500 + Math.random() * 800);

    // "네이버 가격비교 더보기"가 아래에 있을 수 있으므로 스크롤
    await humanScroll(page, 300 + Math.random() * 200);
    await delay(500 + Math.random() * 400);

    // 3. "네이버 가격비교 더보기" 클릭 → msearch.shopping.naver.com (shopping.naver.com/ns/home X)
    console.log('🛒 네이버 가격비교 더보기 클릭 → 모바일 쇼핑탭');
    let clicked = false;
    for (let attempt = 1; attempt <= 5; attempt++) {
      const linkRect = await page.evaluate(() => {
        // m.search.naver.com 검색 결과에서 "네이버 가격비교 더보기" 링크 (msearch.shopping.naver.com/search/all)
        const candidates = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="msearch.shopping.naver.com"]'));
        let link = candidates.find((a) => (a.textContent || '').includes('네이버 가격비교 더보기') || (a.textContent || '').includes('가격비교 더보기'));
        if (!link) link = candidates.find((a) => (a.href || '').includes('/search/all'));
        if (!link) link = candidates[0];
        if (!link) return null;
        link.removeAttribute('target');
        link.scrollIntoView({ block: 'center', behavior: 'auto' });
        const r = link.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (!linkRect) {
        await delay(1000);
        continue;
      }
      await delay(300 + Math.random() * 400);
      const navPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null);
      try {
        await humanClickWithWander(page, linkRect.x, linkRect.y);
        clicked = true;
        await navPromise;
        break;
      } catch {
        await delay(800);
      }
    }
    if (!clicked) {
      const debug = await page.evaluate(() => {
        const msearchLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="msearch"]'));
        const shoppingLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="shopping"]'));
        return {
          url: location.href,
          msearchCount: msearchLinks.length,
          msearchHrefs: msearchLinks.slice(0, 3).map((a) => ({ href: a.href?.substring(0, 80), text: a.textContent?.trim().substring(0, 50) })),
          shoppingHrefs: shoppingLinks.slice(0, 3).map((a) => ({ href: a.href?.substring(0, 80), text: a.textContent?.trim().substring(0, 50) })),
        };
      });
      console.log('❌ 네이버 가격비교 더보기 링크 없음');
      console.log('   [디버그] URL:', debug.url);
      console.log('   [디버그] msearch 링크 수:', debug.msearchCount);
      if (debug.msearchHrefs?.length) console.log('   [디버그] msearch 샘플:', debug.msearchHrefs);
      return;
    }
    await delay(800 + 400);

    if (page.url().includes('shopping.naver.com/ns/home')) {
      console.log('❌ shopping.naver.com/ns/home 로 잘못 이동됨 (네이버 가격비교 더보기 클릭 필요)');
      return;
    }
    if (!page.url().includes('msearch.shopping.naver.com/search/all')) {
      console.log('⚠️ msearch.shopping.naver.com/search/all 미진입:', page.url());
      return;
    }

    try {
      await page.waitForSelector('[data-shp-contents-id]', { timeout: 10000 });
    } catch {}
    await delay(400 + Math.random() * 400);

    // 4. 캐탈로그 링크 목록에서 찾아서 클릭 (nvMid, data-shp-contents-id, catalog/ 경로로 추적)
    console.log('📂 캐탈로그 상품 목록에서 찾아서 클릭 (nvMid=' + CATALOG_NVMID + ')');
    let catalogLinkRect: { x: number; y: number } | null = null;
    for (let scrollAttempt = 0; scrollAttempt < 5; scrollAttempt++) {
      catalogLinkRect = await page.evaluate((args: { nvMid: string; catId: string }) => {
        const { nvMid, catId } = args;
        const allLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href], a[data-shp-contents-id]'));
        for (const link of allLinks) {
          const href = link.getAttribute('href') || '';
          const contentsId = link.getAttribute('data-shp-contents-id') || '';
          const dtl = link.getAttribute('data-shp-contents-dtl') || '';
          // nvMid, catId, catalog/, data-shp-contents-id로 추적
          const matchNvMid =
            href.includes(`nvMid=${nvMid}`) ||
            href.includes(`nvMid%3D${nvMid}`) ||
            href.includes(`catalog/${nvMid}`) ||
            contentsId === nvMid ||
            contentsId.endsWith(nvMid) ||
            dtl.includes(`"value":"${nvMid}"`);
          const matchCatId = catId && (href.includes(`catId=${catId}`) || href.includes(`catId%3D${catId}`));
          if (matchNvMid || matchCatId) {
            link.removeAttribute('target');
            link.scrollIntoView({ block: 'center', behavior: 'auto' });
            const r = link.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
        }
        return null;
      }, { nvMid: CATALOG_NVMID, catId: CATALOG_CATID });
      if (catalogLinkRect) break;
      await page.evaluate(() => window.scrollBy(0, 600));
      await delay(800 + Math.random() * 400);
    }

    if (!catalogLinkRect) {
      console.log('❌ 캐탈로그 링크 없음 (쇼핑 검색 결과 목록에서 catalog/' + CATALOG_NVMID + ' 찾아서 클릭 필요)');
      return;
    }
    await delay(300 + Math.random() * 400);
    const catalogNavPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null);
    try {
      await humanClickWithWander(page, catalogLinkRect.x, catalogLinkRect.y);
    } catch (e) {
      console.log('⚠️ 캐탈로그 클릭 실패:', (e as Error).message);
      return;
    }
    await catalogNavPromise;
    await delay(1000 + Math.random() * 500);

    if (!page.url().includes('catalog')) {
      console.log('❌ 캐탈로그 미진입 (목록에서 클릭 필요, 직접 URL 이동 불가)');
      return;
    }

    // 5. 스크롤로 가격비교 목록(판매처 카드슬롯) 로드
    console.log('📜 단계적 스크롤 → 판매처 목록 노출');
    const doScroll = async () => {
      for (let i = 0; i < 8; i++) {
        await page.evaluate(() => window.scrollBy(0, 500));
        await delay(800 + Math.random() * 500);
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await delay(2500 + Math.random() * 1000);
    };

    let productLinkRect: { x: number; y: number } | null = null;
    for (let retry = 0; retry < 3; retry++) {
      try {
        await doScroll();
        if (!page.url().includes('catalog')) {
          await page.goto(`https://search.shopping.naver.com/catalog/${CATALOG_NVMID}`, {
            waitUntil: 'domcontentloaded',
            timeout: 15000,
          });
          await delay(2000);
          continue;
        }
        // 6. 지정 상품 링크 찾기
        console.log('🛍️ 지정 상품 클릭 → 상품 페이지 진입');
        productLinkRect = await page.evaluate((targetId: string) => {
      // 방법1: data-shp-contents-dtl에서 chnl_prod_no 매칭 (스마트스토어)
      const items = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-shp-contents-dtl]'));
      for (const item of items) {
        const dtl = item.getAttribute('data-shp-contents-dtl');
        if (!dtl) continue;
        try {
          const unescaped = dtl.replace(/&quot;/g, '"');
          const parsed = JSON.parse(unescaped);
          const entry = parsed.find((e: { key: string; value: string }) => e.key === 'chnl_prod_no');
          if (entry?.value === targetId) {
            item.removeAttribute('target');
            item.scrollIntoView({ block: 'center', behavior: 'auto' });
            const r = item.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
          // 외부몰: dtl 전체에 targetId 또는 boribori 포함
          const dtlStr = JSON.stringify(parsed);
          if (dtlStr.includes(targetId) || dtlStr.includes('boribori')) {
            item.removeAttribute('target');
            item.scrollIntoView({ block: 'center', behavior: 'auto' });
            const r = item.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
        } catch {}
      }
      // 방법2: href에 상품 ID 포함 (외부몰 보리보리 등)
      const allLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'));
      for (const a of allLinks) {
        const href = a.getAttribute('href') || '';
        if (href.includes(targetId) || href.includes('boribori')) {
          a.removeAttribute('target');
          a.scrollIntoView({ block: 'center', behavior: 'auto' });
          const r = a.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
      return null;
        }, TARGET_PRODUCT_ID);
        break;
      } catch (e: unknown) {
        const msg = (e as Error).message || '';
        if (msg.includes('Execution context was destroyed') || msg.includes('Target closed')) {
          console.log(`⚠️ 실행 컨텍스트 손실 (재시도 ${retry + 1}/3)`);
          await delay(1500 + Math.random() * 1000);
          if (retry < 2) {
            try {
              if (!page.url().includes('catalog')) {
                await page.goto(`https://search.shopping.naver.com/catalog/${CATALOG_NVMID}`, {
                  waitUntil: 'domcontentloaded',
                  timeout: 15000,
                });
              } else {
                await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
              }
              await delay(2000);
            } catch {}
          }
        } else {
          throw e;
        }
      }
    }

    if (!productLinkRect) {
      console.log('❌ 지정 상품 링크 없음 (캐탈로그 가격비교 목록에서 찾아서 클릭 필요)');
      return;
    }

    await delay(300 + Math.random() * 400);
    const productNavPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null);
    try {
      await humanClickWithWander(page, productLinkRect.x, productLinkRect.y);
    } catch (e) {
      console.log('⚠️ 상품 클릭 실패:', (e as Error).message);
    }
    await productNavPromise;
    await delay(1000 + Math.random() * 500);

    console.log('\n✅ 상품 페이지 진입 완료!');
    console.log('   URL:', page.url());
    console.log('   브라우저를 30초간 열어둡니다...\n');
    await delay(30000);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
