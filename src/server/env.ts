// Load .env if present (Node 20.12+). Imported first so every module sees the variables.
try { process.loadEnvFile(); } catch { /* no .env file */ }
