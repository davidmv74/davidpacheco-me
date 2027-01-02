// Makes a few sparks with a model and prints them, to judge the questions before the board uses it.
//
//   npm run try:spark -- deepseek/deepseek-v4.1-flash /somewhere/finds.json 4
//
// It needs OPENROUTER_API_KEY in .env. The file is kept out of this repo and holds
// { "near": [...], "far": [...], "remarks": [{ "card", "note", "text" }] }, where each find is { id, source, title, summary, url }.
// Like the board, each spark gets a new mix, and never a find or a question that was used before.
import { readFileSync } from "node:fs";
import { askForSpark } from "../lib/spark-answer.ts";

const [model, file, count = "3"] = process.argv.slice(2);
const { near, far, remarks } = JSON.parse(readFileSync(file, "utf8"));
const used = new Set(),
  asked = [];
const some = (finds, most) =>
  finds
    .filter((f) => !used.has(f.url))
    .map((f) => [Math.random(), f])
    .sort(([a], [b]) => a - b)
    .slice(0, most)
    .map(([, f]) => f);

let total = 0;
for (let n = 1; n <= Number(count); n++) {
  const began = Date.now();
  try {
    const spark = await askForSpark(model, some(near, 16), some(far, 18), remarks.slice(0, 15), asked);
    total += spark.cost;
    asked.unshift(spark.question);
    for (const side of [spark.near, spark.far]) used.add(side.url);
    console.log(`\n${n}. ${spark.question}`);
    for (const side of [spark.near, spark.far]) console.log(`   - ${side.title} (${side.source}): ${side.about}`);
    console.log(`   (${((Date.now() - began) / 1000).toFixed(1)}s, $${spark.cost.toFixed(6)})`);
  } catch (error) {
    console.log(`\n${n}. FAILED: ${error.message}`);
  }
}
console.log(`\nTotal: $${total.toFixed(6)}`);
