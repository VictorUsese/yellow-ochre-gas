export default function JobPhotoForm({ jobId, draft, busy, onChange, onSave, onCancel }) {
  const urlId = `photo-url-${jobId}`;
  const captionId = `photo-caption-${jobId}`;
  return (
    <form noValidate style={{ flexBasis: "100%", display: "grid", gap: "0.5rem" }} onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <label htmlFor={urlId}>Photo link (https://)</label>
      <input id={urlId} name="url" type="url" value={draft.url} disabled={busy} onChange={(event) => onChange("url", event.target.value)} />
      <label htmlFor={captionId}>Caption (optional)</label>
      <input id={captionId} name="caption" type="text" value={draft.caption} disabled={busy} onChange={(event) => onChange("caption", event.target.value)} />
      {draft.error && <p role="alert">{draft.error}</p>}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button className="mini-button success" type="submit" disabled={busy}>{busy ? "Saving…" : "Save photo link"}</button>
        <button className="mini-button" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}