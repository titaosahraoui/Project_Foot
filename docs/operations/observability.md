# Core Lifecycle Observability & Health Specification

This document specifies the structured transition logging, metrics telemetry, alert thresholds, and extended health check semantics for the FootConnect platform (M14-T04).

---

## 1. Structured Lifecycle Transition Logging

FootConnect records structured audit events whenever key state machines transition across the competitive lifecycle:
- Matchmaking Challenges (`PENDING` → `ACCEPTED` / `EXPIRED` / `DECLINED`)
- Pitch Bookings (`PENDING_OWNER_CONFIRMATION` → `CONFIRMED` / `DECLINED` / `CANCELLED` / `EXPIRED`)
- Team Outcomes (`PENDING` → `CONFIRMED` / `DISPUTED` / `NO_SHOW` / `ADMIN_RESOLVED`)
- Match Verification (`SCHEDULED` → `VERIFIED` / `DISPUTED`)

### 1.1 Transition Log Schema

Every transition log entry includes the following fields where available:

| Field | Type | Description |
|---|---|---|
| `requestId` | string (UUID) | Correlating HTTP request ID from middleware (`x-request-id`) |
| `actorId` | string (UUID) | User ID performing or triggering the transition |
| `teamId` | string (UUID) | Primary team associated with the transition (if applicable) |
| `pitchId` | string (UUID) | Pitch venue associated with the transition (if applicable) |
| `bookingId` | string (UUID) | Pitch booking identifier (if applicable) |
| `matchId` | string (UUID) | Match fixture identifier (if applicable) |
| `transition` | string | Canonical action identifier (e.g. `challenge.accept`, `booking.confirm`, `outcome.no_show`, `match.verified`) |
| `previousState` | string \| null | State prior to the transition |
| `nextState` | string | Resulting state after transition |
| `idempotencyKeyHash` | string (hex) | SHA-256 hash of the client-supplied `Idempotency-Key` (never the raw key) |
| `durationMs` | number | Elapsed operation duration in milliseconds (where measured) |
| `metadata` | object | Sanitized context-specific properties (e.g. verification method, score summary) |
| `timestamp` | string (ISO-8601) | Accurate event timestamp in UTC |

### 1.2 Data Sanitization & Non-Leakage Guarantees

Transition logs are strictly audited to guarantee no sensitive user or tenant data leaks into log drains:

1. **Tokens & Credentials Redacted**:
   - Any key or value resembling JWTs, bearer tokens, session identifiers, passwords, or password hashes (`argon2`) is strictly replaced with `"[REDACTED]"`.
2. **Private Coordinates Redacted**:
   - Exact location coordinates (`lat`, `lng`, `originLat`, `originLng`, or coordinate arrays) are replaced with `"[REDACTED_COORDINATES]"` to prevent tracking private player residences or precise gathering spots.
3. **Dispute Notes & Reasons Masked**:
   - Full-text notes, complaint statements, or freeform dispute reasons are never written directly into logs. Instead, they are reduced to `{ hasNotes: true, length: number, noteHash: "<sha256>" }` for cryptographic auditability without leaking personal grievances or offensive content.
4. **Idempotency Keys Hashed**:
   - Raw idempotency keys are hashed via SHA-256 (`idempotencyKeyHash`) before logging to prevent replay or credential association.

---

## 2. Core Lifecycle Metrics Telemetry

The runtime maintains in-memory and Prometheus-exportable metrics tracking operational throughput, conversion rates, and lifecycle anomalies.

| Metric Name | Type | Labels / Tags | Description |
|---|---|---|---|
| `challenge_conversion` | Counter | - | Incremented when a `PENDING` match challenge is accepted by the opponent, converting interest into a confirmed match commitment. |
| `booking_conflict` | Counter | `reason` | Incremented when a booking request collides with existing pitch reservations, active owner blocks, or overlapping requests (HTTP 409 `INVENTORY_CONFLICT`). |
| `booking_confirmation` | Counter | - | Incremented when a pitch owner successfully confirms a pending booking, creating a scheduled match fixture. |
| `no_show` | Counter | - | Incremented when a team outcome is reported or finalized as `NO_SHOW`. |
| `result_verification_method` | Counter | `method`: `UNANIMOUS`, `MAJORITY`, `CAPTAINS_AGREED`, `ADMIN_RESOLVED`, `PITCH_OWNER` | Incremented upon successful match result verification and transition to final standings. |
| `disputes` | Counter | `type`: `booking_outcome`, `match_result` | Incremented when a team outcome is contested by a captain or match score consensus fails. |
| `worker_failures` | Counter | `jobName` | Incremented whenever a background BullMQ lifecycle job encounters an unhandled failure. |
| `rating_application_failures` | Counter | - | Incremented if Elo rating application fails or errors out during match result finalization. |
| `worker_job_duration_ms` | Timer / Histogram | `jobName` | Measures the execution time of lifecycle background jobs (expiry, consensus window, reminders). |

---

## 3. Worker Heartbeat & Extended Health Check

### 3.1 Lifecycle Worker Heartbeat Mechanism

The asynchronous worker process (`apps/api/src/worker.ts`) manages background deadlines, challenge expiries, booking expiries, and consensus window finalization.

- **Heartbeat Storage**: Redis key `heartbeat:lifecycle-worker`.
- **TTL**: 60 seconds (`DEFAULT_HEARTBEAT_TTL_SECONDS`).
- **Interval**: Active workers refresh their heartbeat every 20 seconds.
- **Heartbeat Payload**:
  ```json
  {
    "workerId": "lifecycle-worker",
    "timestamp": "2026-10-25T16:55:00.000Z",
    "status": "ok",
    "pid": 12345
  }
  ```

### 3.2 Extended Health Endpoint (`GET /health`)

The health endpoint provides granular dependency status across all architectural layers:

```json
{
  "status": "ok",
  "api": true,
  "postgres": true,
  "redis": true,
  "db": true,
  "worker": {
    "status": "ok",
    "workerId": "lifecycle-worker",
    "timestamp": "2026-10-25T16:55:00.000Z",
    "ageSeconds": 3
  },
  "uptimeSeconds": 1420,
  "timestamp": "2026-10-25T16:55:03.000Z"
}
```

### 3.3 Degradation Semantics & Fault Isolation Invariant

- **Database Down (HTTP 503)**:
  If PostgreSQL is unreachable, `status: "down"` is returned with HTTP 503 Service Unavailable.
- **Redis or Worker Missing / Degraded (HTTP 200)**:
  If Redis is unreachable, or the lifecycle worker is down, slow, or missing its heartbeat (`worker.status: "missing"` or `"expired"`):
  - Overall status degrades to `"degraded"`.
  - HTTP status code remains **`200 OK`**.
  - `postgres: true` and `db: true` **MUST remain true**.
  - **Invariant**: A missing or delayed worker degrades system health, but does NOT mark the database down or fail API routing.
- **Pushes** aren't part of `/health`. The logs that say whether Expo, Apple or Google refused one are listed in [the pilot runbook](pilot-api.md#3-check-on-a-real-phone).

---

## 4. Alert Thresholds & Runbook

| Alert Name | Metric / Condition | Severity | Evaluation Window | Recommended Action |
|---|---|---|---|---|
| `RatingApplicationFailure` | `rating_application_failures > 0` | **CRITICAL** (P1) | Immediate (1m) | Check database transaction logs, verify integrity of match results, and run Elo rating audit check. |
| `WorkerHeartbeatMissing` | `worker.status == "missing"` (age > 90s) | **WARNING** (P2) | 2 minutes | Inspect lifecycle worker pod/process status. Check BullMQ Redis connection. Restart worker if stuck. |
| `WorkerHeartbeatDead` | `worker.status == "missing"` (age > 180s) | **CRITICAL** (P1) | 3 minutes | Automated container restart. Verify Redis memory limit and eviction policy (`noeviction`). |
| `WorkerJobFailuresSpike` | `rate(worker_failures[5m]) > 0.05` | **WARNING** (P2) | 5 minutes | Review worker error logs for poisoned jobs or schema mismatches. Deadletter queue inspection. |
| `BookingConflictSpike` | `increase(booking_conflict[15m]) > 20` | **WARNING** (P3) | 15 minutes | Inspect pitch inventory contention. Check if multiple challenges were auto-matched for popular slots. |
| `DisputesRateHigh` | `increase(disputes[1h]) > 10` | **WARNING** (P3) | 1 hour | Notify community operations / dispute queue admins. Check for venue officiating complaints. |
| `DatabaseDown` | `postgres == false` | **CRITICAL** (P0) | Immediate | Failover or check Supabase / PostgreSQL connectivity and pool exhaustion. |
| `RedisDown` | `redis == false` | **CRITICAL** (P0) | Immediate | Check Redis connectivity (`REDIS_URL`): Upstash in development, Render Key Value on the pilot. |
