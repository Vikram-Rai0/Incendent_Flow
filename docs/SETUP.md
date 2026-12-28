# Setup

Local development setup for the IncidentFlow monorepo. The commands are for Windows PowerShell; on macOS or Linux they are the same apart from path separators.

## Prerequisites

| Tool                | Notes                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| Node.js 20 or newer | Developed on Node 24. Check with `node -v`                                 |
| npm                 | Comes with Node                                                            |
| Docker Desktop      | Runs PostgreSQL and Redis. It must be **running** before database commands |
| Git                 |                                                                            |

## 1. Install dependencies

From the repository root (npm workspaces installs both apps):

```powershell
npm install
```

## 2. Start PostgreSQL and Redis

```powershell
docker compose up -d
docker compose ps
```

Both services should show `Up`. The database name, user and password are defined in `docker-compose.yml` (development values only). Data is kept in a Docker volume; `docker compose down` stops the containers and keeps the data, while `docker compose down -v` also deletes it.

Redis is started but not used by the application yet.

## 3. Configure the API

Create `apps/api/.env`:

```
PORT=5000
CLIENT_ORIGIN=http://localhost:3000
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/<database>"
JWT_ACCESS_SECRET=<long random string>
JWT_REFRESH_SECRET=<a different long random string>
RESEND_API_KEY=<Resend API key>
RESET_FROM_EMAIL=IncidentFlow <noreply@your-domain>
SETUP_TOKEN=<random one-time setup token>
COOKIE_SAMESITE=lax
TRUST_PROXY=loopback
```

- Take `<user>`, `<password>` and `<database>` from `docker-compose.yml`.
- Generate each secret with the command below and use two different values:

```powershell
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

| Variable                             | Notes                                                                                                                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                               | Optional. The code falls back to 4000                                                                                                                                                                                                                    |
| `CLIENT_ORIGIN`                      | Must match the web app's address exactly (`http://localhost:3000`)                                                                                                                                                                                       |
| `NODE_ENV`                           | Optional. `production` makes the refresh cookie secure-only                                                                                                                                                                                              |
| `RESEND_API_KEY`, `RESET_FROM_EMAIL` | Required together for password reset, registration verification, and admin invitations. `RESET_FROM_EMAIL` must use a sender/domain approved by Resend. Use a verified domain in production; requests return 503 if delivery is not configured or fails. |
| `SETUP_TOKEN`                        | Required for the one-time first-administrator page at `/setup`. Store this outside source control.                                                                                                                                                       |
| `COOKIE_SAMESITE`                    | Use `lax` for same-site deployments or `none` with HTTPS for cross-site cookie deployments.                                                                                                                                                              |
| `TRUST_PROXY`                        | Set to the reverse-proxy trust value (for example `loopback` or a proxy CIDR) in production.                                                                                                                                                             |

`.env` files are git-ignored. Do not commit them.

## 4. Configure the web app

Create `apps/web/.env.local`, using the same port as `PORT` above:

```
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_WS_URL=http://localhost:5000
```

Both variables are needed. Without `NEXT_PUBLIC_WS_URL` the browser tries to open the socket on the web server (port 3000) and fails with 404 errors. Next.js reads `.env.local` at startup, so restart `npm run dev` after changing it.

## 5. Set up the database

```powershell
cd apps/api
npx prisma migrate deploy
npx prisma generate
```

`migrate deploy` applies the migrations in `apps/api/prisma/migrations/`. Use `npx prisma migrate dev --name <change>` instead when you are changing the schema.
Run `npx prisma migrate deploy` after pulling schema changes before starting the API.

Optional demo data:

```powershell
npx prisma db seed
```

The seeded users have placeholder password hashes and cannot log in. Register real accounts in the app instead.

## Create the first admin

Create the initial administrator after the database migrations and API configuration. Choose one of the following methods.

### Option A: Browser setup

1. Start the API and web app.
2. Open `http://localhost:3000/setup`.
3. Enter the `SETUP_TOKEN` value configured in `apps/api/.env`.
4. Enter the administrator's name and email address.
5. Enter a password with at least 12 characters.
6. Select **Create administrator**.
7. Open `http://localhost:3000/login` and sign in with the new account.

The setup page is available only while no active administrator account exists. Once the first administrator is created, `/setup` is disabled.

### Option B: Command-line bootstrap

From `apps/api`, run the one-time bootstrap script:

```powershell
npm run bootstrap:admin
```

Enter the administrator name and email when prompted. The password prompt masks input.

To avoid interactive prompts, provide credentials through environment variables:

```powershell
$env:BOOTSTRAP_ADMIN_NAME="Your Name"
$env:BOOTSTRAP_ADMIN_EMAIL="admin@example.com"
$env:BOOTSTRAP_ADMIN_PASSWORD="a-private-password"
npm run bootstrap:admin
```

The password must be 8-200 characters for the bootstrap script. For consistency with the web setup flow, use at least 12 characters. Credentials are never printed or logged.

The script refuses to run if an active `ADMIN` account already exists, or if the email belongs to another account.

### Invite additional administrators

1. Sign in as an administrator.
2. Open **Admin > Users**.
3. Select **Invite admin**.
4. Enter the invitee's email address and send the invitation.
5. Open the invitation email and follow the secure link to `/accept-admin-invite`.
6. Enter the administrator's name and a password with at least 12 characters.
7. Sign in at `/login`.

An administrator invitation is single-use and expires after 24 hours. Additional email or Resend configuration is required for the invitation email to be delivered.

## 6. Run the apps

API (terminal 1):

```powershell
cd apps/api
npm run dev
```

Web (terminal 2):

```powershell
cd apps/web
npm run dev
```

The web app is at `http://localhost:3000`. Use exactly that address (not `127.0.0.1`), because the CORS origin and the refresh cookie are tied to it.

## 7. Try it

1. Register an account at `/register`.
2. Declare an incident.
3. In an incognito window, register a second account and open the same incident URL. You should see "You don't have access".
4. In the first window, add the second user by email in the Responders panel, then refresh the second window.
5. Change the status, add tasks, and claim a task from both windows at once.

## Troubleshooting

| Symptom                                                                            | Likely cause and fix                                                                                                                   |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `ECONNREFUSED` from Prisma or the API                                              | Docker Desktop is not running, or the containers are down. Run `docker compose up -d`                                                  |
| Prisma error about `url` in `schema.prisma`, or it uses a `prisma+postgres://` URL | The connection string belongs in `DATABASE_URL` in `apps/api/.env` and is read by `prisma.config.ts`. Use a normal `postgresql://` URL |
| `secretOrPrivateKey must have a value`                                             | `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is missing or `.env` was not loaded. Restart the API after editing `.env`                  |
| Socket requests to `localhost:3000/socket.io` return 404                           | `NEXT_PUBLIC_WS_URL` is missing or the web server was not restarted                                                                    |
| CORS errors, or logged out on every reload                                         | The browser address does not match `CLIENT_ORIGIN`. Open `http://localhost:3000`                                                       |
| Type errors mentioning missing Prisma fields                                       | Run `npx prisma generate` and restart the editor's TypeScript server                                                                   |
| Port already in use                                                                | Change `PORT` in `apps/api/.env` and update both `NEXT_PUBLIC_*` variables to match                                                    |
