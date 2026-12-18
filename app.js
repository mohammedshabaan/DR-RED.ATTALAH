/**
 * Dr. Reda Ali El-Sayed Attalla — Academic Portfolio Interactions
 * Implements responsive popover-to-inline nav, scrollspy, accessible tabs,
 * live publication filtering, and native <dialog> controls.
 */

(function () {
  'use strict';

  /* ========================================================================
     1. Responsive Header Navigation (Popover <-> Inline via ResizeObserver)
     ======================================================================== */
  const header = document.querySelector('.site-header');
  const headerInner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  const menuButton = header?.querySelector('.menu-button');

  if (header && headerInner && menu && menuButton) {
    let lastWidth = header.getBoundingClientRect().width;
    let rafId = 0;

    const updateNavLayout = () => {
      const wasWide = header.classList.contains('is-wide');
      const wasOpen = !wasWide && menu.matches(':popover-open');

      header.classList.add('is-measuring', 'is-wide');
      menu.removeAttribute('popover');

      const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 1;

      if (fitsInline) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
        menuButton.setAttribute('aria-expanded', 'false');
      } else {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasOpen) {
          try {
            menu.showPopover();
          } catch {
            // Ignore if top-layer cannot reopen mid-resize
          }
        }
      }

      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    // Initial measurement once fonts & layout settle
    updateNavLayout();
    if (document.fonts?.ready) {
      document.fonts.ready.then(updateNavLayout);
    }

    const headerObserver = new ResizeObserver((entries) => {
      const currentWidth = entries[0]?.contentRect.width ?? header.getBoundingClientRect().width;
      const isCurrentlyWide = header.classList.contains('is-wide');
      if (isCurrentlyWide || currentWidth > lastWidth) {
        updateNavLayout();
      }
      lastWidth = currentWidth;
    });
    headerObserver.observe(header);

    const menuObserver = new ResizeObserver(() => {
      if (header.classList.contains('is-wide')) {
        updateNavLayout();
      }
    });
    menuObserver.observe(menu);

    menu.addEventListener('toggle', (event) => {
      if (!header.classList.contains('is-wide')) {
        menuButton.setAttribute('aria-expanded', String(event.newState === 'open'));
      }
    });

    // Close narrow popover when navigating to an in-page section
    menu.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#"]');
      if (link && !header.classList.contains('is-wide') && menu.matches(':popover-open')) {
        menu.hidePopover();
      }
    });
  }

  /* ========================================================================
     2. Scrollspy (Native scroll-target-group + IntersectionObserver fallback)
     ======================================================================== */
  const navLinks = Array.from(document.querySelectorAll('#site-menu a[href^="#"]'));
  const observedSections = navLinks
    .map((link) => {
      const id = link.getAttribute('href').slice(1);
      return document.getElementById(id);
    })
    .filter(Boolean);

  if (navLinks.length > 0 && observedSections.length > 0) {
    if (CSS.supports('scroll-target-group: auto')) {
      const syncAriaCurrent = () => {
        const currentLink = document.querySelector('#site-menu a:target-current');
        navLinks.forEach((link) => {
          link.setAttribute('aria-current', link === currentLink ? 'true' : 'false');
        });
      };
      syncAriaCurrent();
      document.addEventListener('scrollend', syncAriaCurrent);
    } else {
      const sectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const activeId = `#${entry.target.id}`;
              navLinks.forEach((link) => {
                const isActive = link.getAttribute('href') === activeId;
                link.classList.toggle('target-current', isActive);
                link.setAttribute('aria-current', String(isActive));
              });
            }
          }
        },
        { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
      );
      observedSections.forEach((section) => sectionObserver.observe(section));
    }
  }

  /* ========================================================================
     3. Accessible Tabs with Find-in-Page (beforematch) & RTL Keyboard Nav
     ======================================================================== */
  const supportsFocusGroup = Object.hasOwn(HTMLElement.prototype, 'focusGroup');

  document.querySelectorAll('.tabs').forEach((tabsRoot) => {
    const tablist = tabsRoot.querySelector('[role="tablist"], [focusgroup]');
    const tabs = Array.from(tabsRoot.querySelectorAll('button[role="tab"]'));
    const panels = Array.from(tabsRoot.querySelectorAll(':scope > .tab-panels > [role="tabpanel"]'));

    if (!tablist || tabs.length === 0 || panels.length === 0) return;

    const selectTab = (targetTab, { focus = false, scrollTab = true } = {}) => {
      const targetId = targetTab.id;
      tabs.forEach((tab) => {
        const isSelected = tab === targetTab;
        tab.setAttribute('aria-selected', String(isSelected));
        tab.toggleAttribute('focusgroupstart', isSelected);
        if (!supportsFocusGroup) {
          tab.tabIndex = isSelected ? 0 : -1;
        }
      });

      panels.forEach((panel) => {
        const isMatch = panel.getAttribute('aria-labelledby') === targetId;
        if (isMatch) {
          panel.removeAttribute('hidden');
          const hasFocusable = panel.querySelector('a, button, input, select, textarea, details, [tabindex]:not([tabindex="-1"])');
          if (!hasFocusable) {
            panel.tabIndex = 0;
          } else {
            panel.removeAttribute('tabindex');
          }
        } else {
          panel.hidden = 'until-found';
          panel.removeAttribute('tabindex');
        }
      });

      if (scrollTab) {
        targetTab.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' });
      }
      if (focus) {
        targetTab.focus();
      }
    };

    // Initialize roving tabindex fallback when focusgroup is unsupported
    if (!supportsFocusGroup) {
      const initial = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
      tabs.forEach((t) => {
        t.tabIndex = t === initial ? 0 : -1;
      });
    }

    tablist.addEventListener('click', (event) => {
      const tab = event.target.closest('button[role="tab"]');
      if (tab && tabs.includes(tab)) {
        selectTab(tab);
      }
    });

    tablist.addEventListener('keydown', (event) => {
      const current = event.target.closest('button[role="tab"]');
      if (!current) return;
      const index = tabs.indexOf(current);
      if (index === -1) return;

      const isRtl = getComputedStyle(tablist).direction === 'rtl';
      const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
      const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

      let nextIndex = -1;
      if (event.key === nextKey) nextIndex = (index + 1) % tabs.length;
      else if (event.key === prevKey) nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;

      if (nextIndex !== -1) {
        event.preventDefault();
        selectTab(tabs[nextIndex], { focus: true });
      }
    });

    // Sync tab selection when browser Find-in-Page reveals a hidden="until-found" panel
    tabsRoot.addEventListener('beforematch', (event) => {
      const matchedPanel = event.target.closest('[role="tabpanel"]');
      if (!matchedPanel) return;
      const tabId = matchedPanel.getAttribute('aria-labelledby');
      const matchingTab = tabs.find((t) => t.id === tabId);
      if (matchingTab) {
        selectTab(matchingTab, { scrollTab: true });
      }
    });
  });

  /* ========================================================================
     4. Publications Search & Language Filter
     ======================================================================== */
  const pubSearchInput = document.getElementById('pub-search');
  const pubFilterButtons = Array.from(document.querySelectorAll('.filter-pill[data-pub-filter]'));
  const pubCards = Array.from(document.querySelectorAll('.pub-card[data-pub-lang]'));
  const pubStatus = document.getElementById('pub-status');
  const pubEmpty = document.getElementById('pub-empty');

  if (pubSearchInput && pubCards.length > 0) {
    let activeFilter = 'all';

    const applyPubFilters = () => {
      const query = pubSearchInput.value.trim().toLowerCase();
      let visibleCount = 0;

      pubCards.forEach((card) => {
        const lang = card.dataset.pubLang || '';
        const text = card.textContent.toLowerCase();
        const matchesFilter = activeFilter === 'all' || lang === activeFilter;
        const matchesQuery = !query || text.includes(query);
        const show = matchesFilter && matchesQuery;

        card.hidden = !show;
        if (show) visibleCount += 1;
      });

      if (pubEmpty) {
        pubEmpty.hidden = visibleCount > 0;
      }
      if (pubStatus) {
        pubStatus.textContent = `يتم عرض ${visibleCount} من أصل ${pubCards.length} بحثاً علمياً منشوراً`;
      }
    };

    pubSearchInput.addEventListener('input', applyPubFilters);

    pubFilterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.pubFilter || 'all';
        pubFilterButtons.forEach((other) => {
          other.setAttribute('aria-pressed', String(other === btn));
        });
        applyPubFilters();
      });
    });
  }

  /* ========================================================================
     5. Native <dialog> Modal for Featured Research Paper Abstract
     ======================================================================== */
  const paperDialog = document.getElementById('paper-dialog');
  const openPaperBtn = document.getElementById('open-paper-dialog');

  if (paperDialog && openPaperBtn) {
    openPaperBtn.addEventListener('click', () => {
      paperDialog.showModal();
    });
  }
  /* ========================================================================
     6. Responsive Tables: label each cell so rows can stack as cards on phones
     ======================================================================== */
  document.querySelectorAll('.data-table').forEach((table) => {
    const labels = Array.from(table.querySelectorAll('thead th'), (th) => th.textContent.trim());
    table.setAttribute('role', 'table');
    table.querySelectorAll('thead, tbody').forEach((group) => group.setAttribute('role', 'rowgroup'));
    table.querySelectorAll('th').forEach((th) => th.setAttribute('role', 'columnheader'));
    table.querySelectorAll('tr').forEach((row) => {
      row.setAttribute('role', 'row');
      Array.from(row.querySelectorAll('td')).forEach((cell, i) => {
        cell.setAttribute('role', 'cell');
        if (labels[i]) cell.dataset.label = labels[i];
      });
    });
  });

  /* ========================================================================
     7. Visitor gift: Arabic/Latin name -> hieroglyphic cartouche (canvas PNG)
     ======================================================================== */
  const giftForm = document.getElementById('gift-form');
  if (giftForm) {
    const nameInput = document.getElementById('gift-name');
    const canvas = document.getElementById('gift-canvas');
    const preview = document.getElementById('gift-preview');
    const glyphLine = document.getElementById('gift-glyphs');
    const translitEl = document.getElementById('gift-translit');
    const statusEl = document.getElementById('gift-status');
    const downloadBtn = document.getElementById('gift-download');
    const flipBtn = document.getElementById('gift-flip');
    const copyBtn = document.getElementById('gift-copy');
    const ctx = canvas.getContext('2d');

    const FONT = '"Noto Sans Egyptian Hieroglyphs"';
    const SAMPLE = 'مصر';
    const MAX_SIGNS = 14;

    // Uniliteral signs (Unicode Egyptian Hieroglyphs block)
    const SIGNS = {
      A: 0x1313F, i: 0x131CB, y: 0x131CC, a: 0x1309D, w: 0x13171, b: 0x130C0,
      p: 0x132AA, f: 0x13191, m: 0x13153, n: 0x13216, r: 0x1308B, h: 0x13254,
      H: 0x1339B, x: 0x1340D, X: 0x13121, s: 0x132F4, S: 0x13219, q: 0x1320E,
      k: 0x133A1, g: 0x133BC, t: 0x133CF, T: 0x1337F, d: 0x130A7, D: 0x13193
    };
    const SHOW = {
      A: 'ꜣ', i: 'j', y: 'y', a: 'ʿ', w: 'w', b: 'b', p: 'p', f: 'f', m: 'm', n: 'n',
      r: 'r', h: 'h', H: 'ḥ', x: 'ḫ', X: 'ẖ', s: 's', S: 'š', q: 'q', k: 'k', g: 'g',
      t: 't', T: 'ṯ', d: 'd', D: 'ḏ'
    };
    const AR = {
      'ا': 'A', 'أ': 'A', 'إ': 'A', 'آ': 'A', 'ٱ': 'A', 'ء': 'A', 'ب': 'b', 'ت': 't', 'ث': 'T',
      'ج': 'g', 'ح': 'H', 'خ': 'x', 'د': 'd', 'ذ': 'D', 'ر': 'r', 'ز': 's', 'س': 's', 'ش': 'S',
      'ص': 's', 'ض': 'd', 'ط': 'T', 'ظ': 'D', 'ع': 'a', 'غ': 'g', 'ف': 'f', 'ق': 'q', 'ك': 'k',
      'ل': 'r', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ؤ': 'w', 'ي': 'y', 'ى': 'y', 'ئ': 'y', 'ة': 't'
    };
    const LAT = {
      a: 'A', b: 'b', c: 'k', d: 'd', e: 'i', f: 'f', g: 'g', h: 'h', i: 'i', j: 'g', k: 'k',
      l: 'r', m: 'm', n: 'n', o: 'w', p: 'p', q: 'q', r: 'r', s: 's', t: 't', u: 'w', v: 'f',
      w: 'w', x: 'ks', y: 'y', z: 's'
    };
    const DIGRAPH = { sh: 'S', kh: 'x', ch: 'T', th: 'T', gh: 'g' };

    const transliterate = (raw) => {
      const text = raw.normalize('NFC').replace(/[\u064B-\u065F\u0670\u0640]/g, '').toLowerCase();
      const keys = [];
      for (let i = 0; i < text.length; i += 1) {
        const pair = text.slice(i, i + 2);
        if (DIGRAPH[pair]) {
          keys.push(DIGRAPH[pair]);
          i += 1;
        } else if (AR[text[i]]) {
          keys.push(...AR[text[i]]);
        } else if (LAT[text[i]]) {
          keys.push(...LAT[text[i]]);
        }
      }
      return keys.slice(0, MAX_SIGNS);
    };

    let ltr = false; // false: first letter on the right (Arabic reading direction)
    let fontsReady = false;

    const drawCartouche = (keys, label) => {
      const glyphs = keys.map((k) => String.fromCodePoint(SIGNS[k]));
      const n = glyphs.length;
      const size = 150;
      const gap = 18;
      const innerW = n * size + (n - 1) * gap;
      const cartH = 260;
      const cartW = innerW + 190;
      const W = Math.max(cartW + 240, 900);
      const H = 500;
      const scale = 2;

      canvas.width = W * scale;
      canvas.height = H * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#f6ead0');
      bg.addColorStop(1, '#e8d2a2');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = '#8a5a14';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, 36, W - 72, H - 72);

      const cx = (W - cartW) / 2;
      const cy = 90;
      const r = cartH / 2;

      ctx.beginPath();
      ctx.moveTo(cx + r, cy);
      ctx.lineTo(cx + cartW - r, cy);
      ctx.arc(cx + cartW - r, cy + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(cx + r, cy + cartH);
      ctx.arc(cx + r, cy + r, r, Math.PI / 2, Math.PI * 1.5);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#5b3a0e';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = '#d4a53f';
      ctx.lineWidth = 3;
      ctx.stroke();

      // End bar: on the side where the name ends
      const barX = ltr ? cx + cartW - 44 : cx + 44;
      ctx.beginPath();
      ctx.moveTo(barX, cy + 40);
      ctx.lineTo(barX, cy + cartH - 40);
      ctx.strokeStyle = '#5b3a0e';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = '#d4a53f';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.font = `${size}px ${FONT}, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#16486b';
      const shift = ltr ? -20 : 20;
      const startX = ltr
        ? cx + (cartW - innerW) / 2 + size / 2 + shift
        : cx + cartW - (cartW - innerW) / 2 - size / 2 + shift;
      glyphs.forEach((glyph, i) => {
        const x = startX + (ltr ? 1 : -1) * i * (size + gap);
        ctx.fillText(glyph, x, cy + cartH / 2 + 6);
      });

      ctx.fillStyle = '#17202a';
      ctx.font = '700 34px Cairo, sans-serif';
      ctx.fillText(label, W / 2, cy + cartH + 62);
      ctx.fillStyle = '#5b3a0e';
      ctx.font = '600 22px Cairo, sans-serif';
      ctx.fillText('هدية من د. رضا علي السيد عطا الله — جامعة الأقصر', W / 2, cy + cartH + 108);
    };

    const currentKeys = () => transliterate(nameInput.value.trim());

    const render = () => {
      const typed = nameInput.value.trim();
      const keys = typed ? currentKeys() : transliterate(SAMPLE);
      const label = typed || SAMPLE;
      const hasName = typed && keys.length > 0;

      glyphLine.textContent = keys.map((k) => String.fromCodePoint(SIGNS[k])).join('');
      translitEl.textContent = keys.map((k) => SHOW[k]).join(' · ');
      downloadBtn.disabled = !hasName;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `خرطوشة فرعونية باسم ${label}`);
      if (typed && !keys.length) {
        statusEl.textContent = 'لم أجد حروفاً عربية أو إنجليزية في الاسم. جرّب كتابته بحروف أخرى.';
      } else if (statusEl.dataset.kind !== 'done') {
        statusEl.textContent = '';
      }
      drawCartouche(keys, label);
    };

    const ensureFonts = async () => {
      try {
        const sample = Object.values(SIGNS).map((c) => String.fromCodePoint(c)).join('');
        await Promise.all([
          document.fonts.load(`150px ${FONT}`, sample),
          document.fonts.load('700 34px Cairo', 'ابت'),
          document.fonts.load('600 22px Cairo', 'ابت')
        ]);
        fontsReady = document.fonts.check(`150px ${FONT}`, sample);
      } catch {
        fontsReady = false;
      }
      if (!fontsReady) {
        statusEl.textContent = 'تعذّر تحميل خط الهيروغليفية. تحقق من الاتصال بالإنترنت ثم أعد تحميل الصفحة.';
      }
      render();
    };

    const download = () => {
      if (!currentKeys().length) {
        nameInput.focus();
        return;
      }
      if (!fontsReady) {
        statusEl.textContent = 'خط الهيروغليفية لم يُحمَّل بعد، حاول بعد لحظات.';
        return;
      }
      render();
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `cartouche-${currentKeys().map((k) => SHOW[k]).join('').replace(/[^a-z]/gi, '') || 'name'}.png`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        statusEl.dataset.kind = 'done';
        statusEl.textContent = 'تم تجهيز الخرطوشة وبدأ التحميل. شكراً لزيارتك!';
      }, 'image/png');
    };

    let rafPending = 0;
    nameInput.addEventListener('input', () => {
      statusEl.dataset.kind = '';
      cancelAnimationFrame(rafPending);
      rafPending = requestAnimationFrame(render);
    });
    giftForm.addEventListener('submit', (event) => event.preventDefault());
    nameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        download();
      }
    });
    downloadBtn.addEventListener('click', download);
    preview.addEventListener('click', download);
    flipBtn.addEventListener('click', () => {
      ltr = !ltr;
      flipBtn.setAttribute('aria-pressed', String(ltr));
      flipBtn.textContent = ltr ? 'اتجاه الكتابة: من اليسار' : 'اتجاه الكتابة: من اليمين';
      render();
    });
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(glyphLine.textContent);
        statusEl.dataset.kind = 'done';
        statusEl.textContent = 'تم نسخ الرموز الهيروغليفية.';
      } catch {
        statusEl.textContent = 'تعذّر النسخ تلقائياً، حدد الرموز وانسخها يدوياً.';
      }
    });

    render();
    ensureFonts();
  }

  /* ========================================================================
     8. Site assistant: rule-based guide anchored to the hero portrait
     ======================================================================== */
  const assistant = document.getElementById('assistant');
  if (assistant) {
    const toggle = assistant.querySelector('.assistant-avatar');
    const bubble = document.getElementById('assistant-bubble');
    const textEl = document.getElementById('assistant-text');
    const form = document.getElementById('assistant-form');
    const input = document.getElementById('assistant-input');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fold = (s) => s
      .normalize('NFC')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .toLowerCase();

    const ROUTES = [
      { id: 'gift', words: ['هديه', 'اسم', 'خرطوش', 'هيروغليف', 'فرعون', 'gift', 'cartouche', 'hieroglyph'], say: 'هديتك جاهزة: اكتب اسمك وسأحوّله إلى خرطوشة هيروغليفية.' },
      { id: 'publications', words: ['بحث', 'ابحاث', 'نشر', 'مجله', 'paper', 'publication'], say: 'هذه قائمة الأبحاث، ويمكنك البحث فيها وتصفيتها حسب اللغة.' },
      { id: 'teaching', words: ['تدريس', 'مقرر', 'ماجستير', 'دكتوراه', 'اشراف', 'رساله', 'رسائل'], say: 'هنا التدريس والإشراف على الرسائل العلمية.' },
      { id: 'conferences', words: ['مؤتمر', 'تدريب', 'دوره', 'ورشه'], say: 'هذه المؤتمرات والتدريب والتعاون الدولي.' },
      { id: 'community', words: ['جايزه', 'جوايز', 'جائزه', 'جوائز', 'حرف', 'مجتمع', 'اعلام', 'تلفزيون'], say: 'هنا الجوائز والمبادرات المجتمعية والحضور الإعلامي.' },
      { id: 'contact', words: ['تواصل', 'بريد', 'ايميل', 'هاتف', 'تليفون', 'عنوان', 'contact', 'email'], say: 'هذه بيانات التواصل الرسمية.' },
      { id: 'career', words: ['موهل', 'سيره', 'وظيف', 'درجه', 'cv', 'career'], say: 'هنا المؤهلات والتدرج الوظيفي، والسيرة الذاتية الكاملة متاحة للتحميل من أعلى الصفحة.' },
      { id: 'about', words: ['منصب', 'نبذه', 'لجنه', 'جوده', 'about'], say: 'هذه النبذة والمناصب الحالية.' }
    ];

    const goTo = (id) => {
      const section = document.getElementById(id);
      if (!section) return;
      section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      section.focus({ preventScroll: true });
      if (id === 'gift') {
        setTimeout(() => document.getElementById('gift-name')?.focus({ preventScroll: true }), reduceMotion ? 0 : 450);
      }
    };

    toggle.addEventListener('click', () => {
      const open = bubble.hidden;
      bubble.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const query = fold(input.value.trim());
      if (!query) {
        input.focus();
        return;
      }
      const route = ROUTES.find((r) => r.words.some((w) => query.includes(fold(w))));
      if (route) {
        textEl.textContent = route.say;
        goTo(route.id);
      } else {
        textEl.textContent = 'لم أفهم سؤالك تماماً. جرّب كلمة مثل: أبحاث، تدريس، مؤتمرات، جوائز، تواصل، أو هدية.';
      }
    });

    assistant.querySelectorAll('.assistant-chips a').forEach((chip) => {
      chip.addEventListener('click', (event) => {
        const id = chip.getAttribute('href').slice(1);
        const route = ROUTES.find((r) => r.id === id);
        event.preventDefault();
        if (route) textEl.textContent = route.say;
        goTo(id);
      });
    });
  }
})();
