# Architecture Document — AI Task Processing Platform

## 1. System Overview

The AI Task Processing Platform is a distributed, queue-based system designed for asynchronous text transformation tasks. The architecture follows the producer-consumer pattern with clear separation of concerns across five components.

### High-Level Architecture

```
┌──────────────┐     ┌──────────────────┐     ┌─────────────┐
│              │     │                  │     │             │
│   Frontend   │────▶│   Backend API    │────▶│  Redis      │
│   (React +   │◀────│   (Express +     │     │  Queue      │
│    Nginx)    │     │    Node.js)      │     │  (LPUSH)    │
│              │     │                  │     │             │
└──────────────┘     └────────┬─────────┘     └──────┬──────┘
                              │                      │
                              │                      │ BRPOP
                              ▼                      ▼
                     ┌──────────────────┐     ┌─────────────┐
                     │                  │     │             │
                     │    MongoDB       │◀────│   Worker    │
                     │    (Tasks,       │     │   (Python)  │
                     │     Users)       │     │   × N       │
                     │                  │     │             │
                     └──────────────────┘     └─────────────┘
```

### Data Flow — Task Creation

1. **User submits a task** via the React frontend (title, input text, operation type).
2. **Frontend sends POST** `/api/tasks` to the Backend API with a JWT in the Authorization header.
3. **Backend validates** the request, creates a Task document in MongoDB with `status: pending`, and returns the task ID.
4. **User clicks "Run"** on the task detail page, triggering POST `/api/tasks/:id/run`.
5. **Backend resets** the task to `status: pending`, serializes the job as JSON (`{ taskId, operation, inputText }`), and pushes it to the `task_queue` Redis list via `LPUSH`.
6. **Backend returns** the task ID immediately (non-blocking).

### Data Flow — Task Execution

1. **Worker(s)** continuously `BRPOP` from the `task_queue` Redis list (blocking pop with 5-second timeout).
2. **Worker picks up a job**, parses the JSON, and updates the Task document in MongoDB to `status: running` with a log entry.
3. **Worker executes** the operation (uppercase, lowercase, reverse, or word_count) on the input text.
4. **On success**: Worker updates the Task to `status: success`, writes the result, appends a completion log.
5. **On failure**: Worker updates the Task to `status: failed`, appends an error log.
6. **Frontend polls** every 5 seconds via React Query, picks up the updated status, and renders it to the user.

---

## 2. Worker Scaling Strategy

### BRPOP-Based Competing Consumers Pattern

The worker pool follows the **competing consumers** pattern, where multiple worker instances listen on the same Redis list using `BRPOP`. Redis guarantees that each `BRPOP` operation atomically removes and returns exactly one element from the list. This means:

- **No job duplication**: When Worker A pops a job, it is atomically removed from the list. Worker B cannot receive the same job.
- **Fair distribution**: Redis serves BRPOP calls in the order they were received (FIFO among waiting clients), providing naturally fair work distribution.
- **Zero coordination overhead**: Workers require no leader election, distributed locks, or coordination service. Redis itself acts as the job broker.

### Horizontal Scaling via HPA

The Kubernetes Horizontal Pod Autoscaler (HPA) is configured on the worker Deployment:

```yaml
minReplicas: 2     # Always at least 2 workers for availability
maxReplicas: 10    # Scale up to 10 during burst traffic
metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70   # Scale up when avg CPU > 70%
```

**Why CPU-based autoscaling?** Each text operation consumes CPU proportionally to input size. When the queue fills faster than workers can process, CPU utilization rises, triggering HPA to add replicas. When the queue drains, CPU drops, and HPA scales back down.

### Graceful Shutdown on SIGTERM

When Kubernetes sends SIGTERM (during scale-down or rolling update):

1. The worker sets a `shutdown_requested` flag.
2. The current BRPOP call either completes with a job (which is fully processed before exit) or times out (5 seconds max).
3. The worker exits cleanly after finishing the current job.
4. `terminationGracePeriodSeconds: 30` gives ample time for the current job to complete.

This ensures no jobs are lost or left in a half-processed state during deployments or scaling events.

---

## 3. Handling 100k Tasks/Day

### Back-of-Envelope Calculation

| Metric | Value |
|--------|-------|
| Tasks per day | 100,000 |
| Tasks per hour | ~4,167 |
| Tasks per minute | ~69 |
| Tasks per second (average) | **~1.16** |
| Burst factor (10x) | **~11.6 tasks/sec** |

### Capacity Design

**Redis Queue as Buffer:**
- Redis can handle 100,000+ operations/second. At 1.16 tasks/sec average (11.6 burst), Redis is at <0.01% capacity.
- The list acts as an elastic buffer: during traffic spikes, the queue grows; during lulls, workers drain it.
- Memory impact: 100k jobs × ~500 bytes each ≈ 50 MB — negligible for Redis.

**Worker Pool Sizing:**
- Each text operation (uppercase, lowercase, reverse, word_count) completes in <10ms for typical inputs.
- A single worker can process ~100 tasks/second.
- **Baseline**: 3 workers = 300 tasks/sec capacity (260x headroom over average load).
- **HPA scales to 10**: 1000 tasks/sec capacity during sustained bursts.

**MongoDB Write Throughput:**
- Each task involves 3 writes: create, status→running, status→success/failed.
- 100k tasks × 3 = 300k writes/day = ~3.5 writes/sec average.
- MongoDB comfortably handles 10,000+ writes/sec with default configuration.
- Connection pooling (`maxPoolSize: 10` per worker) prevents connection exhaustion.

### Recommended Infrastructure

| Component | Baseline | Burst |
|-----------|----------|-------|
| Worker replicas | 3 | 10 (via HPA) |
| Backend replicas | 2 | 2 |
| MongoDB | 1 replica (standalone) | Consider replica set for HA |
| Redis | 1 instance | Consider Sentinel for HA |

### Estimated Infrastructure Cost (Cloud)

| Resource | Spec | Monthly Cost (est.) |
|----------|------|-------------------|
| 3× Worker pods | 200m-1000m CPU, 256-512Mi RAM | ~$15-30 |
| 2× Backend pods | 100m-500m CPU, 128-512Mi RAM | ~$10-20 |
| 2× Frontend pods | 50m-200m CPU, 64-128Mi RAM | ~$5-10 |
| MongoDB (managed) | 10 GB storage | ~$25-50 |
| Redis (managed) | 2 GB | ~$15-25 |
| **Total** | | **~$70-135/month** |

### Optimization Opportunities

1. **Batch status updates**: Accumulate log entries and write in batches to reduce MongoDB round-trips.
2. **Redis pipelining**: If workers process multiple small jobs, pipeline the BRPOP → result update sequence.
3. **Result caching**: Cache frequently requested task results in Redis to reduce MongoDB reads.

---

## 4. Database Indexing Strategy

### Task Model Indexes

The Task model defines four indexes, each optimized for specific access patterns:

#### 1. Compound Index: `{ userId: 1, status: 1 }`

**Use case**: Dashboard query — "Show me all my tasks, filterable by status."

```javascript
// This query uses the compound index efficiently
Task.find({ userId: req.user.id })           // Uses left prefix
Task.find({ userId: req.user.id, status: 'pending' })  // Uses full index
```

**Why compound?** The dashboard always filters by `userId` first (authenticated user can only see their own tasks). Adding `status` allows efficient filtering without a collection scan. The index supports both "all my tasks" (prefix match on userId) and "my pending tasks" (full compound match).

#### 2. Single Index: `{ createdAt: -1 }`

**Use case**: Time-sorted task listing, admin monitoring, pagination.

```javascript
Task.find().sort({ createdAt: -1 }).limit(50)  // Latest tasks first
```

**Why descending?** Most queries want the newest tasks first. The descending index directly supports this sort order without an in-memory sort.

#### 3. Compound Index: `{ status: 1, createdAt: -1 }`

**Use case**: Worker monitoring dashboard — "Show all running tasks, newest first."

```javascript
Task.find({ status: 'running' }).sort({ createdAt: -1 })
Task.find({ status: 'failed' }).sort({ createdAt: -1 }).limit(20)
```

**Why this combination?** Operators monitoring the system need to quickly find stuck or failed tasks. This index supports filtering by status and sorting by time without a collection scan.

#### 4. Partial Index: `{ status: 1, createdAt: 1 }` (where status = 'pending')

**Use case**: Detecting stuck tasks — cron job that requeues tasks pending for too long.

```javascript
// Efficiently finds only pending tasks older than 10 minutes
Task.find({
  status: 'pending',
  createdAt: { $lt: new Date(Date.now() - 10 * 60 * 1000) }
})
```

**Why partial?** At any given time, most tasks are in `success` or `failed` state. A partial index on `status: 'pending'` is dramatically smaller than a full index, reducing storage and improving write performance. Only documents matching the filter expression are indexed.

---

## 5. Redis Failure Handling

### Worker Retry Loop

When the worker loses its Redis connection:

1. The `redis.ConnectionError` exception is caught in the main loop.
2. The worker logs the error and waits 5 seconds.
3. The `connect_redis()` function retries indefinitely with 5-second delays until a connection is reestablished.
4. Once reconnected, the worker resumes `BRPOP` on the task queue.

**Exponential backoff recommendation for production:**

```python
def connect_redis_with_backoff():
    delay = 1  # Start at 1 second
    max_delay = 60  # Cap at 60 seconds
    while not shutdown_requested:
        try:
            client = redis.Redis(...)
            client.ping()
            return client
        except redis.ConnectionError:
            log.error(f"Redis connection failed. Retrying in {delay}s...")
            time.sleep(delay)
            delay = min(delay * 2, max_delay)
```

### Redis High Availability — Production Recommendations

| Level | Solution | Description |
|-------|----------|-------------|
| **Minimum** | Redis Sentinel | 3-node Sentinel cluster monitors a primary + replica. Automatic failover within seconds. |
| **Recommended** | Redis Cluster | Sharded, multi-master deployment. Supports horizontal scaling of both reads and writes. |
| **Managed** | AWS ElastiCache / Azure Cache / GCP Memorystore | Fully managed Redis with built-in replication, failover, and backups. |

### Handling Stuck Tasks

If Redis fails during the window between `LPUSH` (backend) and `BRPOP` (worker), or if a worker crashes mid-processing, tasks may be stuck in `pending` or `running` state indefinitely.

**Recommended: Requeue cron job**

```javascript
// Run every 5 minutes via node-cron or Kubernetes CronJob
const stuckTasks = await Task.find({
  status: { $in: ['pending', 'running'] },
  updatedAt: { $lt: new Date(Date.now() - 10 * 60 * 1000) } // Stuck > 10 min
});

for (const task of stuckTasks) {
  task.status = 'pending';
  task.logs.push(`Requeued by cron at ${new Date().toISOString()}`);
  await task.save();
  await redisClient.lpush('task_queue', JSON.stringify({
    taskId: task._id.toString(),
    operation: task.operation,
    inputText: task.inputText,
  }));
}
```

### Backend Graceful Degradation

When the backend cannot reach Redis for `LPUSH`:

```javascript
try {
  await redisClient.lpush('task_queue', job);
} catch (redisError) {
  task.status = 'failed';
  task.logs.push(`Redis unavailable at ${new Date().toISOString()}`);
  await task.save();
  return res.status(503).json({
    error: 'Task queue service unavailable. Please try again later.'
  });
}
```

The 503 response signals to the frontend that the issue is temporary and retryable.

---

## 6. Staging vs. Production Environments

### Two Argo CD Applications

The infrastructure supports separate staging and production environments through two Argo CD Application resources:

**Staging Application:**
```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: ai-task-platform-staging
  namespace: argocd
spec:
  source:
    repoURL: https://github.com/YOUR_USERNAME/infra-repo
    targetRevision: staging    # Tracks the staging branch
    path: manifests
  destination:
    namespace: ai-task-platform-staging
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

**Production Application:**
```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: ai-task-platform-prod
  namespace: argocd
spec:
  source:
    repoURL: https://github.com/YOUR_USERNAME/infra-repo
    targetRevision: main       # Tracks the main branch
    path: manifests
  destination:
    namespace: ai-task-platform-prod
  syncPolicy:
    automated:
      selfHeal: true
      # NOTE: No `prune: true` in prod — manual review required for deletions
```

### Environment Differences

| Aspect | Staging | Production |
|--------|---------|------------|
| **Namespace** | `ai-task-platform-staging` | `ai-task-platform-prod` |
| **Branch** | `staging` | `main` |
| **Worker replicas** | 1 | 3 (min), 10 (max via HPA) |
| **Backend replicas** | 1 | 2 |
| **CPU limits** | Lower (50% of prod) | Full limits as specified |
| **MongoDB** | Standalone, 5Gi | Replica set, 50Gi |
| **Redis** | Standalone, 1Gi | Sentinel, 5Gi |
| **Auto-sync prune** | Yes | No (manual deletion review) |
| **Log level** | `debug` | `info` |

### CI/CD Promotion Flow

```
Developer pushes to main
        │
        ▼
┌─────────────────┐
│  CI: Lint/Test   │
│  Build images    │
│  Push to Docker  │
│  Hub with SHA    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Update infra-repo│
│ `staging` branch │
│ with new SHA tags│
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Argo CD auto-    │
│ syncs staging    │
│ namespace        │
└────────┬────────┘
         │
    QA validates
         │
         ▼
┌─────────────────┐
│ Manual PR from   │
│ staging → main   │
│ in infra-repo    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Argo CD auto-    │
│ syncs production │
│ namespace        │
└─────────────────┘
```

**Key principle:** Production deployments require an explicit merge/PR from the `staging` branch to `main` in the infra-repo. This serves as the manual promotion gate, allowing QA validation in staging before any change reaches production.

Alternative approaches for the promotion gate:
- **Argo CD Sync Waves**: Annotate resources with `argocd.argoproj.io/sync-wave` to control deployment order.
- **Manual Sync**: Disable `automated` sync on the production Application and require manual `argocd app sync` to deploy.
- **Argo Rollouts**: Use canary or blue-green deployment strategies with automated rollback based on metrics.
