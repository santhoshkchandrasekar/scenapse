/* Scenapse: every cassette's shell is a blend of colours taken from its own poster.
   One source for the Rack, the live Watch, the Splice Rack and the 3D cassette, so a film looks the same everywhere.
   a = the poster's deep tone, b = its body colour, c = its accent. The Conjuring sample has no poster and keeps the house velvet. */
(function () {
  var P = {
    filmx: ["#3A0A12", "#7A1422", "#B5481F"],
    rockon: ["#2A0306", "#7D0810", "#846E61"],
    whiplash: ["#1D180C", "#6E4718", "#B98B2C"],
    lalaland: ["#070A36", "#321E8A", "#5E5F82"],
    almost: ["#8B2E17", "#B1561A", "#D29F55"],
    singstreet: ["#37413B", "#378099", "#86B6B3"],
    llewyn: ["#322B26", "#6B6655", "#8F775F"],
    obsession: ["#1C0A05", "#9E3211", "#D4761F"],
    madmax: ["#342517", "#A47537", "#D9B02A"],
    knives: ["#1F1510", "#642D24", "#B8923A"],
    spider: ["#2E2230", "#4D4466", "#78232E"]
  };
  function of(id) { return P[id] || P.filmx; }
  /* the blend: body colour, the deep tone pooling bottom left, the accent coming in from the top right */
  function css(id) {
    var p = of(id);
    return "radial-gradient(90% 120% at 100% 0%," + p[2] + ",transparent 60%),radial-gradient(90% 130% at 0% 100%," + p[0] + ",transparent 62%)," + p[1];
  }
  /* a long thin spine: same three colours, accent held to the far end so the title stays readable */
  function spine(id) {
    var p = of(id);
    return "linear-gradient(98deg," + p[0] + " 0%," + p[1] + " 46%," + p[1] + " 68%," + p[2] + " 128%)";
  }
  function paint(el, id) {
    if (!el) return;
    var p = of(id);
    el.style.setProperty("--sh", css(id)); el.style.setProperty("--sh-spine", spine(id));
    el.style.setProperty("--sh-a", p[0]); el.style.setProperty("--sh-b", p[1]); el.style.setProperty("--sh-c", p[2]);
  }
  window.ScenapsePalette = { of: of, css: css, spine: spine, paint: paint, all: P };
})();
