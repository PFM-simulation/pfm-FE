"use client";

import React from 'react';
import { getCmsMediaUrl, isCmsRecord } from '@/lib/cmsUtils';
import { useCmsPageContentQuery } from '@/hooks/useCmsQueries';

import { useLanguage } from '@/components/providers/LanguageProvider';
// Components
import SmoothScroll from '@/components/layout/SmoothScroll';
import { Section1_Intro } from './introduction/Section1_Intro';
import { Section2_CoreCapabilites } from './introduction/Section2_CoreCapabilites';
import { Section3_ResearchAreas } from './introduction/Section3_ResearchAreas';
import { Section4_Demo } from './introduction/Section4_Demo';
import type { DemoItem } from './introduction/Section4_Demo';
import { Section5_Impact } from './introduction/Section5_Impact';

// Icons
import { Atom, BrainCircuit, Boxes, Network } from 'lucide-react';

// Static Data
const STATIC_CONTENT = {
  mission: {
    ko: "물리 법칙과 인공지능으로\n예측 가능한 소재를 설계합니다",
    en: "Physics and AI\nfor Designing Predictable Materials",
  },
  capabilities: [
    {
      icon: <Atom className="w-10 h-10" />,
      title: "Full-Stack PFM Technology",
      description: {
        ko: "소결(Sintering)부터 파괴(Failure)까지 소재의 전 생애주기를 다루는 7개 PFM 원천 코드로 미세조직의 진화를 예측합니다.",
        en: "Seven proprietary Full-Stack PFM codes cover the material lifecycle from sintering to failure and predict how the microstructure evolves."
      }
    },
    {
      icon: <BrainCircuit className="w-10 h-10" />,
      title: "Neuro-Symbolic AI (PINO)",
      description: {
        ko: "물리 법칙을 학습에 반영한 PINO(Physics-Informed Neural Operator)로 시뮬레이션 속도를 10,000배 이상 높입니다.",
        en: "PINO (Physics-Informed Neural Operator) builds physical laws into the network and runs simulations more than 10,000x faster."
      }
    },
    {
      icon: <Network className="w-10 h-10" />,
      title: "Autonomous Evolution",
      description: {
        ko: "현장 데이터를 실시간으로 받아 물리 엔진이 오차를 스스로 보정하는 'Grey-box 자율 진화 열역학' 시스템을 구축합니다.",
        en: "We are building 'Grey-box Evolving Thermodynamics', a system in which the physics engine corrects its own errors using real-time field data."
      }
    },
    {
      icon: <Boxes className="w-10 h-10" />,
      title: "Lab-to-Field Deployment",
      description: {
        ko: "제조 현장의 엣지 디바이스(Edge Device)에 탑재할 수 있는 경량 모델 'Portable Palantir'를 제공합니다.",
        en: "We provide 'Portable Palantir', lightweight models that run on edge devices at manufacturing sites."
      }
    }
  ],
  // [추가] Demo 섹션 한/영 데이터
  demo: {
    title: {
      ko: "Phase-Field Simulation",
      en: "Phase-Field Simulation"
    },
    description: {
      ko: "Full-Stack PFM 엔진으로 예측한 미세조직 진화 영상입니다.",
      en: "Microstructure evolution predicted by our Full-Stack PFM engine."
    }
  },
  impact: {
    headerDesc: {
      ko: "경험에 기대던 소재 개발을 데이터와 물리 기반으로 바꾸고,\n국가 소재 데이터 주권과 글로벌 표준 확립을 목표로 합니다.",
      en: "We aim to move materials development from experience to data and physics,\nand to establish national data sovereignty and global standards."
    },
    items: [
      {
        title: "Material Metaverse",
        description: {
          ko: "가상 공간에서 시뮬레이션(Virtual Simulation)을 반복해 물리 실험의 시간·공간 제약에서 벗어난 'Material Metaverse'를 구현합니다.",
          en: "Repeated virtual simulations build a 'Material Metaverse' free from the time and space limits of physical experiments."
        }
      },
      {
        title: "Fabless-Foundry Ecosystem",
        description: {
          ko: "설계(Lab)와 제조(Foundry)를 잇는 협업 구조를 만들어 R&D 효율을 높이고 개발 주기를 단축합니다.",
          en: "Linking design (Lab) and manufacturing (Foundry) in one collaboration model raises R&D efficiency and shortens development cycles."
        }
      },
      {
        title: "Technological Sovereignty",
        description: {
          ko: "외산 소프트웨어를 대체하고, 극한 환경과 폐쇄망에서도 구동되는 독자 소재 해석 플랫폼을 제공합니다.",
          en: "An in-house materials analysis platform replaces foreign software and runs in extreme environments and closed networks."
        }
      },
      {
        title: "Zero-Waste R&D",
        description: {
          ko: "시행착오를 가상 실험으로 대체해 실험 폐기물을 줄이고, 친환경 소재 산업의 표준을 제시합니다.",
          en: "Replacing trial-and-error experiments with simulation cuts experimental waste and sets a standard for a sustainable materials industry."
        }
      },
      {
        title: "Missing Link Discovery",
        description: {
          ko: "원자 단위(Quantum)와 거시 세계(Continuum) 사이에 있는 메조스케일(Meso-scale) 문제를 풀어 두 스케일을 연결합니다.",
          en: "Solving meso-scale problems between the atomic (Quantum) and macroscopic (Continuum) scales connects the two."
        }
      },
      {
        title: "Global Standardization",
        description: {
          ko: "오픈소스 Physics-ML 프레임워크를 배포해 전 세계 연구자가 쓰는 계산재료과학 허브가 되는 것을 목표로 합니다.",
          en: "We release an open-source Physics-ML framework for researchers worldwide, aiming to become a hub for computational materials science."
        }
      }
    ],
    logos: [
      { name: "KIST", url: "/images/logo_kist.png" },
      { name: "Samsung", url: "/images/logo_samsung.png" },
      { name: "Hyundai", url: "/images/logo_hyundai.png" },
      { name: "NRF", url: "/images/logo_nrf.png" },
    ]
  }
};

interface DemoContent {
  title: string;
  description: string;
  items: DemoItem[];
}

const defaultResearchContent = { title: "Major Research Areas", items: [] };
const defaultDemoContent: DemoContent = { title: "", description: "", items: [] };

function readText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readDemoItems(value: unknown): DemoItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(isCmsRecord)
    .map((item) => ({
      title: readText(item.title),
      videoUrl: getCmsMediaUrl(item, 'videoUrl', 'video_asset_id'),
    }))
    .filter((item) => item.title || item.videoUrl);
}

function readDemoContent(value: unknown): DemoContent {
  if (!isCmsRecord(value)) {
    return defaultDemoContent;
  }

  return {
    title: readText(value.title),
    description: readText(value.description),
    items: readDemoItems(value.items),
  };
}

export function IntroductionPage() {
  const { language } = useLanguage();
  const pageQuery = useCmsPageContentQuery('introduction');
  const pageContent = isCmsRecord(pageQuery.data) ? pageQuery.data : null;
  const researchContent = pageContent?.research ?? defaultResearchContent;
  const demoContent = pageContent?.demo ? readDemoContent(pageContent.demo) : defaultDemoContent;
  const loading = pageQuery.isLoading;

  return (
    <SmoothScroll>
      <div className="bg-black min-h-screen text-white selection:bg-cyan-500 selection:text-black">

        {/* Section 1: Mission */}
        <Section1_Intro
          missionKor={STATIC_CONTENT.mission.ko}
          missionEng={STATIC_CONTENT.mission.en}
        />

        {/* Section 2: Core Capabilities */}
        <Section2_CoreCapabilites
          items={STATIC_CONTENT.capabilities.map(item => ({
            ...item,
            description: item.description[language]
          }))}
        />

        {/* Section 3: Research Areas */}
        <Section3_ResearchAreas content={researchContent} loading={loading} />

        {/* Section 4: Demo */}
        <Section4_Demo
          title={demoContent.title || STATIC_CONTENT.demo.title[language]}
          description={demoContent.description || STATIC_CONTENT.demo.description[language]}
          items={demoContent.items || []}
        />

        {/* Section 5: Impact */}
        <Section5_Impact
          description={STATIC_CONTENT.impact.headerDesc[language]}
          items={STATIC_CONTENT.impact.items.map(item => ({
            ...item,
            description: item.description[language]
          }))}
          logos={STATIC_CONTENT.impact.logos}
        />
      </div>
    </SmoothScroll>
  );
}
