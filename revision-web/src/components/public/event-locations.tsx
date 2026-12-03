import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { project } from "@/lib/constants";

export function EventLocations() {
  return <section className="event-locations stack" aria-labelledby="event-location-title" data-motion-reveal="panel">
    <div className="event-location-heading">
      <div className="stack">
        <p className="eyebrow">Địa điểm triển khai</p>
        <h2 id="event-location-title">{project.school}</h2>
      </div>
      <p className="event-date"><CalendarDays size={20} aria-hidden="true" /><time dateTime={project.eventDate}>{project.eventDateLabel}</time></p>
    </div>
    <div className="event-campus-grid">
      {project.campuses.map(campus => <article className="event-campus stack" key={campus.name}>
        <h3>{campus.name}</h3>
        <a className="event-map-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${project.school}, ${campus.address}`)}`} target="_blank" rel="noopener noreferrer">
          <MapPin size={20} aria-hidden="true" /><span>{campus.address}</span><ArrowUpRight size={18} aria-hidden="true" />
        </a>
      </article>)}
    </div>
  </section>;
}
