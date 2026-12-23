import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle,
  UserPlus,
} from "lucide-react";

import {
  assignEngineer,
  getAdminDashboard,
} from "../services/api";
import { useAuth } from "../context/AuthContext";
import { getQuoteCategoryLabel } from "../data/quoteCategoryLabels";

import {
  JobCard,
  EmptyState,
} from "../components/DashboardList";

const emptyDashboard = {
  bookings: [], jobs: [], quotes: [], engineers: [], reviews: [], locationPages: [],
};

const recordId = value => value?._id || value?.id || value;

function AssignmentControl({ bookingId, engineers, assignedId, selected, onSelect, request, onAssign }) {
  const available = engineers.filter(engineer => engineer.active);
  const engineerId = selected || assignedId || available[0]?._id || "";
  return (
    <div>
      <label>
        Engineer
        <select value={engineerId} disabled={request?.loading || !available.length}
          onChange={event => onSelect(event.target.value)}>
          {!available.some(engineer => engineer._id === engineerId) && (
            <option value={engineerId}>{engineerId ? "Current engineer unavailable" : "No active engineers"}</option>
          )}
          {available.map(engineer => <option key={engineer._id} value={engineer._id}>{engineer.name}</option>)}
        </select>
      </label>
      <button className="mini-button" type="button"
        disabled={request?.loading || !available.some(engineer => engineer._id === engineerId)}
        onClick={() => onAssign(bookingId, engineerId)}>
        <UserPlus size={16} aria-hidden="true" />
        {request?.loading ? "Assigning…" : "Assign"}
      </button>
      {request?.error && <p role="alert">{request.error}</p>}
    </div>
  );
}

export default function AdminPage() {
  const { token, logout } = useAuth();
  const [dashboard, setDashboard] = useState(emptyDashboard);
  const [error, setError] = useState("");
  const [assignments, setAssignments] = useState({});
  const [selections, setSelections] = useState({});
  const pending = useRef(new Set());

  useEffect(() => {
    if (!token) return;

    const fetchDashboard = async () => {
      try {
        const data = await getAdminDashboard(token);
        setError("");

        setDashboard({
          bookings: Array.isArray(data?.bookings)
            ? data.bookings
            : [],
          jobs: Array.isArray(data?.jobs) ? data.jobs : [],

          quotes: Array.isArray(data?.quotes)
            ? data.quotes
            : [],

          engineers: Array.isArray(data?.engineers)
            ? data.engineers
            : [],

          reviews: Array.isArray(data?.reviews)
            ? data.reviews
            : [],

          locationPages: Array.isArray(data?.locationPages)
            ? data.locationPages
            : [],
        });
      } catch {
        setError("The live admin dashboard could not load. Please refresh to retry.");
        setDashboard(emptyDashboard);
      }
    };

    fetchDashboard();
  }, [token]);

  const handleAssign = async (bookingId, engineerId) => {
    if (!bookingId || !engineerId || pending.current.has(bookingId)) return;
    pending.current.add(bookingId);
    setAssignments(current => ({ ...current, [bookingId]: { loading: true } }));
    try {
      const job = await assignEngineer(token, bookingId, engineerId);
      if (!job?._id || recordId(job.booking) !== bookingId || recordId(job.engineer) !== engineerId) {
        throw new Error("The server did not confirm the assignment. Refresh before retrying.");
      }
      setDashboard(current => ({
        ...current,
        jobs: [...current.jobs.filter(item => recordId(item.booking) !== bookingId), job],
      }));
      setAssignments(current => ({ ...current, [bookingId]: {} }));
      setSelections(current => ({ ...current, [bookingId]: "" }));
    } catch (error) {
      const message = error.response?.data?.message || error.message || "Please try again.";
      setAssignments(current => ({ ...current, [bookingId]: {
        error: `Assignment not confirmed. ${message} Refresh to check the current status.`,
      } }));
    } finally {
      pending.current.delete(bookingId);
    }
  };

  const jobFor = booking => dashboard.jobs.find(job => recordId(job.booking) === recordId(booking));
  const displayBooking = booking => {
    const job = jobFor(booking);
    return job ? { ...booking, status: job.status, engineer: job.engineer } : booking;
  };
  const assignmentControl = booking => {
    const id = recordId(booking);
    const job = jobFor(booking);
    if (!job) return <span>Job unavailable for assignment</span>;
    return <AssignmentControl bookingId={id} engineers={dashboard.engineers}
      assignedId={recordId(job.engineer) || ""} selected={selections[id]}
      onSelect={value => setSelections(current => ({ ...current, [id]: value }))}
      request={assignments[id]} onAssign={handleAssign} />;
  };

  const emergencyBookings =
    dashboard?.bookings?.filter(
      (booking) => booking?.urgency === "Emergency"
    ) || [];

  return (
    <section className="dashboard-page">
      <div className="page-heading">
        <span className="eyebrow">
          Admin dashboard
        </span>

        <h1>Operations dashboard</h1>

        <p>
          Emergency requests first, then leads,
          engineer assignment, customers,
          reviews and location content.
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="mini-button" type="button" onClick={logout}>Sign out</button>
      </div>

      <div className="stats-row">
        <div>
          <strong>
            {dashboard?.bookings?.length || 0}
          </strong>

          <span>Total bookings</span>
        </div>

        <div>
          <strong>
            {dashboard?.quotes?.length || 0}
          </strong>

          <span>Quote leads</span>
        </div>

        <div>
          <strong>
            {emergencyBookings?.length || 0}
          </strong>

          <span>Emergency first</span>
        </div>
      </div>

      <div className="panel-grid two">
        <article className="dashboard-panel">
          <h2>Quote management</h2>

          <div className="stack">
            {dashboard?.quotes?.length ? (
              dashboard.quotes.map((quote) => (
                <article
                  className="job-card"
                  key={quote._id || quote.publicId}
                >
                  <div className="job-card-head">
                    <div>
                      <strong>{quote.publicId}</strong>
                      <p>{getQuoteCategoryLabel(quote.quoteType)}</p>
                    </div>
                    <span className={quote.emergencyFlag ? "status-pill urgent" : "status-pill"}>
                      {quote.status}
                    </span>
                  </div>
                  <dl className="job-meta">
                    <div><dt>Postcode</dt><dd>{quote.postcode}</dd></div>
                    <div><dt>Customer</dt><dd>{quote.customer?.name}</dd></div>
                    <div><dt>Phone</dt><dd>{quote.customer?.phone}</dd></div>
                  </dl>
                </article>
              ))
            ) : (
              <EmptyState
                title="No quote leads found"
                text="Boiler and bathroom quote requests will appear here."
              />
            )}
          </div>
        </article>

        <article className="dashboard-panel">
          <h2>
            <AlertTriangle aria-hidden="true" />
            Emergency requests
          </h2>

          <div className="stack">
            {emergencyBookings.length ? (
              emergencyBookings.map((booking) => (
                <JobCard
                  key={
                    booking._id || booking.id
                  }
                  job={displayBooking(booking)}
                  actions={assignmentControl(booking)}
                />
              ))
            ) : (
              <EmptyState
                title="No emergency requests"
                text="Emergency jobs will appear here first."
              />
            )}
          </div>
        </article>

        <article className="dashboard-panel">
          <h2>
            <CheckCircle aria-hidden="true" />
            All bookings and leads
          </h2>

          <div className="stack">
            {dashboard?.bookings?.length ? (
              dashboard.bookings.map(
                (booking) => (
                  <JobCard
                    key={
                      booking._id ||
                      booking.id
                    }
                    job={displayBooking(booking)}
                    actions={assignmentControl(booking)}
                  />
                )
              )
            ) : (
              <EmptyState
                title="No bookings found"
                text="Bookings and leads will appear here."
              />
            )}
          </div>
        </article>

        <article className="dashboard-panel">
          <h2>Manage foundations</h2>

          <ul className="plain-list">
            <li>Customer records</li>
            <li>Quote management</li>
            <li>Upload viewing foundation</li>
            <li>Engineer profiles</li>
            <li>Job status updates</li>
            <li>Reviews and testimonials</li>
            <li>Service and location pages</li>
            <li>CSV export foundation</li>
          </ul>
        </article>
      </div>
    </section>
  );
}
