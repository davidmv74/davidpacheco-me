/**
 * The star map on the home page. Each constellation is a theme David is
 * curious about. A star with an href is real, shipped work and shines; a
 * star without one is a curiosity not yet built, and stays dim until it is.
 * Coordinates live in a 1000 x 560 box.
 */

export type SkyStar = {
  id: string;
  label: string;
  x: number;
  y: number;
  /** Shipped work: a link and a one-line description. */
  href?: string;
  external?: boolean;
  line?: string;
  /** Factual small print above the title, e.g. "01 · Hackathon · Dec 2026". */
  meta?: string;
  /** Unlabelled stars that only give a constellation its shape. */
  shape?: boolean;
};

export type Constellation = {
  name: string;
  /** Where the constellation's name sits. */
  labelX: number;
  labelY: number;
  stars: SkyStar[];
  /** Lines between stars, by id. */
  links: [string, string][];
};

export const SKY: Constellation[] = [
  {
    name: "Agents",
    labelX: 120,
    labelY: 120,
    stars: [
      {
        id: "credence",
        label: "Credence",
        x: 300,
        y: 230,
        href: "https://credence.davidpacheco.me/",
        external: true,
        meta: "01 · Hackathon · Dec 2026",
        line: "A user-owned context and delegation layer for the agentic web.",
      },
      { id: "economic", label: "AI agents as economic actors", x: 170, y: 170 },
      { id: "intent", label: "Human intent in AI-mediated institutions", x: 215, y: 330 },
      { id: "a1", label: "", x: 400, y: 160, shape: true },
      { id: "a2", label: "", x: 380, y: 300, shape: true },
    ],
    links: [
      ["economic", "credence"],
      ["credence", "a1"],
      ["credence", "a2"],
      ["credence", "intent"],
    ],
  },
  {
    name: "Healthcare",
    labelX: 410,
    labelY: 405,
    stars: [
      {
        id: "cadence",
        label: "Remote care at scale",
        x: 540,
        y: 470,
        href: "https://cadence.care",
        external: true,
        meta: "Day job · Cadence",
        line: "Building remote care technology at scale.",
      },
      { id: "h1", label: "", x: 620, y: 420, shape: true },
      { id: "h2", label: "", x: 660, y: 500, shape: true },
    ],
    links: [
      ["cadence", "h1"],
      ["h1", "h2"],
    ],
  },
  {
    name: "Space",
    labelX: 760,
    labelY: 70,
    stars: [
      { id: "space", label: "Space", x: 800, y: 130 },
      { id: "s1", label: "", x: 870, y: 100, shape: true },
      { id: "s2", label: "", x: 900, y: 175, shape: true },
      { id: "s3", label: "", x: 840, y: 215, shape: true },
    ],
    links: [
      ["space", "s1"],
      ["s1", "s2"],
      ["s2", "s3"],
      ["s3", "space"],
    ],
  },
  {
    name: "Energy",
    labelX: 560,
    labelY: 175,
    stars: [
      { id: "energy", label: "Energy", x: 600, y: 230 },
      { id: "e1", label: "", x: 660, y: 270, shape: true },
    ],
    links: [["energy", "e1"]],
  },
  {
    name: "Simulation",
    labelX: 800,
    labelY: 340,
    stars: [
      { id: "simulation", label: "Simulation", x: 840, y: 400 },
      { id: "m1", label: "", x: 900, y: 450, shape: true },
      { id: "m2", label: "", x: 790, y: 470, shape: true },
    ],
    links: [
      ["simulation", "m1"],
      ["simulation", "m2"],
    ],
  },
];
