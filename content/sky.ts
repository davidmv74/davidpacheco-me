import { ENTRIES, KIND_LABEL } from "@/content/entries";

/**
 * The labelled stars on the home page: David's day job and the projects he
 * has shipped. Each sits in a small constellation of unlabelled points.
 * Positions are given twice: "wide" in a 1000 x 330 box, "tall" (phones and
 * tablets) in a 600 x 765 box.
 */

type Point = [number, number];

export type SkyStar = {
  id: string;
  wide: Point;
  tall: Point;
};

export type LitStar = SkyStar & {
  /** What kind of work it is. Keep it to that, so every star reads the same way. */
  eyebrow: string;
  /** The name of the thing. */
  title: string;
  line: string;
  href: string;
};

export type Constellation = {
  star: LitStar;
  /** Unlabelled points that give the constellation its shape. */
  points: SkyStar[];
  /** Lines between stars, by id. */
  links: [string, string][];
};

const somewhereFirst = ENTRIES.find((entry) => entry.title === "Somewhere First")!;
const credence = ENTRIES.find((entry) => entry.title === "Credence")!;

export const SKY: Constellation[] = [
  {
    star: {
      id: "credence",
      wide: [236, 100],
      tall: [50, 90],
      eyebrow: KIND_LABEL[credence.kind],
      title: credence.title,
      line: credence.line,
      href: credence.href!,
    },
    points: [
      { id: "a1", wide: [120, 45], tall: [28, 8] },
      { id: "a2", wide: [70, 150], tall: [20, 200] },
      { id: "a3", wide: [165, 215], tall: [36, 275] },
    ],
    links: [
      ["credence", "a1"],
      ["credence", "a2"],
      ["credence", "a3"],
    ],
  },
  {
    star: {
      id: "somewhere-first",
      wide: [300, 262],
      tall: [110, 355],
      eyebrow: KIND_LABEL[somewhereFirst.kind],
      title: somewhereFirst.title,
      line: somewhereFirst.line,
      href: somewhereFirst.href!,
    },
    points: [
      { id: "b1", wide: [226, 300], tall: [44, 420] },
      { id: "b2", wide: [120, 285], tall: [70, 500] },
    ],
    links: [
      ["somewhere-first", "b1"],
      ["b1", "b2"],
    ],
  },
  {
    star: {
      id: "cadence",
      wide: [620, 190],
      tall: [130, 590],
      eyebrow: "Day job",
      title: "Cadence",
      line: "Clinical AI that automates chronic disease treatment for older adults. I'm a Senior Product Manager on Growth.",
      href: "https://cadence.care",
    },
    points: [
      { id: "h1", wide: [572, 82], tall: [60, 660] },
      { id: "h2", wide: [700, 28], tall: [90, 735] },
    ],
    links: [
      ["cadence", "h1"],
      ["h1", "h2"],
    ],
  },
];
