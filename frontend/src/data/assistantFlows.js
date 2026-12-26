const gasCheck = {
  key: "gasSmell", type: "choice", title: "Do you smell gas or suspect carbon monoxide?",
  help: "If you are unsure, leave the affected area and contact the emergency service for your gas supply.",
  choices: ["Yes", "No", "Not sure"], safety: "gas"
};

const contactSteps = [
  {
    key: "postcode", type: "text", title: "What is the postcode?",
    help: "This helps us check whether we cover your area.",
    label: "Postcode", placeholder: "For example CM7 3DP", required: true, autoComplete: "postal-code"
  },
  {
    key: "urgency", type: "choice", title: "When do you need help?",
    help: "Choose the closest option.", choices: ["Emergency", "Today", "Tomorrow", "This week", "Flexible"]
  },
  {
    key: "mediaNote", type: "textarea", title: "Anything else we should know?",
    help: "Optional. Describe the problem or the work you have in mind in your own words.",
    label: "Your description", placeholder: "For example, where the problem is and when it started"
  },
  { key: "contact", type: "contact", title: "Who should we contact?", help: "We need a name and phone number to reply. No account is needed." },
  { key: "review", type: "review", title: "Check your request", help: "Check your answers before sending. You can go back to change them." }
];

const flows = {
  "water-leak": [
    { key: "leakingNow", type: "choice", title: "Is water leaking right now?", help: "Choose the closest answer.", choices: ["Yes", "No", "Not sure"] },
    { key: "nearElectrics", type: "choice", title: "Is the leak near electrical equipment?", help: "Choose what you already know. Do not go closer to check.", choices: ["Yes", "No", "Not sure"], safety: "electrical" },
    { key: "emergencyHelp", type: "choice", title: "Do you need urgent help?", help: "Choose the closest answer.", choices: ["Yes, urgent", "Maybe", "No"] }
  ],
  "boiler-problem": [
    gasCheck,
    { key: "boilerImpact", type: "choice", title: "What problem are you having with your boiler?",
      help: "Choose the closest match. You do not need to know the cause.",
      choices: ["No heating", "No hot water", "Both", "Error code", "Won't turn on", "Unusual noise", "Losing pressure", "Other"],
      labels: { Both: "No heating or hot water", "Error code": "It is showing an error message", Other: "Something else or not sure" } },
    { key: "errorCode", type: "text", title: "What error message can you see?",
      help: "Only enter it if it is already visible. You can skip this question.", label: "Error message",
      placeholder: "For example F22", when: answers => answers.boilerImpact === "Error code" }
  ],
  "no-heating": [
    gasCheck,
    { key: "hotWater", type: "choice", title: "Do you still have hot water?", help: "A rough answer is fine.", choices: ["Yes", "No", "Not sure"] },
    { key: "vulnerable", type: "choice", title: "Is anyone particularly affected by the cold?",
      help: "For example, a young child, an older person or someone who is unwell.", choices: ["Yes", "No", "Not sure"] }
  ],
  "blocked-drain": [
    { key: "blockedWhere", type: "choice", title: "What is blocked?", help: "Choose the closest match.", choices: ["Toilet", "Sink", "Bath or shower", "Outside drain", "Not sure"] },
    { key: "overflowing", type: "choice", title: "Is it overflowing now?", help: "Choose what you already know.", choices: ["Yes", "No", "Not sure"], safety: "waste" }
  ],
  "radiator-problem": [
    { key: "radiatorIssue", type: "choice", title: "What is happening with the radiator?", help: "Choose what you have noticed.",
      choices: ["Cold at top", "Cold all over", "Leaking", "Noisy", "Not sure"] },
    { key: "howManyRadiators", type: "choice", title: "How many radiators are affected?", help: "A rough answer is fine.", choices: ["One", "A few", "All", "Not sure"] }
  ],
  "new-installation": [
    gasCheck,
    { key: "installType", type: "choice", title: "What would you like installed?", help: "Choose the closest match.",
      choices: ["Boiler", "Heating controls", "Radiators", "Bathroom plumbing", "Pipework", "Not sure"] },
    { key: "propertyType", type: "choice", title: "What kind of property is it?", help: "This helps us plan the visit.",
      choices: ["House", "Flat", "Shop or office", "Rental property", "Other"], labels: { Other: "Something else or not sure" } }
  ],
  "annual-service": [
    gasCheck,
    { key: "serviceType", type: "choice", title: "What needs servicing?", help: "Choose the closest match. Gas work needs a qualified engineer.",
      choices: ["Boiler", "Landlord gas safety check", "Heating system", "Not sure"] },
    { key: "lastService", type: "choice", title: "When was it last checked?", help: "A rough answer is fine.",
      choices: ["Within 12 months", "Over 12 months", "I do not know"], labels: { "I do not know": "I'm not sure" } }
  ],
  "commercial-servicing": [
    gasCheck,
    { key: "businessType", type: "choice", title: "What kind of business premises is it?", help: "Choose the closest match.",
      choices: ["Office or shop", "Hospitality", "Industrial premises", "Other", "Not sure"] },
    { key: "commercialService", type: "choice", title: "What needs servicing?", help: "It is fine if you do not know the equipment type.",
      choices: ["Boiler or heating", "Plumbing", "Other equipment", "Not sure"] }
  ],
  "repairs-installation": [
    gasCheck,
    { key: "workType", type: "choice", title: "What kind of help do you need?", help: "Tell us what you are planning.",
      choices: ["Repair", "Installation", "Both", "Not sure"] },
    { key: "workArea", type: "choice", title: "What is the work for?", help: "Choose the closest match.",
      choices: ["Heating", "Boiler", "Plumbing", "Something else", "Not sure"] }
  ],
  "lpg-domestic-commercial": [
    { ...gasCheck, help: "If you suspect an LPG leak, leave the affected area and call your LPG supplier's emergency number.", safety: "lpg" },
    { key: "lpgPremises", type: "choice", title: "Where is the LPG equipment?", help: "We will confirm whether we can help with your equipment.",
      choices: ["Home", "Business premises", "Other", "Not sure"] },
    { key: "lpgRequest", type: "choice", title: "What help do you need with LPG?", help: "Choose the closest match. Do not inspect the equipment.",
      choices: ["Servicing", "Repair", "Installation enquiry", "Something else", "Not sure"] }
  ],
  "not-sure": [
    gasCheck,
    { key: "mainSymptom", type: "choice", title: "What do you notice first?", help: "Choose the closest match.",
      choices: ["Water problem", "Heating problem", "Boiler problem", "Drain problem", "I need advice"] }
  ],
  emergency: [
    { key: "emergencyType", type: "choice", title: "What is the emergency?", help: "You can call us now for urgent help.",
      choices: ["Water leak", "No heating", "Boiler or gas concern", "Blocked drain", "Commercial emergency", "Not sure"] },
    gasCheck,
    { key: "immediateRisk", type: "choice", title: "Is anyone in immediate danger?",
      help: "If someone is in immediate danger, leave the area and call 999.", choices: ["Yes", "No", "Not sure"], safety: "danger" }
  ]
};

export function getSafetyAction(step, answer) {
  if (!step?.safety || !["Yes", "Not sure"].includes(answer)) return "none";
  return ["electrical", "waste"].includes(step.safety) ? "acknowledge" : "stop";
}

export function getAssistantFlow(issueId, answers = {}) {
  return [...(flows[issueId] || flows["not-sure"]), ...contactSteps]
    .filter(step => !step.when || step.when(answers))
    .map(step => step.type === "choice" ? { ...step, required: true } : step);
}

export function removeHiddenAnswers(issueId, answers) {
  const next = { ...answers };
  for (const step of flows[issueId] || []) {
    if (step.when && !step.when(next)) delete next[step.key];
  }
  return next;
}
