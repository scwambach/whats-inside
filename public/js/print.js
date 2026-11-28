const sheet = document.getElementById("sheet");
const summary = document.getElementById("summary");
const showNames = document.getElementById("show-names");
const showItems = document.getElementById("show-items");

// The item-list choice is remembered between visits; ?items=1 or ?items=0 overrides it.
const params = new URLSearchParams(location.search);
showItems.checked = params.has("items") ? params.get("items") === "1" : localStorage.getItem("wi_print_items") === "1";

let list = [];
let base = "";

showNames.addEventListener("change", () => {
  sheet.classList.toggle("hide-names", !showNames.checked);
  fitAll();
});
showItems.addEventListener("change", () => {
  localStorage.setItem("wi_print_items", showItems.checked ? "1" : "0");
  render();
});

load();

async function load() {
  const wanted = (params.get("bins") || "").split(",").filter(Boolean);

  let bins, session;
  try {
    [bins, session] = await Promise.all([api("/api/bins"), api("/api/session")]);
  } catch (err) {
    summary.textContent = err.message;
    return;
  }

  // Codes always point at the main site URL, even when printing from a preview deploy.
  base = (session.siteUrl || location.origin).replace(/\/$/, "");
  list = wanted.length ? bins.filter((b) => wanted.includes(b.id)) : bins;
  render();
}

function render() {
  if (!list.length) {
    summary.textContent = "No bins to print.";
    sheet.innerHTML = "";
    return;
  }
  const big = showItems.checked;
  const pages = Math.ceil(list.length / (big ? 4 : 9));
  summary.textContent = `${list.length} label${list.length === 1 ? "" : "s"} · ${pages} page${pages === 1 ? "" : "s"} · QR codes link to ${base}/bin/…`;
  sheet.innerHTML = list.map(big ? bigLabel : smallLabel).join("");
  if (big) fitAll();
}

function numRow(bin) {
  return `<div class="num-row"><span class="num">${bin.number}</span>${bin.heavy ? `<span class="heavy">Heavy</span>` : ""}</div>`;
}

function smallLabel(bin) {
  return `
    <div class="label">
      ${numRow(bin)}
      <div class="qr">${qrSvg(`${base}/bin/${bin.id}`)}</div>
      <div class="lname">${esc(bin.name)}</div>
    </div>`;
}

function bigLabel(bin) {
  const items = bin.items.length
    ? bin.items.map((item, i) => `
        <li><span class="n">${i + 1}.</span><span class="iname">${esc(item.name)}${item.qty ? ` <span class="q">×${esc(item.qty)}</span>` : ""}</span></li>`).join("")
    : `<li class="empty">Empty</li>`;
  return `
    <div class="label big">
      <div class="head">
        <div class="qr">${qrSvg(`${base}/bin/${bin.id}`)}</div>
        <div class="info">
          ${numRow(bin)}
          <div class="lname">${esc(bin.name)}</div>
          ${bin.location ? `<div class="loc">${esc(bin.location)}</div>` : ""}
        </div>
      </div>
      ${bin.description ? `<div class="desc">${esc(bin.description)}</div>` : ""}
      <ol class="items" data-total="${bin.items.length}">${items}</ol>
      <div class="foot">${bin.items.length ? itemCount(bin) : ""}</div>
    </div>`;
}

// Shrinks each item list until it fits its label: smaller text, then two columns,
// then drops the last items and says how many more there are.
async function fitAll() {
  if (!showItems.checked) return;
  await document.fonts.ready;
  for (const ol of sheet.querySelectorAll(".items")) fit(ol);
}

const SIZES = [[1, 10], [1, 9], [2, 9], [2, 8], [2, 7]];

function fit(ol) {
  const label = ol.closest(".label");
  const foot = label.querySelector(".foot");
  const total = Number(ol.dataset.total);
  // Restore any items a previous fit removed (e.g. after toggling names).
  if (ol._all) ol.replaceChildren(...ol._all);
  else ol._all = [...ol.children];
  foot.textContent = total ? itemCount({ items: { length: total } }) : "";

  const fits = () => ol.scrollHeight <= ol.clientHeight + 1 && ol.scrollWidth <= ol.clientWidth + 1;
  for (const [cols, size] of SIZES) {
    ol.style.columnCount = cols;
    ol.style.fontSize = `${size}pt`;
    if (fits()) return;
  }
  // Still too many at the smallest size: trim from the end.
  while (ol.children.length > 1 && !fits()) ol.lastElementChild.remove();
  const shown = ol.children.length;
  foot.textContent = `${shown} of ${total} shown · +${total - shown} more · scan for full list`;
}
