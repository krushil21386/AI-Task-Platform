import json
import signal
import sys
import time
from datetime import datetime, timezone

# pyrefly: ignore [missing-import]
import redis
# pyrefly: ignore [missing-import]
from pymongo import MongoClient
# pyrefly: ignore [missing-import]
from bson import ObjectId

from config import (
    MONGO_URI,
    REDIS_HOST,
    REDIS_PORT,
    REDIS_PASSWORD,
    WORKER_ID,
    TASK_QUEUE,
    BRPOP_TIMEOUT,
)
from processor import process_task
from logger import log

# Graceful shutdown flag
shutdown_requested = False


def signal_handler(signum, frame):
    """Handle SIGTERM and SIGINT gracefully — finish current job before exiting."""
    global shutdown_requested
    sig_name = signal.Signals(signum).name
    log.info(f"Received {sig_name}. Will shut down after current job completes.")
    shutdown_requested = True


signal.signal(signal.SIGTERM, signal_handler)
signal.signal(signal.SIGINT, signal_handler)


def connect_redis():
    """Connect to Redis with retry logic."""
    while not shutdown_requested:
        try:
            client = redis.Redis(
                host=REDIS_HOST,
                port=REDIS_PORT,
                password=REDIS_PASSWORD if REDIS_PASSWORD else None,
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=10,
                retry_on_timeout=True,
            )
            client.ping()
            log.info("Connected to Redis")
            return client
        except redis.ConnectionError as e:
            log.error(f"Redis connection failed: {e}. Retrying in 5s...")
            time.sleep(5)
        except Exception as e:
            log.error(f"Unexpected Redis error: {e}. Retrying in 5s...")
            time.sleep(5)
    return None


def connect_mongo():
    """Connect to MongoDB with retry logic."""
    while not shutdown_requested:
        try:
            client = MongoClient(
                MONGO_URI,
                serverSelectionTimeoutMS=5000,
                connectTimeoutMS=5000,
                maxPoolSize=10,
            )
            # Verify connection
            client.admin.command("ping")
            db = client.get_default_database()
            if db is None:
                # Extract DB name from URI or use default
                db = client["ai_task_platform"]
            log.info(f"Connected to MongoDB: {db.name}")
            return db
        except Exception as e:
            log.error(f"MongoDB connection failed: {e}. Retrying in 5s...")
            time.sleep(5)
    return None


def update_task(db, task_id: str, update: dict):
    """Update a task document in MongoDB."""
    try:
        db.tasks.update_one(
            {"_id": ObjectId(task_id)},
            update,
        )
    except Exception as e:
        log.error(f"Failed to update task {task_id}: {e}")
        raise


def now_iso():
    """Return current UTC timestamp as ISO string."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def main():
    """Main worker loop: BRPOP from Redis queue, process tasks, update MongoDB."""
    log.info(f"Worker {WORKER_ID} starting...")

    redis_client = connect_redis()
    if redis_client is None:
        log.error("Could not connect to Redis. Exiting.")
        sys.exit(1)

    db = connect_mongo()
    if db is None:
        log.error("Could not connect to MongoDB. Exiting.")
        sys.exit(1)

    log.info(f"Worker {WORKER_ID} ready. Listening on queue: {TASK_QUEUE}")

    while not shutdown_requested:
        try:
            # BRPOP — blocking pop, timeout=BRPOP_TIMEOUT seconds
            result = redis_client.brpop(TASK_QUEUE, timeout=BRPOP_TIMEOUT)

            if result is None:
                # Timeout — no job available, loop back
                continue

            _, raw_job = result
            log.info("Job received from queue")

            try:
                job = json.loads(raw_job)
            except json.JSONDecodeError as e:
                log.error(f"Invalid job JSON: {e}. Skipping.")
                continue

            task_id = job.get("taskId")
            if not task_id:
                log.error("Job missing taskId. Skipping.")
                continue

            # Update status to running
            try:
                update_task(db, task_id, {
                    "$set": {"status": "running", "updatedAt": datetime.now(timezone.utc)},
                    "$push": {"logs": f"Job picked up by {WORKER_ID} at {now_iso()}"},
                })
            except Exception:
                log.error(f"Could not update task {task_id} to running. Skipping.")
                continue

            # Process the task
            try:
                result_value = process_task(job)

                update_task(db, task_id, {
                    "$set": {
                        "status": "success",
                        "result": result_value,
                        "updatedAt": datetime.now(timezone.utc),
                    },
                    "$push": {"logs": f"Completed successfully at {now_iso()}"},
                })
                log.info(f"Task {task_id} completed successfully")

            except Exception as e:
                log.error(f"Task {task_id} failed: {e}")
                update_task(db, task_id, {
                    "$set": {
                        "status": "failed",
                        "updatedAt": datetime.now(timezone.utc),
                    },
                    "$push": {"logs": f"Error: {str(e)} at {now_iso()}"},
                })

        except redis.ConnectionError as e:
            log.error(f"Redis connection lost: {e}. Reconnecting in 5s...")
            time.sleep(5)
            redis_client = connect_redis()
            if redis_client is None:
                log.error("Could not reconnect to Redis. Exiting.")
                break

        except Exception as e:
            log.error(f"Unexpected error in worker loop: {e}. Continuing in 5s...")
            time.sleep(5)

    log.info(f"Worker {WORKER_ID} shutting down gracefully.")
    sys.exit(0)


if __name__ == "__main__":
    main()
