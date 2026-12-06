/** Usage: npx tsx scripts/loss-check.ts <hackId> <wallet> — prints the server-side loss report. */
import { computeLoss } from "../lib/loss";
(async () => {
  const [hack, wallet] = process.argv.slice(2);
  console.log(JSON.stringify(await computeLoss(hack, wallet), null, 1));
})();
