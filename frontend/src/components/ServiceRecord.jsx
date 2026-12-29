import { createPortal } from "react-dom";
import { issueLabel } from "./DashboardList";

function RecordContent({ record }) {
  const fields = [
    ["Record reference", record.receiptId],
    ["Booking reference", record.bookingId],
    ["Customer", record.customer],
    ["Service", record.issueType ? issueLabel(record.issueType) : null],
    ["Postcode", record.postcode],
    ["Status", record.status],
    ["Amount", record.amount ? `Unconfirmed — ${record.amount}` : "Unconfirmed"]
  ];
  return <>
    <p className="section-kicker">Essex Heating Services</p>
    <h2>Service Record</h2>
    <dl className="record-fields">{fields.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>
    )}</dl>
    <p>The amount is unconfirmed. This record is not proof of payment. Formal invoicing is not available through this workflow.</p>
  </>;
}

export default function ServiceRecord({ record, onClose }) {
  return <>
    <section className="service-record" aria-label="Service record">
      <RecordContent record={record} />
      <div className="job-actions record-actions">
        <button type="button" className="primary-button" onClick={() => window.print()}>Print or save as PDF</button>
        <button type="button" className="secondary-button" onClick={onClose}>Close record</button>
      </div>
    </section>
    {createPortal(<div className="service-record-print" aria-hidden="true"><RecordContent record={record} /></div>, document.body)}
  </>;
}
