// Minimal Eureka v2 client — register, heartbeat, deregister.
// The Spring Cloud Eureka server requires XML payloads for registration;
// eureka-js-client only sends JSON, so we talk to the REST API directly.

const EUREKA_HOST = process.env.EUREKA_HOST || 'localhost';
const EUREKA_PORT = process.env.EUREKA_PORT || 8761;
const PORT = process.env.PORT || 8083;
const HOST_NAME = process.env.EUREKA_INSTANCE_HOST || 'localhost';
const IP_ADDR = process.env.EUREKA_INSTANCE_IP || '127.0.0.1';
const APP_ID = 'USER-SERVICE';

const BASE_URL = `http://${EUREKA_HOST}:${EUREKA_PORT}/eureka/v2/apps`;
const INSTANCE_URL = `${BASE_URL}/${APP_ID}/${HOST_NAME}`;

const HEARTBEAT_INTERVAL_MS = 30_000;
const REGISTER_RETRY_MS = 10_000;
let heartbeatTimer = null;
let retryTimer = null;

function instanceXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<instance>
  <hostName>${HOST_NAME}</hostName>
  <app>${APP_ID}</app>
  <ipAddr>${IP_ADDR}</ipAddr>
  <status>UP</status>
  <overriddenStatus>UNKNOWN</overriddenStatus>
  <port enabled="true">${PORT}</port>
  <vipAddress>user-service</vipAddress>
  <secureVipAddress>false</secureVipAddress>
  <dataCenterInfo class="com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo">
    <name>Netflix</name>
  </dataCenterInfo>
  <leaseInfo>
    <renewalIntervalInSecs>30</renewalIntervalInSecs>
    <durationInSecs>90</durationInSecs>
  </leaseInfo>
  <statusPageUrl>http://${HOST_NAME}:${PORT}/health</statusPageUrl>
  <healthCheckUrl>http://${HOST_NAME}:${PORT}/health</healthCheckUrl>
  <homePageUrl>http://${HOST_NAME}:${PORT}/</homePageUrl>
</instance>`;
}

async function register() {
  const res = await fetch(`${BASE_URL}/${APP_ID}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml' },
    body: instanceXml(),
  });

  if (res.status !== 204) {
    throw new Error(`Eureka registration failed: ${res.status} ${await res.text()}`);
  }
}

async function heartbeat() {
  try {
    const res = await fetch(`${INSTANCE_URL}?status=UP`, { method: 'PUT' });
    // 404 means the lease expired — register again
    if (res.status === 404) await register();
  } catch (err) {
    console.error('Eureka heartbeat failed:', err.message);
  }
}

async function deregister() {
  try {
    await fetch(INSTANCE_URL, { method: 'DELETE' });
  } catch (err) {
    console.error('Eureka deregister failed:', err.message);
  }
}

function start(callback) {
  register()
    .then(() => {
      heartbeatTimer = setInterval(heartbeat, HEARTBEAT_INTERVAL_MS);
      heartbeatTimer.unref();
      callback(null);
    })
    .catch((err) => {
      // Eureka may still be booting — retry instead of giving up.
      console.error('Eureka registration failed, retrying:', err.message);
      retryTimer = setInterval(() => {
        register()
          .then(() => {
            clearInterval(retryTimer);
            retryTimer = null;
            heartbeatTimer = setInterval(heartbeat, HEARTBEAT_INTERVAL_MS);
            heartbeatTimer.unref();
            callback(null);
          })
          .catch(() => { /* keep retrying */ });
      }, REGISTER_RETRY_MS);
      retryTimer.unref();
    });
}

async function stop() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  if (retryTimer) clearInterval(retryTimer);
  await deregister();
}

module.exports = { start, stop };
