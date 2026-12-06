/** Print the LossReport for a hack + wallet. Usage: tsx scripts/loss-check.ts drift <wallet> */
import { loadEnv } from "./env-file";
loadEnv();
import { computeLoss } from "../lib/loss";

const [hackId, wallet] = process.argv.slice(2);
computeLoss(hackId, wallet)
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
