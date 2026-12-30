// The boards on this page run the same small engine the game's tape editor was prototyped on.
// tape.min.js provides Tape (logic) and Paint (drawing).
const root = document.documentElement, $ = (s, p = document) => p.querySelector(s), $$ = (s, p = document) => [...p.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- boards ---------- */
if (window.Tape) {
  const make = (f, speed = 14) => {
    const d = Tape.blank('x'), m = d.mods.main; d.speed = speed;
    f({ d, m,
      r: (t, o, ...p) => m.strips.push(...Tape.run(t, o.w || 1, ...p).map(s => ({ ...s, ...o }))),
      sw: (l, x, y, on) => m.pads.push(Tape.pad('switch', x, y, { l, on: !!on, v: +!!on })),
      note: (t, x, y) => m.notes.push({ id: Tape.nid(), t, x, y }),
      seat: (id, name, x, y) => { const p = Tape.shape(Tape.def(d, id)).pins.find(p => p.name === name), c = Tape.chip(id, x - p.x, y - p.y); m.chips.push(c); return c; } });
    return d;
  };
  // The ribbon carries the count: lane 0 is the ones, lane 1 the twos. It bends to the right edge and leaves the board.
  const ribbon = ({ r, m, seat }, U, low, H) => {
    const x = U - 170, o = { w: 2, c: 'mint' };
    r('bus', o, [x, 90], [x, low], [U - 14, low], [U - 14, H + 60]);
    const bus = m.strips.find(s => s.t === 'bus'); m.bus = bus;
    const y = (150 + low) / 2; r('bus', o, [x, y], [x + 60, y]); seat('@seg:2', 'D', x + 60, y);
    return i => Tape.lane(bus, i).x1;
  };
  const boards = {
    // Three switches in, how many are on out.
    hero(U, on = []) {
      return U < 700 ? make(k => {
        const { r, sw } = k, x = Math.round(U * .5), b = x - 104, a = x - 54, at = ribbon(k, U, 420, 470);
        sw('A', 50, 60, on[0]); sw('B', 50, 140, on[1]);
        r('signal', { c: 'blue' }, [50, 60], [x, 60]); r('signal', { c: 'violet' }, [50, 140], [x, 140]);
        r('signal', { c: 'blue' }, [a, 60], [a, 270], [x, 270]); r('signal', { c: 'violet' }, [b, 140], [b, 350], [x, 350]);
        r('xor', {}, [x, 30], [x, 170]); r('and', {}, [x, 240], [x, 380]);
        r('signal', { c: 'pink' }, [x, 100], [at(0), 100]); r('signal', { c: 'yellow' }, [x, 340], [at(1), 340]);
        k.note('flip one', 18, 250);
      }) : make(k => {
        const { r, sw, note } = k, x1 = Math.round(Math.max(250, U * .29)), x2 = Math.round(U * .55), x3 = Math.round(U * .735), b = Math.max(125, x1 - 170), a = b + 60, c = x2 - 90, at = ribbon(k, U, 580, 640);
        sw('A', 50, 80, on[0]); sw('B', 50, 160, on[1]); sw('C', 50, 480, on[2]);
        r('signal', { c: 'blue' }, [50, 80], [x1, 80]); r('signal', { c: 'violet' }, [50, 160], [x1, 160]);
        r('signal', { c: 'blue' }, [a, 80], [a, 300], [x1, 300]); r('signal', { c: 'violet' }, [b, 160], [b, 380], [x1, 380]);
        r('signal', { c: 'orange' }, [50, 480], [c, 480], [c, 200], [x2, 200]); r('signal', { c: 'orange' }, [c, 380], [x2, 380]);
        r('xor', {}, [x1, 50], [x1, 190]); r('and', {}, [x1, 270], [x1, 410]);
        r('signal', { c: 'pink' }, [x1, 120], [x2, 120]); r('signal', { c: 'pink' }, [c - 60, 120], [c - 60, 300], [x2, 300]);
        r('xor', {}, [x2, 90], [x2, 230]); r('and', {}, [x2, 270], [x2, 410]);
        r('signal', { c: 'yellow' }, [x1, 340], [x1 + 70, 340], [x1 + 70, 550], [x3, 550]);
        r('signal', { c: 'red' }, [x2, 340], [x2 + 70, 340], [x2 + 70, 470], [x3, 470]);
        r('or', {}, [x3, 440], [x3, 580]);
        r('signal', { c: 'mint' }, [x2, 160], [at(0), 160]); r('signal', { c: 'mint' }, [x3, 510], [at(1), 510]);
        if (U > 1150) note('flip a switch', 24, 330);
      });
    },
    loose: () => make(({ r, sw }) => { sw('A', 0, 0, 1); r('signal', { c: 'mint' }, [0, 0], [210, 0]); r('signal', { c: 'mint' }, [290, 0], [400, 0]); r('glow', { c: 'yellow' }, [400, 0], [500, 0]); }),
    one: () => make(({ r, sw }) => { sw('A', 0, 0, 1); r('signal', { c: 'mint' }, [0, 0], [300, 0]); r('glow', { c: 'yellow' }, [300, 0], [400, 0]); }),
    two: () => make(({ r, sw }) => { sw('A', 0, 0, 1); sw('B', 0, 100, 1); r('signal', { c: 'blue' }, [0, 0], [210, 0]); r('signal', { c: 'violet' }, [0, 100], [210, 100]); r('and', {}, [210, -30], [210, 130]); r('signal', { c: 'mint' }, [210, 50], [340, 50]); r('glow', { c: 'yellow' }, [340, 50], [440, 50]); }),
    three: () => make(({ d, r, sw, seat }) => {
      const c = seat('half', 'A', 170, 0), p = n => Tape.pin(d, c, n), [ax, ay] = p('A'), [bx, by] = p('B'), s = p('S'), k = p('C'), X = s[0];
      sw('A', 0, ay - 34, 1); sw('B', 0, by + 34); r('signal', { c: 'blue' }, [0, ay - 34], [110, ay - 34], [110, ay], [ax, ay]); r('signal', { c: 'violet' }, [0, by + 34], [110, by + 34], [110, by], [bx, by]);
      r('signal', { c: 'mint' }, s, [X + 60, s[1]], [X + 60, s[1] - 34], [X + 100, s[1] - 34]); r('glow', { c: 'red' }, [X + 100, s[1] - 34], [X + 200, s[1] - 34]);
      r('signal', { c: 'mint' }, k, [X + 60, k[1]], [X + 60, k[1] + 34], [X + 100, k[1] + 34]); r('glow', { c: 'red' }, [X + 100, k[1] + 34], [X + 200, k[1] + 34]);
    })
  };

  const views = [];
  const settle = v => { v.live = Tape.settle(v.net, v.live, 60).live; v.glow = Float32Array.from(v.live); };
  const load = (v, doc) => { v.doc = doc; v.m = doc.mods.main; v.net = Tape.compile(doc, 'main'); v.live = new Uint8Array(v.net.n); settle(v); };
  const wrap = $('.climb .wrap'); // the hero lines up with this column

  function place(v) { // size the board to the page and put a real button over every switch
    const W = v.el.clientWidth; if (!W || W === v.W) return; v.W = W;
    if (v.name === 'hero') {
      const box = wrap.getBoundingClientRect(), pad = parseFloat(getComputedStyle(wrap).paddingLeft), C = box.width - 2 * pad, left = box.left + pad, z = C < 620 ? Math.min(.86, C / 480) : .8;
      load(v, boards.hero(C / z, v.on)); v.H = (C / z < 700 ? 470 : 640) * z; v.view = { z, x: -left / z, y: 0 };
      root.style.setProperty('--rx', left + C - 14 * z + 'px'); root.style.setProperty('--z', z);
    } else {
      Paint.doc = v.doc; const b = Paint.bounds(v.m), z = Math.min(v.max, W / (b.w + 24)); v.H = (b.h + 24) * z; v.view = { z, x: b.x - 12, y: b.y - 12 };
    }
    v.el.style.height = v.H + 'px';
    const sw = v.m.pads.filter(p => p.k === 'switch');
    sw.forEach((p, i) => {
      const [x, y, w, h] = Paint.box(p); let b = v.buttons[i];
      if (!b) { b = v.buttons[i] = document.createElement('button'); b.type = 'button'; b.className = 'flip'; b.setAttribute('aria-label', 'Switch ' + p.l); b.onclick = () => flip(v, i); v.el.append(b); }
      b.hidden = false; b.setAttribute('aria-pressed', p.on); b.style.cssText = `left:${(x - v.view.x) * v.view.z}px;top:${(y - v.view.y) * v.view.z}px;width:${w * v.view.z}px;height:${h * v.view.z}px`;
    });
    v.buttons.slice(sw.length).forEach(b => { b.hidden = true; });
    count(v); draw(v);
  }
  function flip(v, i, quiet) {
    const p = v.m.pads.filter(p => p.k === 'switch')[i]; p.on = !p.on; p.v = +p.on; v.on[i] = p.on; if (!quiet) v.touched = true;
    v.buttons[i].setAttribute('aria-pressed', p.on); v.busy = 60; if (still.matches) { settle(v); count(v); draw(v); }
  }
  function count(v) { // the hero's number travels down the page
    if (v.name !== 'hero') return; const n = Tape.read(v.net, v.live, v.net.top.at(v.m.bus, .5, 0), 2); if (n === v.n) return; v.n = n; root.dataset.n = n;
    if (v.touched) { clearTimeout(v.t); v.t = setTimeout(() => { $('#hero-says').textContent = `The display reads ${v.n}.`; }, 700); }
  }
  function draw(v) {
    const W = v.W, H = v.H, d = Math.min(2, devicePixelRatio || 1), cv = v.cv, w = Math.round(W * d), h = Math.round(H * d); if (!W) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    Object.assign(Paint, { g, doc: v.doc, net: v.net, live: v.live, glow: v.glow, tick: v.tick, hist: null, cur: 0, pal: LOOKS.pcb, vivid: true, values: false, bare: true, sel: new Set() }); Paint.prep(v.net.top);
    Paint.board(v.m, v.net.top, v.view, W, H, d);
  }

  const seen = new IntersectionObserver(l => l.forEach(e => { views.find(v => v.el === e.target).seen = e.isIntersecting; }), { rootMargin: '60px' });
  $$('[data-board]').forEach(el => {
    const name = el.dataset.board, v = { el, name, cv: $('canvas', el), buttons: [], on: [], tick: 0, acc: 0, max: { one: .95, two: 1.2, three: 1.5, loose: 1.1 }[name] };
    if (name === 'hero') v.on = [false, still.matches, false]; else load(v, boards[name]());
    views.push(v); place(v); seen.observe(el); new ResizeObserver(() => place(v)).observe(el);
  });
  document.fonts && Promise.all(["17px 'Permanent Marker'", "700 14px 'JetBrains Mono'", '600 13px Jost'].map(f => document.fonts.load(f))).then(() => views.forEach(draw));
  // One switch turns on by itself, once, so the first thing you see is a signal running through the gates.
  if (!still.matches) setTimeout(() => { const h = views.find(v => v.name === 'hero'); if (h && !h.touched) flip(h, 1, true); }, 900);

  let last = 0;
  const loop = t => {
    const dt = Math.min(100, t - last);
    if (dt > 24) {
      last = t; if (!still.matches) Paint.phase += dt * .05; const k = 1 - Math.exp(-dt / 90);
      for (const v of views) if ((v.seen || v.busy > 0) && !document.hidden) {
        v.acc += dt / 1000 * v.doc.speed; while (v.acc > 1) { v.acc--; v.live = Tape.step(v.net, v.live, v.tick++); count(v); }
        let moving = v.busy-- > 0; for (let i = 0; i < v.live.length; i++) { const q = v.live[i] - v.glow[i]; if (Math.abs(q) > .004) moving = true; v.glow[i] += q * k; }
        if (moving || !still.matches && v.live.some(Boolean)) draw(v);
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.__boards = views;
}

/* ---------- film: plays once when it comes into view ---------- */
const film = $('.film video'), again = $('[data-replay]');
if (film) {
  const small = matchMedia('(max-width: 700px)').matches; if (small) film.poster = '/assets/img/zoom-phone-start.webp';
  const play = () => { again.hidden = true; film.currentTime = 0; film.play().catch(() => { again.hidden = false; }); };
  film.addEventListener('ended', () => { again.hidden = false; }); again.onclick = play;
  if (still.matches) { film.poster = small ? '/assets/img/zoom-phone-end.webp' : '/assets/img/zoom-end.webp'; again.textContent = 'Play the clip'; again.hidden = false; }
  else new IntersectionObserver((l, o) => l.forEach(e => { if (e.isIntersecting) { o.disconnect(); play(); } }), { threshold: .55 }).observe(film);
}
$$('video[data-loop]').forEach(v => {
  if (still.matches) { v.controls = true; return; }
  new IntersectionObserver(l => l.forEach(e => { e.isIntersecting ? v.play().catch(() => { v.controls = true; }) : v.pause(); }), { threshold: .3 }).observe(v);
});

/* ---------- workbench tabs ---------- */
$$('[data-tabs]').forEach(box => {
  const tabs = $$('[role=tab]', box), pick = (t, focus) => { tabs.forEach(q => { const on = q === t; q.setAttribute('aria-selected', on); q.tabIndex = on ? 0 : -1; $('#' + q.getAttribute('aria-controls')).hidden = !on; }); if (focus) t.focus(); };
  tabs.forEach((t, i) => { t.onclick = () => pick(t); t.onkeydown = e => { const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (n === undefined) return; e.preventDefault(); pick(tabs[(n + tabs.length) % tabs.length], true); }; });
  box.classList.add('live'); pick(tabs.find(t => t.getAttribute('aria-selected') === 'true'));
});

/* ---------- wishlist form ---------- */
const from = (new URLSearchParams(location.search).get('utm_source') || '').replace(/[^\w.-]/g, '').slice(0, 40);
$$('form.join').forEach(f => {
  if (from) f.elements['fields[source]'].value = from;
  const box = f.elements.email_address, note = $('.note', f), first = note.textContent; f.noValidate = true;
  const say = (t, bad) => { note.textContent = t; note.classList.toggle('bad', !!bad); if (bad) box.setAttribute('aria-invalid', 'true'); else box.removeAttribute('aria-invalid'); };
  box.addEventListener('input', () => { if (note.textContent !== first) say(first); });
  const button = $('button', f), label = button.textContent;
  const reset = () => { button.disabled = false; button.textContent = label; };
  window.addEventListener('pageshow', reset);
  f.addEventListener('submit', e => {
    if (button.disabled) { e.preventDefault(); return; }
    if (!box.value.trim()) { e.preventDefault(); say('Type your email address first.', 1); box.focus(); }
    else if (!box.checkValidity()) { e.preventDefault(); say('That address looks incomplete. It should look like you@example.com.', 1); box.focus(); }
    else if (f.dataset.open !== 'yes') { e.preventDefault(); say('The wishlist isn’t open yet, so nothing was saved. The Discord is open now.', 1); }
    else { button.disabled = true; button.textContent = 'Joining…'; setTimeout(reset, 15000); }
  });
});

/* Keep the desktop game in the page and give narrow screens the whole viewport. */
(() => {
  const start = $('[data-play]'), box = $('.game');
  if (!start || !box) return;
  const cover = [...box.childNodes];
  start.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button || matchMedia('(pointer: coarse)').matches || innerWidth < 900) return;
    e.preventDefault();
    if ($('iframe', box)) return;
    const game = document.createElement('iframe'), bar = document.createElement('div'), status = document.createElement('span');
    const events = new AbortController(), options = { signal: events.signal };
    const button = (title, click) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'key'; b.textContent = title;
      b.addEventListener('click', click, options); bar.append(b);
      return b;
    };
    bar.className = 'play-controls';
    status.setAttribute('role', 'status');
    status.textContent = 'Opening the browser sample…';
    bar.append(status);
    game.title = 'Tapeout browser sample. Press F6 to return to website controls.';
    game.allow = 'fullscreen; gamepad; clipboard-write';
    game.src = '/play/';
    let ready = false, visible = true, watchdog;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (ready) game.contentWindow.postMessage(visible ? 'tapeout-resume' : 'tapeout-pause', location.origin);
    });
    const help = () => {
      if (ready) return;
      status.textContent = 'Still loading. Check your connection or ';
      const retry = document.createElement('a');
      retry.textContent = 'open the sample directly'; retry.href = '/play/'; status.append(retry);
    };
    watchdog = setTimeout(help, 35000);
    const focus = () => game.contentWindow.focus();
    button('Resume', focus);
    let expanded = false;
    const setExpanded = on => {
      expanded = on;
      box.classList.toggle('expanded', on);
      document.documentElement.classList.toggle('game-expanded', on);
      big.textContent = on ? 'Collapse' : 'Expand';
      big.setAttribute('aria-pressed', String(on));
      if (ready) status.textContent = on ? 'Expanded · Click Collapse or press F6 then Esc to return to the page' : 'Browser sample · F6 returns to these controls';
    };
    const big = button('Expand', () => {
      setExpanded(!expanded);
      focus();
    });
    big.setAttribute('aria-pressed', 'false');
    window.addEventListener('keydown', e => {
      if (expanded && e.key === 'Escape') { e.preventDefault(); setExpanded(false); big.focus(); }
    }, options);
    let forced = false;
    const close = button('Close game', async () => {
      close.disabled = true;
      try {
        if (expanded) setExpanded(false);
        if (!forced) await game.contentWindow.tapeoutClose?.();
      } catch {
        forced = true;
        status.textContent = 'Could not confirm the last save. Close again to leave.';
        close.disabled = false;
        return;
      }
      events.abort(); clearTimeout(watchdog); observer.disconnect();
      box.replaceChildren(...cover); start.focus({ preventScroll: true });
    });
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.source !== game.contentWindow) return;
      if (event.data === 'tapeout-ready') {
        ready = true; clearTimeout(watchdog);
        status.textContent = 'Browser sample · F6 returns to these controls';
        if (visible && (document.activeElement === close || document.activeElement === document.body)) focus();
        if (!visible) game.contentWindow.postMessage('tapeout-pause', location.origin);
      } else if (event.data === 'tapeout-release') close.focus();
    }, options);
    game.addEventListener('load', () => {
      try { if (!game.contentDocument?.getElementById('game')) help(); }
      catch { help(); }
    }, options);
    box.replaceChildren(game, bar);
    observer.observe(game);
    box.scrollIntoView({ block: 'nearest' });
    close.focus({ preventScroll: true });
  });
})();
