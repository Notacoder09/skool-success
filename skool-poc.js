// Proof-of-concept: hit Skool's internal API with a creator's own session cookies
// and print back the list of groups they belong to.
//
// Run: `npm start` (after `npm install` and filling in `.env`).

import 'dotenv/config';

const BASE_URL = 'https://api2.skool.com';

// Standard desktop Chrome UA. Skool's edge may reject obviously-bot UAs, so we
// match what a real browser would send.
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required env var: ${name}`);
    console.error('Copy .env.example to .env and fill in values from your browser session.');
    process.exit(1);
  }
  return value;
}

function buildHeaders({ authToken, clientId }) {
  return {
    // Both cookies are required. Skool's gateway uses `auth_token` (JWT) for
    // identity and `client_id` to bind the session to a device/browser.
    Cookie: `client_id=${clientId}; auth_token=${authToken}`,
    Origin: 'https://www.skool.com',
    Referer: 'https://www.skool.com/',
    Accept: '*/*',
    'Accept-Encoding': 'gzip, deflate, br, zstd',
    'Accept-Language': 'en-US,en;q=0.9',
    'User-Agent': USER_AGENT,
  };
}

async function fetchGroups({ userId, authToken, clientId }) {
  const url = `${BASE_URL}/users/${encodeURIComponent(userId)}/groups?offset=0&limit=11`;
  const headers = buildHeaders({ authToken, clientId });

  console.log(`GET ${url}`);
  const response = await fetch(url, { method: 'GET', headers });

  console.log(`Status: ${response.status} ${response.statusText}`);

  // Read the body as text first so we can show it verbatim if JSON parsing fails.
  const raw = await response.text();

  if (response.status === 401) {
    throw new Error(
      'Authentication failed (401). Your AUTH_TOKEN or CLIENT_ID is likely ' +
        'expired — log back into skool.com and copy fresh cookie values.'
    );
  }

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}\n${raw}`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      `Expected JSON but got content-type "${contentType}". First 500 chars:\n` +
        raw.slice(0, 500)
    );
  }

  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`Could not parse JSON response: ${err.message}\nRaw:\n${raw.slice(0, 500)}`);
  }
}

async function main() {
  const authToken = requireEnv('AUTH_TOKEN');
  const clientId = requireEnv('CLIENT_ID');
  const userId = requireEnv('USER_ID');

  try {
    const data = await fetchGroups({ userId, authToken, clientId });
    console.log('Response body:');
    console.log(JSON.stringify(data, null, 2));
  } catch (err) {
    // Network errors from fetch surface as TypeError with a `cause`.
    if (err instanceof TypeError && err.cause) {
      console.error(`Network error: ${err.cause.code ?? err.cause.message ?? err.cause}`);
    } else {
      console.error(err.message);
    }
    process.exit(1);
  }
}

main();
