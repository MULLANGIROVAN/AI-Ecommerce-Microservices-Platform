from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings

bearer = HTTPBearer(auto_error=False)

JWT_ALGORITHMS = ["HS256", "HS384", "HS512"]


@dataclass
class CurrentUser:
    email: str
    role: str | None
    raw_token: str


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> CurrentUser:
    """Verify the JWT issued by auth-service — same secret and HS* family
    as the other services. Identity comes from the `sub` claim only;
    a client-supplied user id is never trusted."""
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing or invalid Authorization header")
    try:
        decoded = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=JWT_ALGORITHMS,
            options={"require": ["exp", "sub"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")

    email = decoded.get("sub")
    if not email:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    return CurrentUser(email=email, role=decoded.get("role"), raw_token=credentials.credentials)
