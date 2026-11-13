import {existsSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {defineConfig} from "@playwright/test";
import base from "./playwright.config";

// Use a clean checkout and an explicitly local production build. Refuse ambient
// service credentials/configuration rather than risk a shared data store.
for(const key of Object.keys(process.env)){
  if(process.env[key]&&/SUPABASE|OPENAI_API_KEY|TELEGRAM.*TOKEN|SYNC_KEY|CAPACITOR_SERVER_URL/.test(key))throw new Error(`Preflight requires an isolated environment: unset ${key}`);
}
if(process.env.NEXT_PUBLIC_API_BASE_URL)throw new Error("Preflight requires same-origin local APIs");
for(const name of [".env",".env.local",".env.production",".env.production.local"]){
  if(existsSync(join(__dirname,name)))throw new Error(`Preflight requires a clean worktree without ${name}`);
}
export default defineConfig({
  ...base,
  outputDir:process.env.FINOK_E2E_OUTPUT_DIR||join(tmpdir(),"finok-preflight-test-results"),
  reporter:[["list"],["json"]],workers:4,
  // Next normalizes loopback redirects to localhost; keep IndexedDB on one origin.
  use:{...base.use,baseURL:"http://localhost:3315"},
  webServer:{command:"npm run start -- --hostname 127.0.0.1 --port 3315",url:"http://localhost:3315",reuseExistingServer:false,timeout:120000,env:{NEXT_PUBLIC_SYNC_ENABLED:"false",NEXT_PUBLIC_API_BASE_URL:""}}
});
