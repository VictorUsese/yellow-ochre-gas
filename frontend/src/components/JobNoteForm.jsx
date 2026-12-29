export default function JobNoteForm({ jobId, draft, busy, onChange, onSave, onCancel }) {
  const fieldId = `note-${jobId}`;
  return (
    <form style={{ flexBasis: "100%", display: "grid", gap: "0.5rem" }} onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <label htmlFor={fieldId}>Job note</label>
      <textarea id={fieldId} rows={3} value={draft.text} disabled={busy} onChange={(event) => onChange(event.target.value)} />
      {draft.error && <p role="alert">{draft.error}</p>}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button className="mini-button success" type="submit" disabled={busy}>{busy ? "Saving…" : "Save note"}</button>
        <button className="mini-button" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}