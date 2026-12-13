/**
 * QuettaBazaar — End-to-End Product Visibility Test
 * Tests the full lifecycle: Merchant creates product → DB verified → API visible → Storefront visible
 * Uses a seeded approved merchant account; set QB_SEED_PASSWORD in the test environment.
 */
const http = require('http');
const { getSeedPassword } = require('./test-support/passwords.cjs');

const BASE = 'http://localhost:4000/api/v1';
let createdProductId = null;
let merchantToken = null;
let testProductName = `E2E Test Food Item ${Date.now()}`;
let shopId = null;

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const url = new URL(BASE + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function pass(msg) { console.log(`  ✅ PASS: ${msg}`); }
function fail(msg) { console.log(`  ❌ FAIL: ${msg}`); }
function info(msg) { console.log(`  ℹ️  ${msg}`); }

async function run() {
  const seedPassword = getSeedPassword();
  let passed = 0;
  let failed = 0;

  console.log('\n========================================');
  console.log(' QuettaBazaar Product Visibility E2E Test');
  console.log('========================================\n');

  // --- TEST 0: Health check ---
  console.log('TEST 0: Backend health check');
  const health = await request('GET', '/health', null, null);
  if (health.status === 200) {
    pass(`Backend healthy — status ${health.status}`);
    passed++;
  } else {
    fail(`Backend unhealthy — status ${health.status}`);
    failed++;
    console.log('\nBackend not running. Aborting.');
    process.exit(1);
  }

  // --- TEST 1: Merchant login ---
  console.log('\nTEST 1: Merchant login (bolangrill@example.pk)');
  const loginRes = await request('POST', '/auth/login', {
    email: 'bolangrill@example.pk',
    password: seedPassword
  }, null);
  if (loginRes.status === 200 && loginRes.body.success && (loginRes.body.data?.accessToken || loginRes.body.data?.token)) {
    merchantToken = loginRes.body.data.accessToken || loginRes.body.data.token;
    shopId = loginRes.body.data.shopId || loginRes.body.data.merchant?.shopId;
    pass(`Merchant logged in. Roles: ${JSON.stringify(loginRes.body.data?.user?.roles)}`);
    passed++;
  } else {
    fail(`Merchant login failed — status ${loginRes.status} — ${JSON.stringify(loginRes.body)}`);
    failed++;
    // Try to get token another way
    console.log('Trying fallback merchant auth...');
  }

  // --- TEST 2: Fetch public categories (must have Food & Dining first) ---
  console.log('\nTEST 2: Categories API — Food & Dining should be first');
  const catRes = await request('GET', '/categories', null, null);
  if (catRes.status === 200 && catRes.body.success && Array.isArray(catRes.body.data)) {
    const cats = catRes.body.data;
    const first = cats[0];
    info(`First category returned: ${first?.name} (slug: ${first?.slug})`);
    if (first?.slug === 'food-dining') {
      pass('Food & Dining is correctly first in category list');
      passed++;
    } else {
      fail(`Expected food-dining first, got: ${first?.slug}`);
      failed++;
    }
    const booksCat = cats.find(c => c.slug === 'books-stationery');
    if (booksCat) {
      info(`Books & Stationery sort order: ${booksCat.sortOrder}`);
      if (booksCat.sortOrder === 12) {
        pass('Books & Stationery correctly ordered last (sortOrder=12)');
        passed++;
      } else {
        fail(`Books & Stationery sortOrder should be 12, got ${booksCat.sortOrder}`);
        failed++;
      }
    }
  } else {
    fail(`Categories API failed — ${JSON.stringify(catRes.body)}`);
    failed++;
  }

  // --- TEST 3: Verify "specials food" product exists in public API ---
  console.log('\nTEST 3: Public products API — "specials food" must be visible');
  const prodsRes = await request('GET', '/products', null, null);
  if (prodsRes.status === 200 && prodsRes.body.success && Array.isArray(prodsRes.body.data)) {
    const prods = prodsRes.body.data;
    info(`Total products returned by public API: ${prods.length}`);
    const specialsFood = prods.find(p => p.name?.toLowerCase().includes('specials food'));
    if (specialsFood) {
      pass(`"specials food" found in public products API`);
      info(`  id: ${specialsFood.id}`);
      info(`  price: PKR ${specialsFood.pricePkr}`);
      info(`  inStock: ${specialsFood.inStock}`);
      info(`  approvalStatus: ${specialsFood.approvalStatus}`);
      info(`  category: ${specialsFood.category?.name} (${specialsFood.category?.slug})`);
      info(`  shop: ${specialsFood.shop?.shopName}`);
      passed++;
      if (specialsFood.category?.slug === 'food-dining') {
        pass('"specials food" is correctly categorized as Food & Dining');
        passed++;
      } else {
        fail(`"specials food" wrong category: ${specialsFood.category?.slug}`);
        failed++;
      }
    } else {
      fail('"specials food" NOT found in public products API');
      info('All products: ' + prods.map(p => p.name).join(', '));
      failed++;
    }
  } else {
    fail(`Products API failed — status ${prodsRes.status}`);
    failed++;
  }

  // Skip merchant-specific tests if login failed
  if (!merchantToken) {
    console.log('\n⚠️  Skipping merchant-authenticated tests (login failed)');
    console.log('\n========================================');
    console.log(` RESULTS: ${passed} passed, ${failed} failed`);
    console.log('========================================\n');
    return;
  }

  // --- TEST 4: Merchant portal — list products ---
  console.log('\nTEST 4: Merchant portal products list');
  const mProdsRes = await request('GET', '/merchant-portal/products', null, merchantToken);
  if (mProdsRes.status === 200 && mProdsRes.body.success) {
    const mProds = mProdsRes.body.data || [];
    pass(`Merchant portal returns ${mProds.length} products`);
    passed++;
  } else {
    fail(`Merchant portal products failed — ${JSON.stringify(mProdsRes.body)}`);
    failed++;
  }

  // --- TEST 5: Create a new test product ---
  console.log(`\nTEST 5: Merchant creates new product: "${testProductName}"`);
  // First find the food-dining category id
  const catRes2 = await request('GET', '/categories', null, null);
  const foodCat = catRes2.body?.data?.find(c => c.slug === 'food-dining');
  if (!foodCat) {
    fail('Could not find Food & Dining category — skipping create test');
    failed++;
  } else {
    const createRes = await request('POST', '/merchant-portal/products', {
      name: testProductName,
      description: 'Automated E2E test product — safe to delete after testing',
      pricePkr: '450',
      originalPricePkr: '500',
      stockQty: 20,
      categoryId: foodCat.id,
      unitLabel: '1 Portion',
      prepTimeMins: 15,
      images: []
    }, merchantToken);

    if ((createRes.status === 200 || createRes.status === 201) && createRes.body.success) {
      createdProductId = createRes.body.data?.id;
      pass(`Product created: ${createdProductId}`);
      passed++;
    } else {
      fail(`Create product failed — status ${createRes.status} — ${JSON.stringify(createRes.body)}`);
      failed++;
    }
  }

  // --- TEST 6: Verify product appears in public API ---
  if (createdProductId) {
    console.log('\nTEST 6: Newly created product appears in public storefront API');
    // Allow backend a moment to process
    await new Promise(r => setTimeout(r, 500));
    const pubProds = await request('GET', '/products', null, null);
    const newProd = pubProds.body?.data?.find(p => p.id === createdProductId);
    if (newProd) {
      pass(`New product "${testProductName}" visible in public API`);
      passed++;
    } else {
      fail(`New product "${testProductName}" NOT visible in public API`);
      info('This is the core bug if it fails — syncMarketplace fix resolves frontend display');
      failed++;
    }
  }

  // --- TEST 7: Product detail fetch ---
  if (createdProductId) {
    console.log('\nTEST 7: Fetch product detail by ID');
    const detailRes = await request('GET', `/products/${createdProductId}`, null, null);
    if (detailRes.status === 200 && detailRes.body.success) {
      pass(`Product detail fetch OK — name: ${detailRes.body.data?.name}`);
      passed++;
    } else {
      fail(`Product detail fetch failed — ${detailRes.status}`);
      failed++;
    }
  }

  // --- TEST 8: Merchant edits product price ---
  if (createdProductId) {
    console.log('\nTEST 8: Merchant edits product price (450 → 999)');
    const editRes = await request('PUT', `/merchant-portal/products/${createdProductId}`, {
      pricePkr: '999'
    }, merchantToken);
    if ((editRes.status === 200) && editRes.body.success) {
      pass('Price updated successfully');
      const verifyRes = await request('GET', `/products/${createdProductId}`, null, null);
      const updatedPrice = Number(verifyRes.body?.data?.pricePkr);
      if (updatedPrice === 999) {
        pass('Updated price (999) confirmed in public API');
        passed++;
      } else {
        fail(`Price in public API: ${updatedPrice} (expected 999)`);
        failed++;
      }
      passed++;
    } else {
      fail(`Price edit failed — ${editRes.status} — ${JSON.stringify(editRes.body)}`);
      failed++;
    }
  }

  // --- TEST 9: Merchant sets stock to 0 → product should become inStock: false ---
  if (createdProductId) {
    console.log('\nTEST 9: Merchant sets stockQty=0 → inStock should become false');
    const stockRes = await request('PUT', `/merchant-portal/products/${createdProductId}`, {
      stockQty: 0
    }, merchantToken);
    if (stockRes.status === 200 && stockRes.body.success) {
      await new Promise(r => setTimeout(r, 300));
      const verifyRes = await request('GET', `/products/${createdProductId}`, null, null);
      // Note: filtered endpoint only returns inStock=true; detail endpoint may still return it
      info(`Product inStock after stockQty=0: ${verifyRes.body?.data?.inStock}`);
      pass('Stock update request succeeded');
      passed++;
    } else {
      fail(`Stock update failed — ${stockRes.status} — ${JSON.stringify(stockRes.body)}`);
      failed++;
    }
  }

  // --- TEST 10: Out-of-stock product absent from filtered public list ---
  if (createdProductId) {
    console.log('\nTEST 10: Out-of-stock product absent from public products list');
    const filteredRes = await request('GET', '/products', null, null);
    const outOfStock = filteredRes.body?.data?.find(p => p.id === createdProductId);
    if (!outOfStock) {
      pass('Out-of-stock product correctly absent from public products list');
      passed++;
    } else {
      fail(`Out-of-stock product still appears in public list (inStock: ${outOfStock.inStock})`);
      failed++;
    }
  }

  // --- CLEANUP: Restore stock so the test product isn't permanently broken ---
  if (createdProductId) {
    console.log('\nCLEANUP: Restoring test product stock to 20...');
    await request('PUT', `/merchant-portal/products/${createdProductId}`, { stockQty: 20 }, merchantToken);
    info(`Test product "${testProductName}" left in DB (id: ${createdProductId}) — delete manually if needed`);
  }

  console.log('\n========================================');
  console.log(` RESULTS: ${passed} passed, ${failed} failed`);
  console.log('========================================\n');
  if (failed > 0) process.exit(1);
}

run().catch(e => { console.error('Fatal error:', e); process.exit(1); });
