// Preload before configuration-dependent imports. Shell variables take priority.
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
