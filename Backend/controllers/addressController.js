import asyncHandler from "express-async-handler";
import Address from "../models/Address.js";
import {
  resolveIsoCountryCode,
  UAE_COUNTRY_CODE,
  UAE_COUNTRY_NAME,
  UAE_ONLY_ERROR_MESSAGE,
} from "../modules/shipping/skynet/utils/validation.js";

export const getAddresses = asyncHandler(async (req, res) => {
  const addresses = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
  res.json(addresses);
});

const resolveNames = ({ firstName, lastName, fullName }) => {
  const f = (firstName || "").trim();
  const l = (lastName || "").trim();
  const full = (fullName || "").trim();
  if (f || l) {
    return {
      firstName: f,
      lastName: l,
      fullName: `${f} ${l}`.trim() || full,
    };
  }
  const parts = full.split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" ") || "",
    fullName: full,
  };
};

export const addAddress = asyncHandler(async (req, res) => {
  const { firstName, lastName, fullName, phone, street, city, state, pincode, country, countryCode, isDefault, type } = req.body;
  const names = resolveNames({ firstName, lastName, fullName });
  if (!names.fullName || !phone || !street || !city || !state) {
    res.status(400);
    throw new Error("All required address fields (name, phone, street, city, emirate) must be provided");
  }
  const hasExplicitCountry = Boolean(String(countryCode || "").trim() || String(country || "").trim());
  const resolvedCode = hasExplicitCountry
    ? resolveIsoCountryCode(countryCode, country)
    : UAE_COUNTRY_CODE;
  if (resolvedCode !== UAE_COUNTRY_CODE) {
    res.status(400);
    throw new Error(UAE_ONLY_ERROR_MESSAGE);
  }
  if (isDefault) {
    await Address.updateMany({ user: req.user._id }, { isDefault: false });
  }
  const address = await Address.create({
    user: req.user._id,
    firstName: names.firstName,
    lastName: names.lastName,
    fullName: names.fullName,
    phone,
    street,
    city,
    state,
    pincode: String(pincode || "00000").trim() || "00000",
    country: UAE_COUNTRY_NAME,
    countryCode: UAE_COUNTRY_CODE,
    isDefault: !!isDefault,
    type: type || "Home",
  });
  res.status(201).json(address);
});

export const updateAddress = asyncHandler(async (req, res) => {
  const address = await Address.findOne({ _id: req.params.id, user: req.user._id });
  if (!address) {
    res.status(404);
    throw new Error("Address not found");
  }
  const { firstName, lastName, fullName, phone, street, city, state, pincode, country, countryCode, isDefault, type } = req.body;
  if (firstName != null || lastName != null || fullName != null) {
    const names = resolveNames({
      firstName: firstName != null ? firstName : address.firstName,
      lastName: lastName != null ? lastName : address.lastName,
      fullName: fullName != null ? fullName : address.fullName,
    });
    address.firstName = names.firstName;
    address.lastName = names.lastName;
    address.fullName = names.fullName;
  }
  if (phone != null) address.phone = phone;
  if (street != null) address.street = street;
  if (city != null) address.city = city;
  if (state != null) address.state = state;
  if (pincode != null) address.pincode = String(pincode || "00000").trim() || "00000";
  if (country != null || countryCode != null) {
    const hasExplicitCountry = Boolean(String(countryCode || "").trim() || String(country || "").trim());
    const resolvedCode = hasExplicitCountry
      ? resolveIsoCountryCode(
          countryCode != null ? countryCode : address.countryCode,
          country != null ? country : address.country
        )
      : UAE_COUNTRY_CODE;
    if (resolvedCode !== UAE_COUNTRY_CODE) {
      res.status(400);
      throw new Error(UAE_ONLY_ERROR_MESSAGE);
    }
    address.country = UAE_COUNTRY_NAME;
    address.countryCode = UAE_COUNTRY_CODE;
  }
  if (type != null) address.type = type;
  if (isDefault === true) {
    await Address.updateMany({ user: req.user._id }, { isDefault: false });
    address.isDefault = true;
  } else if (isDefault === false) {
    address.isDefault = false;
  }
  await address.save();
  res.json(address);
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const deleted = await Address.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!deleted) {
    res.status(404);
    throw new Error("Address not found");
  }
  res.json({ message: "Address deleted" });
});
