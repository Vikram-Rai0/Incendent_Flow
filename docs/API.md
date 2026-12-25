# API reference

Base URL (local): `http://localhost:<PORT>` (the code default is 4000). All bodies and responses are JSON. Realtime events are documented in [ARCHITECTURE.md](ARCHITECTURE.md#events).

## Conventions

**Authentication.** Protected routes need `Authorization: Bearer <accessToken>`. Get a token from `POST /auth/login`. `POST /auth/refresh` uses the refresh cookie instead, so send requests with credentials included.

**Incident access.** Routes marked *member* also require the user to be a responder on the incident, or an admin.

**Errors.** Failures return `{ "error": "message" }` with an HTTP status.

| Status | Meaning |
|---|---|
| 400 | Invalid or missing input |
| 401 | Missing, invalid or expired token; or the session was revoked |
| 403 | Authenticated but not allowed on this incident or not an admin |
| 404 | Incident, task or user not found |
| 409 | Conflict: lost a race, an illegal status change, or an email already registered |
| 429 | Too many attempts on login, password reset or admin registration |
| 503 | Password reset email or admin registration is not configured |

Errors from the auth middleware: `Missing or invalid Authorization header`, `Invalid or expired token`, `Session no longer valid`. Access middleware: `You do not have access to this incident` (403), `Task not found` (404).

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Health check |
| GET | `/auth/setup` | none | Check whether first-admin setup is required |
| POST | `/auth/setup` | none | Create the first administrator with SETUP_TOKEN |
| POST | `/auth/register` | none | Create a pending responder signup |
| POST | `/auth/verify-email` | none | Verify a pending signup and create the responder |
| POST | `/auth/resend-verification` | none | Resend a pending verification link generically |
| POST | `/auth/accept-admin-invite` | none | Create an admin account from a single-use invitation |
| POST | `/auth/forgot-password` | none | Email a single-use reset link |
| POST | `/auth/reset-password` | none | Set a new password and revoke sessions |
| POST | `/auth/login` | none | Log in |
| POST | `/auth/admin/login` | none | Log in as an admin |
| POST | `/auth/refresh` | refresh cookie | New access token |
| POST | `/auth/logout` | bearer | Revoke all tokens for the user |
| GET | `/incidents` | bearer | List incidents the user can open |
| POST | `/incidents` | bearer | Create an incident |
| GET | `/incidents/:incidentId` | bearer, member | Full incident |
| PATCH | `/incidents/:incidentId/status` | bearer, member | Change status |
| GET | `/incidents/:incidentId/summary` | bearer, member | Post-incident summary |
| POST | `/incidents/:incidentId/responders` | bearer, member | Add a responder by email |
| POST | `/incidents/:incidentId/comments` | bearer, member | Add a comment |
| POST | `/incidents/:incidentId/decisions` | bearer, member | Log a decision |
| POST | `/incidents/:incidentId/tasks` | bearer, member | Create a task |
| POST | `/tasks/:taskId/claim` | bearer, member | Claim a task |
| POST | `/tasks/:taskId/complete` | bearer, member | Complete your task |
| GET | `/admin/users` | bearer, admin | Search, filter, sort, and paginate users |
| PATCH | `/admin/users/:userId` | bearer, admin | Edit a user's name/email/role or enable/disable the account |
| DELETE | `/admin/users/:userId` | bearer, admin | Delete an account and its incident assignments (requires password confirmation) |
| POST | `/admin/users/:userId/incidents` | bearer, admin | Assign a user to an incident |
| DELETE | `/admin/users/:userId/incidents/:incidentId` | bearer, admin | Remove a user from an incident |
| PATCH | `/admin/settings/profile` | bearer, admin | Update the logged-in admin's name and email |
| PATCH | `/admin/settings/password` | bearer, admin | Change the logged-in admin's password |
| POST | `/admin/invitations` | bearer, admin | Email a single-use invitation to another administrator |

---

## System

### GET /health
```json
{ "status": "OK" }
```

## Auth

### POST /auth/register
Body: `{ "email": "alex@example.com", "password": "at-least-12-chars", "name": "Alex" }`
The password is at least 12 characters and at most 72 UTF-8 bytes. The endpoint stores signup data only as pending and returns a generic `202` response. The domain must have an MX record. The verification link expires after 30 minutes and places its raw token in a URL fragment.

### POST /auth/verify-email
Body: `{ "token": "<from the fragment>", "password": "at-least-12-chars" }`
The password must match the password used during registration. On success, the pending signup becomes a verified `RESPONDER`.

### POST /auth/accept-admin-invite
Body: `{ "token": "<from the emailed link>", "name": "Alex", "password": "at-least-8-chars" }`

The emailed token is hashed in the database, expires after 24 hours, and is accepted once. Public registration cannot create an admin account.

**201** `{ "user": { ... "role": "ADMIN" } }`
Errors: **400** invalid input or invalid/expired invitation, **409** email already registered, **429** too many attempts.

### POST /auth/forgot-password
Body: `{ "email": "alex@example.com" }`

**200** always `{ "message": "If an account exists for that email, a reset link is on its way." }` when email is configured, whether or not the account exists. The raw token is emailed once (Resend) and only its SHA-256 hash is stored. It expires in 30 minutes. A newer request deletes unused tokens for that user.

New email links put the token in the URL fragment, which is not sent to the web server. The page also accepts older query-string links and sends a `no-referrer` policy to avoid forwarding them.

Limited to 5 requests per 15 minutes per IP and 3 per hour per email. If delivery fails, the endpoint still returns the same generic response to avoid revealing whether the email belongs to an account; the API logs the failure.
Errors: **400** invalid input, **429**, **503** `Password reset email is not configured`.

### POST /auth/reset-password
Body: `{ "token": "<from the email>", "password": "at-least-8-chars" }`

**200** `{ "message": "Password updated. Sign in with the new password." }`
The token is single-use. A successful reset increments `tokenVersion`, so existing access and refresh tokens stop working. Other unused reset tokens for that user are marked used.
Errors: **400** invalid input, or `This reset link is invalid or has expired`, **429** (10 per 15 minutes per IP).

### POST /auth/login
Body: `{ "email": "...", "password": "..." }`

**200** returns `{ "accessToken": "<jwt>", "user": { ... } }` and sets an httpOnly `refreshToken` cookie (7 days). Access tokens expire after 15 minutes.
Limited to 10 attempts per 15 minutes per IP.
Errors: **400** invalid input, **401** `Invalid email or password` (same message whether the email or the password is wrong), **429** too many attempts.

### POST /auth/admin/login
Body: `{ "email": "...", "password": "..." }`

Authenticates only accounts with the `ADMIN` role. On success, returns the same token response and sets the same httpOnly refresh cookie as `/auth/login`.
Invalid credentials and non-admin accounts both receive **401** `Invalid email or password`. Invalid input returns **400**; the endpoint shares the login rate limit of 10 attempts per 15 minutes per IP.

### POST /auth/refresh
No body. Requires the `refreshToken` cookie.

**200** `{ "accessToken": "<jwt>", "user": { ... } }`
Errors: **401** `No refresh token` or `Invalid or expired refresh token` (including a revoked session).

## Admin user management

All `/admin/*` routes require an active admin account. User listings omit credentials and include each user's current incident assignments. Role changes, disabling an account, and deletion revoke that user's access tokens and disconnect their live sockets. Admins cannot disable, delete, or demote themselves, and the last active admin cannot be disabled, deleted, or demoted.

`GET /admin/users` accepts only these query parameters:

| Parameter | Values | Default |
| --- | --- | --- |
| `search` | Name/email substring, up to 200 characters | Empty |
| `role` | `ADMIN`, `RESPONDER` | All roles |
| `status` | `active`, `disabled` | All statuses |
| `sort` | `name`, `role`, `status` | `name` |
| `direction` | `asc`, `desc` | `asc` |
| `page` | Positive integer, maximum 1,000,000 | `1` |

Search is case-insensitive and matches name or email. Pages contain 15 users; the sortable fields are allow-listed and ties are consistently ordered by user ID. Out-of-range pages are clamped to the last available page (or page 1 when no users match). Invalid or unknown query parameters return **400**.

**200** returns `{ "users": [ ... ], "total": 42, "page": 1, "pageSize": 15 }`. Each user includes their active incident assignments.

`PATCH /admin/users/:userId` accepts any non-empty subset of:

```json
{ "name": "Alex", "email": "alex@example.com", "role": "RESPONDER", "active": true }
```

Disabling an account requires the logged-in admin's password in the same request:

```json
{ "active": false, "password": "<admin-password>" }
```

`active: true` re-enables an account and does not require a password. Incident assignments are retained while an account is disabled, so access returns when it is re-enabled. Any tasks it had claimed are released. Failed password confirmations across disable, delete, and password-change requests share a limit of 5 attempts per 15 minutes per IP; successful attempts do not count. A wrong admin password returns **403** and is never logged.

`DELETE /admin/users/:userId` requires `{ "password": "<admin-password>" }` in its JSON body. It permanently removes the account and responder memberships, releases its claimed tasks, and clears commander references. The existing foreign-key policy sets timeline-event actor references to `null`; other historical activity uses denormalized actor IDs and is left intact. The delete also writes responder-removal timeline events attributed to the logged-in admin. This preserves historical incident activity rather than deleting or rewriting it. An account cannot be deleted while it is the only responder on any incident; an incident must always retain at least one responder, so removing its final assignment returns **409**.

To assign a user, `POST /admin/users/:userId/incidents` accepts `{ "incidentId": "<uuid>" }`. The matching `DELETE` route removes that assignment. Removing a membership revokes access to that incident and removes the user from its live room.

`PATCH /admin/settings/profile` accepts `{ "name": "Alex", "email": "alex@example.com" }` and returns the updated safe user object. A duplicate email returns **409**.

`PATCH /admin/settings/password` accepts `{ "currentPassword": "...", "newPassword": "..." }`. The new password must be at least 8 characters and differ from the current password. A successful response contains a new access token and safe user object, and rotates the refresh cookie; all other existing tokens are revoked. Wrong current password returns **403**.

### Admin incident actions

The admin incident routes require an active admin. Admin incident listings include archived incidents; responder listings omit archived incidents.

`PATCH /admin/incidents/:incidentId` accepts a non-empty subset of `{ "title": "...", "description": "...", "severity": "SEV1" }`. Only the admin who created the incident can edit it. Archived incidents must be restored before editing. Successful edits are recorded in the incident timeline.

`PATCH /admin/incidents/:incidentId/archive` accepts `{ "archived": true }` to archive or `{ "archived": false }` to restore. Archive/restore actions are recorded in the timeline. Archived incidents are omitted from responder lists and cannot accept new responders.

`DELETE /admin/incidents/:incidentId` permanently deletes an incident only when it has no tasks, responders, comments, decisions, or timeline events. Otherwise it returns **409** and recommends archiving, preserving incident history and foreign-key relations.

### POST /auth/logout
Bearer required. Increments the user's `tokenVersion` (all existing tokens stop working) and clears the cookie.

**200** `{ "message": "Logged out" }`

## Incidents

### GET /incidents
**200** `{ "incidents": [ ... ] }`, newest first. Admins see every incident; other users see only those they are a responder on. Each item is an incident row plus:
- `responders`: `[{ incidentId, userId, joinedAt, leftAt, user: { id, name, email } }]`
- `tasks`: `[ { ... } ]`

### POST /incidents
Body: `{ "title": "API latency spike", "description": "P99 up 400%", "severity": "SEV2" }`
(`severity`: `SEV1`, `SEV2`, `SEV3` or `SEV4`.) The creator becomes the first responder and the timeline records `incident.created`.

**201** `{ "incident": { "id": "<uuid>", "title": "...", "description": "...", "severity": "SEV2", "status": "DETECTED", "commanderId": null, "createdBy": "<uuid>", "createdAt": "...", "resolvedAt": null, "resolutionNote": null } }`
Errors: **400** missing or invalid fields.

### GET /incidents/:incidentId
**200** `{ "incident": { ... } }`: the incident row plus the following (this is also the `incident:snapshot` payload):

| Field | Contents |
|---|---|
| `tasks` | Tasks, each with `claimer: { name, role } \| null` |
| `comments` | Oldest first, each with `author: { name, role } \| null` |
| `decisions` | Oldest first, each with `author` |
| `timelineEvents` | Oldest first, each with `actor: { name, role } \| null` |
| `responders` | Responders with `user: { id, name, email }` |
| `allowedTransitions` | Statuses this incident may move to next |

Errors: **403** not a responder, **404** not found.

### PATCH /incidents/:incidentId/status
Body: `{ "status": "ACKNOWLEDGED" }`. When moving to `RESOLVED`, add a note of at least 10 characters (maximum 2000): `{ "status": "RESOLVED", "note": "Rolled back v2.8.1; pool recovered" }`.

**200** `{ "incident": { ... } }`

Errors:
- **400** unknown status (`{ "error": "Invalid status value", "valid": [ ... ] }`), or resolving without a valid note
- **404** incident not found
- **409** illegal transition: `{ "error": "Cannot transition from DETECTED to RESOLVED", "allowedTransitions": ["ACKNOWLEDGED"] }`
- **409** the status was changed by someone else at the same moment

Legal transitions are listed in [ARCHITECTURE.md](ARCHITECTURE.md#incident-state-machine).

### GET /incidents/:incidentId/summary
Computed on request; nothing extra is stored.

**200**
```json
{
  "summary": {
    "incidentId": "<uuid>",
    "title": "API latency spike",
    "severity": "SEV2",
    "status": "RESOLVED",
    "inProgress": false,
    "startedAt": "2026-11-03T09:00:00.000Z",
    "resolvedAt": "2026-11-03T09:18:45.000Z",
    "durationMs": 1125000,
    "timeToAcknowledgeMs": 60000,
    "commander": null,
    "resolution": "Rolled back v2.8.1; pool recovered",
    "phases": [{ "status": "INVESTIGATING", "durationMs": 420000 }],
    "counts": { "tasks": 3, "tasksCompleted": 2, "decisions": 1, "comments": 5 },
    "people": [{ "userId": "<uuid>", "name": "Alex", "isCommander": false, "tasksCompleted": 2, "comments": 3, "decisions": 1 }],
    "decisions": [{ "decisionText": "Rollback v2.8.1", "reason": "Latency rose after deploy", "madeBy": "Alex", "createdAt": "..." }]
  }
}
```
While an incident is unresolved, `inProgress` is `true` and `durationMs` runs to the current time. Errors: **403**, **404**.

### POST /incidents/:incidentId/responders
Gives a user access. Body: `{ "email": "sam@example.com" }`

- **201** `{ "message": "Responder added" }` (records `responder.added` on the timeline, naming who added whom)
- **200** `{ "message": "Already a responder" }` (safe to repeat)
- **404** `No user with that email`
- **400** missing email

### POST /incidents/:incidentId/comments
Body: `{ "body": "Checking connection pool metrics" }`
**201** `{ "comment": { "id", "incidentId", "userId", "body", "createdAt" } }`. Errors: **400** missing `body`, **404**.

### POST /incidents/:incidentId/decisions
Body: `{ "decisionText": "Scale up connection pool", "reason": "Pool exhaustion confirmed" }`
**201** `{ "decision": { "id", "incidentId", "madeBy", "decisionText", "reason", "status": "APPROVED", "createdAt" } }`. Records `decision.created`. Errors: **400**, **404**.

### POST /incidents/:incidentId/tasks
Body: `{ "title": "Check database connection pool health" }`
**201** `{ "task": { "id", "incidentId", "title", "status": "UNCLAIMED", "claimedBy": null, "claimedAt": null, "completedAt": null, "version": 0, "createdAt" } }`. Records `task.created`. Errors: **400**, **404**.

## Tasks

### POST /tasks/:taskId/claim
No body. The claim is a single conditional database update, so with simultaneous requests exactly one wins.

**200** you won
```json
{ "outcome": "claimed", "task": { "id": "<uuid>", "status": "CLAIMED", "claimedBy": "<uuid>", "claimedAt": "...", "version": 1, "claimer": { "name": "Alex", "role": "Responder" } } }
```
**409** you lost (the task is returned so the client can show who won)
```json
{ "outcome": "conflict", "message": "This task was already claimed.", "task": { "status": "CLAIMED", "claimer": { "name": "Sam", "role": "Responder" } } }
```
**404** `Task not found`. **403** not a responder on the task's incident.

### POST /tasks/:taskId/complete
No body. Only the user who claimed the task can complete it.

**200** `{ "task": { ... "status": "COMPLETED", "completedAt": "..." } }`
**409** `{ "error": "Only the person who claimed this task can complete it" }` (also returned if the task is unclaimed or already done).
