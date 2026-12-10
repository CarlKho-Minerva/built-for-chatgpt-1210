function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[character]);
}

export function crewSheet(receipt) {
  const { plan, result, referenceTime, id } = receipt;
  const time = offset => new Date(referenceTime + offset * 60_000).toISOString();
  const clock = offset => `<time datetime="${time(offset)}">+${offset} min</time>`;
  const rows = [...result.rows].sort((a, b) => a.start - b.start).map(row => `
    <tr${row.skipped ? ' class="skip"' : ""}>
      <td>${clock(row.start)}</td>
      <td><strong>${escape(row.label)}</strong>${row.skipped ? "<small>Skip as planned</small>" : ""}</td>
      <td>${escape(row.kind === "machine" ? "Machine wait" : row.owner)}</td>
      <td>${row.skipped ? "Skipped" : `${row.duration} min`}</td>
    </tr>`).join("");
  const slack = result.slack > 0 ? `${result.slack} min of cushion`
    : result.slack === 0 ? "No cushion"
    : `${Math.abs(result.slack)} min late`;
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${escape(plan.title)} · Doors Open</title>
<style>
:root { color-scheme:light; font-family:system-ui,sans-serif; color:#202822; background:#f8f8f1 }
body { margin:0; padding:clamp(18px,5vw,60px) }
main { max-width:700px; margin:auto; background:white; padding:clamp(16px,5vw,42px); border:1px solid #daddd1 }
h1 { font-size:clamp(32px,6vw,58px); letter-spacing:-.05em; line-height:1; margin:.25em 0 }
small { display:block; margin-top:3px; color:#595f54 }
header { border-bottom:3px solid #253c2b; padding-bottom:20px }
p { line-height:1.45 }
.facts { display:flex; flex-wrap:wrap; gap:12px 24px; margin:22px 0 }
.facts strong { display:block; font-size:1.15rem }
table { border-collapse:collapse; width:100%; text-align:left }
th,td { padding:12px 8px; border-bottom:1px solid #dcdfd5; vertical-align:top }
th:first-child,td:first-child { padding-left:0 }
th { font-size:.8rem }
.skip { color:#565c4f }
button { margin-top:20px; border:1px solid #253c2b; background:white; color:#253c2b; padding:10px 18px; font:inherit; border-radius:8px; cursor:pointer }
footer { margin-top:20px; color:#595f54; font-size:.83rem; overflow-wrap:anywhere }
.notice { color:#72401b }
@media (max-width:440px) { th,td { padding:10px 5px; font-size:.82rem } }
@media print { body,main { padding:0; background:white; border:none } button { display:none } }
</style>
<main>
<header><small>Doors Open · Locked crew sheet</small><h1>${escape(plan.title)}</h1><small>Planned at ${clock(0)}</small></header>
<div class="facts"><div><small>Doors</small><strong>${clock(plan.budgetMinutes)}</strong></div>
<div><small>Ready</small><strong>${clock(result.finish)}</strong></div>
<div><small>Slack</small><strong>${slack}</strong></div></div>
<p class="notice" id="age" hidden></p>
<table><thead><tr><th scope="col">Start</th><th scope="col">Crew cue</th><th scope="col">Owner</th><th scope="col">Duration</th></tr></thead><tbody>${rows}</tbody></table>
<button id="print">Print crew sheet</button>
<footer>Receipt ${id}<br>Anyone with this link can view this snapshot.</footer>
</main>
<script>
const times = Array.from(document.querySelectorAll("time"));
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
for (const time of times) time.textContent = clock.format(new Date(time.dateTime));
const minutes = Math.floor((Date.now() - Date.parse(times[0].dateTime)) / 60000);
if (minutes >= 2) {
  const age = document.getElementById("age");
  age.textContent = "Planned " + minutes + " minutes ago. Recheck the remaining times if the room has changed.";
  age.hidden = false;
}
document.getElementById("print").addEventListener("click", () => window.print());
</script></html>`;
}
