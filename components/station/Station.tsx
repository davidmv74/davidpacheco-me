"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect } from "react";
import { signOut } from "@/app/ideas/actions";
import { DECKS } from "./rooms";
import "./station.css";

/**
 * The frame of the board. React draws it once and then leaves it alone:
 * app.js fills it in and station.js paints the picture on the canvas.
 */
export default function Station({ name }: { name: string }) {
  // Next keeps this page in the document, hidden, after you leave it. So the class that hides the
  // site's header comes and goes with the board, rather than depending on the board being there.
  useLayoutEffect(() => {
    document.documentElement.classList.add("in-station");
    return () => document.documentElement.classList.remove("in-station");
  }, []);

  useEffect(() => {
    let gone = false;
    let stop: (() => void) | undefined;
    // Loaded here because the drawing code needs a browser.
    import("./app").then(({ mount }) => {
      if (!gone) stop = mount();
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  return (
    <div className="station">
      <canvas id="sky" aria-hidden="true" />
      <header id="top">
        <Link href="/" className="home" aria-label="Back to davidpacheco.me">
          ←
        </Link>
        <h1>{name}</h1>
        <button id="plus" className="pill" data-do="plus" aria-controls="add">
          Add
        </button>
        <form id="add">
          <input
            id="new"
            aria-label="A thought or a link"
            placeholder="Drop in a thought or a link"
            autoComplete="off"
          />
          <select id="to" aria-label="Where it goes">
            {DECKS.map((deck, line) => (
              <option key={deck.key} value={line}>
                {deck.one}
              </option>
            ))}
          </select>
          <button className="pill go">Add</button>
        </form>
        <span id="save" className="dim" role="status">
          Opening…
        </span>
        <button id="inbox" className="pill" data-do="list" data-v="in" hidden />
        <button id="next" className="pill yes" data-do="next" hidden />
        <form action={signOut} id="leave">
          <button>Sign out</button>
        </form>
      </header>
      <nav id="keys" aria-label="Every room and card" />
      <aside id="panel" aria-label="Details" />
      <div id="toast" role="status" hidden>
        <span />
        <button className="pill" data-do="undo">
          Undo
        </button>
      </div>
    </div>
  );
}
