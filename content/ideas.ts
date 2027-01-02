/**
 * The private board at /ideas. Change its name here and it changes everywhere:
 * the tab, the sign-in page and the board itself.
 */
export const IDEAS = {
  name: "Idea Factory",
  href: "/ideas",
};

/** The model that answers in "Talk it through". Any id from https://openrouter.ai/models works. */
export const TALK_MODEL = { id: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" };

/** Ready-made first messages in "Talk it through". They say nothing about you, so they don't count as remarks. */
export const TALK_STARTS = ["Who is this for?", "Make it smaller", "What already exists?", "Use something I said before"];

/** What each of an idea's six scores is about, in the order they are stored. */
export const FACTS = ["New", "Useful", "Interest", "Learning", "Story", "Asked for"];
