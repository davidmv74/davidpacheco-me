import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import PageHeader from "@/components/PageHeader";

const DESCRIPTION =
  "Engineer turned product manager. Growth and enrollment at Cadence, and before that privacy, responsible building and The Re-Entry App at Meta.";

export const metadata: Metadata = {
  title: "Work",
  description: DESCRIPTION,
  openGraph: {
    title: "Work — David Pacheco",
    description: DESCRIPTION,
    url: "https://davidpacheco.me/work",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Work — David Pacheco",
    description: DESCRIPTION,
  },
};

/** Public milestones from Cadence while David has been there, newest first. */
const CADENCE_MILESTONES: {
  when: string;
  text: string;
  /** One link, or one per year when a milestone spans several. */
  href?: string | { label: string; url: string }[];
}[] = [
  {
    when: "Dec 2026",
    text: "175,586 patients cared for in 2026, across 31 health system partners, per the December Outcomes Report.",
    href: "https://www.cadence.care/outcomes-report-2026",
  },
  {
    when: "Aug 2026",
    text: "HypertensionOS selected by the FDA as the second participant in its TEMPO digital health devices pilot.",
    href: "https://www.cadence.care/post/cadences-hypertensionos-software-selected-for-fdas-tempo-to-advance-hypertension-care",
  },
  {
    when: "Jun 2026",
    text: "$100M Series C led by Spark Capital, at a reported $1.23B valuation, with more than 100,000 active patients across 20+ health systems.",
    href: "https://www.cadence.care/post/cadence-raises-100m-series-c-led-by-spark-capital-to-automate-chronic-care",
  },
  {
    when: "2025, 2026",
    text: "Named to TIME's World's Top HealthTech Companies, both years.",
    href: [
      {
        label: "2025 source",
        url: "https://time.com/7318020/worlds-top-healthtech-companies-2025/",
      },
      {
        label: "2026 source",
        url: "https://time.com/article/2026/09/16/worlds-top-healthtech-companies-2026/",
      },
    ],
  },
  {
    when: "Oct 2025",
    text: "Peer-reviewed case study of the Cadence and Providence program published in NEJM Catalyst.",
    href: "https://www.cadence.care/post/new-england-journal-of-medicine-catalyst-validates-cadences-model-as-a-scalable-standard-of-care-for-management-of-chronic-disease",
  },
  {
    when: "2025",
    text: "#4 on LinkedIn Top Startups in the US.",
    href: "https://www.linkedin.com/hubs/top-startups/",
  },
];

const LINK =
  "text-foreground underline decoration-accent/50 underline-offset-4 transition-colors hover:decoration-accent";

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={LINK}>
      {children}
    </a>
  );
}

/** One stop on a vertical constellation: lit for the current one, dim before. */
function Stop({
  lit,
  label,
  title,
  children,
}: {
  lit?: boolean;
  /** Dates only. Omit when they aren't known. */
  label?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li className="relative">
      <span
        aria-hidden
        className={`absolute top-[0.35em] -left-9 flex h-[15px] w-[15px] items-center justify-center rounded-full ${
          lit
            ? "bg-accent/15 shadow-[0_0_14px_3px_rgba(34,211,238,0.35)]"
            : "border border-[rgba(230,237,247,0.25)]"
        }`}
      >
        <span
          className={`block rounded-full ${
            lit ? "h-[6px] w-[6px] bg-white" : "h-[5px] w-[5px] bg-[#dbe7f5]/75"
          }`}
        />
      </span>
      {label && (
        <p className="mb-1 font-mono text-xs tracking-wide text-muted">
          {label}
        </p>
      )}
      <h4 className="font-serif text-xl leading-snug font-semibold">
        {title}
      </h4>
      {children && (
        <div className="mt-2 space-y-3 leading-relaxed text-foreground/80">
          {children}
        </div>
      )}
    </li>
  );
}

function Constellation({ children }: { children: ReactNode }) {
  return (
    <ol className="relative mt-8 space-y-9 pl-9">
      <span
        aria-hidden
        className="absolute top-3 bottom-3 left-[7px] w-px bg-gradient-to-b from-accent/60 via-[rgba(230,237,247,0.18)] to-transparent"
      />
      {children}
    </ol>
  );
}

function Employer({
  id,
  name,
  dates,
  children,
}: {
  id: string;
  name: string;
  dates?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="border-t border-hairline pt-10">
      {dates && (
        <p className="mb-2 font-mono text-xs tracking-wide text-muted">
          {dates}
        </p>
      )}
      <h3 id={id} className="font-serif text-4xl tracking-tight">
        {name}
      </h3>
      {children}
    </section>
  );
}

export default function WorkPage() {
  return (
    <div className="space-y-16">
      <PageHeader title="Work">
        I&apos;m an engineer turned product manager, working on how technology
        can make healthcare easier for patients and the people who care for
        them. I joined Cadence as an engineer when it was a Series B startup and
        moved into product in 2024. Before that, I spent almost three years at
        Meta.
      </PageHeader>

      <div className="space-y-16">
        <h2 className="sr-only">Experience</h2>

        <Employer id="cadence" name="Cadence" dates="May 2022 to now">
          <p className="mt-5 leading-relaxed text-foreground/85">
            <Ext href="https://cadence.care">Cadence</Ext> is a clinical AI
            company that automates the treatment of chronic disease for older
            adults, in partnership with health systems. I joined as an engineer
            and grew into product leadership as it scaled from a Series B
            startup into a Series C unicorn.
          </p>

          <Constellation>
            <Stop
              lit
              label="Aug 2024 to now"
              title="Senior Product Manager, Growth"
            >
              <p>
                I lead product for growth and enrollment. I set strategy and
                roadmap for two engineering teams, and still write code
                alongside them.
              </p>
              <ul className="list-disc space-y-2 pl-5 marker:text-accent/60">
                <li>
                  Launched ordering tools within Epic and Athena that let
                  providers order for all their eligible patients at once
                </li>
                <li>
                  Built outreach and enrollment tools for our patient-facing
                  teams, including calling tools that use voice AI
                </li>
                <li>
                  Built LLM-based routing that gets provider requests to the
                  right team, with expert review, human oversight and ongoing
                  evaluation
                </li>
                <li>Automated manual order submission work</li>
              </ul>
            </Stop>
            <Stop label="May 2022 to Aug 2024" title="Senior Software Engineer">
              <p>
                Built and scaled the pipeline that identifies eligible patients
                across Epic, Athena and Cerner. Owned product strategy and
                engineering delivery for our in-house patient calling platform,
                through migration.
              </p>
            </Stop>
          </Constellation>

          <div className="mt-12">
            <h4 className="font-mono text-xs tracking-wide text-muted">
              Cadence milestones since I joined
            </h4>
            <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
              {CADENCE_MILESTONES.map((m) => (
                <li key={m.text} className="flex gap-5 py-4">
                  <span className="w-20 shrink-0 pt-1 font-mono text-xs text-muted">
                    {m.when}
                  </span>
                  <span className="min-w-0 flex-1 text-base leading-relaxed text-foreground/85">
                    {m.text}
                    {(typeof m.href === "string"
                      ? [{ label: "Source", url: m.href }]
                      : (m.href ?? [])
                    ).map((source) => (
                      <Fragment key={source.url}>
                        {" "}
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-xs whitespace-nowrap text-accent-bright/90 underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent"
                        >
                          {source.label} ↗
                        </a>
                      </Fragment>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Employer>

        <Employer id="meta" name="Meta (Facebook)" dates="Sep 2019 to May 2022">
          <p className="mt-5 leading-relaxed text-foreground/85">
            I joined Facebook right out of MIT. While I was there, my work
            widened from one product, to how products get built, to a product for people
            who usually get overlooked.
          </p>

          <Constellation>
            <Stop
              lit
              label="Jan 2021 to May 2022"
              title="Co-Founder and Tech Lead, New Product Experimentation"
            >
              <p>
                I co-founded and served as tech lead for{" "}
                <Ext href="https://techcrunch.com/2021/12/02/metas-npe-team-takes-a-global-focus-with-seed-stage-investments-offices-in-emerging-markets/">
                  The Re-Entry App
                </Ext>
                , a product to support people returning from incarceration. Our
                initial product vision was acquired internally and fully funded
                by Meta&apos;s New Product Experimentation team. We launched an
                alpha and tested it with more than 60 participants.
              </p>
            </Stop>
            <Stop title="Privacy and the Inclusive Product Council">
              <p>
                I was selected for the{" "}
                <Ext href="https://about.fb.com/news/2021/07/facebook-diversity-report-2021/">
                  Inclusive Product Council
                </Ext>
                , a group of employees who reviewed Facebook&apos;s products for
                bias and potential harm, drawing on lived experience. I reviewed
                dozens of products and features, and became a Debrief Lead,
                overseeing other reviewers.
              </p>
              <p>
                I carried those principles into the Privacy org, where I oversaw
                a fairness review of privacy products and helped move
                responsible building from an ad hoc, request-based model into{" "}
                <Ext href="https://about.fb.com/news/2020/10/sharing-progress-on-our-privacy-work/">
                  the product lifecycle itself
                </Ext>
                .
              </p>
            </Stop>
            <Stop
              label="From Sep 2019"
              title="Software Engineer, Privacy"
            >
              <p>
                I worked on Facebook&apos;s Privacy team, contributing to the
                revamped{" "}
                <Ext href="https://about.fb.com/news/2020/01/privacy-checkup/">
                  Privacy Checkup
                </Ext>{" "}
                in early 2020 and building privacy education products for people
                who use Facebook. I also managed an intern.
              </p>
            </Stop>
          </Constellation>
        </Employer>

        <Employer
          id="facebook-intern"
          name="Facebook"
          dates="Jun 2018 to Aug 2018"
        >
          <Constellation>
            <Stop title="Software Engineering Intern, Feed Content Classification">
              <p>
                I built a tool that helped machine learning engineers understand
                why their models made the predictions they did, based on LIME
                (Local Interpretable Model-agnostic Explanations).
              </p>
            </Stop>
          </Constellation>
        </Employer>

        <Employer id="mit" name="MIT">
          <p className="mt-4 leading-relaxed text-foreground/85">
            BS in Electrical Engineering and Computer Science, with a minor in
            Entrepreneurship and Innovation, and research at CSAIL. Class of
            2019.
          </p>
        </Employer>
      </div>
    </div>
  );
}
