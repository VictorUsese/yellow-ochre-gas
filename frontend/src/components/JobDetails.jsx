const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString("en-GB") : "";
};

export default function JobDetails({ job }) {
  const booking = job.booking || {};
  const notes = job.notes || [];
  const photos = job.photos || [];
  const rows = [
    ["Problem described", booking.answers?.description],
    ["Customer notes", booking.mediaNote || booking.answers?.mediaNote],
    ["Scheduled", formatDate(job.scheduledAt)],
    ["Completed", formatDate(job.completedAt)]
  ];

  return (
    <details style={{ flexBasis: "100%", overflowWrap: "anywhere" }}>
      <summary>Job details</summary>
      <dl className="job-meta">
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>
        ))}
      </dl>
      <h3>Notes</h3>
      {notes.length ? (
        <ul>
          {notes.map((note, index) => (
            <li key={note._id || index}>
              {note.body} <small>({[note.createdBy, formatDate(note.createdAt)].filter(Boolean).join(", ")})</small>
            </li>
          ))}
        </ul>
      ) : <p>No notes yet.</p>}
      <h3>Photos</h3>
      {photos.length ? (
        <ul>
          {photos.map((photo, index) => (
            <li key={photo._id || index}>
              {/^https?:\/\//i.test(photo.url || "")
                ? <a href={photo.url} target="_blank" rel="noopener noreferrer">{photo.caption || "View photo"}</a>
                : <span>{photo.caption || "Photo"} (link unavailable)</span>}
            </li>
          ))}
        </ul>
      ) : <p>No photos yet.</p>}
    </details>
  );
}