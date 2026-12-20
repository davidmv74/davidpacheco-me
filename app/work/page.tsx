import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import PageHeader, { DimStar } from "@/components/PageHeader";

const DESCRIPTION =
  "Engineer turned product manager. Cadence from Series B to Series C, and before that privacy, responsible building and a 0→1 app at Meta.";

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
const CADENCE_MILESTONES: { when: string; text: string; href?: string }[] = [
  {
    when: "Dec 2026",
    text: "175,586 patients cared for in 2026, across 31 health system partners, per the December Outcomes Report.",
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

const CURIOSITIES = [
  "AI agents as economic actors",
  "Human intent in AI-mediated institutions",
  "Energy",
  "Space",
  "Simulation",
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
  label: string;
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
      <p className="font-mono text-xs tracking-wide text-muted">{label}</p>
      <h4 className="mt-1 font-serif text-xl leading-snug font-semibold">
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
  dates: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="border-t border-hairline pt-10">
      <p className="font-mono text-xs tracking-wide text-muted">{dates}</p>
      <h3 id={id} className="mt-2 font-serif text-4xl tracking-tight">
        {name}
      </h3>
      {children}
    </section>
  );
}

export default function WorkPage() {
  return (
    <div className="space-y-16">
      <PageHeader eyebrow="Day job and before" title="Work">
        Engineer turned product manager. Cadence from Series B to Series C, and
        before that three years at Meta.
      </PageHeader>

      <div className="space-y-16">
        <h2 className="sr-only">Experience</h2>

        <Employer id="cadence" name="Cadence" dates="May 2022 to now · Remote">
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
                I moved from engineering into product, and now focus on growth.
              </p>
            </Stop>
            <Stop label="May 2022 to Aug 2024" title="Senior Software Engineer">
              <p>Joined while Cadence was a Series B startup.</p>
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
                    {m.href && (
                      <>
                        {" "}
                        <a
                          href={m.href}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-xs whitespace-nowrap text-accent-bright/90 underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent"
                        >
                          Source ↗
                        </a>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Employer>

        <Employer id="meta" name="Meta (Facebook)" dates="Sep 2019 to May 2022">
          <p className="mt-5 leading-relaxed text-foreground/85">
            I joined Facebook right out of MIT. Over three years my work widened
            from one product, to how products get built, to a product for people
            who usually get overlooked.
          </p>

          <Constellation>
            <Stop
              label="Sep 2019 · Software Engineer, Privacy"
              title="One product"
            >
              <p>
                I worked on the Privacy team and contributed to the launch of
                the revamped{" "}
                <Ext href="https://about.fb.com/news/2020/01/privacy-checkup/">
                  Privacy Checkup
                </Ext>{" "}
                in early 2020.
              </p>
            </Stop>
            <Stop
              label="Privacy, and the Inclusive Product Council"
              title="How products get built"
            >
              <p>
                I was selected for the{" "}
                <Ext href="https://about.fb.com/news/2021/07/facebook-diversity-report-2021/">
                  Inclusive Product Council
                </Ext>
                , a group of employees who reviewed Facebook&apos;s products
                through a lens of discrimination and bias, giving feedback from
                lived experience to reduce the risk of harm.
              </p>
              <p>
                I carried those principles into the Privacy org, helping move
                responsible building from an ad hoc, request-based model into{" "}
                <Ext href="https://about.fb.com/news/2020/10/sharing-progress-on-our-privacy-work/">
                  the product lifecycle itself
                </Ext>
                .
              </p>
            </Stop>
            <Stop
              lit
              label="Jan 2021 to May 2022 · Co-Founder and Tech Lead, New Product Experimentation"
              title="A product for people usually overlooked"
            >
              <p>
                I co-founded and led engineering on a team building a standalone
                app to support re-entry for returning citizens and formerly
                incarcerated people, publicly reported as{" "}
                <Ext href="https://techcrunch.com/2021/12/02/metas-npe-team-takes-a-global-focus-with-seed-stage-investments-offices-in-emerging-markets/">
                  The Re-Entry App
                </Ext>
                . Our initial product vision was internally acquired and fully
                funded by NPE.
              </p>
            </Stop>
          </Constellation>
        </Employer>

        <Employer id="mit" name="MIT" dates="Before that">
          <p className="mt-4 leading-relaxed text-foreground/85">
            BS in Electrical Engineering and Computer Science, with research at
            CSAIL.
          </p>
        </Employer>
      </div>

      <section
        aria-labelledby="curious"
        className="border-t border-hairline pt-10"
      >
        <h2 id="curious" className="font-mono text-xs tracking-wide text-muted">
          What I&apos;m curious about
        </h2>
        <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {CURIOSITIES.map((item) => (
            <li key={item} className="flex items-center gap-3">
              <DimStar />
              <span className="leading-snug">{item}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-base text-muted">
          These are the dim stars on the{" "}
          <Link
            href="/"
            className="text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent"
          >
            map
          </Link>
          . They light up when I ship something there.
        </p>
      </section>
    </div>
  );
}
