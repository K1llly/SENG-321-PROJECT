// Vercel entry point.
//
// Vercel detects an Express app exported from the project root and runs the
// whole API as a single Function (see the Express-on-Vercel guide). The local
// runtime keeps using src/server.ts, so development behaviour is unchanged.
import { createApp } from "./src/app";

export default createApp();
