/**
 * Sets up schools. Run by whoever runs the server; there is no way to do this from a browser.
 *   npm run school -- create "School name" principal@example.com [places]
 *   npm run school -- list | suspend ID | resume ID | places ID 80
 * Every change is written to the admin log.
 */
import { db } from "../lib/db";
import { AppError } from "../lib/errors";
import { createSchool, listSchools, setSchool } from "../lib/school";

const places = (s: string | undefined, d?: number) => {
  const n = s === undefined ? d : Number(s);
  if (!n || !Number.isInteger(n) || n < 1 || n > 2000) throw new Error("Places must be a whole number from 1 to 2000.");
  return n;
};
async function main() {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === "create" && a && b) {
    const n = places(c, 50);
    const w = await createSchool(a, b, n);
    console.log(`Created "${a}" with ${n} places. ID: ${w.id}`);
    if (process.env.SCHOOLS !== "1") console.log("Schools are still off. Set SCHOOLS=1 on the server to open them.");
  } else if (cmd === "list") console.table(await listSchools());
  else if ((cmd === "suspend" || cmd === "resume") && a) { await setSchool(a, { suspended: cmd === "suspend" }); console.log("Done."); }
  else if (cmd === "places" && a && b) { await setSchool(a, { seats: places(b) }); console.log("Done."); }
  else throw new Error('Use: create "School name" principal@example.com [places] | list | suspend ID | resume ID | places ID NUMBER');
}
main().then(async () => (await db()).close()).then(() => process.exit(0), (e) => {
  console.error(e instanceof AppError && e.code === "no_account" ? "Nobody has signed in with that email yet. The principal signs in once first, which proves the address is theirs." : e.message);
  process.exit(1);
});
