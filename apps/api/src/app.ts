import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { errorHandler, notFound } from "./middleware/error-handler";
import { requestId } from "./middleware/request-id";
import { healthRouter } from "./modules/health/health.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { citiesRouter } from "./modules/cities/cities.routes";
import { teamsRouter } from "./modules/teams/teams.routes";
import { pitchesRouter } from "./modules/pitches/pitches.routes";
import { bookingsRouter } from "./modules/bookings/bookings.routes";
import { matchesRouter } from "./modules/matches/matches.routes";
import { socialRouter } from "./modules/social/social.routes";
import { notificationsRouter } from "./modules/notifications/notifications.routes";
import { matchmakingRouter } from "./modules/matchmaking/matchmaking.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { ratingsRouter } from "./modules/ratings/ratings.routes";
import { tournamentsRouter } from "./modules/tournaments/tournaments.routes";

export function createApp(): Express {
  const app = express();
  // Trust the first proxy hop so req.ip is the real client (rate limits are per IP).
  app.set("trust proxy", 1);

  app.use(helmet());
  const allowedOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        if (env.NODE_ENV === "development") {
          try {
            const host = new URL(origin).hostname;
            if (
              host === "localhost" ||
              host === "127.0.0.1" ||
              host.startsWith("192.168.") ||
              host.startsWith("10.") ||
              /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
              host.endsWith(".ngrok-free.app") ||
              host.endsWith(".loca.lt") ||
              host.endsWith(".trycloudflare.com")
            ) {
              return callback(null, true);
            }
          } catch {
            // fall through
          }
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(requestId);
  app.use(pinoHttp({ logger }));

  // Health is unversioned and at the root for load balancers / probes.
  app.use("/health", healthRouter);

  // Versioned API. Each module owns its base path.
  const api = express.Router();
  api.use("/auth", authRouter);
  api.use("/users", usersRouter);
  api.use("/cities", citiesRouter);
  api.use("/teams", teamsRouter);
  api.use("/pitches", pitchesRouter);
  api.use("/matchmaking", matchmakingRouter);
  api.use("/bookings", bookingsRouter);
  api.use("/matches", matchesRouter);
  api.use("/social", socialRouter);
  api.use("/notifications", notificationsRouter);
  api.use("/admin", adminRouter);
  api.use("/ratings", ratingsRouter);
  api.use("/tournaments", tournamentsRouter);
  app.use("/api/v1", api);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
