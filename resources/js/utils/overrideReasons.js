// resources/js/utils/overrideReasons.js

export const OVERRIDE_REASONS = [
    "No internet connection",
    "Poor GPS Signal",
    "Mobile Phone Battery Drained",
    "Lost or Damaged Mobile Phone",
    "Mobile Application Error",
    "Others please specify:",
];

export const OVERRIDE_CUSTOM = "Others please specify:";

export function buildFinalOverrideReason(selected, customText) {
    if (selected === OVERRIDE_CUSTOM) {
        const trimmed = (customText || "").trim();
        return trimmed ? `Others: ${trimmed}` : "";
    }
    return selected || "";
}