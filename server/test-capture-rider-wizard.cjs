const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { createTestPassword } = require('./test-support/passwords.cjs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR = 'C:\\Users\\Al-Noor\\.gemini\\antigravity\\brain\\ad2f98f6-d334-412d-9d24-5403d750b305';

async function main() {
  const testPassword = createTestPassword();
  console.log('Launching Chrome...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,950'],
    defaultViewport: { width: 1280, height: 950 }
  });

  const page = await browser.newPage();

  console.log('Navigating to http://localhost:5173/rider...');
  await page.goto('http://localhost:5173/rider', { waitUntil: 'networkidle0' });

  // Clear any existing rider tokens to test public unauthenticated registration wizard
  await page.evaluate(() => {
    localStorage.removeItem('qb_rider_token');
    localStorage.removeItem('qb_rider_user');
  });
  await page.reload({ waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1000));

  // Screenshot 1: Step 1 (Personal Info)
  const step1Path = path.join(ARTIFACT_DIR, 'step1-personal-info.png');
  await page.screenshot({ path: step1Path, fullPage: false });
  console.log('✅ Captured Step 1 screenshot:', step1Path);

  // Fill Step 1 fields
  console.log('Filling Step 1...');
  await page.evaluate((testPassword) => {
    const inputs = document.querySelectorAll('input');
    // Name, Father, DOB, Phone, Email, Password
    for (const input of inputs) {
      if (input.placeholder?.includes('Muhammad Tariq')) {
        input.value = 'Tariq Mehmood Khan';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (input.placeholder?.includes('Haji Abdul Karim')) {
        input.value = 'Abdul Karim Khan';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (input.type === 'date') {
        input.value = '1998-05-14';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (input.placeholder?.includes('0312')) {
        input.value = '03337890123';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (input.placeholder?.includes('rider@example.pk')) {
        input.value = 'tariq.wizard@quettabazaar.pk';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (input.type === 'password') {
        input.value = testPassword;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    const textarea = document.querySelector('textarea');
    if (textarea) {
      textarea.value = 'House # 42, Street 8, Satellite Town, Quetta';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, testPassword);

  await new Promise((r) => setTimeout(r, 500));
  // Capture Step 1 with filled data & auto-calculated age
  const step1FilledPath = path.join(ARTIFACT_DIR, 'step1-personal-info-filled.png');
  await page.screenshot({ path: step1FilledPath, fullPage: false });
  console.log('✅ Captured Step 1 filled screenshot:', step1FilledPath);

  // Click Next to Step 2
  console.log('Navigating to Step 2...');
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const nextBtn = buttons.find((b) => b.innerText.includes('Continue to Step 2') || b.innerText.includes('Step 2'));
    if (nextBtn) nextBtn.click();
  });
  await new Promise((r) => setTimeout(r, 800));

  // Screenshot 2: Step 2 (Identity & Licence)
  const step2Path = path.join(ARTIFACT_DIR, 'step2-identity-licence.png');
  await page.screenshot({ path: step2Path, fullPage: false });
  console.log('✅ Captured Step 2 screenshot:', step2Path);

  // Fill Step 2 fields
  console.log('Filling Step 2...');
  await page.evaluate(() => {
    const inputs = document.querySelectorAll('input');
    for (const input of inputs) {
      if (input.placeholder?.includes('54400')) {
        input.value = '54400-9876543-1';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (input.placeholder?.includes('QTA-DL')) {
        input.value = 'QTA-DL-2024-8891';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (input.type === 'date') {
        input.value = '2028-12-31';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  });

  await new Promise((r) => setTimeout(r, 500));
  const step2FilledPath = path.join(ARTIFACT_DIR, 'step2-identity-licence-filled.png');
  await page.screenshot({ path: step2FilledPath, fullPage: false });
  console.log('✅ Captured Step 2 filled screenshot:', step2FilledPath);

  // Click Next to Step 3
  console.log('Navigating to Step 3...');
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const nextBtn = buttons.find((b) => b.innerText.includes('Continue to Step 3') || b.innerText.includes('Motorcycle Info'));
    if (nextBtn) nextBtn.click();
  });
  await new Promise((r) => setTimeout(r, 800));

  // Screenshot 3: Step 3 (Motorcycle Information)
  const step3Path = path.join(ARTIFACT_DIR, 'step3-motorcycle-info.png');
  await page.screenshot({ path: step3Path, fullPage: false });
  console.log('✅ Captured Step 3 screenshot:', step3Path);

  // Fill Step 3 plate number & toggle
  console.log('Filling Step 3 plate number...');
  await page.evaluate(() => {
    const inputs = document.querySelectorAll('input');
    for (const input of inputs) {
      if (input.placeholder?.includes('QTA-8921')) {
        input.value = 'QTA-4912';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  });
  await new Promise((r) => setTimeout(r, 500));

  // Click Step 4 directly in Stepper to test Step 4 view
  console.log('Navigating to Step 4 (Registration Fee & Final Submit)...');
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const step4Btn = buttons.find((b) => b.innerText.includes('Registration Fee') || b.innerText.includes('Step 4'));
    if (step4Btn) step4Btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));

  // Screenshot 4: Step 4 (Registration Fee, Terms Checkbox & Final Submit Button)
  const step4Path = path.join(ARTIFACT_DIR, 'step4-registration-fee.png');
  await page.screenshot({ path: step4Path, fullPage: false });
  console.log('✅ Captured Step 4 screenshot:', step4Path);

  // Test checking the terms checkbox
  console.log('Toggling Terms & Conditions checkbox in Step 4...');
  await page.evaluate(() => {
    const checkbox = document.querySelector('input[type="checkbox"]');
    if (checkbox) {
      checkbox.click();
    }
  });
  await new Promise((r) => setTimeout(r, 400));
  const step4CheckedPath = path.join(ARTIFACT_DIR, 'step4-terms-accepted.png');
  await page.screenshot({ path: step4CheckedPath, fullPage: false });
  console.log('✅ Captured Step 4 with terms checked:', step4CheckedPath);

  // Also test Rider Sign In button toggle
  console.log('Testing Rider Sign In toggle button...');
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const signInBtn = buttons.find((b) => b.innerText.includes('Rider Sign In'));
    if (signInBtn) signInBtn.click();
  });
  await new Promise((r) => setTimeout(r, 800));

  const signInPath = path.join(ARTIFACT_DIR, 'rider-signin-preserved.png');
  await page.screenshot({ path: signInPath, fullPage: false });
  console.log('✅ Captured Rider Sign In screenshot:', signInPath);

  await browser.close();
  console.log('\nAll browser screenshots captured successfully!');
}

main().catch((err) => {
  console.error('Puppeteer runner error:', err);
  process.exit(1);
});
