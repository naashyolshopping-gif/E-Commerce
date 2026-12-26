import { buildXmlFragment } from "../parsers/soap.parser.js";
import { buildFfdxAccessRequestNode } from "../client/authentication.js";
import { SKYNET_FILE_TYPES } from "../client/endpoint.config.js";

const XML_HEADER = '<?xml version="1.0" encoding="ISO-8859-1" ?>';

/**
 * Formats a numeric value strictly per GETOnline Overview -> Notes:
 * plain decimal with "." only, never thousand separators.
 */
const fmtNum = (val, decimals = 2) => {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return "0";
  return decimals === 0 ? String(Math.round(n)) : Number(n.toFixed(decimals)).toString();
};

/**
 * Builds the verbatim FFDX v12 xmlStream for:
 *   service_customer.asmx -> UploadCMawbWithLabelToServer
 *   FileType = 19, Action = "upload", <CMDetail><CC>...</CC></CMDetail>
 */
export const buildUploadCMawbWithLabelXmlStream = ({ shipment, config }) => {
  const packages = Array.isArray(shipment.packages) && shipment.packages.length > 0 ? shipment.packages : [];
  const customsItems = Array.isArray(shipment.customs?.items) ? shipment.customs.items : [];

  const totalWeightKg = Number(shipment.totalWeightKg || 0);
  const firstPkg = packages[0] || {};
  const totalLength = Number(firstPkg.lengthCm || 0);
  const totalWidth = Number(firstPkg.widthCm || 0);
  const totalHeight = Number(firstPkg.heightCm || 0);
  const cubicWeight =
    totalLength > 0 && totalWidth > 0 && totalHeight > 0
      ? Number(((totalLength * totalWidth * totalHeight) / 5000).toFixed(2))
      : 0;

  const goodsDesc =
    customsItems
      .map((i) => `${i.quantity}x ${i.description}`)
      .join(", ")
      .slice(0, 200) ||
    packages.map((p) => p.description).filter(Boolean).join(", ").slice(0, 200) ||
    "General Merchandise";

  const firstOrigin = customsItems.find((i) => i.countryOfOrigin)?.countryOfOrigin || shipment.sender?.countryCode || "";
  const firstHs = customsItems.find((i) => i.hsCode)?.hsCode || "";
  const incoterm = String(shipment.customs?.incoterms || "DAP").toUpperCase();
  const shipTerm = incoterm === "DDP" ? "DDP" : "DDU";

  const effectivePackages =
    packages.length > 0
      ? packages
      : [{ weightKg: totalWeightKg, lengthCm: totalLength, widthCm: totalWidth, heightCm: totalHeight }];
  const isSingleConsolidatedParcel = effectivePackages.length === 1;
  const totalPieceQty = customsItems.reduce((sum, item) => sum + Math.max(1, Number(item.quantity || 1)), 0);

  const ccItems = effectivePackages.map((pkg, idx) => {
    const ci = customsItems[idx] || customsItems[0] || {};
    const itemW = isSingleConsolidatedParcel
      ? Number(totalWeightKg || pkg.weightKg || 0)
      : Number(pkg.weightKg || ci.weightKg || totalWeightKg || 0);
    const itemL = Number(pkg.lengthCm || totalLength || 0);
    const itemWi = Number(pkg.widthCm || totalWidth || 0);
    const itemH = Number(pkg.heightCm || totalHeight || 0);
    const itemVolW = itemL > 0 && itemWi > 0 && itemH > 0 ? Number(((itemL * itemWi * itemH) / 5000).toFixed(2)) : 0;

    const pcsList = idx === 0 && customsItems.length > 0
      ? customsItems.map((item) => ({
          CCPcsRef: String(item.sku || "").slice(0, 50),
          CCPcsHarmonisedCode: String(item.hsCode || "").slice(0, 200),
          CCPcsGoodsDescription: String(item.description || "").slice(0, 200),
          CCPcsNotes: "",
          CCPcsQty: Math.max(1, Number(item.quantity || 1)),
          CCPcsWeight: fmtNum(item.weightKg || 0, 3),
          CCPcsDeadWeight: fmtNum(item.weightKg || 0, 3),
          CCPcsCountryCodeOfManufacture: String(item.countryOfOrigin || firstOrigin || "").slice(0, 2),
          CCPcsCountryCodeOfOrigin: String(item.countryOfOrigin || firstOrigin || "").slice(0, 2),
          CCPcsCurrencyCode: String(shipment.customs?.currency || config.defaultCurrency || "AED").slice(0, 3),
          CCPcsCustomsValue: fmtNum(item.totalValue || item.unitValue || 0, 2),
        }))
      : [];

    const itemCustomsValue = isSingleConsolidatedParcel
      ? Number(shipment.customs?.declaredValue || ci.totalValue || 0)
      : Number(ci.totalValue || shipment.customs?.declaredValue || 0);

    return {
      CCItemWeight: fmtNum(itemW, 3),
      CCItemDeadWeight: fmtNum(itemW, 3),
      CCItemCubicLengthCm: fmtNum(itemL, 0),
      CCItemCubicWidthCm: fmtNum(itemWi, 0),
      CCItemCubicHeightCm: fmtNum(itemH, 0),
      CCItemCubicWeight: fmtNum(itemVolW, 2),
      CCItemAltRef: String(
        isSingleConsolidatedParcel ? shipment.internalReference : ci.sku || `${shipment.internalReference}-${idx + 1}`
      ).slice(0, 20),
      CCItemNotes: "",
      CCItemCustomsValue: fmtNum(itemCustomsValue, 2),
      CCItemCurrencyCode: String(shipment.customs?.currency || config.defaultCurrency || "AED").slice(0, 3),
      CCItemGoodsDesc: String(
        isSingleConsolidatedParcel ? goodsDesc : ci.description || pkg.description || goodsDesc
      ).slice(0, 200),
      CCItemHarmonisedCode: String(ci.hsCode || firstHs || "").slice(0, 200),
      CCItemOriginCountryCode: String(ci.countryOfOrigin || firstOrigin || "").slice(0, 2),
      CCItemNoOfPcs: isSingleConsolidatedParcel
        ? Math.max(1, totalPieceQty || 1)
        : Math.max(1, Number(ci.quantity || 1)),
      ...(pcsList.length > 0 ? { CCPcs: pcsList } : {}),
    };
  });

  const accountCardCode =
    config.environment === "sandbox"
      ? process.env.SKYNET_SANDBOX_ACCOUNT_CODE || config.accountNumber || "ABC111"
      : config.accountNumber || "";

  const isReturn = shipment.shipmentType === "return";
  const defaultServiceCode = isReturn
    ? config.defaultReturnServiceCode || "EDOR"
    : config.defaultServiceCode || "EDO";

  const payload = {
    WSGET: {
      AccessRequest: buildFfdxAccessRequestNode({
        fileType: SKYNET_FILE_TYPES.SHIPMENT_UPLOAD,
        action: "upload",
        config,
      }),
      CMDetail: {
        CC: {
          ThirdPartyToken: "",
          ThirdPartyFileFormat: "",
          CCAccCardCode: String(accountCardCode).slice(0, 40),
          CCWeightMeasure: "KGs",
          CCNumofItems: Math.max(1, Number(shipment.packageCount || ccItems.length || 1)),
          CCSTypeCode: String(shipment.serviceCode || defaultServiceCode).slice(0, 10),
          CCSenderName: String(shipment.sender?.companyName || shipment.sender?.contactName || "NAASHYOL").slice(0, 100),
          CCSenderAdd1: String(shipment.sender?.addressLine1 || "").slice(0, 75),
          CCSenderAdd2: String(shipment.sender?.addressLine2 || "").slice(0, 75),
          CCSenderAdd3: "",
          CCSenderLocCode: "",
          CCSenderLocName: String(shipment.sender?.city || "").slice(0, 50),
          CCSenderLocState: String(shipment.sender?.state || shipment.sender?.city || "").slice(0, 50),
          CCSenderLocPostcode: String(shipment.sender?.postalCode || "00000").slice(0, 50),
          CCSenderLocCtryCode: String(shipment.sender?.countryCode || "AE").slice(0, 2),
          CCSenderContact: String(shipment.sender?.contactName || "").slice(0, 40),
          CCSenderPhone: String(shipment.sender?.phone || "").slice(0, 20),
          CCSenderFax: "",
          CCSenderEmail: String(shipment.sender?.email || "").slice(0, 200),
          CCReceiverName: String(shipment.receiver?.companyName || shipment.receiver?.contactName || "").slice(0, 100),
          CCReceiverAdd1: String(shipment.receiver?.addressLine1 || "").slice(0, 75),
          CCReceiverAdd2: String(shipment.receiver?.addressLine2 || "").slice(0, 75),
          CCReceiverAdd3: "",
          CCReceiverLocCode: "",
          CCReceiverLocName: String(shipment.receiver?.city || "").slice(0, 50),
          CCReceiverLocState: String(shipment.receiver?.state || shipment.receiver?.city || "").slice(0, 50),
          CCReceiverLocPostcode: String(shipment.receiver?.postalCode || "00000").slice(0, 50),
          CCReceiverLocCtryCode: String(shipment.receiver?.countryCode || "AE").slice(0, 2),
          CCReceiverContact: String(shipment.receiver?.contactName || "").slice(0, 40),
          CCReceiverPhone: String(shipment.receiver?.phone || "").slice(0, 20),
          CCReceiverPhone2: "",
          CCReceiverFax: "",
          CCReceiverEmail: String(shipment.receiver?.email || "").slice(0, 200),
          CCReceiverAddResidential: isReturn ? "N" : "Y",
          CCWeight: fmtNum(totalWeightKg, 3),
          CCAltRef: String(shipment.internalReference || "").slice(0, 50),
          CCSenderRef1: String(shipment.internalReference || "").slice(0, 50),
          CCSenderRef2: String(shipment.orderNumber || "").slice(0, 50),
          CCSenderRef3: isReturn ? "RETURN" : "",
          CCCustomsValue: fmtNum(shipment.customs?.declaredValue || 0, 2),
          CCCustomsCurrencyCode: String(shipment.customs?.currency || config.defaultCurrency || "AED").slice(0, 3),
          CCClearanceRef: String(shipment.customs?.commercialInvoiceNumber || "").slice(0, 20),
          CCCubicLength: fmtNum(totalLength, 0),
          CCCubicWidth: fmtNum(totalWidth, 0),
          CCCubicHeight: fmtNum(totalHeight, 0),
          CCCubicDimMeasure: "cm",
          CCCODAmount: !isReturn && shipment.isCod ? fmtNum(shipment.codAmount || 0, 2) : "0",
          CCCODCurrCode: !isReturn && shipment.isCod ? String(shipment.customs?.currency || config.defaultCurrency || "AED").slice(0, 3) : "",
          CCBag: Math.max(1, Number(shipment.packageCount || 1)),
          CCNotes: isReturn ? "Return pickup to NAASHYOL UAE warehouse" : "",
          CCSystemNotes: `${isReturn ? "NAASHYOL Return" : "NAASHYOL Order"} ${shipment.orderNumber || ""}`.trim(),
          CCOriginLocCode: "",
          CCBagNumber: "",
          CCCubicWeight: fmtNum(cubicWeight, 2),
          CCDeliveryInstructions: isReturn ? "Collect return parcel from customer and deliver to NAASHYOL Sharjah warehouse" : "",
          CCGoodsDesc: goodsDesc,
          CCGoodsOriginCtryCode: String(firstOrigin || "AE").slice(0, 2),
          CCReasonExport: isReturn ? "Return" : "Domestic Sale",
          CCShipTerms: shipTerm,
          CCShipIncoterms: incoterm,
          CCDestTaxes: "",
          CCManNoOfShipments: 1,
          CCSecurity: "",
          CCInsurance: "",
          CCInsuranceCurrCode: "",
          CCSerialNo: "",
          CCCreateJob: "0",
          CCSurcharge: "",
          CCHarmonisedCode: String(firstHs).slice(0, 200),
          CCBusinessType: "B2C",
          CCItem: ccItems,
        },
      },
    },
  };

  return `${XML_HEADER}${buildXmlFragment(payload)}`;
};

/**
 * Builds xmlStream for service_customer.asmx -> FinaliseShipment.
 */
export const buildFinaliseShipmentXmlStream = ({ shipment, config }) => {
  const payload = {
    WSGET: {
      AccessRequest: buildFfdxAccessRequestNode({
        fileType: SKYNET_FILE_TYPES.SHIPMENT_UPLOAD,
        action: "upload",
        config,
      }),
      CMDetail: {
        CC: {
          CCConnote: shipment.awbNumber || "",
          CCSenderRef1: shipment.internalReference || "",
        },
      },
    },
  };
  return `${XML_HEADER}${buildXmlFragment(payload)}`;
};

/**
 * Builds xmlStream for service_customer.asmx -> GetShipmentNobyReferences (reconciliation lookup).
 */
export const buildGetShipmentByReferenceXmlStream = ({ internalReference, config }) => {
  const payload = {
    WSGET: {
      AccessRequest: buildFfdxAccessRequestNode({
        fileType: SKYNET_FILE_TYPES.SHIPMENT_UPLOAD,
        action: "Download",
        config,
      }),
      ReferenceNumber: String(internalReference || "").trim(),
      CCSenderRef1: String(internalReference || "").trim(),
    },
  };
  return `${XML_HEADER}${buildXmlFragment(payload)}`;
};
