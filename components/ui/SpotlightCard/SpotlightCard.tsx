"use client";
import React, { useRef } from "react";

import { useApplyCssVariables } from "@/hooks/useCssVariables";
import styles from "./SpotlightCard.module.css";

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}

export function SpotlightCard({ 
  children, 
  className = "", 
  spotlightColor = "rgba(255, 255, 255, 0.15)" 
}: SpotlightCardProps) {
  const divRef = useRef<HTMLDivElement>(null);

  useApplyCssVariables(divRef, { "--spotlight-color": spotlightColor });

  const setSpotlightOpacity = (opacity: number) => {
    divRef.current?.style.setProperty("--spotlight-opacity", String(opacity));
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!divRef.current) return;
    const rect = divRef.current.getBoundingClientRect();
    divRef.current.style.setProperty("--spotlight-x", `${e.clientX - rect.left}px`);
    divRef.current.style.setProperty("--spotlight-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setSpotlightOpacity(1)}
      onMouseLeave={() => setSpotlightOpacity(0)}
      className={`relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950/50 ${className}`}
    >
      {/* 마우스 따라다니는 빛 효과 */}
      <div
        className={`pointer-events-none absolute -inset-px transition duration-300 z-0 ${styles.spotlight}`}
      />
      {/* 실제 콘텐츠 */}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
