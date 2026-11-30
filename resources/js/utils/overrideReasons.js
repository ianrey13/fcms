// src/utils/overrideReasons.js
export const OVERRIDE_REASONS = [
    "No internet connection",
    "Poor GPS Signal",
    "Mobile Phone Battery Drained",
    "Lost or Damaged Mobile Phone",
    "Mobile Application Error",
    "Others please specify:",
];

// Sentinel — para dili ma-collide sa real text values
export const OVERRIDE_CUSTOM_SENTINEL = "Others please specify:";

/**
 * Build the final reason string to send to the backend.
 * If custom mode, we prepend "Others: " so the backend knows it's free-form.
 */
export function buildFinalOverrideReason(selectedReason, customText) {
    if (selectedReason === OVERRIDE_CUSTOM_SENTINEL) {
        const trimmed = (customText || "").trim();
        return trimmed ? `Others: ${trimmed}` : "";
    }
    return selectedReason || "";
}