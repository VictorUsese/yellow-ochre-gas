const quoteTypes = ["boiler", "bathroom", "plumbing", "commercial_servicing", "repairs_installations", "lpg"];
const choices = {
  premisesType: ["Office or shop", "Hospitality", "Industrial", "Other", "Not sure"],
  commercialRequest: ["Routine servicing", "Maintenance", "Inspection", "Fault", "Not sure"],
  equipmentType: ["Heating system", "Plumbing", "Boiler", "Other", "Not sure"],
  multipleEquipment: ["Yes", "No", "Not sure"],
  workType: ["Repair", "Replacement", "New installation", "Upgrade", "Something else", "Not sure"],
  propertyType: ["House", "Flat", "Bungalow", "Rental property", "Commercial property"],
  faultTiming: ["Today", "Recently", "For a while", "Not sure"],
  stillWorking: ["Yes", "Partly", "No", "Not sure"],
  existingSystem: ["Yes", "No", "Not sure"],
  gasSafety: ["No"],
  premisesUse: ["Domestic", "Commercial", "Not sure"],
  lpgWork: ["Appliance installation", "Servicing", "Repair", "Replacement", "Inspection", "Other", "Not sure"],
  serviceTimeframe: ["This week", "This month", "Planning ahead", "Flexible"],
};

function validateServiceDetails(type, details) {
  const rules = {
    commercial_servicing: ["businessName", "premisesType", "commercialRequest", "equipmentType", "multipleEquipment", "workDescription", "serviceTimeframe"],
    repairs_installations: ["workType", "equipmentType", "propertyType", "workDescription", "serviceTimeframe"],
    lpg: ["gasSafety", "premisesUse", "lpgWork", "existingSystem", "serviceTimeframe"],
  };
  const required = Object.hasOwn(rules, type) ? rules[type] : null;
  if (!required) return null;
  if (!details || typeof details !== "object" || Array.isArray(details)) return "Service details are required";
  if (details.quoteType && details.quoteType !== type) return "Quotation type does not match service details";
  const fields = [...required];
  if (type === "commercial_servicing" && details?.multipleEquipment === "Yes") fields.push("equipmentCount");
  if (type === "repairs_installations" && details?.workType === "Repair") fields.push("faultTiming", "stillWorking");
  for (const field of fields) {
    const value = details?.[field];
    if (typeof value !== "string" || !value.trim() || (choices[field] && !choices[field].includes(value))) {
      return `Provide a valid value for ${field}`;
    }
  }
  for (const field of ["equipmentCount", "equipmentNotes", "additionalWork", "lpgEquipment", "workDescription", "optionalNotes"]) {
    if (details[field] !== undefined && typeof details[field] !== "string") return `Provide text for ${field}`;
  }
  if (type === "commercial_servicing" && details.multipleEquipment === "Yes" &&
      !/^(?:[1-9]\d*|Not sure)$/i.test(details.equipmentCount.trim())) {
    return "Enter a positive equipment count or Not sure";
  }
  return null;
}

module.exports = { quoteTypes, validateServiceDetails };
