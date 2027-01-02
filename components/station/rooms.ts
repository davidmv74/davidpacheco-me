// The station, room by room. To add a room, add one line here: the walls, lights, tubes and buttons follow from it.
// step: the number saved with a card. Never reuse or renumber one, or saved cards end up in the wrong room.
// carry: what robots bring into the room (see ITEM in art.js).
// prop: what stands in the room (see PROP in art.js). does: what happens there.
// ask, yes, no: only for rooms that wait on you. Each answer is [button, where the card goes]: [line, step], or 'no' for the airlock.
export type Room = {
  step: number;
  name: string;
  carry: string;
  prop: string;
  does: string;
  pool?: boolean;
  closed?: string;
  ask?: string;
  askAll?: string;
  yes?: [string, [number, number]];
  no?: [string, [number, number] | "no"];
  fields?: string[];
  keep?: number;
  level?: number;
};
export type Deck = {
  /** How the database names this line. */
  key: string;
  name: string;
  one: string;
  col: string;
  wall: string[];
  limit: number;
  rooms: Room[];
  ends: { step: number; name: string; say: string }[];
};

export const DECKS: Deck[] = [
  {
    key: "ideas",
    name: "Build ideas",
    one: "Build idea",
    col: "#ffd166",
    wall: ["#2b2f5e", "#4a4a86", "#7a78bd"],
    limit: 0,
    rooms: [
      {
        step: 0,
        name: "Forming",
        carry: "spark",
        prop: "pods",
        does: "Ideas start here, hidden until they’re good enough.",
        pool: true,
      },
      {
        step: 1,
        name: "Judge",
        carry: "gavel",
        prop: "scale",
        does: "A judge will decide which ideas are good enough, and check that each one is new. It starts in milestone 5.",
        closed: "The judge isn’t running yet.",
      },
      {
        step: 2,
        name: "Evening test",
        carry: "lens",
        prop: "moon",
        does: "One evening, one question. It ends in a one-page brief.",
      },
      {
        step: 3,
        name: "Promote",
        carry: "brief",
        prop: "gate",
        does: "You decide if it becomes a build, with a scope and a deadline.",
        ask: "Make this a build, with this scope and deadline?",
        yes: ["Promote it", [1, 1]],
        no: ["Set it aside", "no"],
        fields: ["scope", "due"],
      },
    ],
    ends: [],
  },
  {
    key: "builds",
    name: "Builds",
    one: "Build",
    col: "#7f9cf5",
    wall: ["#26346b", "#3d5296", "#6c86cf"],
    limit: 3,
    rooms: [
      {
        step: 1,
        name: "Build",
        carry: "gear",
        prop: "forge",
        does: "The work itself, by you and agents.",
        fields: ["scope", "due"],
      },
      {
        step: 2,
        name: "Try it",
        carry: "screen",
        prop: "play",
        does: "Use it for five minutes, the way a visitor would.",
        ask: "Is it ready to ship?",
        yes: ["Ship it", [1, 3]],
        no: ["Send it back", [1, 1]],
        fields: ["scope", "due"],
      },
      {
        step: 3,
        name: "Ship",
        carry: "parcel",
        prop: "rocket",
        does: "Last checks before it goes live.",
        fields: ["scope", "due"],
      },
    ],
    ends: [{ step: 4, name: "Shipped", say: "shipped" }],
  },
  {
    key: "writing",
    name: "Writing",
    one: "Writing",
    col: "#f288a4",
    wall: ["#45284f", "#713f70", "#a8649f"],
    limit: 1,
    rooms: [
      {
        step: 0,
        name: "Notes and calls",
        carry: "letter",
        prop: "mail",
        does: "Your notes, and open calls for essays. Calls go first.",
        fields: ["due"],
      },
      {
        step: 1,
        name: "Angle",
        carry: "bulb",
        prop: "lamp",
        does: "You choose the one point the piece makes.",
        ask: "Write it from this angle?",
        yes: ["Use it", [2, 2]],
        no: ["Set it aside", "no"],
        fields: ["due"],
      },
      {
        step: 2,
        name: "Outline",
        carry: "pages",
        prop: "board",
        does: "An outline, with every claim checked.",
        fields: ["due"],
      },
      {
        step: 3,
        name: "Write it",
        carry: "pen",
        prop: "quill",
        does: "You write the final piece.",
        ask: "Is your piece finished?",
        yes: ["It’s published", [2, 4]],
        no: ["I sent it off", [2, 5]],
        fields: ["due"],
      },
    ],
    ends: [
      { step: 4, name: "Published", say: "published" },
      { step: 5, name: "Sent off", say: "sent, waiting" },
    ],
  },
  {
    key: "somewhere_first",
    name: "Somewhere First",
    one: "Video story",
    col: "#6fd6a3",
    wall: ["#1d4350", "#2f6c74", "#4f9a9a"],
    limit: 0,
    rooms: [
      { step: 0, name: "Leads", carry: "pin", prop: "dish", does: "Places where a technology took hold first." },
      {
        step: 1,
        name: "Fact pack",
        carry: "folder",
        prop: "crate",
        does: "Every claim gets a source, plus the best case against.",
      },
      {
        step: 2,
        name: "Pick",
        carry: "ticket",
        prop: "play",
        does: "You pick the next video. Aim to keep three here.",
        ask: "Is this the next video?",
        askAll: "Which one is next?",
        yes: ["Pick it", [3, 3]],
        no: ["Set it aside", "no"],
        keep: 3,
      },
      { step: 3, name: "Make and post", carry: "reel", prop: "camera", does: "The script, the video and the post." },
    ],
    ends: [{ step: 4, name: "Out now", say: "out now" }],
  },
];
// Who does the work in a room. A room without a level is 0, by hand. Raise it with level: 1 or level: 2 once it has earned it.
export const LEVELS = ["You do it", "An agent suggests", "An agent does it"];
export const roomOf = (l: number, step: number) => DECKS[l].rooms.find((r) => r.step === step);
export const stepOf = (l: number, step: number) =>
  roomOf(l, step) || DECKS[l].ends.find((e) => e.step === step) || DECKS[l].rooms[0];
