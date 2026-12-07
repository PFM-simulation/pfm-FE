"use client";
import React from 'react';

// ReactBits Components
import GradientText, { INTRO_HEADING_GRADIENT } from '@/components/reactbits/GradientText';
import TiltedCard from '@/components/reactbits/TiltedCard';

interface CoreCapabilityItem {
  icon: React.ReactNode;
  title: string;
  description: string;
}

export function Section2_CoreCapabilites({ items }: { items: CoreCapabilityItem[] }) {
  return (
    <section className="relative py-32 px-6 bg-black border-b border-white/10 overflow-hidden">
      <div className="container mx-auto max-w-7xl z-10 relative">

        {/* --- 헤더 영역 --- */}
        <div className="mb-24 text-center md:text-left">
          <h2 className="text-sm md:text-base font-semibold text-cyan-400 mb-4 pl-1">
            Core Capabilities
          </h2>

          {/* ✅ [수정 포인트]
            1. whitespace-nowrap 제거 -> whitespace-normal: 화면이 좁으면 자연스럽게 줄바꿈 허용
            2. clamp() 제거 -> text-4xl ~ text-6xl: 예측 가능한 표준 사이즈 사용
          */}
          <div className="relative font-bold leading-tight whitespace-normal">
            <div className="text-[2.2rem] md:text-[3rem] lg:text-[3.5rem] inline-block max-w-full">
              <GradientText
                colors={INTRO_HEADING_GRADIENT}
                animationSpeed={12}
                showBorder={false}
                className="block"
              >
                Simulation & Data-Driven Design
              </GradientText>
            </div>

            <div className="h-4 md:h-8 w-full select-none" aria-hidden="true">
              &nbsp;
            </div>
          </div>
        </div>

        {/* --- 그리드 영역 --- */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {items.map((item, idx) => (
            <div key={idx} className="flex justify-center">
              <TiltedCard
                altText={item.title}
                captionText=""

                containerHeight="420px"
                containerWidth="100%"
                imageHeight="420px"
                imageWidth="100%"

                rotateAmplitude={5}
                scaleOnHover={1.02}
                showMobileWarning={false}
                showTooltip={false}

                displayOverlayContent={true}
                overlayContent={
                  <div className="w-full h-full p-8 flex flex-col bg-zinc-900 border border-white/10 rounded-[15px]">
                    <div>
                      {/* 아이콘 */}
                      <div className="mb-6 text-cyan-300 inline-block">
                        {item.icon}
                      </div>

                      {/* 제목 */}
                      <h4 className="text-xl font-bold text-white mb-4">
                        {item.title}
                      </h4>

                      {/* 설명 */}
                      <p className="text-gray-400 leading-relaxed text-sm">
                        {item.description}
                      </p>
                    </div>
                  </div>
                }
              />
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
