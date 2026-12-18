from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse

from app.clients import DependencyError, OrderClient, ProductClient
from app.config import settings
from app.security import CurrentUser, get_current_user
from app.services.recommendations import RecommendationService

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])

_product_client = ProductClient()
_order_client = OrderClient()
_service = RecommendationService(_product_client, _order_client)


def get_service() -> RecommendationService:
    return _service


def _dep_error(exc: DependencyError):
    return JSONResponse(
        status_code=503,
        content={
            "status": 503,
            "error": "Service Unavailable",
            "message": "A recommendation data source is unavailable",
        },
    )


@router.get("/health")
async def health():
    return {"status": "UP", "service": "ai-recommendation-service"}


@router.get("/personalized")
async def personalized(
        user: CurrentUser = Depends(get_current_user),
        service: RecommendationService = Depends(get_service),
        limit: int | None = Query(default=None, ge=1, le=settings.max_limit)):
    try:
        return await service.personalized(
            user.raw_token, user.email, limit,
            settings.default_limit, settings.max_limit,
            settings.max_profile_fetches)
    except DependencyError as exc:
        return _dep_error(exc)


@router.get("/similar/{product_id}")
async def similar(
        product_id: int,
        user: CurrentUser = Depends(get_current_user),
        service: RecommendationService = Depends(get_service),
        limit: int | None = Query(default=None, ge=1, le=settings.max_limit)):
    try:
        return await service.similar(
            product_id, limit, settings.default_limit, settings.max_limit)
    except DependencyError as exc:
        return _dep_error(exc)


@router.get("/trending")
async def trending(
        user: CurrentUser = Depends(get_current_user),
        service: RecommendationService = Depends(get_service),
        limit: int | None = Query(default=None, ge=1, le=settings.max_limit)):
    try:
        return await service.trending(
            user.raw_token, limit, settings.default_limit, settings.max_limit)
    except DependencyError as exc:
        return _dep_error(exc)


@router.get("/frequently-bought-together/{product_id}")
async def frequently_bought_together(
        product_id: int,
        user: CurrentUser = Depends(get_current_user),
        service: RecommendationService = Depends(get_service),
        limit: int | None = Query(default=None, ge=1, le=settings.max_limit)):
    try:
        return await service.frequently_bought_together(
            product_id, user.raw_token, limit,
            settings.default_limit, settings.max_limit)
    except DependencyError as exc:
        return _dep_error(exc)
