// 《與脈》UI/UX Pro Max 升級版互動與渲染腳本

(function () {
  "use strict";

  const VALID_PAGES = ["story", "characters", "works"];
  const ACT_MOODS = ["paper", "cave", "sanctuary", "rebirth"];
  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");

  let currentPage = "story";
  let currentCharId = SITE_DATA.characters[0].id;
  let currentDossierTab = "profile";
  let currentTalismanId = SITE_DATA.characters[0].id;
  let lenisInstance = null;
  let act1Timeline = null;
  const sceneTrackMap = new Map();
  let stopAutoScrollFn = null;
  let playWorksIntroScrollFn = null;
  let resetPortalStateFn = null;
  let playCloudWindTransitionFn = null;
  let jumpToStoryPageFn = null;
  let hasPlayedWorksIntro = false;
  let inkSlatsInstance = null;

  // 五位守護神專屬水墨 MicroSlats 墨色與波光配色
  const CHAR_INK_THEMES = {
    central: { color: "#24423F", glintColor: "#5C9B94" },
    snow: { color: "#2D6867", glintColor: "#86C5C2" },
    alishan: { color: "#3B5E45", glintColor: "#9EB88C" },
    yushan: { color: "#4B5D63", glintColor: "#9AB4BE" },
    coastal: { color: "#8C3D30", glintColor: "#D68A6B" }
  };

  // ==================== 頁面路由與無障礙切換 ====================
  function switchPage(pageId, options = { scrollTop: true, updateHash: true, moveFocus: false }) {
    const target = VALID_PAGES.includes(pageId) ? pageId : "story";
    currentPage = target;

    // 任意主動切換頁面時清理殘留的穿梭過場與自動撥雲補間，避免狀態鎖死或把新頁面捲走
    if (!options.preservePortal && typeof resetPortalStateFn === "function") {
      resetPortalStateFn();
    }

    document.querySelectorAll(".page-view").forEach((section) => {
      const isTarget = section.id === `page-${target}`;
      section.classList.toggle("is-active", isTarget);
    });

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const isTarget = btn.dataset.nav === target;
      btn.classList.toggle("is-active", isTarget);
      if (isTarget) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    if (options.updateHash && window.location.hash !== `#${target}`) {
      try {
        history.replaceState(null, "", `#${target}`);
      } catch (_) {}
    }

    if (options.scrollTop) {
      if (lenisInstance) {
        lenisInstance.scrollTo(0, { immediate: true, force: true });
      } else {
        window.scrollTo({
          top: 0,
          behavior: REDUCED_MOTION.matches ? "auto" : "smooth"
        });
      }
    }

    if (lenisInstance && typeof lenisInstance.resize === "function") {
      lenisInstance.resize();
    }

    if (target === "story" && !options.skipDeferredRefresh && typeof ScrollTrigger !== "undefined") {
      requestAnimationFrame(() => {
        if (lenisInstance && typeof lenisInstance.resize === "function") {
          lenisInstance.resize();
        }
        ScrollTrigger.refresh();
      });
    }

    const autoScrollDock = document.getElementById("autoscroll-dock");
    if (autoScrollDock) {
      autoScrollDock.classList.toggle("is-visible", target === "story");
    }
    if (target !== "story" && typeof stopAutoScrollFn === "function") {
      stopAutoScrollFn();
    }
    if (target === "works" && !hasPlayedWorksIntro && typeof playWorksIntroScrollFn === "function") {
      hasPlayedWorksIntro = true;
      setTimeout(() => playWorksIntroScrollFn(), 180);
    }
    if (inkSlatsInstance) {
      inkSlatsInstance.setActive(target === "characters");
      if (target === "characters") {
        const theme = CHAR_INK_THEMES[currentCharId] || CHAR_INK_THEMES.central;
        inkSlatsInstance.setTheme({ ...theme, replayIntro: true });
      }
    }

    if (options.moveFocus) {
      const mainEl = document.getElementById("app-main");
      if (mainEl) mainEl.focus({ preventScroll: true });
    }
  }

  function initNavigation() {
    document.addEventListener("click", (e) => {
      const navTrigger = e.target.closest("[data-nav]");
      if (!navTrigger) return;
      e.preventDefault();
      switchPage(navTrigger.dataset.nav, {
        scrollTop: true,
        updateHash: true,
        moveFocus: true
      });
    });

    window.addEventListener("hashchange", () => {
      const hashPage = window.location.hash.replace("#", "");
      if (VALID_PAGES.includes(hashPage) && hashPage !== currentPage) {
        switchPage(hashPage, { scrollTop: true, updateHash: false, moveFocus: false });
      }
    });

    const initialHash = window.location.hash.replace("#", "");
    switchPage(VALID_PAGES.includes(initialHash) ? initialHash : "story", {
      scrollTop: false,
      updateHash: false,
      moveFocus: false
    });
  }

  // ==================== 頁面一：故事頁渲染 ====================
  function getSceneTheme(pageNum) {
    const n = Number(pageNum);
    if (n >= 4 && n <= 6) return "warm";
    if (n >= 7 && n <= 9) return "light";
    return "cool";
  }

  function getSceneMotifSVG(motif) {
    switch (motif) {
      case "storm":
      case "fissure":
      case "erosion":
        return `
          <svg class="scene-visual-svg" viewBox="0 0 400 250" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,250 L0,160 L90,90 L160,150 L250,70 L340,145 L400,110 L400,250 Z" fill="rgba(0,0,0,0.32)" />
            <path d="M180,20 L165,85 L190,115 L170,190" stroke="rgba(250,248,245,0.52)" stroke-width="2" fill="none" />
            <path d="M290,35 L278,95 L298,135" stroke="rgba(250,248,245,0.36)" stroke-width="1.5" fill="none" />
          </svg>`;
      case "sanctuary":
      case "talisman":
      case "dawn":
        return `
          <svg class="scene-visual-svg" viewBox="0 0 400 250" preserveAspectRatio="none" aria-hidden="true">
            <circle cx="200" cy="115" r="76" fill="none" stroke="rgba(43,75,72,0.2)" stroke-width="1.5" />
            <circle cx="200" cy="115" r="46" fill="rgba(164,75,59,0.12)" />
            <polygon points="200,72 238,100 224,144 176,144 162,100" fill="none" stroke="rgba(164,75,59,0.55)" stroke-width="2" />
          </svg>`;
      default:
        return `
          <svg class="scene-visual-svg" viewBox="0 0 400 250" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,250 L0,175 Q110,95 210,160 T400,120 L400,250 Z" fill="rgba(250,248,245,0.14)" />
            <path d="M0,250 L0,205 Q130,145 260,195 T400,165 L400,250 Z" fill="rgba(26,47,45,0.34)" />
            <circle cx="310" cy="65" r="28" fill="rgba(250,248,245,0.16)" />
          </svg>`;
    }
  }

  function renderStoryPage() {
    const actNavList = document.getElementById("act-nav-list");
    const actsContainer = document.getElementById("story-acts-container");
    const ecoGrid = document.getElementById("eco-cases-grid");

    actNavList.innerHTML = SITE_DATA.storyActs
      .map(
        (act, idx) => `
        <button type="button" class="act-jump-btn ${idx === 0 ? "is-current" : ""}" data-act-target="${act.id}">
          <span class="act-roman" aria-hidden="true">${act.roman}</span>
          <span>${act.title}</span>
        </button>`
      )
      .join("");

    actNavList.addEventListener("click", (e) => {
      const btn = e.target.closest(".act-jump-btn");
      if (!btn) return;
      const actId = btn.dataset.actTarget;
      const el = document.getElementById(actId);
      if (el) {
        if (lenisInstance) {
          lenisInstance.scrollTo(el, { duration: 1.0 });
        } else {
          el.scrollIntoView({ behavior: REDUCED_MOTION.matches ? "auto" : "smooth" });
        }
      }
    });

    function buildChapterSceneFxMarkup(page) {
      switch (page) {
        case "03":
          return `
            <div class="scene-fx-layer" aria-hidden="true">
              <div class="fx-s3-lantern"></div>
              <div class="fx-s3-tunnel-vignette"></div>
            </div>`;
        case "04":
          return `
            <div class="scene-fx-layer" aria-hidden="true">
              <div class="fx-s4-lantern-mask"></div>
              <div class="fx-s4-candle-warmth"></div>
              <div class="fx-s4-lantern-glow"></div>
              <span class="fx-s4-hint" id="fx-s4-hint">移動滑鼠・提燈探照岩壁五脈</span>
            </div>`;
        case "05":
          return `
            <div class="scene-fx-layer" aria-hidden="true">
              <div class="fx-s5-lightning"></div>
            </div>`;
        case "06":
        case "07":
        case "08":
        case "09":
        case "10":
        case "11":
          // 第 06、07、08、09、10、11 幕皆採「四層 3D 前後圖層拆分」直接內建於 .chapter-scene-zoom 夾住角色去背前景圖層
          return "";
        case "12":
          return `
            <div class="scene-fx-layer" aria-hidden="true">
              <div class="fx-s12-komorebi"></div>
            </div>`;
        default:
          return "";
      }
    }

    function buildDepthSplitLayers(scene) {
      const baseImg = `
                  <img
                    src="${scene.image}"
                    alt="鱗頁 ${scene.page}：${scene.title}"
                    class="parallax-layer chapter-scene-img"
                    loading="lazy"
                    decoding="async"
                  />`;
      switch (scene.page) {
        case "06":
          return `
                <div class="chapter-scene-zoom">${baseImg}
                  <div class="fx-depth-layer fx-depth-back" aria-hidden="true">
                    <div class="fx-s6-storm-pulse"></div>
                    <div class="fx-s6-vortex-glow"></div>
                    <div class="fx-s6-sunwheel"></div>
                    <div class="fx-s6-halo"></div>
                    <div class="fx-s6-shockwave"></div>
                    <div class="fx-s6-shockwave is-delay"></div>
                    <canvas class="fx-depth-canvas" id="fx-s6-back-canvas"></canvas>
                  </div>
                  <img src="scene/scene-6/guardians_cutout.png" alt="" class="parallax-layer chapter-scene-img scene-fg-cutout" loading="lazy" decoding="async" aria-hidden="true" />
                  <div class="fx-depth-layer fx-depth-front" aria-hidden="true">
                    <canvas class="fx-depth-canvas" id="fx-s6-front-canvas"></canvas>
                  </div>
                </div>`;
        case "07":
          return `
                <div class="chapter-scene-zoom">${baseImg}
                  <div class="fx-depth-layer fx-depth-back fx-s7-back" aria-hidden="true">
                    <div class="fx-s7-ripple"></div>
                    <div class="fx-s7-ripple is-ring-2"></div>
                    <div class="fx-s7-ripple is-ring-3"></div>
                    <canvas class="fx-depth-canvas" id="fx-s7-back-canvas"></canvas>
                  </div>
                  <img src="scene/scene-7/hunter_cutout.png" alt="" class="parallax-layer chapter-scene-img scene-fg-cutout" loading="lazy" decoding="async" aria-hidden="true" />
                  <div class="fx-depth-layer fx-depth-front fx-s7-front" aria-hidden="true">
                    <div class="fx-s7-ripple"></div>
                    <div class="fx-s7-ripple is-ring-2"></div>
                    <div class="fx-s7-ripple is-ring-3"></div>
                    <canvas class="fx-depth-canvas" id="fx-s7-front-canvas"></canvas>
                  </div>
                </div>`;
        case "08":
          return `
                <div class="chapter-scene-zoom">${baseImg}
                  <div class="fx-depth-layer fx-depth-back" aria-hidden="true">
                    <div class="fx-s8-godrays"></div>
                    <canvas class="fx-depth-canvas" id="fx-s8-back-canvas"></canvas>
                  </div>
                  <img src="scene/scene-8/guardians_cutout.png" alt="" class="parallax-layer chapter-scene-img scene-fg-cutout" loading="lazy" decoding="async" aria-hidden="true" />
                  <div class="fx-depth-layer fx-depth-front" aria-hidden="true">
                    <div class="fx-s8-talisman-aura"></div>
                  </div>
                </div>`;
        case "09":
          return `
                <div class="chapter-scene-zoom">${baseImg}
                  <div class="fx-depth-layer fx-depth-back" aria-hidden="true">
                    <div class="fx-s9-sunbeam"></div>
                  </div>
                  <img src="scene/scene-9/hand_cutout.png" alt="" class="parallax-layer chapter-scene-img scene-fg-cutout" loading="lazy" decoding="async" aria-hidden="true" />
                </div>`;
        case "10":
          return `
                <div class="chapter-scene-zoom">${baseImg}
                  <div class="fx-depth-layer fx-depth-back" aria-hidden="true">
                    <img src="scene/scene-10/campfire_anim.webp" alt="" class="fx-s10-campfire-anim" loading="lazy" decoding="async" />
                    <div class="fx-s10-firelight"></div>
                    <div class="fx-s10-moon"></div>
                    <canvas class="fx-depth-canvas" id="fx-s10-back-canvas"></canvas>
                  </div>
                  <img src="scene/scene-10/hunter_fg_cutout.png" alt="" class="parallax-layer chapter-scene-img scene-fg-cutout" loading="lazy" decoding="async" aria-hidden="true" />
                </div>`;
        case "11":
          return `
                <div class="chapter-scene-zoom">${baseImg}
                  <div class="fx-depth-layer fx-depth-back" aria-hidden="true">
                    <img src="scene/scene-1/clouds-hd/cloud_natural_large_1.png" alt="" class="fx-s11-cloud fx-s11-cloud-left" />
                    <img src="scene/scene-1/clouds-hd/cloud_natural_large_4.png" alt="" class="fx-s11-cloud fx-s11-cloud-right" />
                    <canvas class="fx-depth-canvas" id="fx-s11-back-canvas"></canvas>
                  </div>
                  <img src="scene/scene-11/cliff_hunter_cutout.png" alt="" class="parallax-layer chapter-scene-img scene-fg-cutout" loading="lazy" decoding="async" aria-hidden="true" />
                </div>`;
        default:
          return baseImg;
      }
    }

    // 渲染第二幕至第四幕（鱗頁 03 — 12）：全面比照第一、二幕全螢幕黏性互動視差長卷呈現，並為每幕注入專屬光影與粒子特效層
    actsContainer.innerHTML = SITE_DATA.storyActs
      .slice(1)
      .map(
        (act) => `
        <section
          class="scene-track scene-track-chapter story-act-band"
          id="${act.id}"
          data-act-mood="scrolly"
          style="--scene-count:${act.scenes.length};"
          aria-label="${act.roman}・${act.title}（${act.range}）"
        >
          <div class="sticky-camera">
            ${act.scenes
              .map(
                (scene, sIdx) => `
              <div
                class="scene-group chapter-scene-group ${sIdx === 0 ? "is-first-scene" : ""}"
                id="scene-${scene.page}"
                data-chapter-scene="${scene.page}"
                style="--scene-idx:${sIdx};"
              >
                <div class="chapter-scene-stage">${buildDepthSplitLayers(scene)}
                </div>
                ${buildChapterSceneFxMarkup(scene.page)}
                <div class="scrolly-text-block chapter-scene-fallback-text">
                  <span class="scrolly-eyebrow">${act.roman}・${act.title.split("・")[0]}｜龍鱗裝 第 ${scene.page} / 12 頁</span>
                  <h2>${scene.title}</h2>
                  <p>${scene.plot}</p>
                  <span class="scrolly-science-pill">${scene.scienceTag}・${scene.scienceDetail}</span>
                </div>
              </div>`
              )
              .join("")}

            <canvas class="chapter-fx-canvas" data-chapter-canvas="${act.id}" aria-hidden="true"></canvas>

            ${
              act.id === "act-2"
                ? `<div class="fx-act2-cave-rush" id="fx-act2-cave-rush" aria-hidden="true"></div>`
                : ""
            }

            ${
              act.id === "act-3"
                ? `
              <div class="fx-act3-white-flash" id="fx-act3-white-flash" aria-hidden="true"></div>
              <div class="fx-s9-interactive" id="fx-s9-interactive">
                <span class="fx-s9-ripple-burst" aria-hidden="true"></span>
                <button
                  type="button"
                  class="fx-s9-talisman-btn"
                  id="btn-s9-talisman"
                  aria-expanded="false"
                  aria-label="點擊掌心護身符展開山林修復智慧"
                >
                  <span class="fx-s9-btn-label" id="s9-talisman-label">點擊護身符・展開智慧</span>
                </button>
                <div class="fx-s9-wisdom-tags" aria-hidden="true">
                  <div class="fx-s9-wisdom-chip chip-1">
                    <strong>深根原生植栽</strong>
                    <span>以在地耐候深根樹種穩固崩塌邊坡，重建山林水土涵養力。</span>
                  </div>
                  <div class="fx-s9-wisdom-chip chip-2">
                    <strong>無框架生態工法</strong>
                    <span>借鏡阿里山台 18 線，就地取材再利用土石並結合坡面植生。</span>
                  </div>
                  <div class="fx-s9-wisdom-chip chip-3">
                    <strong>低度開發手作步道</strong>
                    <span>以木石階、排水疏導順應山勢，減少踏蝕與水泥量體。</span>
                  </div>
                </div>
              </div>`
                : ""
            }

            <div class="scrolly-text-container">
              ${act.scenes
                .map(
                  (scene, sIdx) => `
                <div
                  class="scrolly-text-block ${sIdx % 2 === 1 ? "scrolly-text-right" : ""}"
                  id="chapter-text-${scene.page}"
                  data-chapter-text="${scene.page}"
                >
                  <span class="scrolly-eyebrow">${act.roman}・${act.title.split("・")[0]}｜龍鱗裝 第 ${scene.page} / 12 頁</span>
                  <h2>${scene.title}</h2>
                  <p>${scene.plot}</p>
                  <span class="scrolly-science-pill">${scene.scienceTag}・${scene.scienceDetail}</span>
                </div>`
                )
                .join("")}
            </div>
          </div>
        </section>`
      )
      .join("");

    ecoGrid.innerHTML = SITE_DATA.ecoCases
      .map(
        (item) => `
        <article class="eco-card">
          <div class="eco-card-top">
            <span class="eco-event-badge">${item.event}</span>
            <h3 class="eco-mtn">${item.mountain}</h3>
          </div>
          <p class="eco-impact">${item.impact}</p>
          <div class="eco-solution-box">
            <p class="eco-method-title">生態修復・${item.method}</p>
            <p class="eco-solution">${item.solution}</p>
          </div>
        </article>`
      )
      .join("");

    const startBtn = document.getElementById("btn-start-scroll");
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        const firstAct = document.getElementById("act-1");
        if (firstAct) {
          firstAct.scrollIntoView({ behavior: REDUCED_MOTION.matches ? "auto" : "smooth" });
        }
      });
    }

    initStoryObservers();
    initHeroParallax();
  }

  function initStoryObservers() {
    const spreads = document.querySelectorAll(".scene-spread");
    if ("IntersectionObserver" in window && !REDUCED_MOTION.matches) {
      const revealObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12 }
      );
      spreads.forEach((s) => revealObs.observe(s));

      const actObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.id;
              document.querySelectorAll(".act-jump-btn").forEach((btn) => {
                btn.classList.toggle("is-current", btn.dataset.actTarget === id);
              });
            }
          });
        },
        { rootMargin: "-28% 0px -58% 0px" }
      );
      document.querySelectorAll(".story-act-band").forEach((a) => actObs.observe(a));
    } else {
      spreads.forEach((s) => s.classList.add("is-visible"));
    }
  }

  function initHeroParallax() {
    const layers = document.querySelectorAll("[data-parallax]");
    if (!layers.length) return;
    let ticking = false;

    window.addEventListener(
      "scroll",
      () => {
        if (currentPage !== "story" || ticking || REDUCED_MOTION.matches) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          const y = window.scrollY;
          if (y < 920) {
            layers.forEach((layer) => {
              const speed = parseFloat(layer.dataset.parallax) || 0.15;
              layer.style.transform = `translate3d(0, ${y * speed}px, 0)`;
            });
          }
          ticking = false;
        });
      },
      { passive: true }
    );
  }

  // ==================== 頁面二：角色介紹（全幅畫廊） ====================
  function renderCharactersPage() {
    const tabsEl = document.getElementById("char-tabs");
    const barsEl = document.getElementById("altitude-bars");
    const maxHeight = Math.max(...SITE_DATA.characters.map((c) => c.height));

    tabsEl.innerHTML = SITE_DATA.characters
      .map(
        (char) => `
        <button
          type="button"
          class="char-tab-btn ${char.id === currentCharId ? "is-active" : ""}"
          role="tab"
          aria-selected="${char.id === currentCharId}"
          tabindex="${char.id === currentCharId ? "0" : "-1"}"
          data-char-id="${char.id}"
        >
          <span class="char-tab-thumb" aria-hidden="true">
            <img src="${char.image}" alt="" loading="lazy" />
          </span>
          <span class="char-tab-meta">
            <span class="char-tab-name">${char.name}</span>
            <span class="char-tab-height">${char.heightLabel}</span>
          </span>
        </button>`
      )
      .join("");

    barsEl.innerHTML = SITE_DATA.characters
      .map((char) => {
        const pct = Math.max(36, Math.round((char.height / maxHeight) * 100));
        return `
          <button
            type="button"
            class="alt-peak-btn ${char.id === currentCharId ? "is-active" : ""}"
            data-char-id="${char.id}"
            aria-label="切換至${char.name}，最高海拔 ${char.heightLabel}"
          >
            <span class="alt-peak-val">${char.height.toLocaleString()}m</span>
            <span class="alt-peak-stage" aria-hidden="true">
              <span class="alt-peak-shape" style="height:${pct}%"></span>
            </span>
            <span class="alt-peak-name">${char.name}</span>
          </button>`;
      })
      .join("");

    const handleSelect = (e) => {
      const btn = e.target.closest("[data-char-id]");
      if (!btn) return;
      selectCharacter(btn.dataset.charId);
    };

    tabsEl.addEventListener("click", handleSelect);
    barsEl.addEventListener("click", handleSelect);

    // 鍵盤左右鍵切換角色（於角色介紹頁全域皆可直接用方向鍵切換）
    window.addEventListener("keydown", (e) => {
      if (currentPage !== "characters") return;
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const tag = document.activeElement ? document.activeElement.tagName : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      stepCharacter(e.key === "ArrowRight" ? 1 : -1);
    });

    renderCharacterStage(currentCharId);
  }

  function stepCharacter(delta) {
    const list = SITE_DATA.characters;
    const idx = list.findIndex((c) => c.id === currentCharId);
    const nextIdx = (idx + delta + list.length) % list.length;
    selectCharacter(list[nextIdx].id);
  }

  function selectCharacter(charId) {
    currentCharId = charId;

    document.querySelectorAll("#char-tabs .char-tab-btn").forEach((btn) => {
      const active = btn.dataset.charId === charId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      btn.setAttribute("tabindex", active ? "0" : "-1");
    });

    document.querySelectorAll("#altitude-bars .alt-peak-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.charId === charId);
    });

    renderCharacterStage(charId);
  }

  function renderCharacterStage(charId) {
    const stageEl = document.getElementById("char-stage");
    const char = SITE_DATA.characters.find((c) => c.id === charId) || SITE_DATA.characters[0];
    const inkTheme = CHAR_INK_THEMES[char.id] || CHAR_INK_THEMES.central;

    // 首次建立持久性展台與 WebGL2 水墨 MicroSlats 畫布（切換角色時不重建畫布、無閃爍）
    if (!document.getElementById("char-pedestal")) {
      stageEl.innerHTML = `
        <div class="char-pedestal" id="char-pedestal" data-char-id="${char.id}" style="--char-halo:${char.accentColor}22;">
          <span class="pedestal-watermark" id="pedestal-watermark" aria-hidden="true">${char.name}</span>
          <span class="char-seal-float" id="char-seal-float" aria-hidden="true">${char.seal}</span>
          <button type="button" class="pedestal-nav-btn pedestal-nav-prev" id="btn-pedestal-prev" aria-label="切換至上一位守護神">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12.5 4.5L7 10l5.5 5.5" />
            </svg>
          </button>
          <button type="button" class="pedestal-nav-btn pedestal-nav-next" id="btn-pedestal-next" aria-label="切換至下一位守護神">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7.5 4.5L13 10l-5.5 5.5" />
            </svg>
          </button>
          <img
            class="char-portrait-img"
            id="char-portrait-img"
            src="${char.image}"
            alt="${char.name}擬人守護神立繪"
          />
          <span class="pedestal-ink-hint" aria-hidden="true">撥墨・濺墨</span>
          <div class="pedestal-footer-bar">
            <svg class="pedestal-mtn-backdrop" viewBox="0 0 500 96" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="mtnLayerFar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#9BB5A6" stop-opacity="0.56" />
                  <stop offset="100%" stop-color="#C8DAD0" stop-opacity="0.28" />
                </linearGradient>
                <linearGradient id="mtnLayerMid" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#587A68" stop-opacity="0.86" />
                  <stop offset="100%" stop-color="#789987" stop-opacity="0.78" />
                </linearGradient>
                <linearGradient id="mtnLayerNear" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#284137" stop-opacity="0.98" />
                  <stop offset="100%" stop-color="#1E322B" stop-opacity="1" />
                </linearGradient>
              </defs>
              <!-- 簡約三層青綠霧嵐山巒（遠山淡霧 → 中景青翠 → 近景深黛） -->
              <path d="M0,96 L0,46 C58,42 124,26 196,14 C248,6 286,10 342,26 C398,42 448,34 500,24 L500,96 Z" fill="url(#mtnLayerFar)" />
              <path d="M0,96 L0,34 C48,24 106,30 166,44 C228,58 290,48 358,34 C412,23 458,28 500,38 L500,96 Z" fill="url(#mtnLayerMid)" />
              <path d="M0,96 L0,52 C68,46 138,56 218,54 C298,52 366,44 438,48 C468,50 486,52 500,54 L500,96 Z" fill="url(#mtnLayerNear)" />
            </svg>
            <div class="pedestal-quick-dots" id="pedestal-quick-dots" role="tablist" aria-label="快速切換守護神">
              ${SITE_DATA.characters
                .map(
                  (c, i) => `
                <button
                  type="button"
                  class="pedestal-quick-btn ${c.id === char.id ? "is-active" : ""}"
                  data-pedestal-char="${c.id}"
                  aria-selected="${c.id === char.id}"
                >
                  <span class="peak-label"><em>0${i + 1}</em>${c.name.replace("山脈", "")}</span>
                </button>`
                )
                .join("")}
            </div>
          </div>
        </div>
        <div class="char-dossier" id="char-dossier"></div>
      `;

      const pedestalDotsEl = document.getElementById("pedestal-quick-dots");
      if (pedestalDotsEl) {
        pedestalDotsEl.addEventListener("pointerdown", (e) => e.stopPropagation());
        pedestalDotsEl.addEventListener("click", (e) => {
          e.stopPropagation();
          const btn = e.target.closest("[data-pedestal-char]");
          if (btn) selectCharacter(btn.dataset.pedestalChar);
        });
      }

      const prevBtn = document.getElementById("btn-pedestal-prev");
      const nextBtn = document.getElementById("btn-pedestal-next");
      if (prevBtn) {
        prevBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
        prevBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          stepCharacter(-1);
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
        nextBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          stepCharacter(1);
        });
      }

      const pedestalEl = document.getElementById("char-pedestal");
      if (typeof window.createInkMicroSlats === "function") {
        inkSlatsInstance = window.createInkMicroSlats(pedestalEl, {
          color: inkTheme.color,
          glintColor: inkTheme.glintColor,
          slatWidth: 5,
          slatHeight: 28,
          gap: 3,
          roundness: 0.85,
          scale: 1.45,
          speed: 0.45,
          direction: 255,
          chop: 0.42,
          stretch: 0.22,
          glint: 0.65,
          contrast: 1.15,
          perspective: 0.68,
          fog: 0.78,
          interactive: true,
          cursorStrength: 1.85,
          cursorSize: 60,
          swirl: 0.65,
          trail: 2.0,
          lean: 0.75,
          intro: true,
          introDuration: 1.35,
          inkOpacity: 0.64
        });
        if (inkSlatsInstance) {
          inkSlatsInstance.setActive(currentPage === "characters");
        }
      }
    } else {
      // 更新展台角色立繪、浮水印與印章，並重播水墨波浪進場＋切換專屬墨色
      const pedestalEl = document.getElementById("char-pedestal");
      const watermarkEl = document.getElementById("pedestal-watermark");
      const sealEl = document.getElementById("char-seal-float");
      const imgEl = document.getElementById("char-portrait-img");

      if (pedestalEl) {
        pedestalEl.dataset.charId = char.id;
        pedestalEl.style.setProperty("--char-halo", `${char.accentColor}22`);
      }
      if (watermarkEl) watermarkEl.textContent = char.name;
      if (sealEl) sealEl.textContent = char.seal;
      if (imgEl) {
        imgEl.style.animation = "none";
        imgEl.src = char.image;
        imgEl.alt = `${char.name}擬人守護神立繪`;
        void imgEl.offsetWidth;
        imgEl.style.animation = "";
      }
      if (inkSlatsInstance) {
        inkSlatsInstance.setTheme({
          color: inkTheme.color,
          glintColor: inkTheme.glintColor,
          replayIntro: true
        });
      }
    }

    const chars = SITE_DATA.characters;
    const curIdx = Math.max(0, chars.findIndex((c) => c.id === char.id));
    const prevChar = chars[(curIdx - 1 + chars.length) % chars.length];
    const nextChar = chars[(curIdx + 1) % chars.length];

    const pedestalPrevBtn = document.getElementById("btn-pedestal-prev");
    const pedestalNextBtn = document.getElementById("btn-pedestal-next");
    if (pedestalPrevBtn) {
      pedestalPrevBtn.title = `上一位：${prevChar.name}`;
      pedestalPrevBtn.setAttribute("aria-label", `切換至上一位守護神：${prevChar.name}`);
    }
    if (pedestalNextBtn) {
      pedestalNextBtn.title = `下一位：${nextChar.name}`;
      pedestalNextBtn.setAttribute("aria-label", `切換至下一位守護神：${nextChar.name}`);
    }
    document.querySelectorAll("#pedestal-quick-dots .pedestal-quick-btn").forEach((btn) => {
      const active = btn.dataset.pedestalChar === char.id;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    const dossierEl = document.getElementById("char-dossier");
    dossierEl.innerHTML = `
      <div class="dossier-quick-bar" aria-label="快速切換五大山脈守護神">
        <div class="dossier-quick-list">
          ${chars
            .map(
              (c, i) => `
            <button
              type="button"
              class="dossier-quick-btn ${c.id === char.id ? "is-active" : ""}"
              data-quick-char="${c.id}"
              aria-current="${c.id === char.id ? "true" : "false"}"
            >
              <span class="dossier-quick-num">0${i + 1}</span>
              <span>${c.name.replace("山脈", "")}</span>
            </button>`
            )
            .join("")}
        </div>
        <div class="dossier-quick-arrows">
          <button type="button" class="dossier-arrow-btn" data-step-char="-1" title="上一位：${prevChar.name}" aria-label="上一位：${prevChar.name}">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12.5 4.5L7 10l5.5 5.5" />
            </svg>
          </button>
          <button type="button" class="dossier-arrow-btn" data-step-char="1" title="下一位：${nextChar.name}" aria-label="下一位：${nextChar.name}">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7.5 4.5L13 10l-5.5 5.5" />
            </svg>
          </button>
        </div>
      </div>

      <div class="char-header-row">
        <div>
          <h2 class="char-name">${char.name}</h2>
          <p class="char-role-title">${char.title}</p>
        </div>
        <span class="gender-pill">守護神・${char.gender}</span>
      </div>

      <p class="char-summary-quote">${char.summary}</p>

      <div class="char-stats-grid">
        <div class="stat-box">
          <span class="stat-label">地質年代（年齡）</span>
          <span class="stat-value">${char.age}</span>
          <span class="stat-sub">${char.ageNote}</span>
        </div>
        <div class="stat-box">
          <span class="stat-label">最高海拔（身量）</span>
          <span class="stat-value">${char.heightLabel}</span>
          <span class="stat-sub">臺灣五大山脈守護者</span>
        </div>
      </div>

      <div class="trait-pills">
        ${char.personality.map((p) => `<span class="trait-pill">${p}</span>`).join("")}
        ${char.species.map((s) => `<span class="trait-pill species">特有生態・${s}</span>`).join("")}
      </div>

      <div class="dossier-tabs" role="tablist" aria-label="角色卷宗分頁">
        <button
          type="button"
          class="dossier-tab-btn ${currentDossierTab === "profile" ? "is-active" : ""}"
          data-dossier-tab="profile"
          role="tab"
          aria-selected="${currentDossierTab === "profile"}"
        >角色設定與轉化</button>
        <button
          type="button"
          class="dossier-tab-btn ${currentDossierTab === "geology" ? "is-active" : ""}"
          data-dossier-tab="geology"
          role="tab"
          aria-selected="${currentDossierTab === "geology"}"
        >地質與氣候考據</button>
      </div>

      <div class="dossier-panel ${currentDossierTab === "profile" ? "is-active" : ""}" data-dossier-panel="profile">
        <div class="dossier-block">
          <h4>外觀特徵</h4>
          <p>${char.appearance}</p>
        </div>
        <div class="dossier-block">
          <h4>擬人化轉化依據</h4>
          <p>${char.personification}</p>
        </div>
      </div>

      <div class="dossier-panel ${currentDossierTab === "geology" ? "is-active" : ""}" data-dossier-panel="geology">
        <div class="dossier-block">
          <h4>形成與地質結構</h4>
          <p>${char.geology}</p>
        </div>
        <div class="dossier-block">
          <h4>氣候與植群環境</h4>
          <p>${char.climate}</p>
        </div>
      </div>

      <div class="dossier-pager" aria-label="前後守護神切換">
        <button type="button" class="dossier-pager-btn is-prev" data-step-char="-1">
          <span class="dossier-pager-eyebrow">← 上一位守護神</span>
          <span class="dossier-pager-name">${prevChar.name}</span>
        </button>
        <span class="dossier-pager-count" aria-hidden="true">0${curIdx + 1} / 0${chars.length}</span>
        <button type="button" class="dossier-pager-btn is-next" data-step-char="1">
          <span class="dossier-pager-eyebrow">下一位守護神 →</span>
          <span class="dossier-pager-name">${nextChar.name}</span>
        </button>
      </div>
    `;

    dossierEl.querySelectorAll("[data-quick-char]").forEach((btn) => {
      btn.addEventListener("click", () => selectCharacter(btn.dataset.quickChar));
    });
    dossierEl.querySelectorAll("[data-step-char]").forEach((btn) => {
      btn.addEventListener("click", () => stepCharacter(Number(btn.dataset.stepChar)));
    });

    dossierEl.querySelectorAll(".dossier-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentDossierTab = btn.dataset.dossierTab;
        dossierEl.querySelectorAll(".dossier-tab-btn").forEach((b) => {
          const active = b.dataset.dossierTab === currentDossierTab;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        dossierEl.querySelectorAll(".dossier-panel").forEach((p) => {
          p.classList.toggle("is-active", p.dataset.dossierPanel === currentDossierTab);
        });
      });
    });
  }

  // ==================== 頁面三：作品展示渲染 ====================
  function renderWorksPage() {
    document.getElementById("scroll-description").textContent = SITE_DATA.works.scroll.description;
    document.getElementById("scroll-specs").innerHTML = SITE_DATA.works.scroll.specs
      .map(
        (s) => `
        <div class="spec-row">
          <dt>${s.label}</dt>
          <dd>${s.value}</dd>
        </div>`
      )
      .join("");

    const allScenes = SITE_DATA.storyActs.flatMap((act) =>
      act.scenes.map((scene) => ({
        ...scene,
        actRoman: act.roman,
        actTitle: act.title
      }))
    );
    const sceneMap = new Map(allScenes.map((s) => [s.page, s]));
    const trackEl = document.getElementById("scroll-scales-track");
    const readoutEl = document.getElementById("sim-live-readout");
    const holoProjectorEl = document.getElementById("scroll-holo-projector");
    const holoScreenEl = document.getElementById("holo-screen");
    const holoMediaEl = document.getElementById("holo-media");
    const sliderEl = document.getElementById("scroll-spread-slider");
    const spreadValueEl = document.getElementById("scroll-spread-value");
    const sheetEl = document.getElementById("scroll-backing-sheet");
    const innerCanvasEl = sheetEl ? sheetEl.querySelector(".scroll-inner-canvas") : null;
    const rightRollerEl = document.getElementById("scroll-roller-right");
    const tieRibbonEl = document.getElementById("scroll-tie-ribbon");
    const shadowEl = document.getElementById("scroll-pedestal-shadow");
    const rigEl = document.getElementById("scroll-3d-rig");
    const playBtn = document.getElementById("btn-scroll-play");
    const playLabel = document.getElementById("scroll-play-label");
    const view3dBtn = document.getElementById("btn-scroll-3d");

    function buildSceneThumbMarkup(scene) {
      if (scene.page === "01") {
        return `<img src="scene/scene-1/layer1_ocean_bg.png?v=2" alt="" decoding="async" />`;
      }
      return `
        ${getSceneMotifSVG(scene.motif)}
        <img src="${scene.image}" alt="" decoding="async" onerror="this.remove()" />`;
    }

    trackEl.innerHTML = allScenes
      .map((scene, idx) => {
        const panoX = ((idx / Math.max(1, allScenes.length - 1)) * 100).toFixed(2);
        const theme = getSceneTheme(scene.page);
        return `
          <button
            class="dragon-scale-leaf"
            type="button"
            data-jump-scene="${scene.page}"
            data-scene-title="${scene.title}"
            data-scene-theme="${theme}"
            aria-label="前往故事鱗頁 ${scene.page}：${scene.title}"
            style="--pano-x:${panoX}%;"
          >
            <span class="leaf-scene-thumb" data-theme="${theme}" aria-hidden="true">
              ${buildSceneThumbMarkup(scene)}
            </span>
            <span class="leaf-num">${scene.page}</span>
            <span class="leaf-title">${scene.title.slice(0, 4)}</span>
          </button>`;
      })
      .join("");

    const presetBtns = document.querySelectorAll(".sim-preset-btn");
    const leafEls = Array.from(trackEl.querySelectorAll(".dragon-scale-leaf"));

    let currentSpread = 100;
    let scrollVelocity = 0;
    let scrollAnimRaf = null;

    function cancelScrollAnim(resetVelocity = true) {
      if (scrollAnimRaf) {
        cancelAnimationFrame(scrollAnimRaf);
        scrollAnimRaf = null;
      }
      if (resetVelocity) {
        scrollVelocity = 0;
      }
    }

    function updateScrollSpread(val) {
      const pct = Math.max(0, Math.min(100, Number(val)));
      currentSpread = pct;
      const t = pct / 100;
      const isCompact = window.innerWidth <= 640;

      // 1. 綾錦底卷寬度隨展開度平滑伸縮（0% 緊密收合 → 100% 完整全景，未展開頁面隱藏於右軸內）
      const minW = 18;
      const maxW = isCompact ? 636 : 852;
      const sheetW = minW + (maxW - minW) * t;
      if (sheetEl) sheetEl.style.setProperty("--scroll-sheet-w", `${sheetW.toFixed(1)}px`);
      if (shadowEl) shadowEl.style.setProperty("--shadow-w", `${(sheetW + 64).toFixed(1)}px`);
      if (innerCanvasEl) {
        const revealAlpha = Math.min(1, pct / 4);
        innerCanvasEl.style.opacity = revealAlpha.toFixed(3);
      }

      // 2. 右側實木卷軸旋轉高光位移
      if (rightRollerEl) {
        const spinOffset = -((pct * 2.4) % 18);
        rightRollerEl.style.setProperty("--roller-spin", `${spinOffset.toFixed(1)}px`);
      }

      // 3. 赭紅絲帶僅於收合時呈現，展開即鬆開淡出
      if (tieRibbonEl) {
        const tieOpacity = Math.max(0, 1 - pct / 12);
        tieRibbonEl.style.opacity = tieOpacity.toFixed(3);
      }

      // 4. 12 片龍鱗頁維持 1:1 原始尺寸與平鋪不擠壓變形；隨卷軸拉開逐頁顯露
      const leafW = isCompact ? 46 : 64;
      const trackStartX = 68; // 左側留白 14px + 題簽 44px + 間距 10px

      leafEls.forEach((leaf, idx) => {
        const leafStartX = trackStartX + idx * leafW;
        const isStillRolled = leafStartX >= sheetW - 4;
        leaf.classList.toggle("is-rolled", isStillRolled);
        leaf.tabIndex = isStillRolled ? -1 : 0;
      });

      const roundedPct = Math.round(pct);
      if (sliderEl && Number(sliderEl.value) !== roundedPct) {
        sliderEl.value = String(roundedPct);
      }
      if (spreadValueEl) {
        spreadValueEl.textContent = `${roundedPct}%`;
      }

      presetBtns.forEach((btn) => {
        const presetVal = Number(btn.dataset.spread);
        const isActive = presetVal === 0 ? pct <= 5 : pct >= 95;
        btn.classList.toggle("is-active", isActive);
      });

      if (playLabel) {
        playLabel.textContent = pct >= 50 ? "播放收合動畫" : "播放展開動畫";
      }
    }

    // 物理阻尼展卷（略過阻尼 ζ ≈ 1.08，無回彈、起勢沉穩、收尾綿長如實木手卷）
    function animateScrollTo(targetPct, { stiffness = 6.2, damping = 5.35 } = {}) {
      cancelScrollAnim(false);
      if (REDUCED_MOTION.matches) {
        scrollVelocity = 0;
        updateScrollSpread(targetPct);
        return;
      }
      let lastTime = performance.now();

      function step(now) {
        const dt = Math.min((now - lastTime) / 1000, 0.032);
        lastTime = now;

        // 兩段子步積分確保高更新率螢幕下阻尼曲線完全一致
        const subDt = dt * 0.5;
        let nextVal = currentSpread;
        for (let i = 0; i < 2; i++) {
          const force = (targetPct - nextVal) * stiffness;
          const accel = force - scrollVelocity * damping;
          scrollVelocity += accel * subDt;
          nextVal += scrollVelocity * subDt;
        }

        if (Math.abs(targetPct - nextVal) < 0.08 && Math.abs(scrollVelocity) < 0.15) {
          scrollVelocity = 0;
          updateScrollSpread(targetPct);
          scrollAnimRaf = null;
          return;
        }

        updateScrollSpread(nextVal);
        scrollAnimRaf = requestAnimationFrame(step);
      }
      scrollAnimRaf = requestAnimationFrame(step);
    }

    playWorksIntroScrollFn = () => {
      scrollVelocity = 0;
      updateScrollSpread(0);
      animateScrollTo(100);
    };

    if (playBtn) {
      playBtn.addEventListener("click", () => {
        if (currentSpread >= 50) {
          animateScrollTo(0);
        } else {
          animateScrollTo(100);
        }
      });
    }

    if (view3dBtn && rigEl) {
      view3dBtn.addEventListener("click", () => {
        const is3d = rigEl.classList.toggle("is-3d");
        view3dBtn.classList.toggle("is-active", is3d);
        view3dBtn.setAttribute("aria-pressed", String(is3d));
        view3dBtn.textContent = is3d ? "立體俯視" : "正面平鋪";
      });
    }

    if (sliderEl) {
      sliderEl.addEventListener("input", () => {
        cancelScrollAnim(true);
        updateScrollSpread(sliderEl.value);
      });
    }

    presetBtns.forEach((btn) => {
      btn.addEventListener("click", () => animateScrollTo(Number(btn.dataset.spread)));
    });
    window.addEventListener("resize", () => updateScrollSpread(currentSpread), { passive: true });
    updateScrollSpread(100);

    // 懸停或聚焦鱗頁時，從該鱗頁上方投射出 16:9 橫屏場景光幕預覽
    let lastHoloPage = null;
    let activeHoverLeaf = null;

    function clearHoveredLeafClass() {
      if (activeHoverLeaf) {
        activeHoverLeaf.classList.remove("is-hovered");
        activeHoverLeaf = null;
      }
    }

    function hideHoloProjector() {
      clearHoveredLeafClass();
      if (holoProjectorEl) holoProjectorEl.classList.remove("is-visible");
    }

    function positionHoloProjector(leaf) {
      if (!holoProjectorEl) return;
      const rect = leaf.getBoundingClientRect();
      const projW = 316;
      const halfW = projW * 0.5;
      const leafCenterX = rect.left + rect.width * 0.5;
      const clampedCenterX = Math.max(halfW + 14, Math.min(window.innerWidth - halfW - 14, leafCenterX));
      // 光束聚光起點精準鎖定在被懸停的鱗頁水平正中央
      const beamOriginPx = halfW + (leafCenterX - clampedCenterX);
      const beamOriginPct = Math.max(10, Math.min(90, (beamOriginPx / projW) * 100));
      // 光束從鱗頁垂直正中央射出（rect.top + 56%），柔邊光幕自然浮現在卷軸上方且不擋控制列
      const emitterY = Math.max(284, rect.top + rect.height * 0.56);

      holoProjectorEl.style.left = `${clampedCenterX.toFixed(1)}px`;
      holoProjectorEl.style.top = `${emitterY.toFixed(1)}px`;
      holoProjectorEl.style.setProperty("--beam-origin-x", `${beamOriginPct.toFixed(1)}%`);
    }

    const showLeafHint = (e) => {
      const leaf = e.target.closest("[data-jump-scene]");
      if (!leaf || leaf.classList.contains("is-rolled") || isPortalJumping) return;
      if (leaf === activeHoverLeaf && holoProjectorEl && holoProjectorEl.classList.contains("is-visible")) {
        return;
      }
      clearHoveredLeafClass();
      activeHoverLeaf = leaf;
      leaf.classList.add("is-hovered");

      const page = leaf.dataset.jumpScene;
      const scene = sceneMap.get(page);
      readoutEl.textContent = `鱗頁第 ${page} 頁 — 《${leaf.dataset.sceneTitle}》（點擊直接穿梭進入投影畫面）`;

      if (holoProjectorEl && scene) {
        if (lastHoloPage !== page) {
          lastHoloPage = page;
          if (holoMediaEl) {
            holoMediaEl.setAttribute("data-theme", getSceneTheme(page));
            holoMediaEl.innerHTML = buildSceneThumbMarkup(scene);
          }
        }
        positionHoloProjector(leaf);
        holoProjectorEl.classList.add("is-visible");
      }
    };

    trackEl.addEventListener("pointerover", showLeafHint);
    trackEl.addEventListener("focusin", showLeafHint);
    trackEl.addEventListener("pointerleave", hideHoloProjector);
    trackEl.addEventListener("focusout", (e) => {
      if (!trackEl.contains(e.relatedTarget)) hideHoloProjector();
    });
    window.addEventListener("scroll", hideHoloProjector, { passive: true });
    if (sliderEl) sliderEl.addEventListener("input", hideHoloProjector);

    let isPortalJumping = false;
    let activePortalTl = null;
    let portalFailsafeTimer = null;
    let act1ArrivalTween = null;

    // 預先建置第一幕「點擊即湧入」滿版多層自然雲海過場（32 朵：20 朵底層巨雲＋12 朵前景流雲）
    const portalCanopyEl = document.getElementById("portal-cloud-canopy");
    const portalSealEl = document.getElementById("portal-cloud-seal");
    const portalCloudSpecs = [];
    if (portalCanopyEl && !portalCanopyEl.querySelector(".portal-canopy-cloud")) {
      const naturalClouds = [
        "scene/scene-1/clouds-hd/cloud_natural_large_1.png",
        "scene/scene-1/clouds-hd/cloud_natural_large_2.png",
        "scene/scene-1/clouds-hd/cloud_natural_large_3.png",
        "scene/scene-1/clouds-hd/cloud_natural_large_4.png"
      ];
      const frag = document.createDocumentFragment();
      const addPortalCloud = ({ src, tierClass, leftPct, topPct, widthVw, minWidthPx, flipX, rotate, outX, outY, inDelay, outDelay }) => {
        const img = document.createElement("img");
        img.src = src;
        img.alt = "";
        img.className = `portal-canopy-cloud ${tierClass}`;
        img.style.left = `${leftPct.toFixed(1)}%`;
        img.style.top = `${topPct.toFixed(1)}%`;
        img.style.width = `${widthVw.toFixed(1)}vw`;
        img.style.minWidth = minWidthPx;
        frag.appendChild(img);
        portalCloudSpecs.push({ el: img, flipX, rotate, outX, outY, inDelay, outDelay });
      };

      // 20 朵底層鋪滿巨雲（4 列 × 5 欄，合攏時 100% 密實覆蓋全螢幕）
      const backRows = [-22, 6, 36, 64];
      const backCols = [-22, 2, 26, 50, 72];
      backRows.forEach((topVal, rIdx) => {
        backCols.forEach((leftVal, cIdx) => {
          const widthVw = 68 + ((rIdx * 5 + cIdx) % 3) * 4;
          const cx = leftVal + widthVw * 0.5;
          const cy = topVal + 22;
          const dx = cx - 50;
          const dy = cy - 50;
          const distNorm = Math.min(1, Math.hypot(dx, dy) / 72);
          addPortalCloud({
            src: naturalClouds[(rIdx * 5 + cIdx) % naturalClouds.length],
            tierClass: "tier-back",
            leftPct: leftVal,
            topPct: topVal,
            widthVw,
            minWidthPx: "480px",
            flipX: (rIdx + cIdx) % 2 === 0 ? 1 : -1,
            rotate: ((rIdx + cIdx) % 5 - 2) * 1.4,
            outX: (dx >= 0 ? 1 : -1) * (96 + (cIdx % 3) * 10),
            outY: dy * 0.68,
            inDelay: Number(((1 - distNorm) * 0.09).toFixed(3)),
            outDelay: Number((distNorm * 0.08).toFixed(3))
          });
        });
      });

      // 12 朵前景立體流雲（3 列 × 4 欄，營造湧入與撥雲的近景速度差）
      const frontRows = [-4, 32, 64];
      const frontCols = [-8, 18, 46, 72];
      frontRows.forEach((topVal, rIdx) => {
        frontCols.forEach((leftVal, cIdx) => {
          const widthVw = 32 + ((rIdx * 4 + cIdx) % 3) * 6;
          const cx = leftVal + widthVw * 0.5;
          const cy = topVal + 14;
          const dx = cx - 50;
          const dy = cy - 50;
          const distNorm = Math.min(1, Math.hypot(dx, dy) / 72);
          addPortalCloud({
            src: naturalClouds[(rIdx * 4 + cIdx + 1) % naturalClouds.length],
            tierClass: "tier-front",
            leftPct: leftVal,
            topPct: topVal,
            widthVw,
            minWidthPx: "260px",
            flipX: (rIdx + cIdx) % 2 === 1 ? 1 : -1,
            rotate: ((rIdx * 3 + cIdx) % 7 - 3) * 2.2,
            outX: (dx >= 0 ? 1 : -1) * (126 + (cIdx % 3) * 12),
            outY: dy * 0.86,
            inDelay: Number(((1 - distNorm) * 0.07).toFixed(3)),
            outDelay: Number((distNorm * 0.06).toFixed(3))
          });
        });
      });

      portalCanopyEl.appendChild(frag);
    }

    function cancelAct1ArrivalTween() {
      if (act1ArrivalTween) {
        act1ArrivalTween.kill();
        act1ArrivalTween = null;
      }
    }

    function resetPortalState() {
      if (portalFailsafeTimer) {
        clearTimeout(portalFailsafeTimer);
        portalFailsafeTimer = null;
      }
      if (activePortalTl) {
        activePortalTl.kill();
        activePortalTl = null;
      }
      cancelAct1ArrivalTween();
      hideHoloProjector();

      const overlay = document.getElementById("scroll-portal-overlay");
      const veil = document.getElementById("portal-veil");
      const clone = document.getElementById("portal-leaf-clone");
      const caption = document.getElementById("portal-caption");

      if (typeof gsap !== "undefined") {
        const targets = [overlay, veil, clone, caption, rigEl, portalCanopyEl, portalSealEl].filter(Boolean);
        if (overlay) {
          overlay.querySelectorAll(".portal-cloud, .portal-canopy-cloud").forEach((c) => targets.push(c));
        }
        if (targets.length) gsap.killTweensOf(targets);
        if (gsap.ticker && typeof gsap.ticker.lagSmoothing === "function") {
          gsap.ticker.lagSmoothing(0);
        }
      }

      if (overlay) {
        overlay.classList.remove("is-active", "is-cloud-mist");
        overlay.style.opacity = "0";
      }
      if (veil) veil.style.opacity = "0";
      if (portalCanopyEl) portalCanopyEl.style.opacity = "0";
      if (portalSealEl) portalSealEl.style.opacity = "0";
      if (clone) {
        clone.innerHTML = "";
        clone.style.opacity = "0";
      }
      if (rigEl) {
        rigEl.classList.remove("is-portal-diving");
        if (typeof gsap !== "undefined") {
          gsap.set(rigEl, { clearProps: "transform,opacity,transformOrigin" });
        } else {
          rigEl.style.removeProperty("transform");
          rigEl.style.removeProperty("opacity");
          rigEl.style.removeProperty("transform-origin");
        }
      }
      isPortalJumping = false;
    }

    resetPortalStateFn = resetPortalState;

    // 使用者手動滾動或按鍵時，立刻讓出第一幕進場撥雲自動過渡控制權
    ["wheel", "touchstart", "keydown"].forEach((evt) => {
      window.addEventListener(evt, cancelAct1ArrivalTween, { passive: true });
    });

    function jumpToStorySceneImmediate(page, { landAct1AtOpening = false, preservePortal = false } = {}) {
      cancelAct1ArrivalTween();
      switchPage("story", {
        scrollTop: false,
        updateHash: true,
        moveFocus: false,
        preservePortal,
        skipDeferredRefresh: true
      });

      // 切換回故事頁後先確保 Lenis 處於啟用狀態並強制更新完整頁面高度，避免被作品頁舊高度截斷
      if (lenisInstance) {
        if (typeof lenisInstance.start === "function") lenisInstance.start();
        if (typeof lenisInstance.resize === "function") lenisInstance.resize();
      }
      if (typeof ScrollTrigger !== "undefined") {
        ScrollTrigger.refresh(true);
      }

      const act1El = document.getElementById("act-1");
      let destY = 0;
      let targetTimeline = null;
      let targetProgress = null;
      let act1Top = 0;
      let scrollableSpan = 0;

      if ((page === "01" || page === "02") && act1El) {
        act1Top = window.scrollY + act1El.getBoundingClientRect().top;
        scrollableSpan = Math.max(0, act1El.offsetHeight - window.innerHeight);
        // 鱗頁 01 → 第一幕開闊島嶼與字卡（progress 0.22）；若啟用開場雲海則 0.0
        // 鱗頁 02 → 轉場雲幕完全撥開後的第二幕山神雷暴與字卡（progress 0.77）
        targetTimeline = act1Timeline;
        targetProgress = page === "01" ? (landAct1AtOpening ? 0 : 0.22) : 0.77;
        destY = Math.round(act1Top + scrollableSpan * targetProgress);
      } else if (sceneTrackMap.has(page)) {
        const entry = sceneTrackMap.get(page);
        const trackTop = window.scrollY + entry.trackEl.getBoundingClientRect().top;
        const trackSpan = Math.max(0, entry.trackEl.offsetHeight - window.innerHeight);
        targetTimeline = entry.timeline;
        targetProgress = entry.progress;
        destY = Math.round(trackTop + trackSpan * targetProgress);
      } else {
        const targetEl = document.getElementById(`scene-${page}`);
        if (targetEl) {
          const rect = targetEl.getBoundingClientRect();
          destY = Math.max(0, Math.round(window.scrollY + rect.top));
        }
      }

      window.scrollTo(0, destY);
      if (lenisInstance) {
        if (typeof lenisInstance.resize === "function") lenisInstance.resize();
        lenisInstance.scrollTo(destY, { immediate: true, force: true });
      }
      if (typeof ScrollTrigger !== "undefined") {
        ScrollTrigger.update();
      }
      // 略過並終結 scrub:0.35 殘留補間，直接把目標長卷時間軸定格在該幕進度，杜絕過場拉開時底層舊進度回彈閃爍
      if (targetTimeline && targetProgress !== null) {
        const st = targetTimeline.scrollTrigger;
        if (st && typeof st.getTween === "function") {
          const scrubTween = st.getTween();
          if (scrubTween) scrubTween.progress(1);
        }
        targetTimeline.progress(targetProgress);
      }

      return { act1Top, scrollableSpan };
    }

    jumpToStoryPageFn = (page) => jumpToStorySceneImmediate(page, { landAct1AtOpening: false });

    function playScrollPortalDive(leaf) {
      const page = leaf.dataset.jumpScene;
      const title = leaf.dataset.sceneTitle || "";
      const scene = sceneMap.get(page);

      if (REDUCED_MOTION.matches || typeof gsap === "undefined") {
        jumpToStorySceneImmediate(page);
        return;
      }
      if (isPortalJumping) return;
      isPortalJumping = true;

      const overlay = document.getElementById("scroll-portal-overlay");
      const veil = document.getElementById("portal-veil");
      const clone = document.getElementById("portal-leaf-clone");
      const caption = document.getElementById("portal-caption");
      const capNum = document.getElementById("portal-caption-num");
      const capTitle = document.getElementById("portal-caption-title");
      const cloudTL = overlay ? overlay.querySelector(".portal-cloud-tl") : null;
      const cloudTR = overlay ? overlay.querySelector(".portal-cloud-tr") : null;
      const cloudBL = overlay ? overlay.querySelector(".portal-cloud-bl") : null;
      const cloudBR = overlay ? overlay.querySelector(".portal-cloud-br") : null;

      if (!overlay || !veil || !clone || !scene) {
        isPortalJumping = false;
        jumpToStorySceneImmediate(page);
        return;
      }

      const isAct1CloudEntry = page === "01";
      const leafRect = leaf.getBoundingClientRect();
      // 若當下已投射出 16:9 橫屏光幕，直接從橫屏投影畫面的精準座標展開穿梭；否則由鱗頁中心展開
      const isHoloVisible = holoProjectorEl && holoProjectorEl.classList.contains("is-visible") && holoScreenEl;
      const startRect = isHoloVisible ? holoScreenEl.getBoundingClientRect() : leafRect;
      hideHoloProjector();
      const rigRect = rigEl ? rigEl.getBoundingClientRect() : null;

      // 在投影出的 16:9 橫屏畫面原位生成穿梭視窗，無縫放大直衝全螢幕
      clone.setAttribute("data-theme", getSceneTheme(page));
      clone.innerHTML = buildSceneThumbMarkup(scene);
      overlay.classList.toggle("is-cloud-mist", isAct1CloudEntry);

      if (capNum) capNum.textContent = `入卷・鱗頁 ${page} / 12`;
      if (capTitle) capTitle.textContent = title;

      const leafCenterX = leafRect.left + leafRect.width * 0.5;
      const leafCenterY = leafRect.top + leafRect.height * 0.5;

      // 設定 3D 卷軸縮放原點對準被點擊的鱗頁，並暫停 CSS transition 避免與 GSAP 搶奪 transform
      if (rigEl && rigRect) {
        rigEl.classList.add("is-portal-diving");
        gsap.killTweensOf(rigEl);
        const ox = ((leafCenterX - rigRect.left) / Math.max(1, rigRect.width)) * 100;
        const oy = ((leafCenterY - rigRect.top) / Math.max(1, rigRect.height)) * 100;
        rigEl.style.transformOrigin = `${ox.toFixed(1)}% ${oy.toFixed(1)}%`;
      }

      const cloneMedia = clone.querySelectorAll("img, svg");
      const canopyClouds = portalCloudSpecs.map((s) => s.el);
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const startScaleX = Math.max(0.05, startRect.width / vw);
      const startScaleY = Math.max(0.05, startRect.height / vh);

      gsap.killTweensOf([overlay, veil, clone, caption, cloudTL, cloudTR, cloudBL, cloudBR, portalCanopyEl, portalSealEl, ...canopyClouds]);
      // 過場切頁瞬間暫時開啟 GSAP 幀差平滑，防止 DOM 切換耗時造成動畫跳幀閃爍
      if (gsap.ticker && typeof gsap.ticker.lagSmoothing === "function") {
        gsap.ticker.lagSmoothing(160, 16);
      }

      overlay.classList.add("is-active");
      gsap.set(overlay, { opacity: 1 });
      gsap.set(veil, { opacity: 0 });
      gsap.set(clone, {
        x: startRect.left,
        y: startRect.top,
        scaleX: startScaleX,
        scaleY: startScaleY,
        opacity: isAct1CloudEntry ? 0 : 1,
        force3D: true
      });
      gsap.set(cloneMedia, { scale: 1, force3D: true });
      gsap.set(caption, { opacity: 0, scale: 0.92, y: 12, force3D: true });
      gsap.set([cloudTL, cloudTR, cloudBL, cloudBR], { opacity: 0, scale: 0.72, xPercent: 0, yPercent: 0, force3D: true });
      if (portalCanopyEl) gsap.set(portalCanopyEl, { opacity: isAct1CloudEntry ? 1 : 0 });
      if (portalSealEl) gsap.set(portalSealEl, { opacity: 0 });

      function finishPortalOverlay() {
        if (portalFailsafeTimer) {
          clearTimeout(portalFailsafeTimer);
          portalFailsafeTimer = null;
        }
        activePortalTl = null;
        overlay.classList.remove("is-active", "is-cloud-mist");
        gsap.set(overlay, { opacity: 0 });
        if (portalCanopyEl) gsap.set(portalCanopyEl, { opacity: 0 });
        if (portalSealEl) gsap.set(portalSealEl, { opacity: 0 });
        clone.innerHTML = "";
        if (rigEl) {
          rigEl.classList.remove("is-portal-diving");
          gsap.set(rigEl, { clearProps: "transform,opacity,transformOrigin" });
        }
        if (gsap.ticker && typeof gsap.ticker.lagSmoothing === "function") {
          gsap.ticker.lagSmoothing(0);
        }
        isPortalJumping = false;
      }

      // 安全保險絲：確保無論任何情況都不會讓 isPortalJumping 或遮罩永久鎖死
      portalFailsafeTimer = setTimeout(() => {
        if (isPortalJumping) {
          finishPortalOverlay();
        }
      }, 2600);

      const portalTl = gsap.timeline({
        defaults: { force3D: true },
        onComplete: finishPortalOverlay
      });
      activePortalTl = portalTl;

      if (isAct1CloudEntry && portalCloudSpecs.length > 0) {
        // 第一幕專屬：不閃出硬邊縮圖框，點擊當下直接由四周湧入 32 朵手繪雲海＋實心底封完全遮蔽後靜默切頁，再緩衝 140ms 平滑撥雲現島
        if (typeof playCloudWindTransitionFn === "function") {
          playCloudWindTransitionFn({ volume: 0.62, fadeInMs: 200, holdMs: 1200, fadeOutMs: 850, force: true });
        }
        if (rigEl) {
          portalTl.to(rigEl, { scale: 1.45, opacity: 0, duration: 0.42, ease: "power2.in" }, 0);
        }
        portalTl.to(veil, { opacity: 0.72, duration: 0.34, ease: "power2.in" }, 0.04);

        // 第一拍（0.00s ~ 0.45s）：32 朵自然雲朵從螢幕外四面湧入合攏鋪滿
        portalCloudSpecs.forEach((spec) => {
          gsap.set(spec.el, {
            xPercent: spec.outX,
            yPercent: spec.outY,
            rotation: spec.rotate,
            scaleX: spec.flipX * 1.18,
            scaleY: 1.18,
            opacity: 0,
            force3D: true
          });
          portalTl.to(
            spec.el,
            {
              xPercent: 0,
              yPercent: 0,
              scaleX: spec.flipX,
              scaleY: 1,
              opacity: 1,
              duration: 0.38,
              ease: "power2.out"
            },
            spec.inDelay * 0.75
          );
        });

        // 0.44s 前由 100% 不透明實心雲霧底封徹底封死畫面，杜絕底層頁切露餡或閃爍
        if (portalSealEl) {
          portalTl.to(portalSealEl, { opacity: 1, duration: 0.22, ease: "power1.in" }, 0.22);
        }

        // 第二拍（0.50s）：畫面已 100% 實心封滿，於底層靜默切換至故事頁第一幕開闊畫面（progress=0.22）
        portalTl.call(() => {
          try {
            jumpToStorySceneImmediate(page, {
              landAct1AtOpening: false,
              preservePortal: true
            });
          } catch (_) {
            switchPage("story", { scrollTop: false, updateHash: true, moveFocus: false, preservePortal: true });
          }
        }, null, 0.5);

        // 第三拍（0.64s ~ 1.38s）：保留 140ms 繪製緩衝讓故事頁穩定就位後，再退開實心霧封並分層向外撥散 32 朵雲海
        portalTl.to(veil, { opacity: 0, duration: 0.26, ease: "power1.out" }, 0.62);
        if (portalSealEl) {
          portalTl.to(portalSealEl, { opacity: 0, duration: 0.28, ease: "power1.out" }, 0.64);
        }
        portalCloudSpecs.forEach((spec) => {
          portalTl.to(
            spec.el,
            {
              xPercent: spec.outX,
              yPercent: spec.outY,
              scaleX: spec.flipX * 1.2,
              scaleY: 1.2,
              opacity: 0,
              duration: 0.64,
              ease: "power2.inOut"
            },
            0.66 + spec.outDelay
          );
        });
      } else {
        // 第二～十二頁：純 GPU transform 展開投影橫屏至全螢幕 → 滿版靜默切頁並緩衝 140ms → 柔溶淡出
        if (rigEl) {
          portalTl.to(rigEl, { scale: 2.1, opacity: 0, duration: 0.44, ease: "power3.in" }, 0);
        }
        portalTl.to(veil, { opacity: 0.92, duration: 0.34, ease: "power2.in" }, 0.06);
        portalTl.to(
          clone,
          {
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            duration: 0.52,
            ease: "power3.inOut"
          },
          0
        );
        portalTl.to(cloneMedia, { scale: 1.06, duration: 0.54, ease: "power2.inOut" }, 0);

        portalTl.to(cloudTL, { opacity: 0.75, scale: 1.55, xPercent: -26, yPercent: -20, duration: 0.54, ease: "power2.out" }, 0.08);
        portalTl.to(cloudTR, { opacity: 0.75, scale: 1.55, xPercent: 26, yPercent: -20, duration: 0.54, ease: "power2.out" }, 0.08);
        portalTl.to(cloudBL, { opacity: 0.75, scale: 1.55, xPercent: -24, yPercent: 22, duration: 0.54, ease: "power2.out" }, 0.1);
        portalTl.to(cloudBR, { opacity: 0.75, scale: 1.55, xPercent: 24, yPercent: 22, duration: 0.54, ease: "power2.out" }, 0.1);

        portalTl.to(caption, { opacity: 1, scale: 1, y: 0, duration: 0.24, ease: "power2.out" }, 0.26);

        portalTl.call(() => {
          try {
            jumpToStorySceneImmediate(page, {
              landAct1AtOpening: false,
              preservePortal: true
            });
          } catch (_) {
            switchPage("story", { scrollTop: false, updateHash: true, moveFocus: false, preservePortal: true });
          }
        }, null, 0.56);

        // 等待 140ms 繪製穩定後，柔和淡出全螢幕視窗顯露底層故事畫面
        portalTl.to(caption, { opacity: 0, scale: 1.05, y: -10, duration: 0.24, ease: "power2.in" }, 0.68);
        portalTl.to([cloudTL, cloudTR, cloudBL, cloudBR], { opacity: 0, scale: 2.05, duration: 0.36, ease: "power2.in" }, 0.68);
        portalTl.to(clone, { opacity: 0, scale: 1.04, duration: 0.42, ease: "power2.out" }, 0.72);
        portalTl.to(veil, { opacity: 0, duration: 0.42, ease: "power2.out" }, 0.72);
      }
    }

    trackEl.addEventListener("click", (e) => {
      const leaf = e.target.closest("[data-jump-scene]");
      if (!leaf || leaf.classList.contains("is-rolled")) return;
      playScrollPortalDive(leaf);
    });

    document.getElementById("palette-swatches").innerHTML = SITE_DATA.project.palette
      .map(
        (c) => `
        <div class="swatch-card">
          <div class="swatch-color" style="background:${c.hex}"></div>
          <div class="swatch-info">
            <div class="swatch-name">${c.name}</div>
            <div class="swatch-hex">${c.hex}</div>
            <p class="swatch-desc">${c.desc}</p>
          </div>
        </div>`
      )
      .join("");

    renderTalismanBlock();
    renderBookmarkBlock();

    document.getElementById("credits-dept").textContent = SITE_DATA.project.department;
    document.getElementById("credits-courses").textContent = `所屬課群：${SITE_DATA.project.courses}`;
    document.getElementById("credits-advisor").textContent = SITE_DATA.project.advisor;
    document.getElementById("credits-members").textContent = SITE_DATA.project.members.join("、");
  }

  function renderTalismanBlock() {
    const container = document.getElementById("merch-talisman");
    const merch = SITE_DATA.works.merchandise[0];
    const activeChar =
      SITE_DATA.characters.find((c) => c.id === currentTalismanId) || SITE_DATA.characters[0];

    container.innerHTML = `
      <div class="merch-visual-box">
        <div class="talisman-preview">
          <div class="talisman-cord" aria-hidden="true"></div>
          <div class="talisman-pentagon">
            <img src="${activeChar.image}" alt="${activeChar.name}壓克力護身符示意" />
          </div>
          <div class="talisman-bead" aria-hidden="true"></div>
          <div class="talisman-tassel" aria-hidden="true"></div>
        </div>
        <div class="mini-mtn-switcher" id="talisman-switcher" role="group" aria-label="切換護身符款式">
          ${SITE_DATA.characters
            .map(
              (c) => `
              <button
                type="button"
                class="mini-mtn-btn ${c.id === currentTalismanId ? "is-active" : ""}"
                data-talisman-id="${c.id}"
              >${c.name}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="merch-info">
        <p class="eyebrow">衍生文創・一套 5 款</p>
        <h3>${merch.name}</h3>
        <p class="merch-tagline">${merch.tagline}</p>
        <p class="merch-concept">${merch.concept}</p>
        <dl class="spec-list">
          ${merch.specs
            .map(
              (s) => `
              <div class="spec-row">
                <dt>${s.label}</dt>
                <dd>${s.value}</dd>
              </div>`
            )
            .join("")}
        </dl>
      </div>
    `;

    container.querySelector("#talisman-switcher").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-talisman-id]");
      if (!btn) return;
      currentTalismanId = btn.dataset.talismanId;
      renderTalismanBlock();
    });
  }

  function renderBookmarkBlock() {
    const container = document.getElementById("merch-bookmark");
    const merch = SITE_DATA.works.merchandise[1];

    container.innerHTML = `
      <div class="merch-visual-box">
        <div class="bookmark-fan">
          ${SITE_DATA.characters
            .map(
              (c) => `
              <div class="bookmark-strip" style="--bm-accent:${c.accentColor}">
                <span class="bookmark-hole" aria-hidden="true"></span>
                <div class="bookmark-art">
                  <img src="${c.image}" alt="${c.name}角色書籤" loading="lazy" />
                </div>
                <span class="bookmark-label">${c.name.replace("山脈", "")}</span>
              </div>`
            )
            .join("")}
        </div>
        <p style="font-size:0.82rem;color:var(--c-ink-muted);">滑鼠移至書籤上方可細看五大山脈守護神立繪</p>
      </div>

      <div class="merch-info">
        <p class="eyebrow">衍生文創・一套 5 款</p>
        <h3>${merch.name}</h3>
        <p class="merch-tagline">${merch.tagline}</p>
        <p class="merch-concept">${merch.concept}</p>
        <dl class="spec-list">
          ${merch.specs
            .map(
              (s) => `
              <div class="spec-row">
                <dt>${s.label}</dt>
                <dd>${s.value}</dd>
              </div>`
            )
            .join("")}
        </dl>
      </div>
    `;
  }

  // ==================== 第一幕互動視差長卷 (GSAP + Lenis + 高效能靈氣粒子) ====================
  function initScrollytelling() {
    const act1 = document.getElementById("act-1");
    if (!act1) return;

    // 1. Canvas 金色靈氣粒子特效（預先繪製離屏光點貼圖，免去每幀 shadowBlur 耗能）
    const canvas = document.getElementById("spirit-particles");
    if (canvas && !REDUCED_MOTION.matches) {
      const ctx = canvas.getContext("2d");
      const particles = [];
      let isAct1InView = true;

      // 預先建立 24x24 發光粒子貼圖（效能比每幀 shadowBlur 快百倍）
      const sprite = document.createElement("canvas");
      sprite.width = 24;
      sprite.height = 24;
      const sctx = sprite.getContext("2d");
      const grad = sctx.createRadialGradient(12, 12, 0.5, 12, 12, 11);
      grad.addColorStop(0, "rgba(255, 240, 185, 1)");
      grad.addColorStop(0.35, "rgba(245, 215, 120, 0.75)");
      grad.addColorStop(1, "rgba(245, 215, 120, 0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 24, 24);

      function resizeCanvas() {
        canvas.width = canvas.clientWidth || window.innerWidth;
        canvas.height = canvas.clientHeight || window.innerHeight;
      }
      window.addEventListener("resize", resizeCanvas, { passive: true });
      resizeCanvas();

      if ("IntersectionObserver" in window) {
        const visObs = new IntersectionObserver(
          (entries) => {
            isAct1InView = entries[0].isIntersecting;
          },
          { rootMargin: "100px 0px" }
        );
        visObs.observe(act1);
      }

      for (let i = 0; i < 48; i++) {
        particles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          size: (Math.random() * 2.2 + 0.8) * 6,
          speedY: Math.random() * 0.55 + 0.2,
          speedX: (Math.random() - 0.5) * 0.35,
          alpha: Math.random() * 0.7 + 0.2,
          pulse: Math.random() * 0.018 + 0.005
        });
      }

      function animateParticles() {
        if (currentPage === "story" && isAct1InView) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.y -= p.speedY;
            p.x += p.speedX;
            p.alpha += p.pulse;
            if (p.alpha > 0.9 || p.alpha < 0.15) p.pulse = -p.pulse;
            if (p.y < -16) {
              p.y = canvas.height + 16;
              p.x = Math.random() * canvas.width;
            }
            ctx.globalAlpha = p.alpha;
            ctx.drawImage(sprite, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }
          ctx.globalAlpha = 1;
        }
        requestAnimationFrame(animateParticles);
      }
      animateParticles();
    }

    // 1.5 迷霧粒子畫布（柔和雲霧微團＋金砂水霧微粒，僅在轉場可見時運算）
    const mistCanvas = document.getElementById("mist-particles");
    if (mistCanvas && !REDUCED_MOTION.matches) {
      const mctx = mistCanvas.getContext("2d");

      // 離屏貼圖 A：柔和雲霧團（64x64）
      const puffSprite = document.createElement("canvas");
      puffSprite.width = 64;
      puffSprite.height = 64;
      const pctx = puffSprite.getContext("2d");
      const pGrad = pctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      pGrad.addColorStop(0, "rgba(250, 247, 238, 0.55)");
      pGrad.addColorStop(0.55, "rgba(224, 235, 231, 0.25)");
      pGrad.addColorStop(1, "rgba(224, 235, 231, 0)");
      pctx.fillStyle = pGrad;
      pctx.fillRect(0, 0, 64, 64);

      // 離屏貼圖 B：金砂水霧光點（20x20）
      const moteSprite = document.createElement("canvas");
      moteSprite.width = 20;
      moteSprite.height = 20;
      const gctx = moteSprite.getContext("2d");
      const gGrad = gctx.createRadialGradient(10, 10, 0.5, 10, 10, 9);
      gGrad.addColorStop(0, "rgba(255, 245, 205, 0.95)");
      gGrad.addColorStop(0.45, "rgba(230, 198, 120, 0.55)");
      gGrad.addColorStop(1, "rgba(230, 198, 120, 0)");
      gctx.fillStyle = gGrad;
      gctx.fillRect(0, 0, 20, 20);

      function resizeMistCanvas() {
        mistCanvas.width = mistCanvas.clientWidth || window.innerWidth;
        mistCanvas.height = mistCanvas.clientHeight || window.innerHeight;
      }
      window.addEventListener("resize", resizeMistCanvas, { passive: true });
      resizeMistCanvas();

      const mistPuffs = [];
      for (let i = 0; i < 24; i++) {
        const fromLeft = i % 2 === 0;
        mistPuffs.push({
          x: Math.random() * mistCanvas.width,
          y: Math.random() * mistCanvas.height,
          size: Math.random() * 140 + 90,
          vx: (fromLeft ? -1 : 1) * (Math.random() * 0.65 + 0.25),
          vy: (Math.random() - 0.5) * 0.35,
          alpha: Math.random() * 0.45 + 0.2
        });
      }

      const mistMotes = [];
      for (let i = 0; i < 42; i++) {
        mistMotes.push({
          x: Math.random() * mistCanvas.width,
          y: Math.random() * mistCanvas.height,
          size: Math.random() * 11 + 5,
          vx: (Math.random() - 0.5) * 0.9,
          vy: -(Math.random() * 0.6 + 0.2),
          alpha: Math.random() * 0.75 + 0.2,
          pulse: Math.random() * 0.02 + 0.006
        });
      }

      function animateMistParticles() {
        const currentOpacity = parseFloat(mistCanvas.style.opacity || "0");
        if (currentPage === "story" && currentOpacity > 0.02) {
          mctx.clearRect(0, 0, mistCanvas.width, mistCanvas.height);

          for (let i = 0; i < mistPuffs.length; i++) {
            const p = mistPuffs[i];
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < -p.size) p.x = mistCanvas.width + p.size * 0.5;
            if (p.x > mistCanvas.width + p.size) p.x = -p.size * 0.5;
            if (p.y < -p.size) p.y = mistCanvas.height + p.size * 0.5;
            if (p.y > mistCanvas.height + p.size) p.y = -p.size * 0.5;
            mctx.globalAlpha = p.alpha;
            mctx.drawImage(puffSprite, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }

          for (let i = 0; i < mistMotes.length; i++) {
            const m = mistMotes[i];
            m.x += m.vx;
            m.y += m.vy;
            m.alpha += m.pulse;
            if (m.alpha > 0.92 || m.alpha < 0.15) m.pulse = -m.pulse;
            if (m.y < -14) {
              m.y = mistCanvas.height + 14;
              m.x = Math.random() * mistCanvas.width;
            }
            if (m.x < -14) m.x = mistCanvas.width + 14;
            if (m.x > mistCanvas.width + 14) m.x = -14;
            mctx.globalAlpha = m.alpha;
            mctx.drawImage(moteSprite, m.x - m.size * 0.5, m.y - m.size * 0.5, m.size, m.size);
          }
          mctx.globalAlpha = 1;
        }
        requestAnimationFrame(animateMistParticles);
      }
      animateMistParticles();
    }

    if (REDUCED_MOTION.matches) return;

    // 2. Lenis 平滑滾動（降低阻尼時間，避免跟手延遲感）
    if (typeof Lenis !== "undefined" && typeof gsap !== "undefined") {
      lenisInstance = new Lenis({ duration: 0.75, smoothWheel: true });
      if (typeof ScrollTrigger !== "undefined") {
        lenisInstance.on("scroll", ScrollTrigger.update);
      }
      gsap.ticker.add((time) => {
        lenisInstance.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    }

    // 2.5 生成高密度動態三層雲海（27 朵底層巨雲＋15 朵中層流雲＋12 朵前景浮雲＝54 朵，自帶左右飄動且完全鋪滿零漏縫）
    const openingCloudsEl = document.getElementById("s1-opening-clouds");
    const openingCloudSpecs = [];
    if (openingCloudsEl && !openingCloudsEl.querySelector(".s1-part-cloud")) {
      const frag = document.createDocumentFragment();
      let cloudCounter = 0;

      const addOpeningCloud = ({
        src,
        tierClass,
        leftPct,
        topPct,
        widthVw,
        minWidthPx,
        flipX,
        rotate,
        initialOpacity,
        outX,
        outY,
        endScale,
        duration,
        startAt,
        driftSpeedSec
      }) => {
        const wrap = document.createElement("div");
        wrap.className = `s1-part-cloud ${tierClass}`;
        wrap.setAttribute("aria-hidden", "true");
        wrap.style.left = `${leftPct.toFixed(1)}%`;
        wrap.style.top = `${topPct.toFixed(1)}%`;
        wrap.style.width = `${widthVw.toFixed(1)}vw`;
        if (minWidthPx) wrap.style.minWidth = minWidthPx;
        wrap.style.opacity = String(initialOpacity);
        wrap.style.transform = `rotate(${rotate}deg) scaleX(${flipX})`;

        const img = document.createElement("img");
        img.src = src;
        img.alt = "";
        const floatClass = cloudCounter % 2 === 0 ? "s1-float-a" : "s1-float-b";
        img.className = `s1-part-cloud-img ${floatClass}`;
        const durSec = driftSpeedSec || (12 + (cloudCounter % 7) * 1.6);
        const delaySec = -((cloudCounter * 2.3) % durSec);
        img.style.setProperty("--cloud-drift-dur", `${durSec.toFixed(1)}s`);
        img.style.setProperty("--cloud-drift-delay", `${delaySec.toFixed(1)}s`);

        wrap.appendChild(img);
        frag.appendChild(wrap);
        cloudCounter++;

        openingCloudSpecs.push({
          el: wrap,
          flipX,
          rotate,
          initialOpacity,
          outX,
          outY,
          endScale,
          duration,
          startAt
        });
      };

      const naturalClouds = [
        "scene/scene-1/clouds-hd/cloud_natural_large_1.png",
        "scene/scene-1/clouds-hd/cloud_natural_large_2.png",
        "scene/scene-1/clouds-hd/cloud_natural_large_3.png",
        "scene/scene-1/clouds-hd/cloud_natural_large_4.png"
      ];

      // 1) 27 朵底層巨雲（5 列 × 5 欄三重交疊 ＋ 左右與中央鎖心巨雲，飄動時依然 100% 密實鋪滿零破口）
      const backRows = [-24, -1, 22, 46, 69];
      const backCols = [
        { left: -24, srcIdx: 0, flip: 1 },
        { left: 0, srcIdx: 2, flip: -1 },
        { left: 24, srcIdx: 1, flip: 1 },
        { left: 48, srcIdx: 3, flip: -1 },
        { left: 70, srcIdx: 0, flip: -1 }
      ];
      const backSpots = [];
      backRows.forEach((topVal, rIdx) => {
        backCols.forEach((colCfg, cIdx) => {
          const jitterX = (Math.random() - 0.5) * 3.5;
          const jitterY = (Math.random() - 0.5) * 3.5;
          const src = naturalClouds[(colCfg.srcIdx + rIdx + cIdx) % naturalClouds.length];
          backSpots.push({
            left: colCfg.left + jitterX,
            top: topVal + jitterY,
            src,
            flip: (rIdx + cIdx) % 2 === 0 ? colCfg.flip : -colCfg.flip,
            widthVw: 70 + Math.random() * 10
          });
        });
      });
      // 中央與左側邊緣補強巨雲
      backSpots.push(
        {
          left: -22,
          top: 32,
          src: "scene/scene-1/clouds-hd/cloud_natural_large_3.png",
          flip: 1,
          widthVw: 76
        },
        {
          left: 14,
          top: 22,
          src: "scene/scene-1/clouds-hd/cloud_natural_large_1.png",
          flip: -1,
          widthVw: 78
        }
      );

      backSpots.forEach((spot) => {
        const widthVw = spot.widthVw;
        const centerX = spot.left + widthVw * 0.5;
        const centerY = spot.top + 22;
        const dx = centerX - 50;
        const dy = centerY - 50;
        const distNorm = Math.min(1, Math.hypot(dx, dy) / 74);
        const rotate = Number(((Math.random() - 0.5) * 4).toFixed(1));

        addOpeningCloud({
          src: spot.src,
          tierClass: "s1-tier-back",
          leftPct: spot.left,
          topPct: spot.top,
          widthVw,
          minWidthPx: "520px",
          flipX: spot.flip,
          rotate,
          initialOpacity: 1,
          outX: (dx >= 0 ? 1 : -1) * (92 + Math.random() * 22),
          outY: dy * 0.68,
          endScale: 1.14 + Math.random() * 0.08,
          duration: 0.2 + Math.random() * 0.035,
          startAt: Number((0.016 + distNorm * 0.024).toFixed(3)),
          driftSpeedSec: 15 + Math.random() * 6
        });
      });

      // 2) 15 朵中層錯落自然流雲（3 列 × 5 欄，寬度 34–48vw，增添撥雲層次厚度）
      const midRows = [-8, 26, 60];
      for (let r = 0; r < midRows.length; r++) {
        for (let col = 0; col < 5; col++) {
          const leftPct = col * 22 - 12 + (Math.random() - 0.5) * 8;
          const topPct = midRows[r] + (Math.random() - 0.5) * 10;
          const widthVw = 34 + Math.random() * 14;
          const centerX = leftPct + widthVw * 0.5;
          const centerY = topPct + 15;
          const dx = centerX - 50;
          const dy = centerY - 50;
          const distNorm = Math.min(1, Math.hypot(dx, dy) / 74);

          addOpeningCloud({
            src: naturalClouds[(r * 5 + col) % naturalClouds.length],
            tierClass: "s1-tier-mid",
            leftPct,
            topPct,
            widthVw,
            minWidthPx: "320px",
            flipX: (r + col) % 2 === 0 ? 1 : -1,
            rotate: Number(((Math.random() - 0.5) * 9).toFixed(1)),
            initialOpacity: Number((0.95 + Math.random() * 0.05).toFixed(2)),
            outX: (dx >= 0 ? 1 : -1) * (105 + Math.random() * 28),
            outY: dy * 0.76,
            endScale: 1.2 + Math.random() * 0.1,
            duration: 0.17 + Math.random() * 0.03,
            startAt: Number((0.006 + distNorm * 0.024).toFixed(3)),
            driftSpeedSec: 12 + Math.random() * 5
          });
        }
      }

      // 3) 12 朵前景自然浮雲（3 列 × 4 欄，寬度 22–34vw，較快飄移速度營造近景空氣感）
      const frontRows = [0, 34, 66];
      for (let r = 0; r < frontRows.length; r++) {
        for (let col = 0; col < 4; col++) {
          const leftPct = col * 26 - 6 + (Math.random() - 0.5) * 10;
          const topPct = frontRows[r] + (Math.random() - 0.5) * 12;
          const widthVw = 22 + Math.random() * 12;
          const centerX = leftPct + widthVw * 0.5;
          const centerY = topPct + 11;
          const dx = centerX - 50;
          const dy = centerY - 50;
          const distNorm = Math.min(1, Math.hypot(dx, dy) / 74);

          addOpeningCloud({
            src: naturalClouds[(r * 4 + col + 1) % naturalClouds.length],
            tierClass: "s1-tier-front",
            leftPct,
            topPct,
            widthVw,
            minWidthPx: "210px",
            flipX: Math.random() > 0.5 ? 1 : -1,
            rotate: Number(((Math.random() - 0.5) * 11).toFixed(1)),
            initialOpacity: Number((0.92 + Math.random() * 0.08).toFixed(2)),
            outX: (dx >= 0 ? 1 : -1) * (122 + Math.random() * 34),
            outY: dy * 0.85,
            endScale: 1.28 + Math.random() * 0.1,
            duration: 0.14 + Math.random() * 0.03,
            startAt: Number((distNorm * 0.022).toFixed(3)),
            driftSpeedSec: 9.5 + Math.random() * 4
          });
        }
      }

      openingCloudsEl.appendChild(frag);
    }

    // 3. GSAP ScrollTrigger 兩幕一鏡到底時間軸（第一幕 → 撥開迷霧穿越 → 第二幕）
    if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
      gsap.registerPlugin(ScrollTrigger);

      const tl = gsap.timeline({
        defaults: { force3D: true },
        scrollTrigger: {
          trigger: "#act-1",
          start: "top top",
          end: "bottom bottom",
          scrub: 0.35
        }
      });
      act1Timeline = tl;

      // --- 階段 A（0.00 ~ 0.48）：三層動態雲海撥開 → 臺灣群山島嶼維持原比例、雲朵自動飄動與文字上浮 ---
      // 雲底霧封層於開始撥雲瞬間先柔和退開，交由 54 朵實體手繪雲層層向外撥散
      tl.fromTo(
        ".s1-cloud-seal",
        { autoAlpha: 1 },
        { autoAlpha: 0, duration: 0.065, ease: "power1.out" },
        0.005
      );

      openingCloudSpecs.forEach((spec) => {
        tl.fromTo(
          spec.el,
          {
            xPercent: 0,
            yPercent: 0,
            rotation: spec.rotate,
            scaleX: spec.flipX,
            scaleY: 1,
            autoAlpha: spec.initialOpacity
          },
          {
            xPercent: spec.outX,
            yPercent: spec.outY,
            rotation: spec.rotate,
            scaleX: spec.flipX,
            scaleY: 1,
            autoAlpha: 0,
            duration: spec.duration,
            ease: "power2.out"
          },
          spec.startAt
        );
      });

      // 底部滾動提示快速淡出
      tl.to("#act1-scroll-cue", { opacity: 0, y: 12, duration: 0.05, ease: "power1.out" }, 0.02);

      // 第一幕敘事文字（單張字卡：待雲層撥開後於 0.17 浮現，0.33 往上淡出銜接俯衝轉場）
      tl.to("#act1-text1", { opacity: 1, y: 0, duration: 0.06, ease: "power2.out" }, 0.17)
        .to("#act1-text1", { opacity: 0, y: -38, duration: 0.05, ease: "power2.in" }, 0.33);

      // --- 階段 B（0.37 ~ 0.75）：地圖俯衝穿透 → 54 朵動態雲海綿密向內合圍鋪滿 → 再次層層撥開進入第二幕 ---
      tl.to(
        "#act-1 .s1-ocean",
        { scale: 3.15, duration: 0.17, ease: "power2.in" },
        0.37
      );
      tl.to(
        "#scene-1-group .s1-drift-cloud",
        { autoAlpha: 0, duration: 0.08, ease: "power2.in" },
        0.39
      );

      // 轉場封頂瞬間補上雲底霧封層，確保過場切換 100% 零縫隙
      tl.to(".s1-cloud-seal", { autoAlpha: 1, duration: 0.05, ease: "power1.in" }, 0.465)
        .to(".s1-cloud-seal", { autoAlpha: 0, duration: 0.075, ease: "power1.out" }, 0.545);

      openingCloudSpecs.forEach((spec) => {
        const gatherStart = Number((0.385 + spec.startAt * 0.65).toFixed(3));
        const gatherDur = Number((0.105 + (spec.duration - 0.14) * 0.3).toFixed(3));
        const reopenStart = Number((0.545 + spec.startAt * 0.9).toFixed(3));
        const reopenDur = Number((spec.duration * 0.88).toFixed(3));

        // 向內收攏合圍鋪滿畫面
        tl.to(
          spec.el,
          {
            xPercent: 0,
            yPercent: 0,
            autoAlpha: spec.initialOpacity,
            duration: gatherDur,
            ease: "power2.inOut"
          },
          gatherStart
        );

        // 切換完成後再次分層向外撥開
        tl.to(
          spec.el,
          {
            xPercent: spec.outX,
            yPercent: spec.outY,
            autoAlpha: 0,
            duration: reopenDur,
            ease: "power2.out"
          },
          reopenStart
        );
      });

      // 穿雲瞬間點綴金砂水霧微粒
      tl.fromTo(
        "#mist-particles",
        { opacity: 0 },
        { opacity: 0.85, duration: 0.07, ease: "power1.out" },
        0.44
      ).to(
        "#mist-particles",
        { opacity: 0, duration: 0.12, ease: "power2.out" },
        0.57
      );

      // 3) 趁 36 朵手繪雲朵於 0.51~0.53 完全封滿畫面時無縫切換第一幕 → 第二幕
      tl.to("#scene-1-group", { autoAlpha: 0, duration: 0.03, ease: "none" }, 0.505);
      tl.fromTo(
        "#scene-2-group",
        { autoAlpha: 0, scale: 1.08 },
        { autoAlpha: 1, scale: 1, duration: 0.09, ease: "power2.out" },
        0.51
      );

      // --- 階段 C（0.58 ~ 1.00）：第二幕雷雨護民緩緩推進（週期性雷光由 CSS 獨立控制） ---
      tl.to("#act-1 .s2-main", { scale: 1.12, duration: 0.42, ease: "none" }, 0.58);

      // 第二幕敘事文字（待手繪雲海再次撥開後浮現）
      tl.to("#act2-text1", { opacity: 1, y: 0, duration: 0.08, ease: "power2.out" }, 0.69)
        .to("#act2-text1", { opacity: 0, y: -36, duration: 0.08, ease: "power2.in" }, 0.89);

      // 4. 第二至四幕（鱗頁 03 — 12）：比照第一、二幕建立全螢幕黏性推進與字幕浮現時間軸
      sceneTrackMap.clear();
      document.querySelectorAll(".scene-track-chapter").forEach((trackEl) => {
        const groups = Array.from(trackEl.querySelectorAll(".chapter-scene-group"));
        if (!groups.length) return;

        trackEl.classList.add("is-scrolly-enhanced");
        const count = groups.length;
        const chapterTl = gsap.timeline({
          defaults: { force3D: true },
          scrollTrigger: {
            trigger: trackEl,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.35
          }
        });

        groups.forEach((group, idx) => {
          const page = group.dataset.chapterScene;
          const img = group.querySelector(".chapter-scene-img");
          const textEl = trackEl.querySelector(`[data-chapter-text="${page}"]`);
          const isLast = idx === count - 1;

          // 場景畫幅與特色轉場：依每幕故事語境客製化（洞口吸入／腳底橢圓靈流擴散／神域白光閃溶）
          if (idx === 0) {
            if (page === "07") {
              // 第 06 → 07 幕：從獵人腳底（55% 68%）以水平橢圓水波遮罩向外擴散開展
              gsap.set(group, { autoAlpha: 1, scale: 1, clipPath: "ellipse(14% 5% at 55% 68%)" });
              chapterTl.to(group, { clipPath: "ellipse(118% 96% at 55% 68%)", duration: 0.36, ease: "power2.out" }, 0);
            } else {
              gsap.set(group, { autoAlpha: 1, scale: 1 });
            }
          } else {
            const prevGroup = groups[idx - 1];
            if (page === "04") {
              // 第 03 → 04 幕：快速衝進洞口深處陷入幽暗隧道，隨即豁然開朗現出洞內五脈壁畫
              const caveRush = trackEl.querySelector("#fx-act2-cave-rush");
              if (caveRush) {
                chapterTl
                  .to(caveRush, { opacity: 1, duration: 0.15, ease: "power2.in" }, idx - 0.16)
                  .to(caveRush, { opacity: 0, duration: 0.24, ease: "power2.out" }, idx + 0.01);
              }
              chapterTl.to(prevGroup, { autoAlpha: 0, duration: 0.05, ease: "none" }, idx - 0.02);
              chapterTl.fromTo(
                group,
                { autoAlpha: 0, scale: 1.24 },
                { autoAlpha: 1, scale: 1, duration: 0.26, ease: "power3.out" },
                idx - 0.01
              );
            } else if (page === "09") {
              // 第 08 → 09 幕：五脈神域夢醒柔白聖光閃溶轉場
              const whiteFlash = trackEl.querySelector("#fx-act3-white-flash");
              if (whiteFlash) {
                chapterTl
                  .to(whiteFlash, { opacity: 0.9, duration: 0.16, ease: "power2.in" }, idx - 0.18)
                  .to(whiteFlash, { opacity: 0, duration: 0.24, ease: "power2.out" }, idx - 0.02);
              }
              chapterTl.to(prevGroup, { autoAlpha: 0, duration: 0.12, ease: "none" }, idx - 0.04);
              chapterTl.fromTo(group, { autoAlpha: 0, scale: 1.04 }, { autoAlpha: 1, scale: 1, duration: 0.16, ease: "power2.out" }, idx - 0.04);
            } else {
              chapterTl.to(prevGroup, { autoAlpha: 0, duration: 0.24, ease: "power1.inOut" }, idx - 0.14);
              chapterTl.fromTo(
                group,
                { autoAlpha: 0, scale: 1.05 },
                { autoAlpha: 1, scale: 1, duration: 0.26, ease: "power2.out" },
                idx - 0.14
              );
            }
          }

          // 客製化電影鏡頭運鏡
          if (img) {
            if (page === "03") {
              // 第 03 幕：前段緩慢逼近洞口，文字淡出後（0.66~1.02）指數加速直衝洞穴深處（70% 66%，放大至 4.6x）
              const s3Fx = group.querySelector(".scene-fx-layer");
              chapterTl
                .fromTo(img, { scale: 1 }, { scale: 1.08, duration: 0.66, ease: "none" }, idx)
                .to(img, { scale: 4.6, duration: 0.36, ease: "power4.in" }, idx + 0.66);
              if (s3Fx) {
                chapterTl.to(s3Fx, { opacity: 0, duration: 0.2, ease: "power2.in" }, idx + 0.72);
              }
            } else if (page === "05") {
              // 第 05 幕：預留適度防穿幫縮放（以偏上方 18% 為中心），確保強烈主震四邊不露黑縫且頂端鹿角與名牌完整呈現
              chapterTl.fromTo(img, { scale: 1.05 }, { scale: 1.11, duration: 1.06, ease: "none" }, idx);
            } else if (page === "06") {
              // 第 06 幕：整組 .chapter-scene-zoom 同步平移縮放，確保海岸太陽輪、雪山漩渦與守護神前景圖層像素鎖死
              const zoomTarget = group.querySelector(".chapter-scene-zoom") || img;
              chapterTl
                .fromTo(zoomTarget, { scale: 1.06, xPercent: 2.4, yPercent: 1.4 }, { xPercent: -2.4, yPercent: 1.2, duration: 0.48, ease: "power1.inOut" }, idx)
                .to(zoomTarget, { xPercent: 0, yPercent: -2.2, scale: 1.08, duration: 0.52, ease: "power1.inOut" }, idx + 0.48);
            } else if (page === "07" || page === "08" || page === "09" || page === "10" || page === "11") {
              // 第 07–11 幕：縮放 .chapter-scene-zoom（獨立於外層 .chapter-scene-stage 滑鼠視差），讓底圖、後方動效與前景去背人物像素級同步
              const zoomTarget = group.querySelector(".chapter-scene-zoom") || img;
              chapterTl.fromTo(
                zoomTarget,
                { scale: 1 },
                { scale: 1.07, duration: isLast ? 1.0 : 1.06, ease: "none" },
                idx
              );
            } else {
              chapterTl.fromTo(
                img,
                { scale: 1 },
                { scale: 1.07, duration: isLast ? 1.0 : 1.06, ease: "none" },
                idx
              );
            }
          }

          // 底部無邊界墨韻字幕卡：畫面就位後緩緩上浮，換幕前柔和往上淡出
          if (textEl) {
            const enterAt = idx === 0 ? 0.08 : idx + 0.14;
            const exitAt = page === "03" ? idx + 0.54 : isLast ? idx + 0.84 : idx + 0.74;
            chapterTl
              .to(textEl, { opacity: 1, y: 0, duration: 0.16, ease: "power2.out" }, enterAt)
              .to(textEl, { opacity: 0, y: -36, duration: 0.12, ease: "power2.in" }, exitAt);
          }

          // 紀錄每頁最佳落點進度（畫幅 100% 呈現且字幕清楚可見），供 3D 龍鱗卷軸與右側進度線精準定位
          sceneTrackMap.set(page, {
            trackEl,
            timeline: chapterTl,
            progress: (idx + 0.42) / count
          });
        });
      });
    }
  }

  // ==================== 第三至十二幕：專屬 Canvas 粒子、滑鼠提燈、護身符彩蛋與 12 頁進度線 ====================
  function initChapterInteractiveFx() {
    // 1. 右側極細 12 頁龍鱗進度脊線
    const spineEl = document.getElementById("story-progress-spine");
    const spineNodesEl = document.getElementById("story-spine-nodes");
    const allScenes = SITE_DATA.storyActs.flatMap((a) => a.scenes);
    let spineBtns = [];

    if (spineNodesEl && allScenes.length) {
      spineNodesEl.innerHTML = allScenes
        .map(
          (s) => `
          <button
            type="button"
            class="spine-node-btn"
            data-spine-page="${s.page}"
            aria-label="跳轉至第 ${s.page} 頁：${s.title}"
          >
            <span class="spine-dot" aria-hidden="true"></span>
            <span class="spine-tooltip" aria-hidden="true">${s.page}・${s.title}</span>
          </button>`
        )
        .join("");
      spineBtns = Array.from(spineNodesEl.querySelectorAll(".spine-node-btn"));
      spineNodesEl.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-spine-page]");
        if (!btn) return;
        const page = btn.dataset.spinePage;
        if (typeof jumpToStoryPageFn === "function") {
          jumpToStoryPageFn(page);
        }
      });
    }

    // 2. 第 09 幕：掌心護身符點擊展開修復智慧彩蛋
    const s9Interactive = document.getElementById("fx-s9-interactive");
    const s9Btn = document.getElementById("btn-s9-talisman");
    const s9Label = document.getElementById("s9-talisman-label");
    if (s9Interactive && s9Btn) {
      s9Btn.addEventListener("click", () => {
        const isOpen = s9Interactive.classList.toggle("is-open");
        s9Btn.setAttribute("aria-expanded", String(isOpen));
        if (s9Label) {
          s9Label.textContent = isOpen ? "收起修復智慧" : "點擊護身符・展開智慧";
        }
      });
    }

    // 3. 第 04 幕「滑鼠提燈照壁畫」＋ 第 08 幕微 3D 滑鼠視差 ＋ 沉浸式故事長卷「右上角選單按鈕」喚出／收合頁首
    const siteHeaderEl = document.getElementById("site-header");
    const storyMenuBtn = document.getElementById("btn-story-menu");
    const storyMenuText = document.getElementById("story-menu-text");
    let headerMenuOpen = false;
    let inStoryTracksNow = false;

    function syncCinemaHeader() {
      if (!siteHeaderEl) return;
      const inImmersiveStory = currentPage === "story" && inStoryTracksNow;
      if (!inImmersiveStory) {
        headerMenuOpen = false;
      }
      const shouldHide = inImmersiveStory && !headerMenuOpen;
      siteHeaderEl.classList.toggle("is-cinema-hidden", shouldHide);
      siteHeaderEl.classList.toggle("is-menu-summoned", inImmersiveStory && headerMenuOpen);

      if (storyMenuBtn) {
        storyMenuBtn.classList.toggle("is-visible", inImmersiveStory);
        storyMenuBtn.classList.toggle("is-open", inImmersiveStory && headerMenuOpen);
        storyMenuBtn.setAttribute("aria-expanded", String(inImmersiveStory && headerMenuOpen));
        storyMenuBtn.setAttribute("aria-label", headerMenuOpen ? "收合頁首導覽列" : "開啟頁首導覽選單");
      }
      if (storyMenuText) {
        storyMenuText.textContent = headerMenuOpen ? "收合" : "選單";
      }
    }

    if (storyMenuBtn) {
      storyMenuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        headerMenuOpen = !headerMenuOpen;
        syncCinemaHeader();
      });
    }

    // 點擊頁首內導覽按鈕、點擊頁首外部畫面、或按 Esc 鍵時，自動收合已喚出的頁首
    if (siteHeaderEl) {
      siteHeaderEl.addEventListener("click", (e) => {
        if (headerMenuOpen && e.target.closest("[data-nav]")) {
          headerMenuOpen = false;
          syncCinemaHeader();
        }
      });
    }

    document.addEventListener("pointerdown", (e) => {
      if (!headerMenuOpen) return;
      if (siteHeaderEl && siteHeaderEl.contains(e.target)) return;
      if (storyMenuBtn && storyMenuBtn.contains(e.target)) return;
      headerMenuOpen = false;
      syncCinemaHeader();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && headerMenuOpen) {
        headerMenuOpen = false;
        syncCinemaHeader();
      }
    });

    const scene4El = document.getElementById("scene-04");
    const scene4Hint = document.getElementById("fx-s4-hint");
    const scene5El = document.getElementById("scene-05");
    const scene5Stage = scene5El ? scene5El.querySelector(".chapter-scene-stage") : null;
    const scene8El = document.getElementById("scene-08");
    const scene8Stage = scene8El ? scene8El.querySelector(".chapter-scene-stage") : null;
    const scene9El = document.getElementById("scene-09");

    const lantern = {
      x: 52,
      y: 48,
      tx: 52,
      ty: 48,
      fx: 52,
      fy: 48,
      userActive: false,
      lastMove: 0,
      flicker: 1,
      flickerTarget: 1,
      nextFlickerAt: 0,
      gustX: 0,
      gustTargetX: 0,
      gustY: 0,
      gustTargetY: 0,
      nextGustAt: 0
    };
    const parallax8 = { x: 0, y: 0, tx: 0, ty: 0 };

    window.addEventListener(
      "pointermove",
      (e) => {
        if (currentPage !== "story" || REDUCED_MOTION.matches) return;
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 100;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 100;
        lantern.tx = Math.max(8, Math.min(92, nx));
        lantern.ty = Math.max(10, Math.min(88, ny));
        lantern.userActive = true;
        lantern.lastMove = performance.now();
        if (scene4Hint && !scene4Hint.classList.contains("is-discovered") && isSceneElVisible(scene4El, 0.4)) {
          scene4Hint.classList.add("is-discovered");
        }
        parallax8.tx = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * -22;
        parallax8.ty = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * -16;
      },
      { passive: true }
    );

    function isSceneElVisible(el, threshold = 0.25) {
      if (!el) return false;
      const track = el.closest(".scene-track");
      if (track) {
        const r = track.getBoundingClientRect();
        if (r.bottom <= 40 || r.top >= window.innerHeight - 40) return false;
      }
      const st = window.getComputedStyle(el);
      return st.visibility !== "hidden" && parseFloat(st.opacity || "0") > threshold;
    }

    function getElOpacity(el) {
      if (!el) return 0;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 40 || r.top >= window.innerHeight - 40) return 0;
      const st = window.getComputedStyle(el);
      if (st.visibility === "hidden") return 0;
      return parseFloat(st.opacity || "0");
    }

    // 4. 狀態輪詢：更新第 05 幕擬真地震波形（P波→S波主震→餘震）＋全屏閃電、第 09 幕護身符按鈕啟用，以及右側 12 頁進度線
    let wasS5Visible = false;
    let s5QuakeTimerId = null;
    let s5FlashTimerId = null;
    let s5FlashCleanupId = null;
    const s5LightningEl = scene5El ? scene5El.querySelector(".fx-s5-lightning") : null;
    const s5QuakeState = { active: false, startTime: 0, durationMs: 2150, seed: 0 };

    function resetS5QuakeVars() {
      s5QuakeState.active = false;
      if (scene5Stage) {
        scene5Stage.style.transform = "translate3d(0px, 0px, 0) rotate(0deg)";
      }
    }

    function triggerS5Quake() {
      if (!scene5El || REDUCED_MOTION.matches) return;
      s5QuakeState.active = true;
      s5QuakeState.startTime = performance.now();
      s5QuakeState.durationMs = 2000 + Math.random() * 350;
      s5QuakeState.seed = Math.random() * 100;
    }

    function triggerS5Flash() {
      if (!s5LightningEl || REDUCED_MOTION.matches) return;
      s5LightningEl.classList.remove("is-flashing");
      void s5LightningEl.offsetWidth;
      s5LightningEl.classList.add("is-flashing");
      if (s5FlashCleanupId) clearTimeout(s5FlashCleanupId);
      s5FlashCleanupId = setTimeout(() => {
        s5LightningEl.classList.remove("is-flashing");
      }, 800);
    }

    function stopS5Effects() {
      if (s5QuakeTimerId) {
        clearTimeout(s5QuakeTimerId);
        s5QuakeTimerId = null;
      }
      if (s5FlashTimerId) {
        clearTimeout(s5FlashTimerId);
        s5FlashTimerId = null;
      }
      if (s5FlashCleanupId) {
        clearTimeout(s5FlashCleanupId);
        s5FlashCleanupId = null;
      }
      resetS5QuakeVars();
      if (s5LightningEl) s5LightningEl.classList.remove("is-flashing");
    }

    function startS5Effects() {
      stopS5Effects();
      if (REDUCED_MOTION.matches) return;

      // 進場立刻爆發一波擬真強震（P波前震 → S波劇烈主震 → 餘震衰減），之後每隔 4.4 ~ 5.2 秒不規則再震
      function scheduleNextS5Quake(delayMs) {
        s5QuakeTimerId = setTimeout(() => {
          if (currentPage === "story" && !document.hidden && isSceneElVisible(scene5El, 0.45)) {
            triggerS5Quake();
            scheduleNextS5Quake(4400 + Math.random() * 800);
          } else {
            stopS5Effects();
          }
        }, delayMs);
      }
      triggerS5Quake();
      scheduleNextS5Quake(4600);

      // 進場 0.95 秒後觸發全屏閃電雙閃，之後每 4.8 秒重複閃電（與地震錯開節奏更有層次）
      function scheduleNextS5Flash(delayMs) {
        s5FlashTimerId = setTimeout(() => {
          if (currentPage === "story" && !document.hidden && isSceneElVisible(scene5El, 0.45)) {
            triggerS5Flash();
            scheduleNextS5Flash(4800);
          } else {
            stopS5Effects();
          }
        }, delayMs);
      }
      scheduleNextS5Flash(950);
    }

    const trackEls = ["act-1", "act-2", "act-3", "act-4"].map((id) => document.getElementById(id)).filter(Boolean);
    const sceneElsByPage = new Map();
    allScenes.forEach((s) => {
      const id = s.page === "01" ? "scene-1-group" : s.page === "02" ? "scene-2-group" : `scene-${s.page}`;
      const el = document.getElementById(id);
      if (el) sceneElsByPage.set(s.page, el);
    });

    setInterval(() => {
      if (currentPage !== "story" || document.hidden) {
        inStoryTracksNow = false;
        syncCinemaHeader();
        if (spineEl) spineEl.classList.remove("is-visible");
        if (s9Interactive) s9Interactive.classList.remove("is-active");
        if (wasS5Visible) {
          wasS5Visible = false;
          stopS5Effects();
        }
        return;
      }

      // 第 05 幕重複地震＋全屏閃電生命週期控制
      const s5Vis = isSceneElVisible(scene5El, 0.45);
      if (s5Vis && !wasS5Visible) {
        wasS5Visible = true;
        startS5Effects();
      } else if (!s5Vis && wasS5Visible) {
        wasS5Visible = false;
        stopS5Effects();
      }

      // 第 09 幕掌心護身符互動區（僅在第 09 幕清晰可見時開放點擊）
      if (s9Interactive) {
        const s9Vis = isSceneElVisible(scene9El, 0.45);
        s9Interactive.classList.toggle("is-active", s9Vis);
        if (!s9Vis && s9Interactive.classList.contains("is-open")) {
          s9Interactive.classList.remove("is-open");
          if (s9Btn) s9Btn.setAttribute("aria-expanded", "false");
          if (s9Label) s9Label.textContent = "點擊護身符・展開智慧";
        }
      }

      // 右側 12 頁龍鱗進度線顯示與當前頁高亮 ＋ 沉浸閱讀自動隱藏頂部頁首
      if (spineEl && trackEls.length) {
        const firstRect = trackEls[0].getBoundingClientRect();
        const lastRect = trackEls[trackEls.length - 1].getBoundingClientRect();
        const inStoryTracks = firstRect.top < window.innerHeight * 0.55 && lastRect.bottom > window.innerHeight * 0.35;
        inStoryTracksNow = firstRect.top <= 48 && lastRect.bottom > window.innerHeight * 0.35;
        syncCinemaHeader();
        spineEl.classList.toggle("is-visible", inStoryTracks);

        if (inStoryTracks) {
          let activePage = null;
          let bestOpacity = 0;
          sceneElsByPage.forEach((el, page) => {
            const track = el.closest(".scene-track");
            if (!track) return;
            const r = track.getBoundingClientRect();
            if (r.top <= window.innerHeight * 0.55 && r.bottom >= window.innerHeight * 0.45) {
              const op = getElOpacity(el);
              if (op >= bestOpacity) {
                bestOpacity = op;
                activePage = page;
              }
            }
          });
          if (activePage) {
            spineBtns.forEach((btn) => {
              const isCur = btn.dataset.spinePage === activePage;
              btn.classList.toggle("is-current", isCur);
              if (isCur) btn.setAttribute("aria-current", "step");
              else btn.removeAttribute("aria-current");
            });
          }
        }
      }
    }, 180);

    if (REDUCED_MOTION.matches) return;

    // 5. 統一 60fps 三幕 Canvas 粒子引擎＋前後景深度分層畫布（僅在該章節位於視窗內時繪製，低耗能零卡頓）
    const act2Canvas = document.querySelector('[data-chapter-canvas="act-2"]');
    const act3Canvas = document.querySelector('[data-chapter-canvas="act-3"]');
    const act4Canvas = document.querySelector('[data-chapter-canvas="act-4"]');
    const s6BackCanvas = document.getElementById("fx-s6-back-canvas");
    const s6FrontCanvas = document.getElementById("fx-s6-front-canvas");
    const s7BackCanvas = document.getElementById("fx-s7-back-canvas");
    const s7FrontCanvas = document.getElementById("fx-s7-front-canvas");
    const s8BackCanvas = document.getElementById("fx-s8-back-canvas");
    const s10BackCanvas = document.getElementById("fx-s10-back-canvas");
    const s11BackCanvas = document.getElementById("fx-s11-back-canvas");
    const canvases = [
      act2Canvas,
      act3Canvas,
      act4Canvas,
      s6BackCanvas,
      s6FrontCanvas,
      s7BackCanvas,
      s7FrontCanvas,
      s8BackCanvas,
      s10BackCanvas,
      s11BackCanvas
    ].filter(Boolean);

    const s6Metrics = { vx: window.innerWidth * 0.305, vy: window.innerHeight * 0.27, sunX: window.innerWidth * 0.562, sunY: window.innerHeight * 0.74, drawW: window.innerWidth, drawH: window.innerHeight };
    const s7Metrics = { cx: window.innerWidth * 0.545, cy: window.innerHeight * 0.642, drawW: window.innerWidth, drawH: window.innerHeight };

    function mapScene16x9(vw, vh, posYFrac) {
      const imgAspect = 16 / 9;
      const viewAspect = vw / Math.max(1, vh);
      let drawW = vw;
      let drawH = vh;
      let offX = 0;
      let offY = 0;
      if (viewAspect > imgAspect) {
        drawH = vw / imgAspect;
        offY = (vh - drawH) * posYFrac;
      } else {
        drawW = vh * imgAspect;
        offX = (vw - drawW) * 0.5;
      }
      return { drawW, drawH, offX, offY };
    }

    function resizeChapterCanvases() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      canvases.forEach((c) => {
        c.width = vw;
        c.height = vh;
      });
      // 第 06 幕（object-position: center 16%）精準對齊雪山漩渦（0.305, 0.268）與海岸太陽輪（0.562, 0.742）
      const m6 = mapScene16x9(vw, vh, 0.16);
      s6Metrics.vx = m6.offX + m6.drawW * 0.305;
      s6Metrics.vy = m6.offY + m6.drawH * 0.268;
      s6Metrics.sunX = m6.offX + m6.drawW * 0.562;
      s6Metrics.sunY = m6.offY + m6.drawH * 0.742;
      s6Metrics.drawW = m6.drawW;
      s6Metrics.drawH = m6.drawH;
      const s6Group = document.getElementById("scene-06");
      if (s6Group) {
        s6Group.style.setProperty("--s6-vx", `${s6Metrics.vx.toFixed(1)}px`);
        s6Group.style.setProperty("--s6-vy", `${s6Metrics.vy.toFixed(1)}px`);
        s6Group.style.setProperty("--s6-sun-x", `${s6Metrics.sunX.toFixed(1)}px`);
        s6Group.style.setProperty("--s6-sun-y", `${s6Metrics.sunY.toFixed(1)}px`);
      }
      // 第 07 幕（object-position: center 26%）精準對齊獵人雙腳水面（0.545, 0.642）
      const m7 = mapScene16x9(vw, vh, 0.26);
      s7Metrics.cx = m7.offX + m7.drawW * 0.545;
      s7Metrics.cy = m7.offY + m7.drawH * 0.642;
      s7Metrics.drawW = m7.drawW;
      s7Metrics.drawH = m7.drawH;
      const s7Group = document.getElementById("scene-07");
      if (s7Group) {
        s7Group.style.setProperty("--s7-cx", `${s7Metrics.cx.toFixed(1)}px`);
        s7Group.style.setProperty("--s7-cy", `${s7Metrics.cy.toFixed(1)}px`);
      }
      // 第 10 幕（object-position: center 26%）精準鎖定營火動畫區域（0.520..0.676, 0.580..0.945）
      const s10Group = document.getElementById("scene-10");
      if (s10Group) {
        s10Group.style.setProperty("--s10-fire-x", `${(m7.offX + m7.drawW * 0.52).toFixed(1)}px`);
        s10Group.style.setProperty("--s10-fire-y", `${(m7.offY + m7.drawH * 0.58).toFixed(1)}px`);
        s10Group.style.setProperty("--s10-fire-w", `${(m7.drawW * 0.156).toFixed(1)}px`);
        s10Group.style.setProperty("--s10-fire-h", `${(m7.drawH * 0.365).toFixed(1)}px`);
      }
    }
    resizeChapterCanvases();
    window.addEventListener("resize", resizeChapterCanvases, { passive: true });

    const w0 = window.innerWidth || 1440;
    const h0 = window.innerHeight || 900;

    // Act 2 粒子池（第 03 幕山林驟雨 84 道 ＋ 第 05/06 幕強颱狂風暴雨 280 道 / 第 04 幕洞穴微塵）
    const rainDrops = Array.from({ length: 280 }, (_, idx) => ({
      x: Math.random() * w0,
      y: Math.random() * h0,
      len: 16 + Math.random() * 26,
      speed: 11 + Math.random() * 12,
      alpha: 0.16 + Math.random() * 0.28,
      width: 0.8 + Math.random() * 1.15,
      isNear: idx < 36
    }));
    const caveDust = Array.from({ length: 38 }, () => ({
      x: Math.random() * w0,
      y: Math.random() * h0,
      r: 1.0 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.12 + Math.random() * 0.35),
      alpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2
    }));

    // 第 06 幕三脈專屬元素特效池：雪山手繪感水霧漩流＋飛濺水珠 / 阿里山立體砂岩巨石與碎石崩落 / 海岸巨浪飛沫
    const s6MistPuffs = Array.from({ length: 24 }, (_, i) => ({
      angle: (i / 24) * Math.PI * 2 + Math.random() * 0.4,
      radiusRatio: 0.09 + Math.random() * 0.19,
      speed: -(0.011 + Math.random() * 0.013),
      rx: 28 + Math.random() * 48,
      ry: 12 + Math.random() * 20,
      alpha: 0.14 + Math.random() * 0.18,
      phase: Math.random() * Math.PI * 2,
      isFoam: i % 2 === 0
    }));
    const s6WaterBeads = Array.from({ length: 38 }, (_, i) => ({
      angle: (i / 38) * Math.PI * 2 + Math.random() * 0.5,
      radiusRatio: 0.1 + Math.random() * 0.21,
      baseRadius: 0.1 + Math.random() * 0.18,
      speed: -(0.022 + Math.random() * 0.026),
      flingRate: 0.0007 + Math.random() * 0.0014,
      rx: 2.6 + Math.random() * 4.4,
      ry: 1.5 + Math.random() * 2.4,
      alpha: 0.52 + Math.random() * 0.38,
      isHollow: i % 4 === 0,
      life: Math.random()
    }));
    const s6Rocks = Array.from({ length: 24 }, (_, idx) => {
      const isBoulder = idx < 11;
      const sides = 5 + Math.floor(Math.random() * 3);
      const shape = Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        const rad = 0.68 + Math.random() * 0.38;
        return { cos: Math.cos(a) * rad, sin: Math.sin(a) * rad };
      });
      return {
        isBoulder,
        x: w0 * (0.64 + Math.random() * 0.34),
        y: h0 * (Math.random() * 0.85),
        vx: -(0.45 + Math.random() * 1.45),
        vy: isBoulder ? 1.1 + Math.random() * 1.8 : 1.7 + Math.random() * 2.6,
        size: isBoulder ? 14 + Math.random() * 12 : 6.5 + Math.random() * 6.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * (isBoulder ? 0.075 : 0.14),
        shape,
        warmTone: Math.random() > 0.35,
        alpha: 0.88 + Math.random() * 0.12
      };
    });
    const s6WaveSpray = Array.from({ length: 48 }, (_, i) => {
      const onLeft = i % 2 === 0;
      return {
        onLeft,
        x: w0 * (onLeft ? 0.03 + Math.random() * 0.28 : 0.68 + Math.random() * 0.28),
        y: h0 * (0.72 + Math.random() * 0.26),
        vx: (onLeft ? 1 : -1) * (1.1 + Math.random() * 2.6),
        vy: -(2.6 + Math.random() * 4.4),
        r: 2.0 + Math.random() * 3.8,
        life: Math.random()
      };
    });

    // Act 3 粒子池（第 07 幕 3D 環繞獵人前後的橢圓靈流線條：26 道腳底水面擴散波＋14 道螺旋上升繞身靈流 / 第 08 幕上升神域金塵）
    const spiritOrbiters = Array.from({ length: 40 }, (_, i) => {
      const isBodyWrap = i >= 26;
      return {
        angle: (i / 40) * Math.PI * 2 + Math.random() * 0.5,
        progress: (i % 20) / 20 + Math.random() * 0.04,
        expandSpeed: isBodyWrap ? 0.0022 + Math.random() * 0.0016 : 0.0028 + Math.random() * 0.002,
        spinSpeed: (isBodyWrap ? 0.015 + Math.random() * 0.01 : 0.011 + Math.random() * 0.008) * (i % 2 === 0 ? 1 : 0.84),
        arcLen: isBodyWrap ? 0.62 + Math.random() * 0.72 : 0.45 + Math.random() * 0.64,
        lineWidth: isBodyWrap ? 1.5 + Math.random() * 2.1 : 1.2 + Math.random() * 2.0,
        alpha: isBodyWrap ? 0.52 + Math.random() * 0.36 : 0.42 + Math.random() * 0.44,
        isGold: i % 3 === 0,
        isBodyWrap,
        liftRatio: isBodyWrap ? 0.08 + Math.random() * 0.24 : 0
      };
    });
    const sacredSpores = Array.from({ length: 44 }, () => ({
      x: Math.random() * w0,
      y: Math.random() * h0,
      r: 1.1 + Math.random() * 2.5,
      vy: -(0.35 + Math.random() * 0.75),
      vx: (Math.random() - 0.5) * 0.35,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2
    }));

    // Act 4 粒子池（第 10 幕營火火星 / 第 11 幕金塵 / 第 12 幕微風花瓣與光點）
    const fireEmbers = Array.from({ length: 56 }, () => ({
      x: w0 * (0.54 + Math.random() * 0.1),
      y: h0 * (0.68 + Math.random() * 0.14),
      r: 1.0 + Math.random() * 2.3,
      vy: -(0.9 + Math.random() * 1.9),
      drift: Math.random() * Math.PI * 2,
      life: Math.random()
    }));
    const finalePetals = Array.from({ length: 34 }, () => ({
      x: Math.random() * w0,
      y: Math.random() * h0,
      vx: 0.45 + Math.random() * 0.75,
      vy: 0.18 + Math.random() * 0.42,
      size: 2.2 + Math.random() * 3.4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.03,
      isGlow: Math.random() > 0.55,
      phase: Math.random() * Math.PI * 2
    }));

    const act2Track = document.getElementById("act-2");
    const act3Track = document.getElementById("act-3");
    const act4Track = document.getElementById("act-4");
    const s3El = document.getElementById("scene-03");
    const s6El = document.getElementById("scene-06");
    const s7El = document.getElementById("scene-07");
    const s10El = document.getElementById("scene-10");
    const s11El = document.getElementById("scene-11");
    const s12El = document.getElementById("scene-12");

    function isTrackVisible(track) {
      if (!track) return false;
      const r = track.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    }

    function animateChapterFx(now) {
      if (currentPage === "story" && !document.hidden) {
        const t = now * 0.001;

        // 平滑更新第 04 幕「搖曳燭火」提燈光源（暖橘燭光＋洞穴氣流飄動＋不規則明滅呼吸）
        if (scene4El && isTrackVisible(act2Track)) {
          if (!lantern.userActive || now - lantern.lastMove > 4200) {
            lantern.tx = 50 + Math.sin(t * 0.42) * 24;
            lantern.ty = 47 + Math.cos(t * 0.33) * 13;
          }
          lantern.x += (lantern.tx - lantern.x) * 0.075;
          lantern.y += (lantern.ty - lantern.y) * 0.075;

          // 擬真蠟燭照明閃爍節奏：平時細緻明滅，偶發受洞穴微風輕吹短暫壓暗縮圈後回亮
          if (now >= lantern.nextFlickerAt) {
            const draftDip = Math.random() < 0.24;
            lantern.flickerTarget = draftDip
              ? 0.54 + Math.random() * 0.16
              : 0.88 + Math.random() * 0.22;
            lantern.nextFlickerAt = now + (draftDip ? 65 + Math.random() * 85 : 85 + Math.random() * 160);
          }
          lantern.flicker += (lantern.flickerTarget - lantern.flicker) * 0.22;

          // 燭焰受微風輕偏產生的細膩照明飄移（緊跟游標，呈現火苗輕搖帶動洞壁光影晃動）
          if (now >= lantern.nextGustAt) {
            lantern.gustTargetX = (Math.random() - 0.5) * 2.8;
            lantern.gustTargetY = (Math.random() - 0.5) * 2.1;
            lantern.nextGustAt = now + 180 + Math.random() * 380;
          }
          lantern.gustX += (lantern.gustTargetX - lantern.gustX) * 0.1;
          lantern.gustY += (lantern.gustTargetY - lantern.gustY) * 0.1;

          const swayX =
            Math.sin(t * 3.1) * 0.85 +
            Math.sin(t * 7.4 + 0.8) * 0.52 +
            Math.sin(t * 15.2) * 0.22 +
            lantern.gustX * 0.72;
          const swayY =
            Math.cos(t * 2.6 + 0.4) * 0.65 +
            Math.sin(t * 6.5) * 0.44 +
            Math.cos(t * 13.7) * 0.18 +
            lantern.gustY * 0.65;

          // 真實蠟燭照明的亮度與光圈呼吸波形（同時驅動暗角邊界縮放與受照面微幅明暗）
          const flameLevel = Math.max(
            0.48,
            Math.min(
              1.12,
              lantern.flicker +
                Math.sin(t * 4.3) * 0.055 +
                Math.sin(t * 11.2 + 1.1) * 0.045 +
                Math.sin(t * 19.6) * 0.02
            )
          );

          const lx = Math.max(4, Math.min(96, lantern.x + swayX));
          const ly = Math.max(4, Math.min(96, lantern.y + swayY));
          const lx2 = Math.max(2, Math.min(98, lantern.x + swayX * 1.45));
          const ly2 = Math.max(2, Math.min(98, lantern.y - 1.4 + swayY * 1.35));

          lantern.fx = lx;
          lantern.fy = ly;

          // 蠟燭光圈 X/Y 獨立微幅伸縮（火苗拉長與輕晃時，周圍暗壁邊緣隨之活生生呼吸收放）
          const radX = 0.84 + (flameLevel - 0.48) * 0.42 + Math.sin(t * 8.4) * 0.024;
          const radY = 0.86 + (flameLevel - 0.48) * 0.46 + Math.cos(t * 6.9) * 0.032;
          // 中心明度壓暗值：火光穩亮時為 0（100% 呈現原畫清晰度），微風壓低火苗時短暫微暗至 ~0.22
          const veilDim = Math.max(0, Math.min(0.24, (1.02 - flameLevel) * 0.44));
          const warmOpacity = Math.max(0.45, Math.min(0.84, 0.52 + flameLevel * 0.28));
          const glowAlpha = Math.max(0.45, Math.min(1.05, flameLevel * 0.9));

          scene4El.style.setProperty("--lx", `${lx.toFixed(2)}%`);
          scene4El.style.setProperty("--ly", `${ly.toFixed(2)}%`);
          scene4El.style.setProperty("--lx2", `${lx2.toFixed(2)}%`);
          scene4El.style.setProperty("--ly2", `${ly2.toFixed(2)}%`);
          scene4El.style.setProperty("--lr-x", radX.toFixed(3));
          scene4El.style.setProperty("--lr-y", radY.toFixed(3));
          scene4El.style.setProperty("--lf-veil", veilDim.toFixed(3));
          scene4El.style.setProperty("--lf-warm", warmOpacity.toFixed(3));
          scene4El.style.setProperty("--lf-glow", glowAlpha.toFixed(3));
        }

        // 即時計算第 05 幕擬真多頻地震波形（直接驅動獨立外層 .chapter-scene-stage，絕不被 GSAP 的 translate:none 覆寫）
        if (scene5Stage && s5QuakeState.active) {
          const elapsed = Math.max(0, now - s5QuakeState.startTime);
          const u = elapsed / s5QuakeState.durationMs;
          if (u >= 1 || !isTrackVisible(act2Track)) {
            resetS5QuakeVars();
          } else {
            const sd = s5QuakeState.seed;
            const sec = elapsed * 0.001;
            let qx = 0;
            let qy = 0;
            let qr = 0;

            if (u < 0.2) {
              // Phase 1: P-wave 縱波前震（18–26Hz 高頻急促垂直微震，預警衝擊感）
              const env = u / 0.2;
              qy = (Math.sin(sec * 126 + sd) * 0.65 + Math.sin(sec * 168 + sd * 1.7) * 0.35) * 7.5 * env;
              qx = Math.sin(sec * 94 + sd * 0.8) * 4.0 * env;
            } else if (u < 0.65) {
              // Phase 2: S-wave 橫波主震（多組非整數倍頻疊加＋隨機高頻抖動，±24px 強烈左右上下撕裂劇震與微傾角）
              const localU = (u - 0.2) / 0.45;
              const surge = Math.sin(localU * Math.PI);
              const env = 0.45 + 0.55 * surge;
              const jx =
                Math.sin(sec * 64 + sd) * 0.5 +
                Math.sin(sec * 103 + sd * 1.9) * 0.32 +
                Math.sin(sec * 151 + sd * 2.7) * 0.18 +
                (Math.random() - 0.5) * 0.38;
              const jy =
                Math.sin(sec * 52 + sd * 1.3) * 0.48 +
                Math.sin(sec * 89 + sd * 2.3) * 0.34 +
                (Math.random() - 0.5) * 0.34;
              qx = jx * 24 * env;
              qy = jy * 16 * env;
              qr = (Math.sin(sec * 42 + sd * 0.7) * 0.7 + (Math.random() - 0.5) * 0.3) * 1.2 * env;
            } else {
              // Phase 3: Coda 餘震尾波（中低頻不規則擺盪指數衰減，並在 80% 處夾帶一小波餘震回彈）
              const localU = (u - 0.65) / 0.35;
              const aftershock = Math.exp(-Math.pow((localU - 0.42) / 0.14, 2)) * 0.4;
              const decay = Math.pow(1 - localU, 1.7) * 0.55 + aftershock;
              qx = (Math.sin(sec * 34 + sd) * 0.65 + Math.sin(sec * 58 + sd * 1.4) * 0.35) * 17 * decay;
              qy = Math.sin(sec * 44 + sd * 2.1) * 10 * decay;
              qr = Math.sin(sec * 26 + sd) * 0.7 * decay;
            }

            scene5Stage.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) rotate(${qr.toFixed(2)}deg)`;
          }
        }

        // 平滑更新第 08 幕滑鼠微視差（同樣作用於獨立外層 .chapter-scene-stage，絕不被 GSAP 覆寫）
        if (scene8Stage && isTrackVisible(act3Track)) {
          parallax8.x += (parallax8.tx - parallax8.x) * 0.06;
          parallax8.y += (parallax8.ty - parallax8.y) * 0.06;
          scene8Stage.style.transform = `translate3d(${parallax8.x.toFixed(2)}px, ${parallax8.y.toFixed(2)}px, 0)`;
        }

        // --- Act 2 Canvas（第 03 幕斜雨 / 第 04 幕壁畫金塵 / 第 05-06 幕風暴飛瓣與碎屑） ---
        if (act2Canvas && isTrackVisible(act2Track)) {
          const ctx = act2Canvas.getContext("2d");
          const W = act2Canvas.width;
          const H = act2Canvas.height;
          ctx.clearRect(0, 0, W, H);

          const op3 = getElOpacity(s3El);
          const op4 = getElOpacity(scene4El);
          const op5 = getElOpacity(scene5El);
          const op6 = getElOpacity(s6El);

          const stormWeight = Math.max(op5, op6);
          const rainWeight = Math.max(op3, stormWeight);
          if (rainWeight > 0.04) {
            // 第 03 幕：深山傾盆驟雨（200 道粗密雨絲＋近景大水絲）；第 05、06 幕：強颱狂風暴雨（280 道更急斜雨柱）
            const isHeavyStorm = stormWeight >= op3;
            const dropCount = isHeavyStorm ? rainDrops.length : 200;
            const slant = isHeavyStorm ? 0.38 : 0.24;
            const speedMul = isHeavyStorm ? 1.85 : 1.5;
            const lenMul = isHeavyStorm ? 1.95 : 1.65;
            const alphaMul = isHeavyStorm ? 1.65 : 1.45;
            const widthMul = isHeavyStorm ? 1.65 : 1.4;
            const rainRgb = op5 > 0.35 ? "244, 232, 222" : "220, 240, 246";

            ctx.save();
            ctx.lineCap = "round";
            for (let i = 0; i < dropCount; i++) {
              const d = rainDrops[i];
              const isNearDrop = isHeavyStorm ? d.isNear : i < 24;
              const nearBoost = isNearDrop ? (isHeavyStorm ? 1.45 : 1.3) : 1.0;
              const stepY = d.speed * speedMul * nearBoost;
              d.y += stepY;
              d.x -= stepY * slant;
              if (d.y > H + 48 || d.x < -80) {
                d.y = -Math.random() * 180;
                d.x = Math.random() * (W + 380);
              }
              const drawLen = d.len * lenMul * nearBoost;
              const maxAlpha = isHeavyStorm ? 0.78 : 0.72;
              const drawAlpha = Math.min(maxAlpha, d.alpha * alphaMul * rainWeight * (isNearDrop ? 1.15 : 1));
              ctx.strokeStyle = `rgba(${rainRgb}, ${drawAlpha.toFixed(3)})`;
              ctx.lineWidth = d.width * widthMul * (isNearDrop ? 1.3 : 1);
              ctx.beginPath();
              ctx.moveTo(d.x, d.y);
              ctx.lineTo(d.x - drawLen * slant, d.y + drawLen);
              ctx.stroke();
            }
            ctx.restore();
          }

          const dustWeight = Math.max(op4, op5 * 0.85);
          if (dustWeight > 0.04) {
            const cLx = (lantern.fx / 100) * W;
            const cLy = (lantern.fy / 100) * H;
            const maxCandleDist = Math.max(W, H) * 0.38;
            for (let i = 0; i < caveDust.length; i++) {
              const p = caveDust[i];
              p.x += p.vx + (op5 > 0.3 ? 1.15 : Math.sin(t * 1.4 + p.phase) * 0.14);
              p.y += p.vy - (op4 > 0.35 ? 0.12 : 0);
              if (p.y < -12) p.y = H + 12;
              if (p.y > H + 12) p.y = -12;
              if (p.x > W + 12) p.x = -12;
              if (p.x < -12) p.x = W + 12;
              const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + p.phase);
              let candleBoost = 1;
              if (op4 > 0.35) {
                const dist = Math.hypot(p.x - cLx, p.y - cLy);
                candleBoost = 0.45 + 1.15 * Math.max(0, 1 - dist / maxCandleDist);
              }
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r * (op4 > 0.35 ? 1.05 : 1), 0, Math.PI * 2);
              const color = op4 > 0.35 ? "255, 192, 98" : "250, 240, 224";
              ctx.fillStyle = `rgba(${color}, ${(Math.min(0.92, p.alpha * pulse * candleBoost) * dustWeight).toFixed(3)})`;
              ctx.fill();
            }
          }

          // 第 06 幕三脈災難實時物理特效（分層版：雪山漩渦 3D 前後環繞守護神＋阿里山崩塌碎石＋海岸浪花）
          if (s6BackCanvas && s6FrontCanvas) {
            const b6Ctx = s6BackCanvas.getContext("2d");
            const f6Ctx = s6FrontCanvas.getContext("2d");
            b6Ctx.clearRect(0, 0, s6BackCanvas.width, s6BackCanvas.height);
            f6Ctx.clearRect(0, 0, s6FrontCanvas.width, s6FrontCanvas.height);

            if (op6 > 0.04) {
              // 1) 雪山山脈：手繪水彩感翻騰浪霧＋飛濺水滴珠粒（取代生硬細線，於守護神與鮭魚身後翻捲、於外圈浪峰前方飛濺）
              const vcx = s6Metrics.vx;
              const vcy = s6Metrics.vy;
              const vBase = Math.min(s6Metrics.drawW, s6Metrics.drawH);

              // 1A) 翻捲青白水霧浪沫團（順漩渦切線拉伸旋轉，柔和融入水彩浪濤）
              for (let i = 0; i < s6MistPuffs.length; i++) {
                const m = s6MistPuffs[i];
                m.angle += m.speed;
                const rxOrbit = vBase * m.radiusRatio * 1.24;
                const ryOrbit = vBase * m.radiusRatio * 0.94;
                const px = vcx + Math.cos(m.angle) * rxOrbit;
                const py = vcy + Math.sin(m.angle) * ryOrbit;
                const tangent = Math.atan2(Math.cos(m.angle) * ryOrbit, -Math.sin(m.angle) * rxOrbit);
                const pulse = 0.72 + 0.28 * Math.sin(t * 2.1 + m.phase);
                const isFrontMist = Math.sin(m.angle) > 0.38 && m.radiusRatio > 0.165;
                const tCtx = isFrontMist ? f6Ctx : b6Ctx;

                tCtx.save();
                tCtx.translate(px, py);
                tCtx.rotate(tangent);
                const grad = tCtx.createRadialGradient(0, 0, m.ry * 0.15, 0, 0, m.rx);
                const aPeak = m.alpha * pulse * op6;
                if (m.isFoam) {
                  grad.addColorStop(0, `rgba(244, 238, 226, ${aPeak.toFixed(3)})`);
                  grad.addColorStop(0.55, `rgba(182, 226, 224, ${(aPeak * 0.45).toFixed(3)})`);
                  grad.addColorStop(1, "rgba(182, 226, 224, 0)");
                } else {
                  grad.addColorStop(0, `rgba(116, 206, 208, ${aPeak.toFixed(3)})`);
                  grad.addColorStop(0.55, `rgba(62, 148, 158, ${(aPeak * 0.42).toFixed(3)})`);
                  grad.addColorStop(1, "rgba(62, 148, 158, 0)");
                }
                tCtx.scale(1, m.ry / m.rx);
                tCtx.beginPath();
                tCtx.arc(0, 0, m.rx, 0, Math.PI * 2);
                tCtx.fillStyle = grad;
                tCtx.fill();
                tCtx.restore();
              }

              // 1B) 呼應原畫筆觸的飛濺水滴珠粒（順渦流加速旋出，帶霜白內亮與深青水彩細邊）
              for (let i = 0; i < s6WaterBeads.length; i++) {
                const wb = s6WaterBeads[i];
                wb.angle += wb.speed;
                wb.radiusRatio += wb.flingRate;
                wb.life -= 0.009;
                if (wb.life <= 0 || wb.radiusRatio > 0.34) {
                  wb.radiusRatio = wb.baseRadius;
                  wb.angle = Math.random() * Math.PI * 2;
                  wb.life = 0.65 + Math.random() * 0.45;
                }
                const rxOrbit = vBase * wb.radiusRatio * 1.24;
                const ryOrbit = vBase * wb.radiusRatio * 0.94;
                const px = vcx + Math.cos(wb.angle) * rxOrbit;
                const py = vcy + Math.sin(wb.angle) * ryOrbit;
                const tangent = Math.atan2(Math.cos(wb.angle) * ryOrbit, -Math.sin(wb.angle) * rxOrbit);
                const fadeIn = Math.min(1, (1.1 - wb.life) * 3.5);
                const a = Math.min(0.88, wb.alpha * fadeIn * wb.life * op6);
                if (a <= 0.02) continue;

                const isFrontDrop = Math.sin(wb.angle) > 0.2 && wb.radiusRatio > 0.15;
                const tCtx = isFrontDrop ? f6Ctx : b6Ctx;
                tCtx.save();
                tCtx.translate(px, py);
                tCtx.rotate(tangent);
                tCtx.beginPath();
                tCtx.ellipse(0, 0, wb.rx, wb.ry, 0, 0, Math.PI * 2);
                if (wb.isHollow) {
                  tCtx.strokeStyle = `rgba(244, 236, 220, ${a.toFixed(3)})`;
                  tCtx.lineWidth = 1.45;
                  tCtx.stroke();
                } else {
                  tCtx.fillStyle = `rgba(244, 236, 222, ${(a * 0.92).toFixed(3)})`;
                  tCtx.fill();
                  tCtx.strokeStyle = `rgba(24, 74, 86, ${(a * 0.52).toFixed(3)})`;
                  tCtx.lineWidth = 1;
                  tCtx.stroke();
                }
                tCtx.restore();
              }

              // 2) 阿里山山脈：放大版手繪砂岩切面崩落巨石＋碎石（雙色受光／背光立體岩面，貼合原畫暖褐砂岩質感）
              f6Ctx.save();
              for (let i = 0; i < s6Rocks.length; i++) {
                const rk = s6Rocks[i];
                rk.vy += rk.isBoulder ? 0.095 : 0.125;
                rk.x += rk.vx;
                rk.y += rk.vy;
                rk.rot += rk.vrot;
                if (rk.y > H + 48 || rk.x < W * 0.54) {
                  rk.x = W * (0.64 + Math.random() * 0.34);
                  rk.y = H * (0.02 + Math.random() * 0.24);
                  rk.vx = -(0.45 + Math.random() * 1.45);
                  rk.vy = rk.isBoulder ? 0.9 + Math.random() * 1.6 : 1.4 + Math.random() * 2.3;
                }
                const a = rk.alpha * op6;
                f6Ctx.save();
                f6Ctx.translate(rk.x, rk.y);
                f6Ctx.rotate(rk.rot);

                // 完整岩石主體（中階暖砂岩色）
                f6Ctx.beginPath();
                rk.shape.forEach((pt, idxPt) => {
                  const px = pt.cos * rk.size;
                  const py = pt.sin * rk.size;
                  if (idxPt === 0) f6Ctx.moveTo(px, py);
                  else f6Ctx.lineTo(px, py);
                });
                f6Ctx.closePath();
                f6Ctx.fillStyle = rk.warmTone
                  ? `rgba(164, 134, 102, ${a.toFixed(3)})`
                  : `rgba(136, 112, 88, ${a.toFixed(3)})`;
                f6Ctx.fill();

                // 上左側受光面（暖杏黃砂岩高光切面，呼應原畫石塊亮面）
                const nPts = rk.shape.length;
                const halfCount = Math.max(2, Math.ceil(nPts / 2));
                f6Ctx.beginPath();
                f6Ctx.moveTo(0, -rk.size * 0.08);
                for (let k = 0; k <= halfCount; k++) {
                  const pt = rk.shape[k % nPts];
                  f6Ctx.lineTo(pt.cos * rk.size, pt.sin * rk.size);
                }
                f6Ctx.closePath();
                f6Ctx.fillStyle = rk.warmTone
                  ? `rgba(222, 194, 154, ${(a * 0.88).toFixed(3)})`
                  : `rgba(196, 170, 136, ${(a * 0.82).toFixed(3)})`;
                f6Ctx.fill();

                // 下右側背光陰影面（深褐岩壁暗面）
                f6Ctx.beginPath();
                f6Ctx.moveTo(0, -rk.size * 0.08);
                for (let k = halfCount; k <= nPts; k++) {
                  const pt = rk.shape[k % nPts];
                  f6Ctx.lineTo(pt.cos * rk.size, pt.sin * rk.size);
                }
                f6Ctx.closePath();
                f6Ctx.fillStyle = `rgba(92, 72, 56, ${(a * 0.72).toFixed(3)})`;
                f6Ctx.fill();

                // 手繪感深褐岩塊描邊
                f6Ctx.beginPath();
                rk.shape.forEach((pt, idxPt) => {
                  const px = pt.cos * rk.size;
                  const py = pt.sin * rk.size;
                  if (idxPt === 0) f6Ctx.moveTo(px, py);
                  else f6Ctx.lineTo(px, py);
                });
                f6Ctx.closePath();
                f6Ctx.strokeStyle = `rgba(54, 40, 30, ${(a * 0.62).toFixed(3)})`;
                f6Ctx.lineWidth = rk.isBoulder ? 1.5 : 1.05;
                f6Ctx.stroke();
                f6Ctx.restore();
              }
              f6Ctx.restore();

              // 3) 海岸山脈：左右巨浪拍岸飛濺浪花微粒（於海岸岩台前方爆裂飛散）
              for (let i = 0; i < s6WaveSpray.length; i++) {
                const sp = s6WaveSpray[i];
                sp.vy += 0.09;
                sp.x += sp.vx;
                sp.y += sp.vy;
                sp.life -= 0.015;
                if (sp.life <= 0 || sp.y > H + 20) {
                  sp.x = W * (sp.onLeft ? 0.03 + Math.random() * 0.25 : 0.72 + Math.random() * 0.25);
                  sp.y = H * (0.76 + Math.random() * 0.2);
                  sp.vx = (sp.onLeft ? 1 : -1) * (1.0 + Math.random() * 2.4);
                  sp.vy = -(2.4 + Math.random() * 4.0);
                  sp.life = 0.7 + Math.random() * 0.5;
                }
                const a = Math.min(0.82, sp.life * 0.8 * op6);
                f6Ctx.beginPath();
                f6Ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
                f6Ctx.fillStyle = `rgba(236, 246, 248, ${a.toFixed(3)})`;
                f6Ctx.fill();
              }
            }
          }
        }

        // --- Act 3 Canvas（第 07 幕 3D 獵人前後雙層靈流線條 / 第 08 幕神域上升金色孢子） ---
        if (act3Canvas && isTrackVisible(act3Track)) {
          const ctx = act3Canvas.getContext("2d");
          const W = act3Canvas.width;
          const H = act3Canvas.height;
          ctx.clearRect(0, 0, W, H);

          const op7 = getElOpacity(s7El);
          const op8 = getElOpacity(scene8El);

          if (s7BackCanvas && s7FrontCanvas) {
            const bCtx = s7BackCanvas.getContext("2d");
            const fCtx = s7FrontCanvas.getContext("2d");
            bCtx.clearRect(0, 0, s7BackCanvas.width, s7BackCanvas.height);
            fCtx.clearRect(0, 0, s7FrontCanvas.width, s7FrontCanvas.height);

            if (op7 > 0.04) {
              // 以獵人雙腳水面（s7Metrics.cx, cy）為橢圓中心；前半圈 sin(θ)>=0 畫在獵人前景圖層上方，後半圈 sin(θ)<0 畫在獵人身體後方形成真實 3D 環繞遮擋
              const cx = s7Metrics.cx;
              const baseCy = s7Metrics.cy;
              const maxWaterRx = Math.max(s7Metrics.drawW * 0.56, 520);
              const maxBodyRx = Math.max(s7Metrics.drawW * 0.28, 260);
              const steps = 18;

              const drawArcSeg = (targetCtx, pts, rgb, peakA, lineW, isFront) => {
                if (pts.length < 2) return;
                const p0 = pts[0];
                const p1 = pts[pts.length - 1];
                const depthAlpha = isFront ? 1.0 : 0.86;
                const depthW = isFront ? 1.06 : 0.86;
                const aStart = peakA * p0.frac * p0.frac * depthAlpha;
                const aMid = peakA * Math.pow((p0.frac + p1.frac) * 0.5, 1.35) * depthAlpha;
                const aEnd = peakA * p1.frac * depthAlpha;
                const grad = targetCtx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
                grad.addColorStop(0, `rgba(${rgb}, ${aStart.toFixed(3)})`);
                grad.addColorStop(0.55, `rgba(${rgb}, ${aMid.toFixed(3)})`);
                grad.addColorStop(1, `rgba(${rgb}, ${aEnd.toFixed(3)})`);
                targetCtx.beginPath();
                targetCtx.moveTo(pts[0].x, pts[0].y);
                for (let k = 1; k < pts.length; k++) {
                  targetCtx.lineTo(pts[k].x, pts[k].y);
                }
                targetCtx.strokeStyle = grad;
                targetCtx.lineWidth = lineW * depthW;
                targetCtx.stroke();
              };

              bCtx.save();
              fCtx.save();
              bCtx.lineCap = "round";
              bCtx.lineJoin = "round";
              fCtx.lineCap = "round";
              fCtx.lineJoin = "round";

              for (let i = 0; i < spiritOrbiters.length; i++) {
                const o = spiritOrbiters[i];
                o.progress += o.expandSpeed;
                if (o.progress >= 1) {
                  o.progress -= 1;
                  o.angle = Math.random() * Math.PI * 2;
                }
                o.angle += o.spinSpeed * (1.28 - o.progress * 0.62);

                const easeR = o.isBodyWrap
                  ? 0.24 + Math.sin(o.progress * Math.PI) * 0.76
                  : 0.08 + Math.pow(o.progress, 0.88) * 0.92;
                const rx = (o.isBodyWrap ? maxBodyRx : maxWaterRx) * easeR;
                const ry = rx * (o.isBodyWrap ? 0.26 : 0.31);
                const cy = o.isBodyWrap
                  ? baseCy - o.liftRatio * o.progress * s7Metrics.drawH
                  : baseCy;

                const fadeIn = Math.min(1, o.progress / 0.14);
                const fadeOut = Math.pow(1 - o.progress, 1.3);
                const peakA = Math.min(0.9, o.alpha * fadeIn * fadeOut * op7);
                if (peakA <= 0.01) continue;

                const tailTheta = o.angle - o.arcLen;
                const rgb = o.isGold ? "255, 236, 182" : "172, 238, 232";
                const lineW = o.lineWidth * (0.78 + o.progress * 0.56);

                // 將整段弧線依 sin(θ) 正負無縫拆成「後半圈（身後）」與「前半圈（身前）」兩組連續折線
                let curPts = [];
                let curFront = Math.sin(tailTheta) >= 0;

                for (let s = 0; s <= steps; s++) {
                  const frac = s / steps;
                  const theta = tailTheta + o.arcLen * frac;
                  const sinT = Math.sin(theta);
                  const pt = {
                    x: cx + Math.cos(theta) * rx,
                    y: cy + sinT * ry,
                    frac
                  };

                  if (s > 0) {
                    const prevTheta = tailTheta + o.arcLen * ((s - 1) / steps);
                    const prevSin = Math.sin(prevTheta);
                    if ((prevSin < 0 && sinT >= 0) || (prevSin >= 0 && sinT < 0)) {
                      // 計算精準交界點（sin(θ)=0，即橢圓左右端點），確保前後圖層無縫銜接
                      const ratio = Math.abs(prevSin) / Math.max(1e-6, Math.abs(prevSin) + Math.abs(sinT));
                      const crossTheta = prevTheta + (theta - prevTheta) * ratio;
                      const crossFrac = (s - 1 + ratio) / steps;
                      const crossPt = {
                        x: cx + Math.cos(crossTheta) * rx,
                        y: cy,
                        frac: crossFrac
                      };
                      curPts.push(crossPt);
                      drawArcSeg(curFront ? fCtx : bCtx, curPts, rgb, peakA, lineW, curFront);
                      curFront = sinT >= 0;
                      curPts = [crossPt];
                    }
                  }
                  curPts.push(pt);
                }
                if (curPts.length >= 2) {
                  drawArcSeg(curFront ? fCtx : bCtx, curPts, rgb, peakA, lineW, curFront);
                }
              }

              bCtx.restore();
              fCtx.restore();
            }
          }

          if (s8BackCanvas) {
            const b8Ctx = s8BackCanvas.getContext("2d");
            b8Ctx.clearRect(0, 0, s8BackCanvas.width, s8BackCanvas.height);
            if (op8 > 0.04) {
              // 約 65% 神域上升金色孢子自五脈守護神身後深空浮起，其餘 35% 浮於守護神身前形成前後景深
              for (let i = 0; i < sacredSpores.length; i++) {
                const s = sacredSpores[i];
                s.y += s.vy;
                s.x += s.vx + Math.sin(t + s.phase) * 0.25;
                if (s.y < -10) {
                  s.y = H + 10;
                  s.x = Math.random() * W;
                }
                const pulse = 0.6 + 0.4 * Math.sin(t * 2.2 + s.phase);
                const tCtx = i % 3 === 0 ? ctx : b8Ctx;
                tCtx.beginPath();
                tCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
                tCtx.fillStyle = `rgba(255, 234, 168, ${(s.alpha * pulse * op8).toFixed(3)})`;
                tCtx.fill();
              }
            }
          }
        }

        // --- Act 4 Canvas（第 10 幕營火上升火星 / 第 11 幕晨曦金塵 / 第 12 幕微風花瓣與光點） ---
        if (act4Canvas && isTrackVisible(act4Track)) {
          const ctx = act4Canvas.getContext("2d");
          const W = act4Canvas.width;
          const H = act4Canvas.height;
          ctx.clearRect(0, 0, W, H);

          const op10 = getElOpacity(s10El);
          const op11 = getElOpacity(s11El);
          const op12 = getElOpacity(s12El);

          // 第 10 幕營火火星：約 82% 飄於中景營火與近景獵人背影之間（#fx-s10-back-canvas），18% 隨風飄至最前景
          const b10Ctx = s10BackCanvas ? s10BackCanvas.getContext("2d") : null;
          if (b10Ctx) b10Ctx.clearRect(0, 0, s10BackCanvas.width, s10BackCanvas.height);
          if (op10 > 0.04) {
            for (let i = 0; i < fireEmbers.length; i++) {
              const e = fireEmbers[i];
              e.y += e.vy;
              e.x += Math.sin(t * 2.8 + e.drift) * 0.85 - 0.16;
              e.life -= 0.0075;
              if (e.life <= 0 || e.y < H * 0.12) {
                e.x = W * (0.52 + Math.random() * 0.12);
                e.y = H * (0.72 + Math.random() * 0.08);
                e.life = 0.72 + Math.random() * 0.5;
              }
              const a = Math.min(1, e.life) * op10;
              const tCtx = b10Ctx && i % 5 !== 0 ? b10Ctx : ctx;
              tCtx.beginPath();
              tCtx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
              tCtx.fillStyle = e.life > 0.5 ? `rgba(255, 212, 118, ${a.toFixed(3)})` : `rgba(244, 126, 48, ${a.toFixed(3)})`;
              tCtx.fill();
            }
          }

          // 第 11 幕晨曦金塵（70% 飄於斷崖獵人身後山谷雲海，30% 飄於前景）；第 12 幕微風花瓣與光點
          const b11Ctx = s11BackCanvas ? s11BackCanvas.getContext("2d") : null;
          if (b11Ctx) b11Ctx.clearRect(0, 0, s11BackCanvas.width, s11BackCanvas.height);
          const petalWeight = Math.max(op11 * 0.8, op12);
          if (petalWeight > 0.04) {
            for (let i = 0; i < finalePetals.length; i++) {
              const p = finalePetals[i];
              p.x += p.vx;
              p.y += p.vy + Math.sin(t * 1.4 + p.phase) * 0.28;
              p.rot += p.vrot;
              if (p.x > W + 16) p.x = -16;
              if (p.y > H + 16) {
                p.y = -16;
                p.x = Math.random() * W;
              }
              const useS11Back = b11Ctx && op11 > op12 && i % 3 !== 0;
              const tCtx = useS11Back ? b11Ctx : ctx;
              tCtx.save();
              tCtx.translate(p.x, p.y);
              tCtx.rotate(p.rot);
              if (p.isGlow || op11 > op12) {
                const glow = 0.45 + 0.45 * Math.sin(t * 2.1 + p.phase);
                tCtx.beginPath();
                tCtx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
                tCtx.fillStyle = `rgba(255, 240, 186, ${(glow * petalWeight).toFixed(3)})`;
                tCtx.fill();
              } else {
                tCtx.beginPath();
                tCtx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
                tCtx.fillStyle = `rgba(252, 249, 240, ${(0.72 * op12).toFixed(3)})`;
                tCtx.fill();
              }
              tCtx.restore();
            }
          }
        }
      }
      requestAnimationFrame(animateChapterFx);
    }
    requestAnimationFrame(animateChapterFx);
  }

  // ==================== 自動捲動閱讀控制 ====================
  function initAutoScroll() {
    const toggleBtn = document.getElementById("btn-autoscroll");
    const labelEl = document.getElementById("autoscroll-label");
    if (!toggleBtn || !labelEl) return;

    // 固定 1.5 倍速（132 px/sec）
    const AUTO_SCROLL_PX_PER_SEC = 132;
    let isPlaying = false;
    let rafId = null;
    let lastTime = 0;
    let virtualY = 0;

    function stopAutoScroll() {
      if (!isPlaying) return;
      isPlaying = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (lenisInstance) {
        lenisInstance.start();
      }
      toggleBtn.classList.remove("is-playing");
      toggleBtn.setAttribute("aria-pressed", "false");
      labelEl.textContent = "自動捲動";
    }

    stopAutoScrollFn = stopAutoScroll;

    function tick(now) {
      if (!isPlaying) return;
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (virtualY >= maxScroll - 2) {
        stopAutoScroll();
        return;
      }

      virtualY = Math.min(maxScroll, virtualY + AUTO_SCROLL_PX_PER_SEC * dt);
      window.scrollTo(0, virtualY);
      if (typeof ScrollTrigger !== "undefined") {
        ScrollTrigger.update();
      }

      rafId = requestAnimationFrame(tick);
    }

    function startAutoScroll() {
      if (isPlaying || currentPage !== "story") return;
      isPlaying = true;
      lastTime = 0;
      virtualY = window.scrollY;
      // 自動捲動期間暫停 Lenis 慣性循環，避免雙重 scrollTo 搶奪造成畫面閃爍
      if (lenisInstance) {
        lenisInstance.stop();
      }
      toggleBtn.classList.add("is-playing");
      toggleBtn.setAttribute("aria-pressed", "true");
      labelEl.textContent = "暫停捲動";
      rafId = requestAnimationFrame(tick);
    }

    toggleBtn.addEventListener("click", () => {
      if (isPlaying) {
        stopAutoScroll();
      } else {
        startAutoScroll();
      }
    });

    // 使用者手動介入滾動時自動暫停（不搶控制權）
    window.addEventListener("wheel", stopAutoScroll, { passive: true });
    window.addEventListener("touchstart", stopAutoScroll, { passive: true });
    window.addEventListener("keydown", (e) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Space"].includes(e.code)) {
        stopAutoScroll();
      }
    });
  }

  // ==================== 第一幕海風浪濤 ＋ 第二幕雷鳴閃光 場景音效統一控制 ====================
  function initStorySceneAudio() {
    const flashEl = document.getElementById("s2-lightning-flash");
    const scene1El = document.getElementById("scene-1-group");
    const scene2El = document.getElementById("scene-2-group");
    const act1TrackEl = document.getElementById("act-1");
    const sfxBtn = document.getElementById("btn-story-sfx");
    const sfxLabel = document.getElementById("story-sfx-label");
    const sfxUnlockHint = document.getElementById("sfx-unlock-hint");
    if (!flashEl || !scene2El || !act1TrackEl) return;

    // 第一幕：海風與遠洋浪濤常駐環境音（Pixabay — LofiVision: Wind and waves）
    const SCENE1_AUDIO_SRC = "scene/scene-1/sound/lofivision-wind-and-waves-307526.mp3";
    const SCENE1_TARGET_VOLUME = 0.48;

    // 第一幕撥雲／捲軸湧雲過場微風音效（Pixabay — storegraphic: Soft Wind）
    const CLOUD_WIND_AUDIO_SRC = "scene/scene-1/sound/storegraphic-soft-wind-477404.mp3";

    // 第二幕：真實雷鳴音檔（160ms 先起音後觸發全屏雙閃，每 6 秒循環）
    const THUNDER_AUDIO_SRC = "scene/scene-2/sound/u_q2hb2391vb-thunder-clap-521194.mp3";
    const THUNDER_TARGET_VOLUME = 0.85;
    const FLASH_LEAD_MS = 160;
    const STRIKE_INTERVAL_MS = 6000;

    const scene1Audio = new Audio(SCENE1_AUDIO_SRC);
    scene1Audio.preload = "auto";
    scene1Audio.loop = true;
    scene1Audio.volume = 0;

    const cloudWindAudio = new Audio(CLOUD_WIND_AUDIO_SRC);
    cloudWindAudio.preload = "auto";
    cloudWindAudio.volume = 0;

    // 雙聲道音軌池（本機 file:// 相容、交錯播放讓 7 秒滾雷餘韻自然消散不截斷）
    const thunderPool = [0, 1].map(() => {
      const a = new Audio(THUNDER_AUDIO_SRC);
      a.preload = "auto";
      a.volume = THUNDER_TARGET_VOLUME;
      return a;
    });
    let poolIdx = 0;
    let audioUnlocked = false;
    let needsAudioUnlock = false;
    let sfxEnabled = true;

    function syncAudioUnlockUI() {
      const showHint = sfxEnabled && needsAudioUnlock && (isScene1Visible() || isScene2Visible());
      if (sfxBtn) sfxBtn.classList.toggle("is-needs-unlock", showHint);
      if (sfxUnlockHint) sfxUnlockHint.classList.toggle("is-visible", showHint);
    }

    function markAudioUnlocked() {
      audioUnlocked = true;
      needsAudioUnlock = false;
      syncAudioUnlockUI();
    }

    function markAudioBlocked() {
      audioUnlocked = false;
      needsAudioUnlock = true;
      syncAudioUnlockUI();
    }

    let wasInScene1 = false;
    let wasInScene2 = false;
    let lastCloudZone = "none";
    let lastCloudWindAt = 0;
    let scene1FadeRafId = null;
    let cloudWindFadeRafId = null;
    let cloudWindHoldTimerId = null;
    let cycleTimerId = null;
    let flashDelayTimerId = null;
    let flashCleanupTimerId = null;
    let thunderFadeRafId = null;

    function fadeCloudWindTo(targetVol, durationMs = 400, pauseAtZero = false) {
      if (cloudWindFadeRafId) {
        cancelAnimationFrame(cloudWindFadeRafId);
        cloudWindFadeRafId = null;
      }
      const startVol = cloudWindAudio.volume;
      const startTime = performance.now();

      function step(now) {
        const t = Math.min(1, (now - startTime) / Math.max(1, durationMs));
        cloudWindAudio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
        if (t < 1) {
          cloudWindFadeRafId = requestAnimationFrame(step);
        } else {
          cloudWindFadeRafId = null;
          if (pauseAtZero && targetVol <= 0.001) {
            cloudWindAudio.pause();
            cloudWindAudio.currentTime = 0;
          }
        }
      }
      cloudWindFadeRafId = requestAnimationFrame(step);
    }

    function stopCloudWind(fadeMs = 240) {
      if (cloudWindHoldTimerId) {
        clearTimeout(cloudWindHoldTimerId);
        cloudWindHoldTimerId = null;
      }
      if (cloudWindAudio.paused && cloudWindAudio.volume === 0) return;
      fadeCloudWindTo(0, fadeMs, true);
    }

    function playCloudWindTransition({ volume = 0.54, fadeInMs = 240, holdMs = 1150, fadeOutMs = 850, force = false } = {}) {
      if (!sfxEnabled) return;
      const now = performance.now();
      if (!force && now - lastCloudWindAt < 2200) return;
      lastCloudWindAt = now;

      if (cloudWindHoldTimerId) {
        clearTimeout(cloudWindHoldTimerId);
        cloudWindHoldTimerId = null;
      }
      if (cloudWindFadeRafId) {
        cancelAnimationFrame(cloudWindFadeRafId);
        cloudWindFadeRafId = null;
      }
      try {
        cloudWindAudio.muted = false;
        cloudWindAudio.currentTime = 0;
        cloudWindAudio.volume = 0;
        const p = cloudWindAudio.play();
        const runEnvelope = () => {
          audioUnlocked = true;
          fadeCloudWindTo(volume, fadeInMs, false);
          cloudWindHoldTimerId = setTimeout(() => {
            fadeCloudWindTo(0, fadeOutMs, true);
            cloudWindHoldTimerId = null;
          }, fadeInMs + holdMs);
        };
        if (p && typeof p.then === "function") {
          p.then(runEnvelope).catch(() => {});
        } else {
          runEnvelope();
        }
      } catch (_) {}
    }

    playCloudWindTransitionFn = playCloudWindTransition;

    function isTrackInViewport() {
      if (document.hidden || currentPage !== "story") return false;
      const rect = act1TrackEl.getBoundingClientRect();
      return rect.bottom > window.innerHeight * 0.25 && rect.top < window.innerHeight * 0.78;
    }

    function isScene1Visible() {
      if (!scene1El || !isTrackInViewport()) return false;
      const style = window.getComputedStyle(scene1El);
      return style.visibility !== "hidden" && parseFloat(style.opacity || "1") > 0.35;
    }

    function isScene2Visible() {
      if (!isTrackInViewport()) return false;
      const style = window.getComputedStyle(scene2El);
      return style.visibility !== "hidden" && parseFloat(style.opacity || "0") > 0.35;
    }

    function fadeScene1AudioTo(targetVol, durationMs = 750, pauseAtZero = false) {
      if (scene1FadeRafId) {
        cancelAnimationFrame(scene1FadeRafId);
        scene1FadeRafId = null;
      }
      const startVol = scene1Audio.volume;
      const startTime = performance.now();

      function step(now) {
        const t = Math.min(1, (now - startTime) / Math.max(1, durationMs));
        scene1Audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
        if (t < 1) {
          scene1FadeRafId = requestAnimationFrame(step);
        } else {
          scene1FadeRafId = null;
          if (pauseAtZero && targetVol <= 0.001) {
            scene1Audio.pause();
          }
        }
      }
      scene1FadeRafId = requestAnimationFrame(step);
    }

    function startScene1Ambience(fadeMs = 950) {
      if (!sfxEnabled) return;
      try {
        scene1Audio.muted = false;
        const playPromise = scene1Audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              markAudioUnlocked();
              if (sfxEnabled && isScene1Visible()) {
                fadeScene1AudioTo(SCENE1_TARGET_VOLUME, fadeMs, false);
              } else {
                scene1Audio.pause();
                scene1Audio.volume = 0;
              }
            })
            .catch(() => {
              markAudioBlocked();
            });
        } else {
          markAudioUnlocked();
          fadeScene1AudioTo(SCENE1_TARGET_VOLUME, fadeMs, false);
        }
      } catch (_) {
        markAudioBlocked();
      }
    }

    function stopScene1Ambience(fadeMs = 600) {
      if (scene1Audio.paused && scene1Audio.volume === 0) return;
      fadeScene1AudioTo(0, fadeMs, true);
    }

    // 首次任意使用者點擊、觸控或按鍵時立即解鎖所有音軌，若當下正在第一或第二幕則立刻淡入播放
    function unlockAudioOnGesture(e) {
      if (sfxBtn && e && e.target && sfxBtn.contains(e.target)) return;
      if (audioUnlocked && !needsAudioUnlock) return;

      thunderPool.forEach((a) => {
        const prevMuted = a.muted;
        a.muted = true;
        const p = a.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            a.pause();
            a.currentTime = 0;
            a.muted = prevMuted;
          }).catch(() => {
            a.muted = prevMuted;
          });
        } else {
          a.muted = prevMuted;
        }
      });

      if (cloudWindAudio.paused) {
        const prevWindMuted = cloudWindAudio.muted;
        cloudWindAudio.muted = true;
        const pw = cloudWindAudio.play();
        if (pw && typeof pw.then === "function") {
          pw.then(() => {
            if (!cloudWindHoldTimerId) {
              cloudWindAudio.pause();
              cloudWindAudio.currentTime = 0;
            }
            cloudWindAudio.muted = prevWindMuted;
          }).catch(() => {
            cloudWindAudio.muted = prevWindMuted;
          });
        } else {
          cloudWindAudio.muted = prevWindMuted;
        }
      }

      if (sfxEnabled && isScene1Visible()) {
        wasInScene1 = true;
        startScene1Ambience(650);
        if (act1Timeline) {
          const p = act1Timeline.progress();
          if (p <= 0.16) {
            playCloudWindTransition({ volume: 0.5, fadeInMs: 240, holdMs: 1100, fadeOutMs: 850 });
          }
        }
      } else if (sfxEnabled && isScene2Visible()) {
        markAudioUnlocked();
        wasInScene2 = true;
        clearPendingTimers();
        fireThunderStrike();
      } else {
        const prevMuted = scene1Audio.muted;
        scene1Audio.muted = true;
        const p = scene1Audio.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            markAudioUnlocked();
            if (!isScene1Visible() || !sfxEnabled) {
              scene1Audio.pause();
              scene1Audio.currentTime = 0;
            }
            scene1Audio.muted = prevMuted;
          }).catch(() => {
            scene1Audio.muted = prevMuted;
            markAudioBlocked();
          });
        } else {
          scene1Audio.muted = prevMuted;
          markAudioUnlocked();
        }
      }
    }
    ["pointerdown", "click", "keydown", "touchstart"].forEach((evt) => {
      window.addEventListener(evt, unlockAudioOnGesture, { passive: true });
    });

    function playLightningThunderSfx() {
      if (!sfxEnabled) return;
      if (thunderFadeRafId) {
        cancelAnimationFrame(thunderFadeRafId);
        thunderFadeRafId = null;
      }
      const audio = thunderPool[poolIdx];
      poolIdx = (poolIdx + 1) % thunderPool.length;
      try {
        audio.muted = false;
        audio.volume = THUNDER_TARGET_VOLUME;
        audio.currentTime = 0;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise.then(markAudioUnlocked).catch(markAudioBlocked);
        } else {
          markAudioUnlocked();
        }
      } catch (_) {}
    }

    function fadeOutThunderAudio(durationMs = 220) {
      if (thunderFadeRafId) {
        cancelAnimationFrame(thunderFadeRafId);
        thunderFadeRafId = null;
      }
      const active = thunderPool.filter((a) => !a.paused);
      if (!active.length) return;
      const startVols = active.map((a) => a.volume);
      const startTime = performance.now();

      function step(now) {
        const t = Math.min(1, (now - startTime) / durationMs);
        active.forEach((a, i) => {
          a.volume = Math.max(0, startVols[i] * (1 - t));
        });
        if (t < 1) {
          thunderFadeRafId = requestAnimationFrame(step);
        } else {
          active.forEach((a) => {
            a.pause();
            a.currentTime = 0;
            a.volume = THUNDER_TARGET_VOLUME;
          });
          thunderFadeRafId = null;
        }
      }
      thunderFadeRafId = requestAnimationFrame(step);
    }

    function triggerVisualFlash() {
      if (REDUCED_MOTION.matches) return;
      flashEl.classList.remove("is-flashing");
      void flashEl.offsetWidth;
      flashEl.classList.add("is-flashing");
      if (flashCleanupTimerId) clearTimeout(flashCleanupTimerId);
      flashCleanupTimerId = setTimeout(() => {
        flashEl.classList.remove("is-flashing");
      }, 760);
    }

    function clearPendingTimers() {
      if (cycleTimerId) {
        clearTimeout(cycleTimerId);
        cycleTimerId = null;
      }
      if (flashDelayTimerId) {
        clearTimeout(flashDelayTimerId);
        flashDelayTimerId = null;
      }
    }

    function fireThunderStrike() {
      if (!isScene2Visible()) {
        stopScene2Storm();
        return;
      }
      // 先播放真實打雷音檔，160ms 後全屏閃光隨雷聲炸裂點亮
      playLightningThunderSfx();
      flashDelayTimerId = setTimeout(() => {
        if (isScene2Visible()) triggerVisualFlash();
      }, FLASH_LEAD_MS);

      cycleTimerId = setTimeout(fireThunderStrike, STRIKE_INTERVAL_MS);
    }

    function startScene2Storm(initialDelayMs = 450) {
      clearPendingTimers();
      cycleTimerId = setTimeout(fireThunderStrike, initialDelayMs);
    }

    function stopScene2Storm() {
      clearPendingTimers();
      flashEl.classList.remove("is-flashing");
      fadeOutThunderAudio(220);
    }

    setInterval(() => {
      const inTrack = isTrackInViewport();
      const inScene1 = isScene1Visible();
      const inScene2 = isScene2Visible();

      if (inScene1 && !wasInScene1) {
        wasInScene1 = true;
        startScene1Ambience(950);
      } else if (!inScene1 && wasInScene1) {
        wasInScene1 = false;
        stopScene1Ambience(650);
      } else if (inScene1 && sfxEnabled && audioUnlocked && scene1Audio.paused) {
        startScene1Ambience(600);
      }

      // 捲動經過「第一幕開場撥雲」與「第一幕→第二幕穿雲」區間時，拂過柔和微風音效
      if (inTrack && act1Timeline && sfxEnabled && audioUnlocked) {
        const p = act1Timeline.progress();
        const zone = p >= 0.012 && p <= 0.16 ? "opening" : p >= 0.42 && p <= 0.62 ? "bridge" : "none";
        if (zone !== "none" && zone !== lastCloudZone) {
          playCloudWindTransition({
            volume: zone === "opening" ? 0.5 : 0.56,
            fadeInMs: 260,
            holdMs: 1200,
            fadeOutMs: 900
          });
        }
        lastCloudZone = zone;
      } else if (!inTrack) {
        lastCloudZone = "none";
      }

      if (inScene2 && !wasInScene2) {
        wasInScene2 = true;
        startScene2Storm(450);
      } else if (!inScene2 && wasInScene2) {
        wasInScene2 = false;
        stopScene2Storm();
      }

      syncAudioUnlockUI();
    }, 220);

    if (sfxBtn) {
      sfxBtn.addEventListener("click", () => {
        // 若先前因瀏覽器自動播放限制而尚未出聲，點擊「音效」鈕應立刻解鎖發聲而非誤切為靜音
        if (sfxEnabled && needsAudioUnlock) {
          markAudioUnlocked();
          if (isScene1Visible()) {
            wasInScene1 = true;
            startScene1Ambience(500);
          }
          if (isScene2Visible()) {
            wasInScene2 = true;
            clearPendingTimers();
            fireThunderStrike();
          }
          return;
        }

        sfxEnabled = !sfxEnabled;
        sfxBtn.classList.toggle("is-muted", !sfxEnabled);
        sfxBtn.setAttribute("aria-pressed", String(sfxEnabled));
        if (sfxLabel) sfxLabel.textContent = sfxEnabled ? "音效" : "靜音";

        if (sfxEnabled) {
          markAudioUnlocked();
          if (isScene1Visible()) {
            wasInScene1 = true;
            startScene1Ambience(500);
          }
          if (isScene2Visible()) {
            clearPendingTimers();
            fireThunderStrike();
          }
        } else {
          stopScene1Ambience(180);
          stopCloudWind(160);
          fadeOutThunderAudio(140);
          syncAudioUnlockUI();
        }
      });
    }
  }

  // ==================== 啟動初始化 ====================
  document.addEventListener("DOMContentLoaded", () => {
    renderStoryPage();
    renderCharactersPage();
    renderWorksPage();
    initNavigation();
    initScrollytelling();
    initChapterInteractiveFx();
    initAutoScroll();
    initStorySceneAudio();
  });
})();
