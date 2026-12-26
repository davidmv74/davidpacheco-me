// Turns on the YouTube player and the time buttons once an article has a video id.
(() => {
  const film = document.getElementById("film");
  const id = film?.dataset.youtube;
  if (!id) return;

  const frame = document.createElement("iframe");
  frame.title = film.dataset.title;
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  // YouTube's player refuses to run without a referrer.
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  const load = (extra = "") => {
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?playsinline=1&rel=0${extra}`;
  };
  load();
  const player = document.createElement("div");
  player.className = "film-frame";
  player.append(frame);
  film.replaceWith(player);

  for (const time of document.querySelectorAll(".time[data-at]")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "time";
    button.textContent = time.textContent;
    button.setAttribute("aria-label", `Play the video from ${time.textContent}`);
    button.addEventListener("click", () => {
      load(`&autoplay=1&start=${time.dataset.at}`);
      player.scrollIntoView({ block: "center" });
    });
    time.replaceWith(button);
  }
})();
