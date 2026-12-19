import {
  SkyNetConfigError,
  SkyNetSchemaNotConfirmedError,
} from "../utils/error.handler.js";
import { validateSkyNetConfig } from "./endpoint.config.js";

/**
 * Verified FFDX v12 SOAP authentication parameters:
 *   Outer SOAP envelope: Username, Password, xmlStream, LevelConfirm ("Summary" | "Detail")
 *   Inner <AccessRequest>: FileType (integer), Action, EntityID, EntityPIN
 */
export const assertSkyNetAuthenticatedConfig = (cfg, operationName, { requireXmlSchema = true } = {}) => {
  if (!cfg.enabled) {
    throw new SkyNetConfigError(
      `SkyNet integration is disabled. Enable SKYNET_ENABLED=true (or in Admin SkyNet Settings) to execute "${operationName}".`
    );
  }

  const check = validateSkyNetConfig(cfg);
  if (!check.isConfigured) {
    throw new SkyNetConfigError(
      `Incomplete SkyNet FFDX configuration for "${operationName}". Missing: ${check.missing.join(", ")}`,
      { missing: check.missing }
    );
  }

  if (requireXmlSchema && !cfg.xmlSchemaVerified) {
    throw new SkyNetSchemaNotConfirmedError(operationName, [
      "Verify account-specific service codes and set SKYNET_XML_SCHEMA_VERIFIED=true before live booking.",
    ]);
  }
};

export const buildFfdxSoapAuthParams = (cfg, xmlStream) => ({
  Username: cfg.username,
  Password: cfg.password,
  xmlStream,
  LevelConfirm: cfg.levelConfirm || "Summary",
});

/**
 * Builds the exact verified GETOnline v12 <AccessRequest> element.
 */
export const buildFfdxAccessRequestNode = ({ fileType, action, config }) => ({
  FileType: Number(fileType),
  Action: String(action),
  EntityID: config.entityId,
  EntityPIN: config.entityPin,
});
