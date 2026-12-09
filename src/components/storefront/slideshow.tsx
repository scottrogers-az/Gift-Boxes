"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Slide {
  id: string;
  image: string;
  imageAlt: string;
  eyebrow: string;
  heading: string;
  text: string;
  buttonLabel: string;
  buttonHref: string;
  position: "left" | "center" | "bottom-left";
  overlay: number;
}

export function Slideshow({
  slides,
  height,
  autoplay,
  intervalSeconds,
  label,
}: {
  slides: Slide[];
  height: "small" | "medium" | "large" | "full";
  autoplay: boolean;
  intervalSeconds: number;
  label: string;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(autoplay);
  const [hovered, setHovered] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (!playing || hovered || count < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), Math.max(3, intervalSeconds) * 1000);
    return () => clearInterval(timer);
  }, [playing, hovered, count, intervalSeconds]);

  if (count === 0) return null;
  const go = (i: number) => setIndex((i + count) % count);

  return (
    <div
      className={cn(
        "relative overflow-hidden bg-[#2C2D2E]",
        height === "small" && "h-[50svh] min-h-[380px]",
        height === "medium" && "h-[70svh] min-h-[480px]",
        height === "large" && "h-[86svh] min-h-[560px]",
        height === "full" && "h-[100svh] min-h-[560px]",
      )}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      {slides.map((slide, i) => (
        <div
          key={slide.id}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${count}`}
          aria-hidden={i !== index}
          inert={i !== index}
          className={cn("absolute inset-0 transition-opacity duration-1000 ease-out", i === index ? "opacity-100" : "opacity-0")}
        >
          {slide.image && (
            <Image
              {...imageProps(slide.image)}
              alt={slide.imageAlt}
              fill
              priority={i === 0}
              sizes="100vw"
              className={cn("object-cover transition-transform duration-[6000ms] ease-out", i === index ? "scale-100" : "scale-[1.06]")}
            />
          )}
          <div className="absolute inset-0 bg-black" style={{ opacity: slide.overlay / 100 }} aria-hidden />
          <div
            className={cn(
              "page-width relative flex h-full text-[#FBF8F3]",
              slide.position === "center" && "items-center justify-center text-center",
              slide.position === "left" && "items-center",
              slide.position === "bottom-left" && "items-end pb-16 md:pb-24",
            )}
          >
            <div className={cn("max-w-2xl", i === index && "reveal-stagger")}>
              {slide.eyebrow && <p className="eyebrow mb-4 !text-current opacity-90">{slide.eyebrow}</p>}
              {slide.heading && <h2 className="h-display">{slide.heading}</h2>}
              {slide.text && <p className="mt-5 max-w-lg text-base opacity-90 md:text-lg">{slide.text}</p>}
              {slide.buttonLabel && slide.buttonHref && (
                <Link href={slide.buttonHref} className="btn btn-light mt-8 h-12 px-7">
                  {slide.buttonLabel}
                </Link>
              )}
            </div>
          </div>
        </div>
      ))}

      {count > 1 && (
        <div className="page-width pointer-events-none absolute inset-x-0 bottom-5 flex items-center justify-end gap-2 text-[#FBF8F3]">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/25 p-1 backdrop-blur">
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous slide" className="rounded-full p-2 hover:bg-white/15">
              <ChevronLeft className="size-4" />
            </button>
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                className="flex h-6 items-center px-1"
              >
                <span className={cn("block h-[3px] rounded-full bg-current transition-all duration-500", i === index ? "w-8" : "w-3 opacity-50")} />
              </button>
            ))}
            <button type="button" onClick={() => go(index + 1)} aria-label="Next slide" className="rounded-full p-2 hover:bg-white/15">
              <ChevronRight className="size-4" />
            </button>
            {autoplay && (
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause slideshow" : "Play slideshow"}
                className="rounded-full p-2 hover:bg-white/15"
              >
                {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
