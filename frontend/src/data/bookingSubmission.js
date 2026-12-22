const pendingKey = (issueId) => `booking-submission:${issueId}`;

export function createSubmissionId() {
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function readPendingBooking(issueId) {
  try {
    const draft = JSON.parse(window.localStorage.getItem(pendingKey(issueId)) || "null");
    return draft?.issueType === issueId && /^[a-f0-9]{24}$/.test(draft.submissionId)
      && draft.answers && draft.customer ? draft : null;
  } catch {
    return null;
  }
}

export function savePendingBooking(issueId, payload) {
  try {
    window.localStorage.setItem(pendingKey(issueId), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearPendingBooking(issueId) {
  try {
    window.localStorage.removeItem(pendingKey(issueId));
  } catch {
    // Storage may be unavailable in this browser.
  }
}

export function isRejectedSubmission(error) {
  return [400, 422].includes(error?.response?.status);
}
