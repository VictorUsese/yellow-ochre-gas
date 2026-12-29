import { Link } from "react-router-dom";
import { CalendarClock, FileText, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CustomerBookingCard, EmptyState } from "../components/DashboardList";
import ServiceRecord from "../components/ServiceRecord";
import { createSubmissionId, isRejectedSubmission } from "../data/bookingSubmission";
import { issueOptions } from "../data/brand";
import { useAuth } from "../context/AuthContext";
import { getCustomerReceipt, getMyCustomerBookings, rebookCustomerService, reportCustomerIssue } from "../services/api";
import "./customerDashboard.css";

const emptyDraft = { issueType: "", urgency: "Flexible", description: "", notes: "" };
const urgencyOptions = ["Emergency", "Today", "Tomorrow", "This week", "Flexible"];

export default function CustomerDashboard() {
  const { token } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [history, setHistory] = useState({ loading: true, error: "" });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(new Set());
  const [showIssue, setShowIssue] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [issuePending, setIssuePending] = useState(false);
  const [record, setRecord] = useState(null);
  const inFlight = useRef(new Set());
  const submissionIds = useRef(new Map());
  const issueAttempt = useRef(null);
  const loadSequence = useRef(0);
  const mutationVersion = useRef(0);
  const recordSequence = useRef(0);

  const loadBookings = useCallback(async () => {
    const sequence = ++loadSequence.current;
    const version = mutationVersion.current;
    setHistory({ loading: true, error: "" });
    try {
      const data = await getMyCustomerBookings(token);
      if (!Array.isArray(data)) throw new Error("Invalid booking history");
      if (sequence === loadSequence.current) {
        setBookings(current => version === mutationVersion.current ? data : [
          ...current, ...data.filter(item => !current.some(existing => existing._id === item._id))
        ]);
      }
      if (sequence === loadSequence.current) setHistory({ loading: false, error: "" });
    } catch {
      if (sequence === loadSequence.current) setHistory({ loading: false, error: "Could not load your bookings. Please retry, or call if this is urgent." });
    }
  }, [token]);

  useEffect(() => {
  const loadRef = loadSequence;
  const recordRef = recordSequence;

  loadBookings();

  return () => {
    loadRef.current++;
    recordRef.current++;
  };
}, [loadBookings]);

  function begin(key) {
    if (inFlight.current.has(key)) return false;
    inFlight.current.add(key);
    setBusy(new Set(inFlight.current));
    return true;
  }

  function end(key) {
    inFlight.current.delete(key);
    setBusy(new Set(inFlight.current));
  }

  function submissionFor(key) {
    if (!submissionIds.current.has(key)) submissionIds.current.set(key, createSubmissionId());
    return submissionIds.current.get(key);
  }

  function addBooking(booking) {
    if (!booking?._id || !booking.publicId) throw new Error("Booking confirmation unavailable");
    // Preserve confirmed submissions if an older history request finishes later.
    mutationVersion.current++;
    setBookings(current => [booking, ...current.filter(item => item._id !== booking._id)]);
  }

  async function handleRebook(bookingId) {
    const key = `rebook:${bookingId}`;
    if (!begin(key)) return;
    setNotice(null);
    try {
      const booking = await rebookCustomerService(token, bookingId, { submissionId: submissionFor(key) });
      addBooking(booking);
      submissionIds.current.delete(key);
      setNotice({ message: "Rebook request received. We will contact you to confirm." });
    } catch {
      setNotice({ error: true, message: "Rebooking could not be confirmed. Retry the same request or refresh your bookings." });
    } finally {
      end(key);
    }
  }

  async function handleIssue(event) {
    event.preventDefault();
    if (!draft.issueType || !draft.description.trim()) {
      setNotice({ error: true, message: "Choose a problem type and describe the issue." });
      return;
    }
    if (!begin("issue")) return;
    setNotice(null);
    try {
      if (!issueAttempt.current) {
        issueAttempt.current = {
          issueType: draft.issueType, urgency: draft.urgency,
          answers: { description: draft.description.trim() }, mediaNote: draft.notes.trim(),
          submissionId: createSubmissionId()
        };
      }
      setIssuePending(true);
      const booking = await reportCustomerIssue(token, issueAttempt.current);
      addBooking(booking);
      issueAttempt.current = null;
      setIssuePending(false);
      setDraft(emptyDraft);
      setShowIssue(false);
      setNotice({ message: "Issue request received. We will contact you to confirm the next steps." });
    } catch (error) {
      if (isRejectedSubmission(error)) {
        issueAttempt.current = null;
        setIssuePending(false);
        setNotice({ error: true, message: "The issue details were not accepted. Please check them and try again." });
      } else {
        setNotice({ error: true, message: "The issue request could not be confirmed. Retry the same request to avoid creating a duplicate, or refresh your bookings." });
      }
    } finally {
      end("issue");
    }
  }

  function discardDraft() {
    if (issuePending && !window.confirm("This request may already have been received. Check your bookings before discarding and starting another request. Discard it?")) return;
    issueAttempt.current = null;
    setIssuePending(false);
    setDraft(emptyDraft);
    setShowIssue(false);
    setNotice(null);
  }

  async function handleReceipt(bookingId) {
    const key = `record:${bookingId}`;
    if (!begin(key)) return;
    const sequence = ++recordSequence.current;
    setNotice(null);
    try {
      const data = await getCustomerReceipt(token, bookingId);
      if (!data?.bookingId || !data.receiptId) throw new Error("Record unavailable");
      if (sequence === recordSequence.current) setRecord(data);
    } catch {
      if (sequence === recordSequence.current) setNotice({ error: true, message: "The service record is not available yet for that booking." });
    } finally {
      end(key);
    }
  }

  function updateDraft(event) {
    const { name, value } = event.target;
    setDraft(current => ({ ...current, [name]: value }));
  }

  return (
    <section className="dashboard-page customer-dashboard">
      <div className="page-heading">
        <span className="eyebrow">Customer dashboard</span>
        <h1>My bookings</h1>
        <p>View your current jobs, service history and service records.</p>
        {notice && <p className="quote-submit-state offline" role={notice.error ? "alert" : "status"}>{notice.message}</p>}
      </div>
      <div className="panel-grid two">
        <article className="dashboard-panel">
          <div className="customer-panel-heading">
            <h2>Booking history</h2>
            <button type="button" className="mini-button" onClick={loadBookings} disabled={history.loading || busy.size > 0}>Refresh bookings</button>
          </div>
          <div className="stack">
            {history.loading && <p role="status">Loading your bookings…</p>}
            {history.error && <div role="alert"><p>{history.error}</p><button className="mini-button" type="button" onClick={loadBookings}>Retry loading</button></div>}
            {!history.loading && !history.error && !bookings.length && <EmptyState title="No bookings found" text="Start the assistant to request help, or call if you are worried." />}
            {bookings.map(booking => <CustomerBookingCard key={booking._id || booking.publicId} booking={booking} actions={<>
              <button className="mini-button" type="button" disabled={busy.has(`rebook:${booking._id}`)} onClick={() => handleRebook(booking._id)}><RotateCcw size={16} aria-hidden="true" /> Rebook</button>
              <button className="mini-button" type="button" disabled={busy.has(`record:${booking._id}`)} onClick={() => handleReceipt(booking._id)}><FileText size={16} aria-hidden="true" /> Service record</button>
            </>} />)}
          </div>
        </article>
        <article className="dashboard-panel">
          <h2>Quick actions</h2>
          <div className="action-list">
            <Link to="/assistant/annual-service"><RotateCcw aria-hidden="true" /> Rebook service</Link>
            <button type="button" onClick={() => setShowIssue(value => !value)} aria-expanded={showIssue} aria-controls="customer-issue-form"><CalendarClock aria-hidden="true" /> Report a new problem</button>
            <Link to="/assistant/not-sure"><CalendarClock aria-hidden="true" /> Get guided help</Link>
          </div>
          {showIssue && <form id="customer-issue-form" className="customer-issue-form" onSubmit={handleIssue} noValidate>
            <h3>Report a new problem</h3>
            <fieldset disabled={busy.has("issue") || issuePending}>
              <label>Problem type<select name="issueType" value={draft.issueType} onChange={updateDraft} required>
                <option value="">Select a problem</option>
                {issueOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select></label>
              <label>Urgency<select name="urgency" value={draft.urgency} onChange={updateDraft}>
                {urgencyOptions.map(value => <option key={value}>{value}</option>)}
              </select></label>
              <label>Describe the issue<textarea name="description" value={draft.description} onChange={updateDraft} required /></label>
              <label>Additional notes (optional)<textarea name="notes" value={draft.notes} onChange={updateDraft} /></label>
            </fieldset>
            <div className="job-actions">
              <button className="mini-button" type="submit" disabled={busy.has("issue")}>{busy.has("issue") ? "Sending…" : issuePending ? "Retry same request" : "Submit issue"}</button>
              <button className="mini-button" type="button" disabled={busy.has("issue")} onClick={discardDraft}>Discard draft</button>
            </div>
          </form>}
        </article>
      </div>
      {record && <ServiceRecord record={record} onClose={() => { recordSequence.current++; setRecord(null); }} />}
    </section>
  );
}
