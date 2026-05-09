import { BookOpen, ChevronDown } from "lucide-react";

type GuideItem = {
  label: string;
  text: string;
};

export function TerminalPageGuide({
  eyebrow,
  title,
  summary,
  inspect,
  avoid,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  inspect: GuideItem[];
  avoid?: GuideItem[];
}) {
  return (
    <section className="t-page-guide" aria-label={`${title} guide`}>
      <div className="t-page-guide__main">
        <div className="t-page-guide__icon">
          <BookOpen size={17} />
        </div>
        <div>
          <div className="t-panel-kicker">{eyebrow}</div>
          <h2>{title}</h2>
          <p>{summary}</p>
        </div>
      </div>

      <details className="t-page-guide__details">
        <summary>
          How to read this page
          <ChevronDown size={14} />
        </summary>
        <div className="t-page-guide__grid">
          <div>
            <span className="t-page-guide__label">Inspect</span>
            {inspect.map((item) => (
              <div className="t-page-guide__item" key={item.label}>
                <strong>{item.label}</strong>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
          {avoid?.length ? (
            <div>
              <span className="t-page-guide__label">Do not overread</span>
              {avoid.map((item) => (
                <div className="t-page-guide__item" key={item.label}>
                  <strong>{item.label}</strong>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}
