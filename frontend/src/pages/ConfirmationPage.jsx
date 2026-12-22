import { Link, useLocation, useParams } from "react-router-dom";
import { CheckCircle, Phone } from "lucide-react";
import { brand } from "../data/brand";
import BookingSummary from "../components/BookingSummary";

export default function ConfirmationPage() {
  const { publicId } = useParams();
  const location = useLocation();
  const booking = location.state?.booking;
  const confirmed = location.state?.confirmed === true && booking?.publicId === publicId;

  if (!confirmed) {
    return (
      <section className="confirmation-page">
        <span className="eyebrow">Confirmation unavailable</span>
        <h1>We cannot confirm this request</h1>
        <p>This page does not establish that your request reached Essex Heating Services. Call us to check before submitting another request.</p>
        <div className="button-row">
          <Link className="secondary-button" to="/">Back to help</Link>
          <a className="primary-button" href={`tel:${brand.phoneTel}`}>Call now</a>
        </div>
      </section>
    );
  }

  return (
    <section className="confirmation-page">
      <span className="eyebrow">Request received</span>
      <h1>Help request {publicId} is ready</h1>
      <p>Essex Heating Services will check urgency, call you back, and book the right engineer.</p>

      {booking && <BookingSummary booking={booking} />}

      <div className="next-panel">
        <CheckCircle size={22} aria-hidden="true" />
        <div>
          <strong>Still worried?</strong>
          <p>Call <a href={`tel:${brand.phoneTel}`}>{brand.phoneDisplay}</a>. If you smell gas or suspect carbon monoxide, leave the property and call <a href={`tel:${brand.gasEmergencyTel}`}>{brand.gasEmergencyDisplay}</a>.</p>
        </div>
      </div>

      <div className="button-row">
        <Link className="primary-button" to="/">Back to help</Link>
        <a className="secondary-button" href={`tel:${brand.phoneTel}`}>
          <Phone size={18} aria-hidden="true" />
          Call now
        </a>
      </div>
    </section>
  );
}
