# Stage 1: Builder — install dependencies
FROM python:3.11-slim AS builder

WORKDIR /install

COPY requirements.txt .
RUN pip install --prefix=/install --no-cache-dir -r requirements.txt

# Stage 2: Production
FROM python:3.11-slim

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /install /usr/local

# Copy application source
COPY . .

# Create non-root user
RUN groupadd -g 1001 workergroup && \
    useradd -u 1001 -g workergroup -s /bin/bash -m worker && \
    chown -R worker:workergroup /app

USER worker

CMD ["python", "main.py"]
