"""Minimal Eureka v2 client — register, heartbeat, deregister.

Same REST/XML approach as the Node services (user-service, payment-service):
the Spring Eureka server requires XML payloads, and no maintained Python
client handles this reliably, so we talk to the REST API directly."""

import asyncio
import logging

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

APP_ID = "NOTIFICATION-SERVICE"
BASE_URL = f"http://{settings.eureka_host}:{settings.eureka_port}/eureka/v2/apps"
INSTANCE_URL = f"{BASE_URL}/{APP_ID}/{settings.eureka_instance_host}"

HEARTBEAT_INTERVAL_S = 30
REGISTER_RETRY_S = 10


def _instance_xml() -> str:
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<instance>
  <hostName>{settings.eureka_instance_host}</hostName>
  <app>{APP_ID}</app>
  <ipAddr>{settings.eureka_instance_ip}</ipAddr>
  <status>UP</status>
  <overriddenStatus>UNKNOWN</overriddenStatus>
  <port enabled="true">{settings.port}</port>
  <vipAddress>notification-service</vipAddress>
  <secureVipAddress>false</secureVipAddress>
  <dataCenterInfo class="com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo">
    <name>Netflix</name>
  </dataCenterInfo>
  <leaseInfo>
    <renewalIntervalInSecs>30</renewalIntervalInSecs>
    <durationInSecs>90</durationInSecs>
  </leaseInfo>
  <statusPageUrl>http://{settings.eureka_instance_host}:{settings.port}/api/notifications/health</statusPageUrl>
  <healthCheckUrl>http://{settings.eureka_instance_host}:{settings.port}/api/notifications/health</healthCheckUrl>
  <homePageUrl>http://{settings.eureka_instance_host}:{settings.port}/</homePageUrl>
</instance>"""


async def _register(client: httpx.AsyncClient) -> None:
    res = await client.post(
        f"{BASE_URL}/{APP_ID}",
        content=_instance_xml(),
        headers={"Content-Type": "application/xml"},
    )
    if res.status_code != 204:
        raise RuntimeError(f"Eureka registration failed: {res.status_code} {res.text}")


async def _heartbeat(client: httpx.AsyncClient) -> None:
    try:
        res = await client.put(f"{INSTANCE_URL}?status=UP")
        if res.status_code == 404:
            await _register(client)
    except Exception as exc:
        logger.warning("Eureka heartbeat failed: %s", exc)


async def eureka_loop(stop_event: asyncio.Event) -> None:
    """Register with retry, then heartbeat until shutdown. Mirrors the
    Node services: registration retries every 10s until Eureka is up."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        while not stop_event.is_set():
            try:
                await _register(client)
                logger.info("Registered with Eureka as %s", APP_ID)
                break
            except Exception as exc:
                logger.warning("Eureka registration failed, retrying: %s", exc)
                try:
                    await asyncio.wait_for(stop_event.wait(), timeout=REGISTER_RETRY_S)
                    return
                except asyncio.TimeoutError:
                    continue
        while not stop_event.is_set():
            await _heartbeat(client)
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=HEARTBEAT_INTERVAL_S)
            except asyncio.TimeoutError:
                pass
        try:
            await client.delete(INSTANCE_URL)
        except Exception as exc:
            logger.warning("Eureka deregister failed: %s", exc)
