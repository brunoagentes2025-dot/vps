(function () {
  // ===== Configuração =====
  var WHATSAPP = "5515997731087"; // DDI + DDD + número, só dígitos
  var DEFAULT_MSG = "Olá! Vim pelo site e gostaria de entender como funciona o site por assinatura.";

  // ===== Links do WhatsApp (com ícone) =====
  var ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88zM20.52 3.45A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.48-8.45z"/></svg>';
  document.querySelectorAll(".wa").forEach(function (a) {
    var plano = a.getAttribute("data-msg");
    var msg = plano ? "Olá! Vim pelo site e gostaria de mais informações sobre: " + plano : DEFAULT_MSG;
    a.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg);
    a.target = "_blank"; a.rel = "noopener";
    a.insertAdjacentHTML("afterbegin", ICON);
  });

  // ===== Menu mobile =====
  var burger = document.getElementById("burger"), menu = document.getElementById("menu");
  burger.addEventListener("click", function () {
    var open = menu.classList.toggle("open");
    burger.setAttribute("aria-expanded", open);
  });
  menu.addEventListener("click", function (e) {
    if (e.target.tagName === "A") { menu.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); }
  });

  // ===== Mockup pronto no hero (opcional): img/hero-mockup.png|webp|jpg =====
  (function () {
    var vis = document.querySelector(".hero-vis"), im = vis.querySelector(".hero-mockup"),
        exts = ["png", "webp", "jpg", "jpeg"], i = 0;
    (function tryNext() {
      if (i >= exts.length) return;
      var t = new Image();
      t.onload = function () { im.src = t.src; vis.classList.add("has-mockup"); };
      t.onerror = tryNext;
      t.src = "img/hero-mockup." + exts[i++];
    })();
  })();

  // ===== Imagens de exemplo (hero e portfólio): tenta .webp, .jpg, .png, .jpeg =====
  document.querySelectorAll("[data-img]").forEach(function (el) {
    var base = el.dataset.img.replace(/\.\w+$/, ""), exts = ["webp", "jpg", "png", "jpeg"], i = 0;
    (function tryNext() {
      if (i >= exts.length) return;
      var img = new Image();
      img.onload = function () { el.style.backgroundImage = "url(" + img.src + ")"; el.classList.add("has-img"); };
      img.onerror = tryNext;
      img.src = base + "." + exts[i++];
    })();
  });

  // ===== Slider: swipe nativo no celular + arrastar com mouse no desktop =====
  var track = document.getElementById("track"),
      slides = Array.prototype.slice.call(track.children),
      dotsBox = document.getElementById("dots"),
      prev = document.getElementById("prev"), next = document.getElementById("next");

  slides.forEach(function (_, i) {
    var d = document.createElement("button");
    d.setAttribute("aria-label", "Ir para o site " + (i + 1));
    d.addEventListener("click", function () { go(i); });
    dotsBox.appendChild(d);
  });
  var dots = Array.prototype.slice.call(dotsBox.children);

  function step() { return slides[0].getBoundingClientRect().width + 24; }
  function current() { return Math.min(slides.length - 1, Math.round(track.scrollLeft / step())); }
  function go(i) { track.scrollTo({ left: i * step(), behavior: "smooth" }); }
  function update() {
    var i = current(), atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    if (atEnd) i = slides.length - 1;
    dots.forEach(function (d, n) { d.classList.toggle("on", n === i); });
    prev.disabled = track.scrollLeft <= 4;
    next.disabled = atEnd;
  }
  prev.addEventListener("click", function () { go(Math.max(0, current() - 1)); });
  next.addEventListener("click", function () { go(Math.min(slides.length - 1, current() + 1)); });
  track.addEventListener("scroll", function () { window.requestAnimationFrame(update); }, { passive: true });
  window.addEventListener("resize", update);

  // arrastar com mouse (toque já funciona nativamente)
  var down = false, startX = 0, startLeft = 0, moved = 0;
  track.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse") return;
    down = true; moved = 0; startX = e.clientX; startLeft = track.scrollLeft;
    track.classList.add("drag");
  });
  window.addEventListener("pointermove", function (e) {
    if (!down) return;
    moved = e.clientX - startX;
    track.scrollLeft = startLeft - moved;
  });
  window.addEventListener("pointerup", function () {
    if (!down) return;
    down = false; track.classList.remove("drag");
    var i = Math.round(track.scrollLeft / step());
    if (moved < -40) i = Math.min(slides.length - 1, current() + (track.scrollLeft % step() > 0 ? 1 : 0));
    go(i);
  });
  track.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") next.click();
    if (e.key === "ArrowLeft") prev.click();
  });
  track.tabIndex = 0;
  update();
})();
