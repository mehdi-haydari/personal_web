import NextTokenCard from "./NextTokenCard.jsx";
import SiteHeader from "./SiteHeader.jsx";

export default function BlogIndexPage() {
  return <>
    <SiteHeader homePage="../" />
    <main id="main" className="shell blog-page">
      <a className="case-back" href="../">← Back to home</a>
      <div className="eyebrow">Writing / Applied AI</div>
      <h1>Notes from <span className="lime">the work.</span></h1>
      <p className="blog-index-intro">Engineering decisions, experiments, and lessons from building software.</p>
      <NextTokenCard base="../" />
      <div className="blog-card"><a href="beyond-the-prototype/"><img className="blog-card-image" src="../assets/anuxti-architecture-cover.webp" width="1672" height="941" loading="lazy" alt="A sound wave branches through modular signal paths and recombines into a refined wave" /></a><div className="blog-card-body"><div className="blog-card-meta">Applied AI · Architecture · Retrospective</div><h2><a className="text-link" href="beyond-the-prototype/">Beyond the Prototype: Rethinking the Architecture of an AI Voice Assistant ↗</a></h2><p>Lessons in structured extraction, context management, deterministic workflows, and AI evaluation from revisiting Anuxti.</p><a className="project-link" href="beyond-the-prototype/">Read the article <span aria-hidden="true">↗</span></a></div></div>
      <footer className="blog-footer"><span>© 2026 Mehdi Heydari</span><a className="footer-mark" href="../">Back to home ↗</a></footer>
    </main>
  </>;
}
