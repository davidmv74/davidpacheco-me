// The three rules as switches. Turning one off shows what the system loses without it.
(() => {
  const rail = document.getElementById("rail");
  const says = document.getElementById("rail-says");
  const switches = [...document.querySelectorAll("#rules [data-rule]")];
  const without = {
    built: "With no one to build it, there is no shared system to join.",
    join: "With no mandate, each bank decides for itself. Some join and some wait.",
    free: "With no rule on price, each bank decides what to charge.",
  };
  const complete = says.textContent;

  function draw() {
    const off = switches.filter((s) => s.getAttribute("aria-checked") === "false").map((s) => s.dataset.rule);
    for (const rule of Object.keys(without)) rail.classList.toggle(`no-${rule}`, off.includes(rule));
    // Without a system, the other two rules have nothing to act on.
    const missing = off.includes("built") ? ["built"] : off;
    says.textContent = missing.map((rule) => without[rule]).join(" ") || complete;
    rail.setAttribute("aria-label", `Eight banks around a payment system. ${says.textContent}`);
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
