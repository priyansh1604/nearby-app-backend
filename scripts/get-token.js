require('dotenv').config();
const https = require('https');

// Replace with your Firebase Web API Key
// Found in Firebase Console → Project Settings → General → Web API Key
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY;

// Test phone number you added in Firebase Console
const PHONE_NUMBER = process.env.TEST_PHONE || '+919999999999';
const TEST_OTP = process.env.TEST_OTP || '123456';

function post(url, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
    };
    const req = https.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => resolve(JSON.parse(raw)));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function main() {
  if (!FIREBASE_API_KEY) {
    console.error('Add FIREBASE_API_KEY to your .env file');
    process.exit(1);
  }

  console.log(`\nSending OTP to ${PHONE_NUMBER}...`);
  const sendOtp = await post(
    `https://identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${FIREBASE_API_KEY}`,
    { phoneNumber: PHONE_NUMBER, recaptchaToken: 'ignored-for-test-numbers' }
  );

  if (!sendOtp.sessionInfo) {
    console.error('Failed to send OTP:', sendOtp);
    process.exit(1);
  }

  console.log(`Verifying OTP: ${TEST_OTP}...`);
  const verify = await post(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${FIREBASE_API_KEY}`,
    { sessionInfo: sendOtp.sessionInfo, code: TEST_OTP }
  );

  if (!verify.idToken) {
    console.error('Failed to verify OTP:', verify);
    process.exit(1);
  }

  console.log('\n✓ Firebase ID Token (copy this):\n');
  console.log(verify.idToken);
  console.log('\n✓ Token expires in:', Math.floor(verify.expiresIn / 60), 'minutes');
}

main();
