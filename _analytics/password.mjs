import { randomBytes, pbkdf2Sync } from "node:crypto";

const password = process.env.FLORA_ADMIN_PASSWORD;
if (!password || password.length < 16) {
  console.error("Set FLORA_ADMIN_PASSWORD to a password with at least 16 characters.");
  process.exitCode = 1;
} else {
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(password, salt, 600000, 32, "sha256");
  console.log(salt.toString("hex") + ":" + digest.toString("hex"));
}
