import { useRef, useState } from "react";
import { fieldConfig } from "../data/quoteWizard";
import { getQuoteCategoryLabel } from "../data/quoteCategoryLabels";
import { updateAdminQuoteStatus } from "../services/api";

const statuses = ["New quote request", "Priority quote review"];
const labelFor = key => fieldConfig[key]?.label ||
  key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, letter => letter.toUpperCase());

function DetailValue({ value }) {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    return value.length ? <ul>{value.map((item, index) =>
      <li key={index}><DetailValue value={item} /></li>)}</ul> : "None";
  }
  if (typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length ? <dl className="job-meta">{entries.map(([key, item]) =>
      <div key={key}><dt>{labelFor(key)}</dt><dd><DetailValue value={item} /></dd></div>
    )}</dl> : "None";
  }
  return String(value);
}

export default function AdminQuoteCard({ quote, token, onUpdated }) {
  const [selection, setSelection] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const selected = selection || (statuses.includes(quote.status) ? quote.status : "");
  const submitted = quote.createdAt ? new Date(quote.createdAt) : null;
  const date = submitted && !Number.isNaN(submitted.getTime())
    ? submitted.toLocaleString("en-GB") : "Not available";

  async function saveStatus() {
    if (pending.current || !selected || selected === quote.status) return;
    pending.current = true;
    setLoading(true);
    setError("");
    try {
      const updated = await updateAdminQuoteStatus(token, quote._id, selected, quote.status);
      if (updated?._id !== quote._id || updated.status !== selected) {
        throw new Error("The server did not confirm the update.");
      }
      onUpdated(updated);
      setSelection("");
    } catch (failure) {
      setError(`Status not confirmed. ${failure.response?.data?.message || failure.message || "Please try again."} Refresh to check the current status.`);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <article className="job-card">
      <div className="job-card-head">
        <div><strong>{quote.publicId}</strong><p>{getQuoteCategoryLabel(quote.quoteType)}</p></div>
        <span className={quote.emergencyFlag ? "status-pill urgent" : "status-pill"}>{quote.status || "Unknown status"}</span>
      </div>
      <dl className="job-meta">
        <div><dt>Customer</dt><dd>{quote.customer?.name || "Not provided"}</dd></div>
        <div><dt>Phone</dt><dd>{quote.customer?.phone || "Not provided"}</dd></div>
        <div><dt>Email</dt><dd>{quote.customer?.email || "Not provided"}</dd></div>
        <div><dt>Postcode</dt><dd>{quote.postcode || "Not provided"}</dd></div>
        <div><dt>Submitted</dt><dd>{date}</dd></div>
      </dl>
      <details>
        <summary>Quotation details</summary>
        <dl className="job-meta">
          <div><dt>Address</dt><dd>{quote.address || "Not provided"}</dd></div>
          <div><dt>Customer responses</dt><dd><DetailValue value={quote.details} /></dd></div>
          <div><dt>Consent</dt><dd><DetailValue value={quote.consent} /></dd></div>
          <div><dt>Emergency flag</dt><dd><DetailValue value={quote.emergencyFlag} /></dd></div>
          {quote.uploads?.length > 0 && <div><dt>Uploads</dt><dd><DetailValue value={quote.uploads} /></dd></div>}
        </dl>
      </details>
      <div className="job-actions">
        <label>Status
          <select value={selected} disabled={loading} onChange={event => setSelection(event.target.value)}>
            {!statuses.includes(quote.status) && <option value="">Choose a status</option>}
            {statuses.map(status => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <button className="mini-button" type="button" disabled={loading || !selected || selected === quote.status}
          onClick={saveStatus}>{loading ? "Saving…" : "Save status"}</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </article>
  );
}
