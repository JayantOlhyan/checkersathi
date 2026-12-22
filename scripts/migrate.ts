import { connect, migrate, rollbackLast } from "../lib/db";
async function main() {
  const d = await connect();
  if (process.argv[2] === "down") {
    if (!process.argv.includes("--yes")) {
      console.error("Rollback deletes CheckerSathi data. Run: npm run db:rollback -- --yes");
      process.exitCode = 1;
    } else console.log("Rolled back:", (await rollbackLast(d)) ?? "nothing");
  } else {
    await migrate(d);
    console.log("Migrations are up to date.");
  }
  await d.close();
}
main();
