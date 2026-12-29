import { useEffect, useRef, useState, useCallback } from "react";
import { CheckCircle, ClipboardEdit, FileText, Upload } from "lucide-react";
import { EmptyState, JobCard } from "../components/DashboardList";
import { createSubmissionId } from "../data/bookingSubmission";
import { useAuth } from "../context/AuthContext";
import {
  getEngineerReport,
  getMyEngineerJobs,
  updateEngineerJob,
} from "../services/api";

export default function EngineerDashboard() {
  const { token } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const pending = useRef(new Set());
  const [busyJobs, setBusyJobs] = useState([]);
  const loadSequence = useRef(0);
  const entryIds = useRef(new Map());

  const loadJobs = useCallback(async () => {
    const sequence = ++loadSequence.current; // take a ticket
    setLoading(true);
    setLoadError(""); // clear old messages
    setMessage("");
    try {
      const data = await getMyEngineerJobs(token);
      if (!Array.isArray(data)) throw new Error("Invalid job list");
      if (sequence === loadSequence.current) setJobs(data);
    } catch {
      if (sequence === loadSequence.current)
        setLoadError("Could not load assigned jobs.");
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const loadRef = loadSequence;
    loadJobs();
    return () => {
      loadRef.current++;
    }; // ignore late replies
  }, [loadJobs]);

  const updateJob = async (id, payload) => {
    if (pending.current.has(id)) return;
    pending.current.add(id);
    setBusyJobs([...pending.current]);
    setMessage("Updating job...");
    const isEntry = Boolean(payload.note || payload.photoUrl);
    const key = `${id}:${JSON.stringify(payload)}`;
    if (isEntry && !entryIds.current.has(key)) entryIds.current.set(key, createSubmissionId());
    const body = isEntry ? { ...payload, entryId: entryIds.current.get(key) } : payload;
    try {
     const updated = await updateEngineerJob(token, id, body);
      entryIds.current.delete(key);
      setJobs((current) => current.map((job) => (job._id === id ? updated : job)));  // updates the screen
      setMessage("Job updated.");
    } catch (error) {
      if (error.response?.status === 409) {
        await loadJobs();
        setMessage("Your change was not saved because the job had changed. Check its latest status.");
      } else {
        setMessage("Update could not be confirmed. Refresh the job before retrying.");
      }
    } finally {
      pending.current.delete(id);
      setBusyJobs([...pending.current]);
    }
  };

  const addNote = (id) => {
    const note = window.prompt("Add a short job note");
    if (note) updateJob(id, { note });
  };

  const addPhotoNote = (id) => {
    const photoUrl = window.prompt("Paste a photo URL or storage link");
    if (photoUrl)
      updateJob(id, { photoUrl, photoCaption: "Engineer completion evidence" });
  };

  const downloadReport = async (id) => {
    try {
      const report = await getEngineerReport(token, id);
      const blob = new Blob([JSON.stringify(report, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${report.reportId || "essex-heating-service-report"}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("Report could not be generated for this job.");
    }
  };

  return (
    <section className="dashboard-page">
      <div className="page-heading">
        <span className="eyebrow">Engineer dashboard</span>
        <h1>Assigned jobs</h1>
        <p>Review your assigned jobs, customer details, status and notes.</p>
        {message && (
          <p className="quote-submit-state offline" role="status">
            {message}
          </p>
        )}
        <button
          className="mini-button"
          type="button"
          onClick={loadJobs}
          disabled={loading || busyJobs.length > 0}
        >
          Refresh jobs
        </button>
        {loadError && (
          <div role="alert">
            <p>{loadError}</p>
            <button className="mini-button" type="button" onClick={loadJobs}>
              Retry
            </button>
          </div>
        )}
      </div>

      <div className="panel-grid two">
        {loading ? (
          <EmptyState
            title="Loading assigned jobs"
            text="Checking your current Essex Heating Services jobs."
          />
        ) : jobs.length ? (
          jobs.map((job) => {
            const booking = job.booking || {};
            return (
              <JobCard
                key={job._id}
                job={{
                  ...job,
                  publicId: booking.publicId || job._id,
                  issueType: booking.issueType,
                  postcode: booking.postcode,
                  urgency: booking.urgency,
                  customer: booking.customer,
                }}
                actions={
                  <>
                    <button
                      className="mini-button"
                      type="button"
                      disabled={busyJobs.includes(job._id)}
                      onClick={() => addNote(job._id)}
                    >
                      <ClipboardEdit size={16} aria-hidden="true" /> Notes
                    </button>
                    <button
                      className="mini-button"
                      type="button"
                      disabled={busyJobs.includes(job._id)}
                      onClick={() => addPhotoNote(job._id)}
                    >
                      <Upload size={16} aria-hidden="true" /> Photos
                    </button>
                    <button
                      className="mini-button"
                      type="button"
                      onClick={() => downloadReport(job._id)}
                    >
                      <FileText size={16} aria-hidden="true" /> Report
                    </button>
                    {job.status === "Engineer assigned" && (
                      <button
                        className="mini-button"
                        type="button"
                        disabled={busyJobs.includes(job._id)}
                        onClick={() =>
                          updateJob(job._id, { status: "In progress" })
                        }
                      >
                        Start job
                      </button>
                    )}
                    {job.status === "In progress" && (
                      <button
                        className="mini-button success"
                        type="button"
                        disabled={busyJobs.includes(job._id)}
                        onClick={() =>
                          updateJob(job._id, { status: "Complete" })
                        }
                      >
                        <CheckCircle size={16} aria-hidden="true" /> Complete
                      </button>
                    )}
                  </>
                }
              />
            );
          })
        ) : (
          !loadError && (
            <EmptyState
              title="No assigned jobs"
              text="Assigned jobs will appear here after admin allocation."
            />
          )
        )}
      </div>
    </section>
  );
}
