# notification_system_design.md

---

## Stage 1

### Campus Notification Platform — REST API Design

#### Core Actions the Notification Platform Must Support

| Action | HTTP Method | Endpoint | Description |
|---|---|---|---|
| List notifications | GET | `/api/v1/notifications` | Fetch all notifications for the logged-in student |
| Get single notification | GET | `/api/v1/notifications/:id` | Fetch details of one notification |
| Mark as read | PATCH | `/api/v1/notifications/:id/read` | Mark a notification as read |
| Mark all as read | PATCH | `/api/v1/notifications/read-all` | Mark every unread notification as read |
| Delete notification | DELETE | `/api/v1/notifications/:id` | Soft-delete a notification for the student |
| Create notification (admin) | POST | `/api/v1/notifications` | HR/admin creates and dispatches a notification |

---

#### Request / Response Schemas

##### `GET /api/v1/notifications`

**Request Headers**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Query Parameters**
| Parameter | Type | Description |
|---|---|---|
| `type` | string | Filter by type: `Placement`, `Event`, `Result` |
| `isRead` | boolean | Filter by read status |
| `page` | integer | Page number (default 1) |
| `limit` | integer | Items per page (default 20, max 100) |

**Response `200 OK`**
```json
{
  "data": [
    {
      "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
      "type": "Result",
      "message": "mid-sem",
      "isRead": false,
      "createdAt": "2026-04-22T17:51:30Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150
  }
}
```

---

##### `POST /api/v1/notifications` (admin only)

**Request Headers**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Request Body**
```json
{
  "type": "Placement",
  "message": "CSX Corporation hiring",
  "targetStudentIDs": ["all"]
}
```
`targetStudentIDs` accepts `"all"` or an array of specific student UUIDs.

**Response `201 Created`**
```json
{
  "id": "b283218f-ea5a-4b7c-93a9-1f2f240d64b0",
  "type": "Placement",
  "message": "CSX Corporation hiring",
  "createdAt": "2026-04-22T17:51:18Z",
  "dispatchedTo": 50000
}
```

---

##### `PATCH /api/v1/notifications/:id/read`

**Request Headers**
```
Authorization: Bearer <jwt_token>
```

**Response `200 OK`**
```json
{
  "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
  "isRead": true,
  "updatedAt": "2026-05-16T10:00:00Z"
}
```

---

##### `DELETE /api/v1/notifications/:id`

**Response `200 OK`**
```json
{
  "message": "Notification deleted successfully"
}
```

---

#### Real-Time Notification Mechanism

**Chosen approach: WebSockets (via Socket.IO)**

When the HR admin triggers `POST /api/v1/notifications`, the backend:
1. Saves the notification records to the database.
2. Publishes an event to a message broker (Redis Pub/Sub or a queue).
3. A notification worker subscribes to the broker and emits the event to the relevant Socket.IO rooms (one room per `studentID`).
4. The frontend Socket.IO client receives the event and updates the UI in real time.

```
Client ──WS──► Socket.IO Server ◄── Redis Pub/Sub ◄── API Server
```

Each student joins a room named `student:<studentID>` upon login. The server emits `new_notification` events to that room.

---

## Stage 2

### Persistent Storage — Database Choice & Schema

#### Recommended Database: PostgreSQL

**Reasoning:** Notifications have clear relational structure (students ↔ notifications). PostgreSQL offers ACID guarantees, strong support for `ENUM` types, composite indexes, and `JSONB` for extensible payloads — all important at 5 M+ notification scale.

---

#### DB Schema (PostgreSQL)

```sql
-- Students (pre-existing or imported from academic system)
CREATE TABLE students (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(255)        NOT NULL,
  email      VARCHAR(255) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

-- Notification type enum
CREATE TYPE notification_type AS ENUM ('Placement', 'Event', 'Result');

-- Notifications master table
CREATE TABLE notifications (
  id         UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
  type       notification_type NOT NULL,
  message    TEXT              NOT NULL,
  created_at TIMESTAMPTZ       NOT NULL DEFAULT NOW()
);

-- Per-student notification inbox (fan-out on write)
CREATE TABLE student_notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id      UUID        NOT NULL REFERENCES students(id)      ON DELETE CASCADE,
  notification_id UUID        NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  is_read         BOOLEAN     NOT NULL DEFAULT FALSE,
  read_at         TIMESTAMPTZ,
  deleted_at      TIMESTAMPTZ,           -- soft delete
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, notification_id)
);
```

---

#### Key Queries

**Fetch unread notifications for a student (Stage 3 slow query)**
```sql
SELECT n.id, n.type, n.message, n.created_at
FROM   student_notifications sn
JOIN   notifications n ON n.id = sn.notification_id
WHERE  sn.student_id = '1042'::uuid
  AND  sn.is_read    = FALSE
  AND  sn.deleted_at IS NULL
ORDER  BY n.created_at DESC;
```

**Count unread notifications**
```sql
SELECT COUNT(*)
FROM   student_notifications
WHERE  student_id = '1042'::uuid
  AND  is_read    = FALSE
  AND  deleted_at IS NULL;
```

---

#### Scalability Problems as Data Grows

1. **Full-table scans on `student_notifications`** — without indexes the query above scans all 5 M rows.
2. **Fan-out write amplification** — sending to 50 000 students creates 50 000 inserts per notification event; peak write load is severe.
3. **Index bloat** — very large tables with frequent writes cause B-tree index fragmentation.
4. **Connection exhaustion** — many concurrent students polling or maintaining WebSocket sessions.

**Solutions:**
- Composite indexes (see Stage 3).
- Async fan-out via a queue (see Stage 5).
- Read replicas for `GET` queries.
- Table partitioning by `created_at` (monthly partitions) to keep hot data small.
- Redis cache for unread counts (invalidated on write).

---

## Stage 3

### Query Optimisation

#### Why the Original Query Is Slow

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

With 50 000 students and 5 000 000 notifications PostgreSQL must scan the entire `notifications` table because there is no index on `(studentID, isRead, createdAt)`. Using `SELECT *` also fetches columns the application may not need, increasing I/O.

#### Optimised Query (against the normalised schema)

```sql
SELECT n.id, n.type, n.message, n.created_at
FROM   student_notifications sn
JOIN   notifications n ON n.id = sn.notification_id
WHERE  sn.student_id = $1
  AND  sn.is_read    = FALSE
  AND  sn.deleted_at IS NULL
ORDER  BY n.created_at DESC
LIMIT  50;                        -- always paginate
```

#### Indexes to Add

```sql
-- Primary filter: student_id + is_read + created_at (covering index)
CREATE INDEX idx_sn_student_unread
  ON student_notifications (student_id, is_read, created_at DESC)
  WHERE is_read = FALSE AND deleted_at IS NULL;

-- For the notifications join
CREATE INDEX idx_notifications_created_at
  ON notifications (created_at DESC);

-- For type-filtered queries (Stage 4 / placement in last 7 days)
CREATE INDEX idx_notifications_type_created
  ON notifications (type, created_at DESC);
```

#### Should We Index Every Column?

No. Indexing every column is **not** effective:

- Each index consumes disk space and must be maintained on every `INSERT`, `UPDATE`, and `DELETE`.
- Write throughput degrades significantly — at 50 000 rows inserted per broadcast, maintaining 10 indexes would be catastrophic.
- The query planner can only use one index per table per query in most cases; redundant indexes are ignored and waste resources.
- Low-cardinality columns (e.g. `is_read` with only two values) have poor index selectivity on their own.

The right strategy is a **selective composite index** on the exact columns used in `WHERE`, `ORDER BY`, and `JOIN` conditions for the hottest queries.

#### Query: Students Who Got a Placement Notification in the Last 7 Days

```sql
SELECT DISTINCT s.id, s.name, s.email
FROM   student_notifications sn
JOIN   notifications n ON n.id = sn.notification_id
JOIN   students      s ON s.id = sn.student_id
WHERE  n.type       = 'Placement'
  AND  n.created_at >= NOW() - INTERVAL '7 days'
  AND  sn.deleted_at IS NULL;
```

This query is served efficiently by `idx_notifications_type_created`.

---

## Stage 4

### Reducing DB Load — Caching Strategy

#### Problem

Notifications are fetched on every page load for every student. At 50 000 concurrent users this results in 50 000 DB queries per page load cycle, overwhelming the database.

#### Proposed Solution: Redis Cache + Cache-Aside Pattern

```
Client → API → Redis hit? → return cached list
                  ↓ miss
              PostgreSQL → store in Redis (TTL 60 s) → return
```

**Implementation:**

1. On `GET /api/v1/notifications?studentID=X`, check Redis key `notifications:unread:<studentID>`.
2. On cache miss, query PostgreSQL, store result in Redis with a 60-second TTL.
3. On `PATCH …/read` or new notification insert for student X, **invalidate** `notifications:unread:<studentID>`.
4. Unread **count** is cached separately as `notifications:count:<studentID>` (integer, updated atomically with `DECR`/`INCR`).

**Tradeoffs:**
| Strategy | Pro | Con |
|---|---|---|
| Cache-aside (lazy load) | Simple, no stale data on cold start | First request is slow (cache miss) |
| Write-through | Always fresh | Higher write latency; cache warms up synchronously |
| Cache with TTL only (no invalidation) | Simplest code | Stale data for up to TTL seconds after read |

For notification counts (high read, occasional write) cache-aside with active invalidation is the best balance. For the full notification list, a short TTL (30–60 s) with invalidation on write is appropriate.

#### Additional Strategy: Pagination + Cursor

Never load all notifications at once. Use cursor-based pagination (`?cursor=<createdAt>&limit=20`) so each query touches a small, indexed range of rows.

---

## Stage 5

### Reliable Bulk Notification Dispatch

#### Shortcomings of the Synchronous Loop

```python
function notify_all(student_ids: array, message: string):
    for student_id in student_ids:
        send_email(student_id, message)   # calls Email API
        save_to_db(student_id, message)   # DB insert
        push_to_app(student_id, message)  # real-time push
```

Problems:
- **Sequential, slow** — 50 000 iterations × (email API latency + DB write + WS push) could take minutes.
- **No retry** — if `send_email` fails for student 35 000, the loop crashes or skips silently; there is no way to replay only failed students.
- **Partial failure is invisible** — when `send_email` failed for 200 students midway, we have no audit trail of which students were missed.
- **Tight coupling** — email, DB, and push happen synchronously in the same transaction; a slow email provider blocks the DB write.
- **Should DB save and email be atomic?** — No, they should NOT be tightly coupled. Email delivery is a best-effort external call; forcing it into the same synchronous flow means a flaky SMTP server rolls back or corrupts DB state. Save first, then dispatch asynchronously.

---

#### Redesigned Architecture — Message Queue Fan-out

```
POST /notify-all
     │
     ▼
 Save "batch" record (status=PENDING) → DB
     │
     ▼
 Publish one message per student to Queue (Redis Streams / RabbitMQ / SQS)
     │
     ├──► Email Worker (N instances) — pulls job, calls Email API
     │         └── on success: mark email_sent = true in DB
     │         └── on failure: re-queue with exponential back-off (max 3 retries)
     │
     └──► Push Worker (M instances) — pulls job, emits Socket.IO event
               └── on failure: log and skip (push is best-effort)
```

**Key principles:**
- The DB insert (`save_to_db`) happens **first**, before any external call, so the notification record exists even if email fails.
- Email and push are decoupled in separate workers; failure in one does not affect the other.
- Each job in the queue carries `{ studentID, notificationID, attempt }`. Workers are idempotent — re-processing the same `notificationID` for a student is a no-op if `email_sent` is already true.
- The batch record tracks `total`, `emailSent`, `emailFailed` counts. An admin dashboard can see exactly how many failed.

---

#### Revised Pseudocode

```python
function notify_all(student_ids: array, message: string):
    # 1. Save notifications to DB in bulk (single INSERT … VALUES …)
    notification_ids = bulk_insert_notifications(student_ids, message)

    # 2. Enqueue async jobs — fast, non-blocking
    for (student_id, notification_id) in zip(student_ids, notification_ids):
        queue.publish("email_jobs",   { student_id, notification_id })
        queue.publish("push_jobs",    { student_id, notification_id })

    return { status: "accepted", count: len(student_ids) }


# Email Worker (runs separately, N replicas)
function email_worker():
    while True:
        job = queue.consume("email_jobs")
        try:
            send_email(job.student_id, job.message)
            db.mark_email_sent(job.notification_id, job.student_id)
        except EmailAPIError as e:
            if job.attempt < 3:
                queue.publish("email_jobs", { ...job, attempt: job.attempt + 1 },
                              delay=exponential_backoff(job.attempt))
            else:
                db.mark_email_failed(job.notification_id, job.student_id)
                log_error("Email permanently failed", job)
```

**Recovery for the 200 failed students:** Query `WHERE email_sent = false AND email_failed = true` → re-enqueue those specific `(studentID, notificationID)` pairs. No need to re-run the full batch.

---

## Stage 6

### Priority Inbox — Top N Notifications

#### Approach

Priority is determined by two factors:
1. **Type weight** — `Placement = 3`, `Result = 2`, `Event = 1`
2. **Recency** — more recent notifications score higher within the same weight

**Priority score formula:**
```
score = weight × 10^12 + (unix_timestamp_ms)
```
Using a large multiplier ensures type always dominates, while the timestamp breaks ties within the same type.

The top-N problem is maintained efficiently with a **min-heap of size N**:
- Push every notification; if heap size > N, pop the minimum.
- Result: O(total × log N) time, O(N) space — ideal for streaming new notifications.

#### Implementation (Node.js / JavaScript)

See `notification_app_be/src/priorityInbox.js` for the working implementation.

**Maintaining top-10 as new notifications arrive:**
- Keep a persistent min-heap (in-memory or Redis Sorted Set).
- On each new notification insert: push to heap, pop minimum if size > N.
- A Redis Sorted Set with `score = priority_score` supports `ZREVRANGE 0 9` (O(log N) insert, O(log N + N) read) — perfect for real-time updates without rescanning the full dataset.

**Tradeoffs:**
| Approach | Insert | Read top-N | Notes |
|---|---|---|---|
| Sort full list every time | O(1) insert | O(n log n) | Slow at scale |
| Min-heap in memory | O(log N) | O(N log N) sort | Fast but lost on restart |
| Redis Sorted Set | O(log n) | O(log n + N) | Persistent, distributed, recommended |
| DB query with index | O(log n) | O(log n + N) | Good but adds DB load |
