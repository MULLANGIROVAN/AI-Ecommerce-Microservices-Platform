from pydantic import BaseModel, Field


class RecommendationItem(BaseModel):
    product_id: int
    name: str | None = None
    category: str | None = None
    price: float | None = None
    score: float
    reason: str


class RecommendationList(BaseModel):
    algorithm: str
    scope: str = "catalog"  # catalog | user | global
    items: list[RecommendationItem] = Field(default_factory=list)
