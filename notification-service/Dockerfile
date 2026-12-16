# ---- Dependencies stage ----
FROM python:3.12-slim AS deps
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# ---- Runtime stage ----
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

RUN useradd --create-home --uid 1000 appuser
COPY --from=deps /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=deps /usr/local/bin /usr/local/bin
COPY app ./app
COPY requirements.txt ./

USER appuser
EXPOSE 8086

# Schema is created at startup (Base.metadata.create_all). For production,
# switch to Alembic migrations and run `alembic upgrade head` here instead.
# Requires env vars at runtime — see .env.example (DATABASE_URL, JWT_SECRET,
# INTERNAL_SERVICE_TOKEN, EMAIL_*/SMTP_*, EUREKA_*).
CMD ["python", "-m", "app"]
