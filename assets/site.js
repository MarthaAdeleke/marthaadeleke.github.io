(function () {
  var root = document.documentElement;
  var reveals = [].slice.call(document.querySelectorAll("[data-reveal]"));

  function showAll() {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  // No observer, or the reader prefers less motion: land everything at rest.
  if (!("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    showAll();
    return;
  }

  // Stagger each group by its position among its own revealing siblings.
  [].forEach.call(document.querySelectorAll("[data-stagger]"), function (group) {
    var items = [].slice.call(group.children).filter(function (el) {
      return el.hasAttribute("data-reveal");
    });
    items.forEach(function (el, i) {
      el.style.setProperty("--d", i * 90 + "ms");
    });
  });

  // Per-character split for the hero wordmark.
  var headline = document.querySelector(".headline");
  if (headline) {
    var i = 0;
    [].forEach.call(headline.children, function (word) {
      var text = word.textContent;
      word.textContent = "";
      text.split("").forEach(function (ch) {
        var mask = document.createElement("span");
        mask.className = "char";
        var inner = document.createElement("i");
        inner.textContent = ch;
        inner.style.setProperty("--cd", i++ * 40 + "ms");
        mask.appendChild(inner);
        word.appendChild(mask);
      });
    });
    // The letters are decorative once split; the h1's aria-label carries the name.
    [].forEach.call(headline.children, function (word) {
      word.setAttribute("aria-hidden", "true");
    });
    headline.setAttribute("data-reveal", "chars");
    reveals.push(headline);
  }

  var targets = new Map();
  reveals.forEach(function (el) {
    var t = el.getAttribute("data-reveal") === "mask" ? el.parentElement : el;
    if (!targets.has(t)) targets.set(t, []);
    targets.get(t).push(el);
  });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      (targets.get(entry.target) || []).forEach(function (el) {
        el.classList.add("is-in");
      });
      io.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -12% 0px", threshold: 0.01 });

  function start() { targets.forEach(function (_, t) { io.observe(t); }); }

  // Wait for the display face so the headline doesn't reveal, then reflow.
  if (document.fonts && document.fonts.ready) {
    var started = false;
    var once = function () { if (!started) { started = true; start(); } };
    document.fonts.ready.then(once);
    setTimeout(once, 1200);
  } else {
    start();
  }

  // Case-study contents list: mark the section currently in view. Figma shows
  // one entry highlighted and the rest at half opacity, which only means
  // something if it tracks the reader.
  var tocLinks = [].slice.call(document.querySelectorAll(".case-toc a"));
  if (tocLinks.length) {
    var sections = tocLinks
      .map(function (a) { return document.querySelector(a.getAttribute("href")); })
      .filter(Boolean);

    var setActive = function (i) {
      tocLinks.forEach(function (a, n) { a.classList.toggle("is-active", n === i); });
    };
    setActive(0);

    var spyTicking = false;
    var onSpy = function () {
      if (spyTicking) return;
      spyTicking = true;
      requestAnimationFrame(function () {
        var line = window.scrollY + window.innerHeight * 0.3;
        var current = 0;
        sections.forEach(function (sec, i) {
          if (sec.getBoundingClientRect().top + window.scrollY <= line) current = i;
        });
        setActive(current);
        spyTicking = false;
      });
    };
    addEventListener("scroll", onSpy, { passive: true });
    onSpy();
  }

  // Hairline under the navbar once the page has moved.
  var nav = document.querySelector(".navbar");
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      nav.classList.toggle("is-stuck", window.scrollY > 8);
      ticking = false;
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();

/* Mobile nav. Its own block on purpose: the reveal script above returns early
   when the reader prefers less motion, and the menu still has to open. */
(function () {
  var navbar = document.querySelector(".navbar");
  if (!navbar) return;
  var toggle = navbar.querySelector(".nav-toggle");
  var panel = navbar.querySelector(".nav-panel");
  if (!toggle || !panel) return;

  var root = document.documentElement;
  var desktop = window.matchMedia("(min-width: 1100px)");

  function setOpen(open) {
    navbar.classList.toggle("is-open", open);
    root.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  function isOpen() { return navbar.classList.contains("is-open"); }

  toggle.addEventListener("click", function () { setOpen(!isOpen()); });

  // Same-page anchors leave the panel sitting over the section they jumped to.
  panel.addEventListener("click", function (e) {
    if (e.target.closest("a")) setOpen(false);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !isOpen()) return;
    setOpen(false);
    toggle.focus();
  });

  // Keep the keyboard inside the panel while it covers the page.
  panel.addEventListener("keydown", function (e) {
    if (e.key !== "Tab" || !isOpen()) return;
    var stops = [toggle].concat([].slice.call(panel.querySelectorAll("a[href]")));
    var first = stops[0];
    var last = stops[stops.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Widening past the breakpoint restores the flat bar; an open state would
  // leave the page scroll locked with nothing on screen explaining why.
  var onDesktop = function (e) { if (e.matches) setOpen(false); };
  if (desktop.addEventListener) desktop.addEventListener("change", onDesktop);
  else desktop.addListener(onDesktop);
})();

/* The contact buttons are plain mailto links and open the visitor's mail client,
   which is what the label promises. The only thing scripted here is a safety
   net: a mailto does nothing at all for someone on webmail with no handler
   registered - no window, no error, no address - and they would be left with
   nowhere to go. If the page is still in front of us a moment after the click,
   nothing took over, so the address goes on screen and onto the clipboard.
   Its own block, like the nav: the reveal script above returns early under
   reduced motion, and this still has to work. Without scripting the mailto is
   untouched, which is the behaviour this is a net underneath. */
(function () {
  var HANDOFF_MS = 1200;
  var REVERT_MS = 4000;

  function viaTextarea(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-9999px;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  // navigator.clipboard needs a secure context, so it is absent over plain http.
  function copy(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { done(true); },
        function () { done(viaTextarea(text)); }
      );
    } else {
      done(viaTextarea(text));
    }
  }

  [].forEach.call(document.querySelectorAll('a[href^="mailto:"]'), function (link) {
    var label = link.querySelector(".btn__label");
    if (!label) return;
    var address = link.getAttribute("href").slice(7).split("?")[0];
    var resting = label.textContent;
    var timer;

    function show() {
      label.textContent = "Copied — " + address;
      link.classList.add("is-copied");
      clearTimeout(timer);
      timer = setTimeout(function () {
        // Silence the live region for the revert: the reader has already been
        // told the address, and hearing the label again is just noise.
        label.setAttribute("aria-live", "off");
        label.textContent = resting;
        link.classList.remove("is-copied");
        setTimeout(function () { label.setAttribute("aria-live", "polite"); }, 100);
      }, REVERT_MS);
    }

    link.addEventListener("click", function (e) {
      // The mailto is left to fire: no preventDefault anywhere in here.
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      // A mail client taking over hides this page or takes the focus off it.
      var handed = false;
      function note() { handed = true; }
      document.addEventListener("visibilitychange", note);
      window.addEventListener("blur", note);

      setTimeout(function () {
        document.removeEventListener("visibilitychange", note);
        window.removeEventListener("blur", note);
        // Only a handoff we actually saw counts. document.hasFocus() is no use
        // as a precondition: a page can be the thing the reader is looking at
        // and still not hold focus, and treating that as a handoff would mute
        // this net for the very people it exists for.
        if (handed || document.hidden) return;
        copy(address, function (ok) { if (ok) show(); });
      }, HANDOFF_MS);
    });
  });
})();

/* Hero-to-header handoff: as the page scrolls, the hero name shrinks and
   travels into the bar, handing over to the wordmark that sits there. The
   transform is tied to scroll position rather than played as an animation, so
   it runs backwards when the reader scrolls back up.

   Its own block, like the others here: the reveal script returns early under
   reduced motion, and this needs to decide for itself what to do about it. */
(function () {
  var headline = document.querySelector(".headline");
  var navbar = document.querySelector(".navbar");
  var brand = navbar && navbar.querySelector(".nav-brand");
  var menu = navbar && navbar.querySelector(".nav-menu");
  if (!brand) return;

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Above the stacked tier the wordmark is out of the bar's flow, so the links
  // keep the head of the bar until it actually arrives - and wherever it is
  // already there, they have to stand aside or it prints on top of the first
  // one. In the bar's flow - the phone - they are not in its way.
  function shiftFor() {
    if (!menu || getComputedStyle(brand).position !== "absolute") return 0;
    return brand.getBoundingClientRect().width +
      (parseFloat(getComputedStyle(navbar).columnGap) || 24);
  }

  // The mark in its final place, with the room for it already made.
  function park() {
    brand.style.opacity = "1";
    if (!menu) return;
    var shift = shiftFor();
    menu.style.transform = shift ? "translateX(" + shift + "px)" : "";
  }

  // The room beside the mark is its own width, so measuring it before the
  // display face lands books the fallback's width instead - a good deal wider,
  // and never corrected. Everything that places the mark waits for the face,
  // with a timeout in case it never arrives.
  function whenReady(fn) {
    if (!document.fonts || !document.fonts.ready) { fn(); return; }
    var done = false;
    var once = function () { if (!done) { done = true; fn(); } };
    document.fonts.ready.then(once);
    setTimeout(once, 1500);
  }

  // Only the homepage has a hero lockup to hand over. Everywhere else the
  // wordmark is the page's own, and the stylesheet starts it hidden for the
  // handoff - so it has to be shown here or it would never appear.
  if (!headline) {
    whenReady(park);
    var parkTimer;
    addEventListener("resize", function () {
      clearTimeout(parkTimer);
      parkTimer = setTimeout(park, 150);
    });
    return;
  }

  // Nothing moves for a reader who asked for less motion: the wordmark is
  // simply there - in the space the links make for it - and the hero name
  // stays where the layout puts it.
  function settle() {
    park();
    // Back under the bar: nothing is carrying it over any more.
    headline.classList.remove("is-handing-off");
    headline.style.transform = "";
    headline.style.opacity = "";
    [].forEach.call(headline.children, function (w) { w.style.opacity = ""; });
  }

  var geo = null;

  // What the lockup has to end up as wide as. Stacked on a phone it is the
  // first line that carries the landing, so it meets the mark's first word -
  // measured on the mark itself, since the mark is tracked and the hero is not.
  function markWidth(stacked) {
    var full = brand.getBoundingClientRect().width;
    if (!stacked) return full;
    var node = brand.firstChild;
    if (!node || node.nodeType !== 3 || !document.createRange) return full;
    var space = node.data.indexOf(" ");
    if (space < 1) return full;
    var r = document.createRange();
    r.setStart(node, 0);
    r.setEnd(node, space);
    return r.getBoundingClientRect().width || full;
  }

  function measure() {
    headline.style.transform = "none";
    if (menu) menu.style.transform = "";
    var h = headline.getBoundingClientRect();
    var b = brand.getBoundingClientRect();
    var m = menu ? menu.getBoundingClientRect() : null;
    var stacked = getComputedStyle(headline).flexDirection.indexOf("column") === 0;
    // Match the wordmark against one line of the lockup, not the whole block:
    // stacked on a phone it is two lines deep and would scale to half the size.
    var lineH = stacked ? h.height / headline.children.length : h.height;
    var lineW = stacked ? headline.children[0].getBoundingClientRect().width : h.width;
    // The two are the same face but not the same spacing - the mark is tracked
    // for its size - so the landing is judged on the width the reader sees.
    // Matching type size instead would leave the mark a few pixels longer than
    // the name that just became it, which is the one difference the eye catches
    // while the two are crossfading on the same left edge.
    var scale = lineW ? markWidth(stacked) / lineW : 1;
    geo = {
      stacked: stacked,
      docTop: h.top + window.scrollY,
      left: h.left,
      targetLeft: b.left,
      // Line boxes centre their glyphs, so the two sit on the same baseline
      // when their boxes share a centre - not when their tops meet.
      targetTop: b.top + (b.height - lineH * scale) / 2,
      scale: scale,
      // The links move aside by exactly the room the wordmark needs.
      shift: shiftFor(),
      // And, while the name is crossing them, by the room the name needs - so
      // the width of it, where the links rest, and the bar's own gap.
      width: h.width,
      menuLeft: m ? m.left : 0,
      gap: parseFloat(getComputedStyle(navbar).columnGap) || 24,
      // The handoff completes just as the lockup would have left the viewport.
      distance: Math.max(160, h.top + window.scrollY + h.height - navbar.getBoundingClientRect().height)
    };
  }

  function between(v, lo, hi) {
    return Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  }

  function frame() {
    if (!geo) return;
    var p = Math.min(1, Math.max(0, window.scrollY / geo.distance));
    var dx = (geo.targetLeft - geo.left) * p;
    // Interpolating the lockup's position on screen, rather than its offset,
    // holds it in view for the whole journey: left to the offset it outran the
    // page, disappeared above the bar in the middle of the travel and dropped
    // back for the landing. Here it simply shrinks from where it sits into the
    // bar, with the page sliding up behind it.
    var top = geo.docTop + (geo.targetTop - geo.docTop) * p;
    var dy = top - (geo.docTop - window.scrollY);
    // Geometric, not linear: the name ends a sixteenth of the size it starts,
    // and interpolating that straight spends most of the scroll on a change too
    // small to see, then does the visible half in the last few pixels. A power
    // curve gives every pixel of scroll the same proportion of the shrink, so
    // the movement reads as one even thing.
    var s = Math.pow(geo.scale, p);

    headline.style.transform = "translate(" + dx + "px, " + dy + "px) scale(" + s + ")";
    // On that curve equal stretches of scroll are equal ratios of size, so a
    // crossfade placed here is really placed in size: the name begins to go
    // when it is half again the mark, and the mark arrives when it is a third
    // over. Both end together, at the point where they are the same object -
    // which is what makes it a morph rather than a dissolve between two things
    // of different sizes.
    headline.style.opacity = String(1 - between(p, 0.93, 1));

    // Riding over the bar, the name crosses the links on its way in - so they
    // give way to the name, not just to the mark it becomes. Each frame they
    // sit one bar-gap right of wherever its edge now is, which closes as it
    // shrinks and arrives, exactly, at the room the wordmark needs: at the end
    // the name is the mark, so the two demands are the same number. They start
    // giving way only once it is nearly on them, or the gap would open while
    // the name was still well below the bar and stand there empty.
    if (menu && geo.shift) {
      var room = Math.max(geo.shift, geo.left + geo.width * s + geo.gap - geo.menuLeft);
      menu.style.transform = "translateX(" + (room * between(p, 0.50, 0.70)) + "px)";
    }
    brand.style.opacity = String(between(p, 0.94, 1));

    // Two lines cannot become one by transform alone, so on a phone the second
    // line leaves early and the first carries the movement.
    if (geo.stacked && headline.children.length > 1) {
      headline.children[1].style.opacity = String(1 - between(p, 0.12, 0.45));
    }
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { frame(); ticking = false; });
  }

  function start() {
    // The reveal rules put a 700ms transition on anything that reveals, which
    // would lag a transform driven by the scroll wheel.
    headline.style.transition = "none";
    headline.style.willChange = "transform, opacity";
    // Over the bar for as long as the handoff owns the name.
    headline.classList.add("is-handing-off");
    measure();
    frame();
  }

  function stop() {
    headline.style.willChange = "";
    settle();
  }

  // The lockup is sized off the display face, so measuring before it lands
  // would aim at the wrong geometry - and so would the room beside the mark.
  whenReady(reduced.matches ? settle : start);

  addEventListener("scroll", onScroll, { passive: true });

  var resizeTimer;
  addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      // Still no motion for a reader who asked for none - but the room beside
      // the mark is a width, and widths change.
      if (reduced.matches) { park(); return; }
      measure();
      frame();
    }, 150);
  });

  var onPref = function (e) { if (e.matches) { stop(); } else { start(); } };
  if (reduced.addEventListener) reduced.addEventListener("change", onPref);
})();
