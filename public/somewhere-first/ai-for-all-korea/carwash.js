// The car wash question, and the reworded one that tripped a service. Pick a question, then an answer, and see what happens to the car.
(() => {
  const street = document.getElementById("street");
  const says = document.getElementById("street-says");
  const question = document.getElementById("question");
  const cases = {
    home: {
      asks: "The car wash is 50 metres from home. Walk, or take the car?",
      walk: "You’re at the car wash. Your car is still at home. This is the answer the AI gave one user.",
      drive: "Right. The car has to be there to get washed. All three services said so when EBN asked again on December 28.",
    },
    wash: {
      asks: "You left your car at the car wash, and you’re going to pick it up. Walk, or take the car?",
      walk: "Right. The car is already there. KT’s and Kakao’s services said to walk.",
      drive: "There’s no car at home to take. This is the answer SK Telecom’s service gave on December 28.",
    },
  };
  let where = "home";
  let answer = "";

  function draw() {
    street.dataset.car = where === "wash" || answer === "drive" ? "wash" : "home";
    street.dataset.person = answer === "walk" ? "wash" : where === "home" && answer === "drive" ? "car" : "home";
    street.classList.toggle("wrong", (where === "home" && answer === "walk") || (where === "wash" && answer === "drive"));
    question.textContent = cases[where].asks;
    says.textContent = answer ? cases[where][answer] : "Pick an answer.";
    street.setAttribute("aria-label", `A home and a car wash 50 metres apart. The car is at ${street.dataset.car === "wash" ? "the car wash" : "home"}.`);
    for (const b of document.querySelectorAll("[data-where]")) b.setAttribute("aria-pressed", String(b.dataset.where === where));
    for (const b of document.querySelectorAll("[data-answer]")) b.setAttribute("aria-pressed", String(b.dataset.answer === answer));
  }

  document.getElementById("asks").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.where) {
      where = button.dataset.where;
      answer = "";
    } else {
      answer = button.dataset.answer;
    }
    draw();
  });
  document.getElementById("asks").hidden = false;
  draw();
})();
