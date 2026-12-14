import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicAppScript } from "./publicAppConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { ensureSeedData } from "../seed";
import { cleanupUploads } from "../uploadJobs";

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.set("trust proxy", true);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicAppScript());
  });
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // Descarta sobras de envios interrompidos.
  await cleanupUploads();

  // Garante o usuário administrador e a base demonstrativa na primeira execução.
  try {
    await ensureSeedData();
  } catch (error) {
    console.error("[seed] Não foi possível preparar a base inicial:", error);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
