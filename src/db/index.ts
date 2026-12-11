import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// HTTP driver: no pooled connections held by serverless functions.
export const db = drizzle(neon(process.env.DATABASE_URL!), { schema });
