import express from "express";
import { listMaterialDefinitions, listUsefulWorkTypes, resourceProtocolSummary } from "./resource-protocol.js";

export function createResourceRouter({ isDatabaseReady }) {
  const router = express.Router();
  router.get("/protocol", (_req, res) => res.set("Cache-Control", "public, max-age=60").json({
    ok: true, protocol: resourceProtocolSummary()
  }));
  router.get("/materials", (_req, res) => res.set("Cache-Control", "public, max-age=60").json({
    ok: true, materials: listMaterialDefinitions(), workTypes: listUsefulWorkTypes()
  }));
  router.get("/status", (_req, res) => res.json({
    ok: true, databaseReady: Boolean(isDatabaseReady()), protocolVersion: "suraya-proof-of-useful-work-v1",
    issuanceEnabled: false, financialValue: false
  }));
  return router;
}
