import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle, Phone } from "lucide-react";
import { getAssistantFlow } from "../data/assistantFlows";
import { brand } from "../data/brand";
import { createBooking } from "../services/api";
import { clearPendingBooking, createSubmissionId, isRejectedSubmission, readPendingBooking, savePendingBooking } from "../data/bookingSubmission";
import BookingSummary from "./BookingSummary";

function shouldShowSafety(step, value) {
  return step.safety && (value === "Yes" || value === "Not sure");
}

export default function AssistantFlow({ issueId }) {
  const navigate = useNavigate();
  const flow = useMemo(() => getAssistantFlow(issueId), [issueId]);
  const [pending, setPending] = useState(() => readPendingBooking(issueId));
  const [savedLocally, setSavedLocally] = useState(Boolean(pending));
  const [startingNew, setStartingNew] = useState(false);
  const pendingRef = useRef(pending);
  const submittingRef = useRef(false);
  const [stepIndex, setStepIndex] = useState(() => pending ? flow.length - 1 : 0);
  const [answers, setAnswers] = useState(() => pending?.answers || {});
  const [error, setError] = useState(() => pending ? "A previous submission could not be confirmed. Retry the same request or call us." : "");
  const [saving, setSaving] = useState(false);
  const step = flow[stepIndex];
  const progress = Math.round(((stepIndex + 1) / flow.length) * 100);

  const updateAnswer = (key, value) => {
    const next = { ...answers, [key]: value };
    if (key === "gasSmell" && (value === "Yes" || value === "Not sure")) {
      next.urgency = "Emergency";
    }
    setAnswers(next);
    setError("");
  };

  const nextStep = () => {
    if (step.required && !answers[step.key]) {
      setError("Please add this detail before continuing.");
      return;
    }
    if (step.type === "contact" && (!answers.name || !answers.phone)) {
      setError("Please add a name and phone number so we can reply.");
      return;
    }
    setStepIndex((current) => Math.min(current + 1, flow.length - 1));
    window.scrollTo(0, 0);
  };

  const backStep = () => {
    setStepIndex((current) => Math.max(current - 1, 0));
    window.scrollTo(0, 0);
  };

  const startNewRequest = () => {
    clearPendingBooking(issueId);
    pendingRef.current = null;
    setPending(null);
    setSavedLocally(false);
    setStartingNew(false);
    setError("");
    setStepIndex(0);
    window.scrollTo(0, 0);
  };

  const confirmBooking = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    setError("");

    try {
      let payload = pendingRef.current;
      if (!payload) {
        payload = {
          submissionId: createSubmissionId(),
          issueType: issueId,
          answers,
          postcode: answers.postcode,
          urgency: answers.urgency || (issueId === "emergency" ? "Emergency" : "Flexible"),
          preference: answers.preference || "Call-back",
          mediaNote: answers.mediaNote || "",
          customer: { name: answers.name, phone: answers.phone }
        };
        pendingRef.current = payload;
        setPending(payload);
        setSavedLocally(savePendingBooking(issueId, payload));
      }
      const response = await createBooking(payload);
      if (!response?.publicId || response.booking?.publicId !== response.publicId) {
        throw new Error("Booking confirmation missing");
      }
      clearPendingBooking(issueId);
      pendingRef.current = null;
      navigate(`/confirmation/${response.publicId}`, { state: { booking: response.booking, confirmed: true } });
    } catch (submissionError) {
      if (isRejectedSubmission(submissionError)) {
        clearPendingBooking(issueId);
        pendingRef.current = null;
        setPending(null);
        setSavedLocally(false);
        setError("Your request was not accepted. Go back to check your details, then try again.");
      } else if (pendingRef.current) {
        setError("We could not confirm whether your request was received. Retry the same request to check, or call us if it is urgent.");
      } else {
        setError("This browser could not prepare the request. Please call us for help.");
      }
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <section className="assistant-flow" aria-labelledby="assistant-title">
      <div className="step-panel">
        <div className="step-meta">
          <span>Step {stepIndex + 1} of {flow.length}</span>
          <div className="progress-track" aria-label={`${progress}% complete`}>
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>

        {step.type === "review" ? (
          <ReviewStep
            step={step}
            issueId={issueId}
            answers={answers}
            saving={saving}
            pending={Boolean(pending)}
            savedLocally={savedLocally}
            error={error}
            startingNew={startingNew}
            onStartNew={() => setStartingNew(true)}
            onCancelNew={() => setStartingNew(false)}
            onConfirmNew={startNewRequest}
            onBack={backStep}
            onConfirm={confirmBooking}
          />
        ) : (
          <>
            <h1 id="assistant-title">{step.title}</h1>
            <p className="step-help">{step.help}</p>
            {shouldShowSafety(step, answers[step.key]) && <GasSafetyNotice />}
            {error && <p className="form-error" role="alert">{error}</p>}
            <StepInput step={step} answers={answers} onChange={updateAnswer} onNext={nextStep} />
            <div className="step-actions">
              <button className="secondary-button" type="button" onClick={backStep} disabled={stepIndex === 0}>
                <ArrowLeft size={18} aria-hidden="true" />
                Back
              </button>
            {(step.type !== "choice" || shouldShowSafety(step, answers[step.key])) && (
                <button className="primary-button" type="button" onClick={nextStep}>
                  Next
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <aside className="support-panel">
        <h2>Can I call someone now?</h2>
        <p>Yes. Call Essex Heating Services on <strong>{brand.phoneDisplay}</strong>. If you smell gas or suspect carbon monoxide, leave the property and call <strong>{brand.gasEmergencyDisplay}</strong>.</p>
        <a className="call-action wide" href={`tel:${brand.phoneTel}`}>
          <Phone size={18} aria-hidden="true" />
          Call now
        </a>
        <p className="small-note">No forced account. We only ask what helps the engineer respond properly.</p>
      </aside>
    </section>
  );
}

function StepInput({ step, answers, onChange, onNext }) {
  const value = answers[step.key] || "";

  if (step.type === "choice") {
    return (
      <div className="choice-list">
        {step.choices.map((choice) => (
          <button
            key={choice}
            className={value === choice ? "choice-button selected" : "choice-button"}
            type="button"
            onClick={() => {
              onChange(step.key, choice);
              if (!(step.safety && (choice === "Yes" || choice === "Not sure"))) {
                setTimeout(onNext, 80);
              }
            }}
          >
            {choice}
          </button>
        ))}
      </div>
    );
  }

  if (step.type === "textarea") {
    return (
      <label className="field-block">
        <span>{step.label}</span>
        <textarea value={value} placeholder={step.placeholder} onChange={(event) => onChange(step.key, event.target.value)} />
      </label>
    );
  }

  if (step.type === "contact") {
    return (
      <div className="form-grid">
        <label className="field-block">
          <span>Name</span>
          <input autoComplete="name" value={answers.name || ""} onChange={(event) => onChange("name", event.target.value)} placeholder="Your name" />
        </label>
        <label className="field-block">
          <span>Phone number</span>
          <input autoComplete="tel" inputMode="tel" value={answers.phone || ""} onChange={(event) => onChange("phone", event.target.value)} placeholder="Best number to call" />
        </label>
        <label className="field-block">
          <span>What would you prefer?</span>
          <select value={answers.preference || "Call-back"} onChange={(event) => onChange("preference", event.target.value)}>
            <option>Call-back</option>
            <option>Book engineer</option>
            <option>Text first</option>
          </select>
        </label>
        <p className="privacy-note">We use this only to reply about this request.</p>
      </div>
    );
  }

  return (
    <label className="field-block">
      <span>{step.label}</span>
      <input
        autoComplete={step.autoComplete}
        value={value}
        placeholder={step.placeholder}
        onChange={(event) => onChange(step.key, event.target.value)}
      />
    </label>
  );
}

function GasSafetyNotice() {
  return (
    <div className="safety-notice" role="alert">
      <AlertTriangle size={22} aria-hidden="true" />
      <div>
        <strong>Gas safety guidance</strong>
        <p>Leave the property, avoid flames and electrical switches, and call the National Gas Emergency Service on <a href={`tel:${brand.gasEmergencyTel}`}>{brand.gasEmergencyDisplay}</a>. Do not try to repair a boiler or gas appliance yourself.</p>
      </div>
    </div>
  );
}

function ReviewStep({ step, issueId, answers, saving, pending, savedLocally, error, startingNew, onStartNew, onCancelNew, onConfirmNew, onBack, onConfirm }) {
  return (
    <>
      <h1>{step.title}</h1>
      <p className="step-help">{step.help}</p>
      <BookingSummary booking={{ issueId, answers }} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {pending && savedLocally && !saving && (
        <p className="small-note">A copy is saved on this device for retry. This does not confirm receipt.</p>
      )}
      {saving && <p role="status">Submitting your request…</p>}
      <div className="next-panel">
        <CheckCircle size={22} aria-hidden="true" />
        <div>
          <strong>What happens next</strong>
          <p>A person checks urgency first, calls you back, confirms any visit details, and assigns a Gas Safe registered engineer where boiler or gas work is involved.</p>
        </div>
      </div>
      <div className="step-actions">
        <button className="secondary-button" type="button" onClick={onBack} disabled={saving || pending}>Back</button>
        <button className="primary-button" type="button" onClick={onConfirm} disabled={saving}>
          {saving ? "Sending..." : pending ? "Retry same request" : "Confirm request"}
        </button>
      </div>
      {pending && !saving && (startingNew ? (
        <div className="next-panel warning">
          <div>
            <p>The earlier request may have reached us. Starting a new one could create a duplicate.</p>
            <button className="secondary-button" type="button" onClick={onCancelNew}>Cancel</button>{" "}
            <button className="secondary-button" type="button" onClick={onConfirmNew}>Start a new request</button>
          </div>
        </div>
      ) : (
        <button className="secondary-button" type="button" onClick={onStartNew}>Start a different request</button>
      ))}
    </>
  );
}
