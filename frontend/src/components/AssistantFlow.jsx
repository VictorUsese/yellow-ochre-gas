import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle, Phone } from "lucide-react";
import { getAssistantFlow, getSafetyAction, removeHiddenAnswers } from "../data/assistantFlows";
import { brand } from "../data/brand";
import { createBooking } from "../services/api";
import { clearPendingBooking, createSubmissionId, isRejectedSubmission, readPendingBooking, savePendingBooking } from "../data/bookingSubmission";
import BookingSummary from "./BookingSummary";

export default function AssistantFlow({ issueId }) {
  return <AssistantFlowContent key={issueId} issueId={issueId} />;
}

function AssistantFlowContent({ issueId }) {
  const navigate = useNavigate();
  const [pending, setPending] = useState(() => readPendingBooking(issueId));
  const [savedLocally, setSavedLocally] = useState(Boolean(pending));
  const [startingNew, setStartingNew] = useState(false);
  const pendingRef = useRef(pending);
  const submittingRef = useRef(false);
  const [answers, setAnswers] = useState(() => pending?.answers || {});
  const flow = useMemo(() => getAssistantFlow(issueId, answers), [issueId, answers]);
  const [stepIndex, setStepIndex] = useState(() => pending ? flow.length - 1 : 0);
  const [error, setError] = useState(() => pending ? "A previous submission could not be confirmed. Retry the same request or call us." : "");
  const [saving, setSaving] = useState(false);
  const step = flow[stepIndex];
  const safetyAction = getSafetyAction(step, answers[step.key]);
  const progress = Math.round(((stepIndex + 1) / flow.length) * 100);

  const updateAnswer = (key, value) => {
    setAnswers(current => removeHiddenAnswers(issueId, { ...current, [key]: value }));
    setError("");
  };

  const nextStep = () => {
    if (safetyAction === "stop") return;
    if (step.required && !String(answers[step.key] || "").trim()) {
      setError(step.type === "choice" ? "Please choose an answer to continue." : "Please add this detail before continuing.");
      return;
    }
    if (step.type === "contact" && (!answers.name?.trim() || !answers.phone?.trim())) {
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
    setAnswers({});
    setError("");
    setStepIndex(0);
    window.scrollTo(0, 0);
  };

  const confirmBooking = async () => {
    if (submittingRef.current) return;
    const submittedAnswers = pendingRef.current?.answers || answers;
    const unsafeIndex = getAssistantFlow(issueId, submittedAnswers)
      .findIndex(item => getSafetyAction(item, submittedAnswers[item.key]) === "stop");
    if (unsafeIndex !== -1) {
      setError("For your safety, this enquiry cannot be submitted.");
      setStepIndex(unsafeIndex);
      return;
    }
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
          <div className="progress-track" role="progressbar" aria-label="Request progress"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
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
            {safetyAction !== "none" && <SafetyNotice kind={step.safety} stopping={safetyAction === "stop"} />}
            {error && <p className="form-error" role="alert">{error}</p>}
            <StepInput step={step} answers={answers} onChange={updateAnswer} />
            <div className="step-actions">
              {stepIndex > 0 ? (
                <button className="secondary-button" type="button" onClick={backStep}>
                  <ArrowLeft size={18} aria-hidden="true" /> Back
                </button>
              ) : safetyAction !== "stop" ? (
                <Link className="secondary-button" to="/"><ArrowLeft size={18} aria-hidden="true" /> Back to Quick Issues</Link>
              ) : null}
              {safetyAction === "stop" ? (
                <Link className="secondary-button" to="/">Exit enquiry</Link>
              ) : (
                <button className="primary-button" type="button" onClick={nextStep}>
                  {safetyAction === "acknowledge" ? "I’m somewhere safe — Continue" : "Continue"}
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <aside className="support-panel">
        {safetyAction === "stop" ? (
          <><h2>Safety comes first</h2><p>You do not need to finish this form. An enquiry does not contact emergency services.</p></>
        ) : <>
        <h2>Can I call someone now?</h2>
        <p>Call Essex Heating Services on <strong>{brand.phoneDisplay}</strong>. If you suspect a gas leak, leave the area and call {issueId === "lpg-domestic-commercial" ? "your LPG supplier’s emergency number" : <>the National Gas Emergency Service on <strong>{brand.gasEmergencyDisplay}</strong> for mains gas</>}.</p>
        <a className="call-action wide" href={`tel:${brand.phoneTel}`}>
          <Phone size={18} aria-hidden="true" />
          Call now
        </a>
        <p className="small-note">No forced account. We only ask what helps the engineer respond properly.</p>
        </>}
      </aside>
    </section>
  );
}

function StepInput({ step, answers, onChange }) {
  const value = answers[step.key] || "";

  if (step.type === "choice") {
    return (
      <div className="choice-list">
        {step.choices.map((choice) => (
          <button
            key={choice}
            className={value === choice ? "choice-button selected" : "choice-button"}
            type="button"
            aria-pressed={value === choice}
            onClick={() => onChange(step.key, choice)}
          >
            {step.labels?.[choice] || choice}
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

function SafetyNotice({ kind, stopping }) {
  return (
    <div className="safety-notice" role="alert">
      <AlertTriangle size={22} aria-hidden="true" />
      <div>
        <strong>{kind === "gas" || kind === "lpg" ? "Gas safety guidance" : stopping ? "Immediate safety guidance" : "Safety precaution"}</strong>
        {kind === "lpg" && <p>Leave the affected area and call your LPG supplier’s emergency number from a safe place. Call 999 if there is immediate danger. Do not inspect or repair the equipment.</p>}
        {kind === "gas" && <p>Leave the property, avoid flames and electrical switches, and call the National Gas Emergency Service on <a href={`tel:${brand.gasEmergencyTel}`}>{brand.gasEmergencyDisplay}</a> for mains gas. For LPG, call your supplier’s emergency number. Call 999 for immediate danger. Do not inspect or repair the equipment.</p>}
        {kind === "danger" && <p>Leave the affected area and call 999 if someone is in immediate danger. Do not wait for a service enquiry.</p>}
        {kind === "electrical" && <p>Stay away from wet electrical equipment and do not touch or inspect it. Call 999 if there is immediate danger. Continue only from a safe place.</p>}
        {kind === "waste" && <p>Keep away from overflowing waste water. Continue only from a safe place, or contact a qualified professional if you are unsure how to stay safe.</p>}
        {stopping && <p>For your safety, this enquiry cannot continue. Contact the appropriate emergency service from a safe place. Completing a form will not summon emergency help.</p>}
      </div>
    </div>
  );
}

function ReviewStep({ step, issueId, answers, saving, pending, savedLocally, error, startingNew, onStartNew, onCancelNew, onConfirmNew, onBack, onConfirm }) {
  return (
    <>
      <h1 id="assistant-title">{step.title}</h1>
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
