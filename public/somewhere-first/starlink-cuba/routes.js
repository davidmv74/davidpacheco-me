// Three switches that show which route to the internet still works. The drawing starts with sites blocked, as they are today.
(() => {
  const routes = document.getElementById("routes");
  const says = document.getElementById("routes-says");
  const state = document.getElementById("state-status");
  const sky = document.getElementById("sky-status");
  const switches = [...document.querySelectorAll("#rules [data-rule]")];

  function draw() {
    const [blocked, outage, battery] = ["blocked", "outage", "battery"].map((rule) =>
      switches.some((s) => s.dataset.rule === rule && s.getAttribute("aria-checked") === "true"));
    const dishOff = outage && !battery;
    routes.classList.toggle("state-down", blocked || outage);
    routes.classList.toggle("sky-down", dishOff);
    routes.classList.toggle("no-battery", !battery);
    state.textContent = outage ? "Disrupted" : blocked ? "News sites blocked" : "Open";
    sky.textContent = dishOff ? "No power" : "Open";
    says.textContent = dishOff ? "A blackout can disrupt the state network, and with no battery the dish goes down too."
      : outage ? "A blackout can disrupt the state network. The dish runs on its battery."
      : blocked ? "The state network won’t open the blocked sites. The dish goes around it."
      : "Two routes to the internet. Only one of them runs through the state.";
    routes.setAttribute("aria-label", `A home with two routes to the internet: the state company ETECSA, and a satellite dish. ${says.textContent}`);
  }

  for (const button of switches) {
    button.addEventListener("click", () => {
      button.setAttribute("aria-checked", String(button.getAttribute("aria-checked") === "false"));
      draw();
    });
  }
  document.getElementById("rules").classList.add("live");
  document.getElementById("rules-hint").hidden = false;
})();
