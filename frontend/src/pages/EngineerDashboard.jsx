import { useEffect, useRef, useState, useCallback } from "react";
import { CheckCircle, ClipboardEdit, FileText, Upload } from "lucide-react";
import { EmptyState, JobCard } from "../components/DashboardList";
import { createSubmissionId } from "../data/bookingSubmission";
import JobNoteForm from "../components/JobNoteForm";
import JobPhotoForm from "../components/JobPhotoForm";
import JobDetails from "../components/JobDetails";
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
  const [notes, setNotes] = useState({}); // job ID -> { text, error }
  const [photos, setPhotos] = useState({}); // job ID -> { url, caption, error }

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
      return true;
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

  const setNote = (id, draft) =>
  setNotes((current) => ({ ...current, [id]: draft }));

  const saveNote = async (id) => {
  const text = notes[id].text.trim();
  if (!text) {
    setNote(id, { text: "", error: "Write a note first." });
    return;
  }
  setNote(id, { text, error: "" });
  const saved = await updateJob(id, { note: text });
  setNote(id, saved ? undefined : { text, error: "Not saved. Your text is still here, so you can try again." });
};

  const setPhoto = (id, draft) =>
  setPhotos((current) => ({ ...current, [id]: draft }));

  const savePhoto = async (id) => {
  const url = photos[id].url.trim();
  const caption = photos[id].caption.trim();
  if (!url.startsWith("https://")) {
    setPhoto(id, { url, caption, error: "Enter a link that starts with https://" });
    return;
  }
  setPhoto(id, { url, caption, error: "" });
  const saved = await updateJob(id, { photoUrl: url, photoCaption: caption || "Engineer completion evidence" });
  setPhoto(id, saved ? undefined : { url, caption, error: "Not saved. Your details are still here, so you can try again." });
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
                    <JobDetails job={job} />
                    <button
                      className="mini-button"
                      type="button"
                      disabled={busyJobs.includes(job._id)}
                      onClick={() => setNote(job._id, notes[job._id] || { text: "", error: "" })}
                    >
                      <ClipboardEdit size={16} aria-hidden="true" /> Notes
                    </button>
                    <button
                      className="mini-button"
                      type="button"
                      disabled={busyJobs.includes(job._id)}
                      onClick={() => setPhoto(job._id, photos[job._id] || { url: "", caption: "", error: "" })}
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
                    {notes[job._id] && (
                      <JobNoteForm
                        jobId={job._id}
                        draft={notes[job._id]}
                        busy={busyJobs.includes(job._id)}
                        onChange={(text) => setNote(job._id, { text, error: "" })}
                        onSave={() => saveNote(job._id)}
                        onCancel={() => setNote(job._id, undefined)}
                      />
                    )}
                    {photos[job._id] && (
                      <JobPhotoForm
                        jobId={job._id}
                        draft={photos[job._id]}
                        busy={busyJobs.includes(job._id)}
                        onChange={(field, value) => setPhoto(job._id, { ...photos[job._id], [field]: value, error: "" })}
                        onSave={() => savePhoto(job._id)}
                        onCancel={() => setPhoto(job._id, undefined)}
                      />
                    )}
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
