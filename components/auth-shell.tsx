import Link from "next/link";
import type { ReactNode } from "react";

export type AuthFeature = { title: string; text: string };

type AuthShellProps = {
  arabic?: boolean;
  brand: string;
  backLabel: string;
  headerExtra?: ReactNode;
  eyebrow: string;
  headline: string;
  highlight: string;
  description: string;
  features: AuthFeature[];
  children: ReactNode;
};

export default function AuthShell({
  arabic = false,
  brand,
  backLabel,
  headerExtra,
  eyebrow,
  headline,
  highlight,
  description,
  features,
  children,
}: AuthShellProps) {
  return (
    <main
      className={`ishtirak-page ${arabic ? "ishtirak-arabic" : ""}`}
      dir={arabic ? "rtl" : "ltr"}
    >
      <div aria-hidden="true" className="ishtirak-background" />

      <header className="ishtirak-header">
        <Link className="ishtirak-brand" href="/">
          <svg aria-hidden="true" height="34" viewBox="0 0 48 48" width="34">
            <path
              d="M7 23.5 24 8.5l11.5 10.1V12H40v10.5l1 1M10 24v17h28V24"
              fill="none"
              stroke="#14284b"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="4.5"
            />
            <path
              d="m22 17-7.5 11.5H23L21 39l9.5-12.5h-8l2-9.5H22Z"
              fill="#ffaa00"
            />
          </svg>
          <span className="ishtirak-brand-text">
            <strong>{brand}</strong>
            <small>{arabic ? "Ishtirak" : "اشتراك"}</small>
          </span>
        </Link>
        <div className="ishtirak-header-actions">
          <Link className="ishtirak-link-muted" href="/">
            {backLabel}
          </Link>
          {headerExtra}
        </div>
      </header>

      <div className="ishtirak-layout">
        <section className="ishtirak-hero">
          <p className="ishtirak-eyebrow">{eyebrow}</p>
          <h2 className="ishtirak-headline">
            {headline} <span className="ishtirak-highlight">{highlight}</span>
          </h2>
          <p className="ishtirak-description">{description}</p>
          <ul className="ishtirak-features">
            {features.map((feature) => (
              <li className="ishtirak-feature" key={feature.title}>
                <span aria-hidden="true" className="ishtirak-feature-dot" />
                <div>
                  <p className="ishtirak-feature-title">{feature.title}</p>
                  <p className="ishtirak-feature-text">{feature.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="ishtirak-panel">
          <div className="ishtirak-card">{children}</div>
        </section>
      </div>
    </main>
  );
}