"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Swiper from "swiper";
import { Autoplay, EffectFade, Navigation } from "swiper/modules";
import "swiper/css";
import "swiper/css/effect-fade";

const DELAY = 6000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Main page interactions ported from the original main.js. Renders nothing. */
export function MainEffects() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cleanups: (() => void)[] = [];

    // Hero slider + progress bar
    const visual = document.querySelector<HTMLElement>(".main-visual");
    if (visual) {
      const bar = visual.querySelector(".main-visual__bar span");
      const cur = visual.querySelector(".main-visual__count .cur");
      const runBar = () => bar && gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: DELAY / 1000, ease: "none" });
      const hero = new Swiper(".main-visual__slider", {
        modules: [Autoplay, EffectFade],
        effect: "fade",
        fadeEffect: { crossFade: true },
        speed: 1200,
        loop: true,
        allowTouchMove: false,
        autoplay: reduce ? false : { delay: DELAY, disableOnInteraction: false },
        on: {
          init: () => void (reduce || runBar()),
          slideChange(sw) {
            if (cur) cur.textContent = pad(sw.realIndex + 1);
            if (!reduce) runBar();
          },
        },
      });
      cleanups.push(() => hero.destroy());

      if (!reduce) {
        const tl = gsap
          .timeline({ delay: 0.3 })
          .from(".main-visual__en", { y: 20, opacity: 0, duration: 0.8 })
          // No opacity on the title: it is the LCP element, so it must be visible from the first paint.
          .from(".main-visual__tit span", { y: 24, duration: 1, stagger: 0.15, ease: "power3.out" }, "-=0.4")
          .from(".main-visual__desc, .main-visual__btns", { y: 20, opacity: 0, duration: 0.8, stagger: 0.1 }, "-=0.5")
          .from(".main-visual__ctrl, .main-visual__scroll", { opacity: 0, duration: 0.8 }, "-=0.4");
        cleanups.push(() => tl.kill());
      }
    }

    // Business accordion (desktop hover only)
    const bizItems = [...document.querySelectorAll<HTMLElement>(".main-biz__item")];
    const isPc = window.matchMedia("(min-width: 1025px)");
    const onEnter = (e: Event) => {
      if (!isPc.matches) return;
      bizItems.forEach((el) => el.classList.toggle("is-active", el === e.currentTarget));
    };
    bizItems.forEach((el) => el.addEventListener("mouseenter", onEnter));
    cleanups.push(() => bizItems.forEach((el) => el.removeEventListener("mouseenter", onEnter)));

    // Works slider
    if (document.querySelector(".main-work__slider")) {
      const works = new Swiper(".main-work__slider", {
        modules: [Navigation],
        slidesPerView: 1.3,
        spaceBetween: 12,
        speed: 700,
        navigation: { prevEl: ".main-work__prev", nextEl: ".main-work__next" },
        breakpoints: { 769: { slidesPerView: 2.3, spaceBetween: 20 }, 1281: { slidesPerView: 3.3, spaceBetween: 30 } },
      });
      cleanups.push(() => works.destroy());
    }

    // Contact banner parallax
    if (!reduce && document.querySelector(".main-contact")) {
      const tween = gsap.fromTo(
        ".main-contact__bg",
        { yPercent: -10 },
        {
          yPercent: 10,
          ease: "none",
          scrollTrigger: { trigger: ".main-contact", start: "top bottom", end: "bottom top", scrub: true },
        },
      );
      cleanups.push(() => {
        tween.scrollTrigger?.kill();
        tween.kill();
      });
    }

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}
