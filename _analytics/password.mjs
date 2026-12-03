import { randomBytes, pbkdf2Sync } from "node:crypto";
import { adminHashIterations, adminHashVersion } from "./admin-hash.mjs";

const password = process.env.FLORA_ADMIN_PASSWORD;
if (!password || password.length < 32) {
  console.error("Set FLORA_ADMIN_PASSWORD to a randomly generated password with at least 32 characters.");
  process.exitCode = 1;
} else {
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(password, salt, adminHashIterations, 32, "sha256");
  console.log([adminHashVersion, salt.toString("hex"), digest.toString("hex")].join(":"));
}
