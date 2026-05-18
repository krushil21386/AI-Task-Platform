import os
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/ai_task_platform")
MONGO_USERNAME = os.getenv("MONGO_USERNAME", "")
MONGO_PASSWORD = os.getenv("MONGO_PASSWORD", "")

REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))
REDIS_PASSWORD = os.getenv("REDIS_PASSWORD", None)

WORKER_ID = os.getenv("WORKER_ID", f"worker-{os.getpid()}")
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")

TASK_QUEUE = "task_queue"
BRPOP_TIMEOUT = 5  # seconds
