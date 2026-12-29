import { Phone } from "lucide-react";
import { issueOptions } from "../data/brand";
import { getAssistantFlow } from "../data/assistantFlows";

export function issueLabel(value) {
  return issueOptions.find(issue => issue.id === value)?.label ||
    (typeof value === "string" && value.replace(/[-_]/g, " ")) || "Issue not provided";
}

export function CustomerBookingCard({ booking, actions }) {
  const date = booking.createdAt ? new Date(booking.createdAt) : null;
  const formattedDate = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-GB") : "Not available";
  const status = booking.status || booking.job?.status || "Not available";
  const answerLabels = new Map(getAssistantFlow(booking.issueType, booking.answers || {})
    .filter(step => !["postcode", "urgency", "mediaNote", "contact", "review"].includes(step.key))
    .map(step => [step.key, step.title]));
  const answers = Object.entries(booking.answers || {}).filter(([key, value]) =>
    answerLabels.has(key) && value !== null && value !== undefined && value !== "");
  return (
    <article className="job-card customer-booking-card">
      <div className="job-card-head">
        <div><strong>{booking.publicId || "Reference unavailable"}</strong><p>{issueLabel(booking.issueType)}</p></div>
        <span className={booking.urgency === "Emergency" ? "status-pill urgent" : "status-pill"}>{status}</span>
      </div>
      <dl className="job-meta">
        <div><dt>Booking date</dt><dd>{formattedDate}</dd></div>
        <div><dt>Postcode</dt><dd>{booking.postcode || "Not provided"}</dd></div>
        <div><dt>Engineer</dt><dd>{booking.job?.engineer?.name || "Not yet available"}</dd></div>
      </dl>
      <details>
        <summary>Booking details</summary>
        <dl className="job-meta">
          <div><dt>Issue</dt><dd>{issueLabel(booking.issueType)}</dd></div>
          <div><dt>Description</dt><dd>{booking.answers?.description || "Not provided"}</dd></div>
          <div><dt>Service location</dt><dd>{[booking.address, booking.postcode].filter(Boolean).join(", ") || "Not provided"}</dd></div>
          <div><dt>Urgency</dt><dd>{booking.urgency || "Not provided"}</dd></div>
          <div><dt>Customer notes</dt><dd>{booking.mediaNote || booking.answers?.mediaNote || "Not provided"}</dd></div>
          <div><dt>Current progress</dt><dd>{status}</dd></div>
          {answers.map(([key, value]) => <div key={key}>
            <dt>{answerLabels.get(key)}</dt><dd>{String(value)}</dd>
          </div>)}
        </dl>
      </details>
      <div className="job-actions">{actions}</div>
    </article>
  );
}

export function JobCard({ job, actions }) {
  return (
    <article className="job-card">
      <div className="job-card-head">
        <div>
          <strong>{job.publicId || job.id || job._id}</strong>
          <p>{job.issueType || job.issue || job.serviceName}</p>
        </div>
        <span className={job.urgency === "Emergency" ? "status-pill urgent" : "status-pill"}>{job.status || job.urgency || "Open"}</span>
      </div>
      <dl className="job-meta">
        <div><dt>Postcode</dt><dd>{job.postcode || job.location || "Pending"}</dd></div>
        <div><dt>Customer</dt><dd>{job.customer?.name || job.customerName || "Customer"}</dd></div>
        <div><dt>Phone</dt><dd>{job.customer?.phone || job.phone || "Not shared"}</dd></div>
        {job.engineer && <div><dt>Engineer</dt><dd>{job.engineer.name || "Assigned"}</dd></div>}
      </dl>
      <div className="job-actions">
        {(job.customer?.phone || job.phone) && (
          <a className="mini-button dark" href={`tel:${job.customer?.phone || job.phone}`}>
            <Phone size={16} aria-hidden="true" />
            Call customer
          </a>
        )}
        {actions}
      </div>
    </article>
  );
}

export function EmptyState({ title, text }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
