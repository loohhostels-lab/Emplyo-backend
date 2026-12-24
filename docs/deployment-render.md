# Deploying to Render

This guide deploys both the **Emplyo Backend API** and the **Scalar API Docs (`/docs`)** together as a single Render Web Service connected to Neon PostgreSQL.

## Option A: Deploy via Render Blueprint (`render.yaml`) — Recommended

1. Push the latest code to GitHub (`main` branch).
2. Log in to [Render](https://dashboard.render.com) and click **New +** → **Blueprint**.
3. Connect your GitHub account and select the **`loohhostels-lab/Emplyo-backend`** repository.
4. Render automatically reads `render.yaml` (`runtime: docker`, `dockerfilePath: ./Dockerfile`, `healthCheckPath: /health`).
5. When prompted for **`DATABASE_URL`**, paste your Neon PostgreSQL connection string (`postgresql://...`) and click **Apply**.

## Option B: Deploy Manually as a Web Service

1. In Render Dashboard, click **New +** → **Web Service** and select **`loohhostels-lab/Emplyo-backend`**.
2. Set **Language / Runtime** to **Docker** (Render uses `./Dockerfile`).
3. Set **Health Check Path** to `/health`.
4. Under **Environment Variables**, add:
   - `DATABASE_URL`: your Neon PostgreSQL connection string
   - `JWT_ACCESS_SECRET`: a strong random secret for signing access tokens
   - `JWT_REFRESH_SECRET`: a strong random secret for signing refresh tokens
   - `JWT_ACCESS_EXPIRES_IN`: e.g. `15m`
   - `JWT_REFRESH_EXPIRES_IN`: e.g. `30d`
5. Click **Create Web Service**.

*(Render automatically injects `PORT`, and the server binds to `0.0.0.0:$PORT`.)*

## Live URLs After Deployment

Assuming your Render URL is `https://<your-service>.onrender.com`:

- **Scalar API Docs UI:** `https://<your-service>.onrender.com/docs`
- **OpenAPI JSON Spec:** `https://<your-service>.onrender.com/openapi.json`
- **Health Check:** `https://<your-service>.onrender.com/health`
- **Accounts CRUD API (v1):**
  - `POST https://<your-service>.onrender.com/api/v1/create-account`
  - `GET https://<your-service>.onrender.com/api/v1/accounts`
  - `GET https://<your-service>.onrender.com/api/v1/accounts/:id`
  - `PATCH https://<your-service>.onrender.com/api/v1/update-account/:id`
  - `DELETE https://<your-service>.onrender.com/api/v1/delete-account/:id`

## Applying Schema Changes

Whenever you update `src/db/schemas/*.ts`, push the schema to Neon DB before or after deploying:

```bash
bun run db:push
```
