// The crown that marks Premium wherever it appears. It's sized in em
// (.crown-icon in _base.css), so it scales with the text it sits beside: a
// small tag gets a small crown, a heading a bigger one.
// Every extension page lives one folder down from src/, so the sprite path
// is the same from all of them.
const SPRITE = "../shared/icons.svg#icon-crown";

// gold: for plain-text spots (headings, labels) where it should carry the
// Premium yellow; otherwise it takes the colour of the text around it.
export function crownIcon(gold = false): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", gold ? "crown-icon crown-icon--gold" : "crown-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(NS, "use");
  use.setAttribute("href", SPRITE);
  svg.appendChild(use);
  return svg;
}
