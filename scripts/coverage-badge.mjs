import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const { total } = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));
const { covered, total: lines, pct } = total.lines;
if (!lines || !Number.isFinite(pct) || pct < 0 || pct > 100) {
  throw new Error("Missing or invalid line coverage");
}

const label = `Line coverage: ${pct}%`;
const color = pct >= 80 ? "#19724a" : pct >= 50 ? "#906000" : "#a33324";
writeFileSync("docs/coverage.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="146" height="20" role="img" aria-label="${label}">
  <title>${label}</title>
  <rect width="146" height="20" rx="3" fill="#354153"/>
  <path d="M91 0h52q3 0 3 3v14q0 3-3 3H91z" fill="${color}"/>
  <g fill="white" font-family="Verdana, sans-serif" font-size="11" text-anchor="middle">
    <text x="45" y="14">line coverage</text>
    <text x="118" y="14">${pct}%</text>
  </g>
</svg>
`);

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `## Coverage\n\n${label} (${covered} of ${lines} lines) · Branches ${total.branches.pct}% · Functions ${total.functions.pct}%\n`);
}
