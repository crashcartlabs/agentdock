import { config } from "./config";
import { buildServer } from "./server";

const app = await buildServer();
await app.listen({ port: config.API_PORT, host: "0.0.0.0" });
