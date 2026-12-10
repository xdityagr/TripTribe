// Writes the Google cloud styles (Cloud Console -> Map Styles -> Import JSON) from the app's palette:
// docs/map-styles/triptribe-light.json and triptribe-dark.json. Run: npm run map-styles
import { mkdirSync, writeFileSync } from "node:fs";
import { cloudStyle } from "../web/src/screens/map/style.js";

const dir = new URL("../docs/map-styles/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const theme of ["light", "dark"]) {
  writeFileSync(new URL(`triptribe-${theme}.json`, dir), JSON.stringify(cloudStyle(theme), null, 2) + "\n");
  console.log(`docs/map-styles/triptribe-${theme}.json`);
}
