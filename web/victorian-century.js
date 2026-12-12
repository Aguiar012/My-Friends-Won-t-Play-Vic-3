const vcLawIds = {
  law_askeri_tax: 1,
  law_classical_learning: 2,
  law_gram_swaraj: 3,
  law_imperial_examination: 4,
  law_imperial_preference: 5,
  law_madrasa: 6,
  law_pan_islamism: 7,
  law_scotland_yard: 8,
  law_sublime_porte_absolutism: 9
};

function readVcSnapshot(line, snapshot) {
  if (line.includes("AI_VC_CAPS|")) {
    const {version} = parseKvPipe(line.split("AI_VC_CAPS|")[1]);
    snapshot.vcEnabled = version === "1";
  } else if (line.includes("AI_VC_LAWS|")) {
    const {tag} = parseKvPipe(line.split("AI_VC_LAWS|")[1]);
    snapshot.vcLaws ??= Object.create(null);
    snapshot.vcLaws[tag] = [];
  } else if (line.includes("AI_VC_LAW_AVAILABLE|")) {
    const {tag, law} = parseKvPipe(line.split("AI_VC_LAW_AVAILABLE|")[1]);
    if (Object.hasOwn(vcLawIds, law)) snapshot.vcLaws?.[tag]?.push(law);
  }
}

function availableVcLaws(tag, snapshot = gameState) {
  return snapshot?.vcEnabled ? snapshot.vcLaws?.[tag] || [] : [];
}

function diplomacyLawEvent(law, tag, agent = false, snapshot = gameState) {
  if (availableVcLaws(tag, snapshot).includes(law)) {
    return `event ai_vc_law${agent ? "a" : ""}.${vcLawIds[law]}`;
  }
  const index = agent ? AGENT_LEVERS.law : LAW_EVENT_INDEX;
  if (!Object.hasOwn(index, law) || (!agent && !VALID_LAWS.has(law))) return "";
  return `event ai_law${agent ? "a" : ""}.${index[law]}`;
}

function vcScriptedGuiAllowed(name, snapshot = gameState) {
  return Boolean(snapshot?.vcEnabled && /^ai_sg_ai_vc_lawa?_[1-9]$/.test(name));
}
