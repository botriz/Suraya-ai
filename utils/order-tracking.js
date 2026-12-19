import { createHash, randomBytes } from "node:crypto";

export function createOrderTrackingToken() {
  return randomBytes(32).toString("base64url");
}

export function hashOrderTrackingToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}
