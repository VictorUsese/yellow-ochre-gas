import { Link } from "react-router-dom";
import { ArrowRight, Bath, CheckCircle, Droplets, Flame, Heater, MapPin, Phone, Star, Wrench, LucideShieldBan, LucideTableColumnsSplit, MapPinCheckIcon } from "lucide-react";
import IssuePicker from "../components/IssuePicker";
import TrustPanel from "../components/TrustPanel";
import { brand, locationPages, reviews } from "../data/brand";
import { quoteTypes } from "../data/quoteWizard";

const serviceIcons = {
  commercial_servicing: LucideShieldBan,
  repairs_installations: LucideTableColumnsSplit,
  lpg: MapPinCheckIcon,
};

const serviceCards = [
  { title: "Boiler installation", description: "Explore options for a new boiler or a replacement system.", icon: Flame, to: "/quote" },
  { title: "Bathroom installation", description: "Plan your bathroom installation with a tailored quote.", icon: Bath, to: "/quote" },
  { title: "General plumbing", description: "Get help with leaks, pipework, taps and blocked drains.", icon: Droplets, to: "/assistant/not-sure" },
  { title: "Heating services", description: "Request help with radiators, heating and boiler problems.", icon: Heater, to: "/assistant/no-heating" },
  { title: "Emergency help", description: "Tell us about an urgent plumbing or heating issue.", icon: Wrench, to: "/assistant/emergency" },
  ...quoteTypes
    .filter(type => Object.hasOwn(serviceIcons, type.id))
    .map(type => ({
        title: type.title,
        description: type.summary,
        icon: serviceIcons[type.id],
        image: type.image,
        alt: type.imageAlt,
        to: `/quote?type=${type.id}`,
    }))
];

export default function HomePage() {
  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <span className="section-kicker"><MapPin size={15} /> Braintree &amp; surrounding Essex</span>
          <h1 id="home-title">Heating and plumbing for your home</h1>
          <p>From boiler installations to urgent plumbing repairs, get clear, professional help from your local heating and plumbing team.</p>
          <div className="hero-actions">
            <Link className="primary-button" to="/quote">Get a free quote <ArrowRight size={18} /></Link>
            <a className="secondary-button" href="#services">Explore our services</a>
          </div>
          <a className="hero-phone" href={`tel:${brand.phoneTel}`}><Phone size={17} /> {brand.phoneDisplay}</a>
        </div>
        <figure className="hero-photo">
          <img src={brand.assets.heroEngineer} alt="Heating engineer working in a kitchen" />
          <figcaption><span className="photo-line" /> Heating &amp; plumbing services</figcaption>
        </figure>
      </section>

      <section id="services" className="home-section">
        <div className="section-heading">
          <span className="section-kicker">Our services</span>
          <h2>How can we help?</h2>
          <p>Choose a service to request a quote or tell us what needs attention.</p>
        </div>
        <div className="service-cards">
          {serviceCards.map(({ title, description, icon: Icon, to, image, alt }) => (
            <Link className="service-card" key={title} to={to}>
              {image && <img className="service-card-image" src={image} alt={alt || ""} />}
              <span className="service-icon"><Icon size={24} /></span>
              <h3>{title}</h3><p>{description}</p>
              <span className="card-link">{image ? "Request a quote" : "Find out more"} <ArrowRight size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section id="about" className="home-section about-section">
        <div className="section-heading">
          <span className="section-kicker">About us</span>
          <h2>What to expect from our team</h2>
          <p>We review your request, discuss the details and confirm the next steps for your visit.</p>
        </div>
        <TrustPanel />
      </section>

      <div className="home-section issue-section"><IssuePicker /></div>

      <section id="reviews" className="home-section">
        <div className="section-heading">
          <span className="section-kicker"><Star size={15} /> Customer reviews</span>
          <h2>What customers have said</h2>
          <p>{brand.rating} from {brand.reviewCount} reviews</p>
        </div>
        <div className="review-cards">
          {reviews.map((review) => <article key={review.id} className="review-mini">
            <div aria-label={`${review.rating} star rating`}>{"★".repeat(review.rating)}</div>
            <p>“{review.text}”</p><strong>{review.name}</strong>
          </article>)}
        </div>
      </section>

      <section id="areas" className="home-section areas-section">
        <div className="section-heading">
          <span className="section-kicker"><MapPin size={15} /> Service areas</span>
          <h2>Serving Braintree and nearby Essex</h2>
          <p>Explore local services in your area.</p>
        </div>
        <div className="area-link-grid">
          {locationPages.map((area) => <Link key={area} to={`/areas/${area.toLowerCase().replace(/ /g, "-")}`}><MapPin size={17} /> {area}</Link>)}
        </div>
      </section>

      <section id="contact" className="contact-banner">
        <div><span className="section-kicker"><CheckCircle size={15} /> Get in touch</span>
          <h2>Ready to request a quote?</h2><p>Tell us what you need or call our team to discuss your requirements.</p></div>
        <div className="hero-actions">
          <Link className="primary-button" to="/quote">Request a quote <ArrowRight size={18} /></Link>
          <a className="secondary-button" href={`tel:${brand.phoneTel}`}>Call us</a>
        </div>
      </section>
    </div>
  );
}
