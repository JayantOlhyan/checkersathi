import { randomUUID, createHash } from "node:crypto";
import { openSession, userFor } from "@/lib/auth-core";
/** Smallest thing the server accepts as a page: a JPEG header with a frame size. */
export function fakeJpeg(seed = randomUUID()) {
  const head = [0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x04, 0x00, 0x03, 0x00, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  const bytes = Buffer.concat([Buffer.from(head), Buffer.from(seed.padEnd(120, "."))]);
  return { id: randomUUID() as string, bytes, sha: createHash("sha256").update(bytes).digest("hex") };
}
/** Signs up and opens their private workspace. */
export const teacher = async (email = `${randomUUID()}@example.test`) => { const u = (await userFor(await openSession(email, "test", true)))!; return { id: u.id, ws: u.space!.id, email }; };
