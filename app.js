/* =========================================================
   SOMAR — V2 · comportamento do dossiê
   Índice lateral, contador, cinética por slide, contagem
   de números, navegação por teclado.
   ========================================================= */

(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // index.html?pdf=1 gera um PDF com as cores do site, em vez da versao papel
  if (/[?&]pdf/.test(location.search)) document.documentElement.classList.add('pdf');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var spine = document.getElementById('spine');
  var meter = document.getElementById('meter');
  var counter = document.getElementById('counter');
  var barLabel = document.getElementById('barLabel');

  var total = slides.length;
  var current = -1;   // -1 força a primeira ativação a rodar

  /* -------------------------------------------------------
     Palavras da tipografia cinética
     Cada palavra vira uma máscara com a letra dentro, para
     que o texto suba de baixo em cascata.
     ------------------------------------------------------- */
  document.querySelectorAll('[data-kin]').forEach(function (el) {
    var words = el.textContent.trim().split(/\s+/);
    // data-accent-from marca a partir de qual palavra o texto muda de cor
    var accentFrom = el.dataset.accentFrom !== undefined ? parseInt(el.dataset.accentFrom, 10) : -1;
    el.textContent = '';
    words.forEach(function (word, i) {
      var mask = document.createElement('span');
      mask.className = 'w';
      var inner = document.createElement('i');
      inner.textContent = word;
      if (accentFrom >= 0 && i >= accentFrom) inner.className = 'accent';
      inner.style.setProperty('--w', i);
      mask.appendChild(inner);
      el.appendChild(mask);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
  });

  /* -------------------------------------------------------
     Índice lateral
     ------------------------------------------------------- */
  slides.forEach(function (slide, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<i></i>';
    b.setAttribute('aria-label', String(i + 1).padStart(2, '0') + ' — ' + (slide.dataset.title || ''));
    b.addEventListener('click', function () { irPara(i); });
    spine.appendChild(b);
  });
  var dots = Array.prototype.slice.call(spine.children);

  function goTo(i) {
    if (i < 0 || i >= total) return;
    slides[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  // navegação por teclado e pelo índice: trava, atualiza e rola
  function irPara(i) {
    if (i < 0 || i >= total) return;
    wheelLock = true;
    activate(i);
    goTo(i);
    setTimeout(function () { wheelLock = false; }, reduce ? 120 : 620);
  }

  /* -------------------------------------------------------
     Contagem animada dos números
     ------------------------------------------------------- */
  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';

    var target = parseFloat(el.dataset.count);
    if (isNaN(target)) return;

    var prefix = el.dataset.prefix || '';
    var suffix = el.dataset.suffix || '';
    var unit = el.dataset.unit || '';
    var final = el.textContent;

    if (reduce) return;

    var dur = 1100;
    var start = null;

    function frame(t) {
      if (start === null) start = t;
      var p = Math.min(1, (t - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var v = Math.round(target * eased);
      el.textContent = prefix + v.toLocaleString('pt-BR') + suffix + unit;
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = final;
    }
    requestAnimationFrame(frame);
  }

  /* -------------------------------------------------------
     Slide ativo
     ------------------------------------------------------- */
  function activate(i) {
    if (i === current) return;
    current = i;

    dots.forEach(function (d, k) {
      if (k === i) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });

    counter.innerHTML = '<b>' + String(i + 1).padStart(2, '0') + '</b> / ' + String(total).padStart(2, '0');

    // a barra superior assume o tema da tela e mostra em que ponto estamos
    var dark = slides[i].classList.contains('slide--dark') ||
               slides[i].classList.contains('slide--accent');
    document.body.classList.toggle('on-dark', dark);
    if (barLabel) barLabel.textContent = slides[i].dataset.title || '';
  }

  // o observador cuida apenas das revelações; a tela atual vem da geometria
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-live');
      e.target.querySelectorAll('[data-count]').forEach(countUp);
    });
  }, { threshold: 0.05 });

  slides.forEach(function (s) { io.observe(s); });
  slides[0].classList.add('is-live');

  /* -------------------------------------------------------
     Qual tela está em foco — por posição, não por proporção
     visível. Uma tela mais alta que a janela nunca alcançaria
     uma proporção alta, e o índice ficava congelado.
     ------------------------------------------------------- */
  function emFoco() {
    var meio = window.scrollY + window.innerHeight / 2;
    for (var i = slides.length - 1; i >= 0; i--) {
      if (slides[i].offsetTop <= meio) return i;
    }
    return 0;
  }

  activate(0);   // aplica tema, contador e rótulo já na capa

  /* -------------------------------------------------------
     Barra de progresso
     ------------------------------------------------------- */
  var ticking = false;
  function onScroll() {
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    meter.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
    if (!wheelLock) activate(emFoco());
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  onScroll();

  /* -------------------------------------------------------
     Roda do mouse — um gesto avanca uma tela, como as setas
     ------------------------------------------------------- */
  var wheelLock = false;
  var wheelAcc = 0;
  var wheelReset = null;

  // so pagina onde o encaixe de rolagem esta ativo (tela larga e alta)
  function podePaginar() {
    return window.matchMedia('(min-width: 821px)').matches &&
           window.matchMedia('(min-height: 641px)').matches;
  }

  // tela mais alta que a janela precisa de rolagem livre para ser lida.
  // ela só pagina quando a leitura chega na borda daquela tela.
  function podeSair(i, direcao) {
    var s = slides[i];
    if (!s) return true;
    if (s.scrollHeight <= window.innerHeight + 4) return true;
    var topo = s.offsetTop;
    var base = topo + s.scrollHeight;
    if (direcao > 0) return window.scrollY + window.innerHeight >= base - 8;
    return window.scrollY <= topo + 8;
  }

  window.addEventListener('wheel', function (e) {
    if (!podePaginar() || e.ctrlKey) return;

    var i = emFoco();
    if (!podeSair(i, e.deltaY > 0 ? 1 : -1)) return;   // deixa rolar livre

    e.preventDefault();
    if (wheelLock) return;

    wheelAcc += e.deltaY;
    clearTimeout(wheelReset);
    wheelReset = setTimeout(function () { wheelAcc = 0; }, 180);

    if (Math.abs(wheelAcc) < 24) return;   // ignora tremidas de trackpad

    var destino = i + (wheelAcc > 0 ? 1 : -1);
    wheelAcc = 0;
    if (destino < 0 || destino >= total) return;

    wheelLock = true;
    activate(destino);          // o contador e o tema mudam na hora
    goTo(destino);
    setTimeout(function () { wheelLock = false; }, reduce ? 120 : 620);
  }, { passive: false });

  /* -------------------------------------------------------
     Teclado — o dossiê se navega como uma apresentação
     ------------------------------------------------------- */
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    var i = emFoco();

    switch (e.key) {
      case 'ArrowDown': case 'ArrowRight': case 'PageDown':
        e.preventDefault(); irPara(i + 1); break;
      case 'ArrowUp': case 'ArrowLeft': case 'PageUp':
        e.preventDefault(); irPara(i - 1); break;
      case ' ':
        e.preventDefault(); irPara(i + (e.shiftKey ? -1 : 1)); break;
      case 'Home':
        e.preventDefault(); goTo(0); break;
      case 'End':
        e.preventDefault(); goTo(total - 1); break;
    }
  });
})();
