# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: Implement React route components that use the shared API client to fetch each capability, with accessible loading, empty, failure, and data states.
- Logic tier decision: Keep Express routes as thin HTTP adapters and implement input validation, data lookups, aggregation, and workout matching in the backend service layer.
- Data tier decision: Define Mongoose schemas with required fields and use an idempotent seed script to maintain stable demo users, teams, activities, and workouts without deleting unrelated records.
- Activity tracking approach: Validate activity input before querying, require existing well-formed user and team IDs, compute positive points from minutes, and store the user, team, type, minutes, points, and occurrence date.
- Team management approach: Validate the team name and mascot, default members to an empty array, preserve submitted members, and expose team data through list and create endpoints.
- Leaderboard approach: Aggregate activity points by team, return teams ordered from highest to lowest with 1-based ranks, and include team name and total points in each entry.
- Workout suggestions approach: Find the matching user by email, derive the focus from the user's fitness goal or recent activity type, match that focus to seeded workouts, and provide a reason for the recommendation.

## Test plan

Record the commands you run and what each failure means.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Validates required Mongoose fields, team member defaults, and idempotent seed behavior.
  - Run after model and seed changes. Failures indicate missing data constraints or broken seeded relationships.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Validates activity and team endpoints, leaderboard ordering, and workout matching.
  - Run after service implementation. Failures indicate missing HTTP behavior or incorrect business logic.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Validates API rendering, loading, empty, and accessible error states for every route.
  - Run after presentation components are wired to the shared API client.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Checks the Express and Mongoose implementation with TypeScript.
  - Run after API and data implementation; failures indicate type or build errors.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Checks React components and creates the production Vite bundle.
  - Run after frontend implementation; failures indicate component, router, or TypeScript/build issues.
