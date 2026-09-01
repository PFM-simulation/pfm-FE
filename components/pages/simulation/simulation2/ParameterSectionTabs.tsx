import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  Atom,
  Axis3d,
  CircleDot,
  CircleHelp,
  Cuboid,
  FileOutput,
  Gauge,
  Grid3X3,
  Hexagon,
  Layers3,
  Move3d,
  Settings2,
  Thermometer,
  Waves,
  type LucideIcon,
} from 'lucide-react';

import {
  createParameterCategoryDictionary,
  type ParameterCategoryId,
  UNCATEGORIZED_PARAMETER_CATEGORY_ID,
} from './parameterCategories';
import styles from './ParameterSectionTabs.module.css';

const PHASE_COUNT_INPUT_NAME = 'NPHAT';

export const PARAMETER_INPUT_SETUP_SECTION_ID = 'input-setup';

const PARAMETER_CATEGORY_ICON_DICTIONARY = {
  'elements-composition': Atom,
  phases: Layers3,
  grains: Hexagon,
  nucleation: CircleDot,
  'process-conditions': Gauge,
  'domain-grid': Grid3X3,
  'phase-field-parameters': Waves,
  anisotropy: Axis3d,
  thermodynamics: Thermometer,
  diffusion: Move3d,
  'molar-volumes': Cuboid,
  'output-configuration': FileOutput,
} satisfies Readonly<Record<ParameterCategoryId, LucideIcon>>;

const PARAMETER_SECTION_ICON_DICTIONARY: ReadonlyMap<string, LucideIcon> = new Map([
  [PARAMETER_INPUT_SETUP_SECTION_ID, Settings2],
  ...Object.entries(PARAMETER_CATEGORY_ICON_DICTIONARY),
  [UNCATEGORIZED_PARAMETER_CATEGORY_ID, CircleHelp],
]);

interface ParameterSectionSource {
  inputName: string;
  parameterLabel?: string | null;
}

export interface ParameterSectionTabItem {
  id: string;
  label: string;
  detail?: string;
}

interface ParameterSectionTabsProps {
  sections: ParameterSectionTabItem[];
  activeSectionId: string;
  idPrefix: string;
  ariaLabel: string;
  onSectionChange: (sectionId: string) => void;
}

interface ParameterSectionNavigationState {
  sections: ParameterSectionTabItem[];
  activeSectionId: string;
  idPrefix: string;
  setActiveSectionId: (sectionId: string) => void;
}

/**
 * Owns the parameter section selection shared by the workbench navigation bar
 * and the parameter panels rendered in the scrollable content area.
 */
export function useParameterSectionNavigation(
  parameters: ParameterSectionSource[] | undefined,
  language: 'en' | 'ko',
): ParameterSectionNavigationState {
  const idPrefix = useId();
  const sections = useMemo<ParameterSectionTabItem[]>(() => {
    const visibleParameters = (parameters ?? []).filter(
      parameter => parameter.inputName !== PHASE_COUNT_INPUT_NAME,
    );
    const parameterGroups = Array.from(
      createParameterCategoryDictionary(visibleParameters).values(),
    ).filter(category => category.parameters.length > 0);

    return [
      {
        id: PARAMETER_INPUT_SETUP_SECTION_ID,
        label: language === 'ko' ? '입력 설정' : 'Input setup',
        detail: language === 'ko' ? '템플릿 · TDB · 파일' : 'Template · TDB · File',
      },
      ...parameterGroups.map(category => ({
        id: category.id,
        label: category.label[language],
        detail: language === 'ko'
          ? `${category.parameters.length}개`
          : `${category.parameters.length}`,
      })),
    ];
  }, [language, parameters]);
  const availableSectionIds = useMemo(
    () => new Set(sections.map(section => section.id)),
    [sections],
  );
  const [activeSectionId, setActiveSectionId] = useState(
    PARAMETER_INPUT_SETUP_SECTION_ID,
  );

  useEffect(() => {
    if (!availableSectionIds.has(activeSectionId)) {
      setActiveSectionId(PARAMETER_INPUT_SETUP_SECTION_ID);
    }
  }, [activeSectionId, availableSectionIds]);

  return {
    sections,
    activeSectionId,
    idPrefix,
    setActiveSectionId,
  };
}

export function getParameterSectionTabId(idPrefix: string, sectionId: string): string {
  return `${idPrefix}-section-tab-${sectionId}`;
}

export function getParameterSectionPanelId(idPrefix: string, sectionId: string): string {
  return `${idPrefix}-section-panel-${sectionId}`;
}

/**
 * Persistent two-column section rail for the parameter editor. The rail becomes
 * horizontally scrollable on compact screens while keeping the selected panel and
 * keyboard focus in sync.
 */
export function ParameterSectionTabs({
  sections,
  activeSectionId,
  idPrefix,
  ariaLabel,
  onSectionChange,
}: ParameterSectionTabsProps) {
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const rowCount = Math.max(1, Math.ceil(sections.length / 2));
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('vertical');

  useEffect(() => {
    const compactViewport = window.matchMedia('(max-width: 767px)');
    const updateOrientation = () => {
      setOrientation(compactViewport.matches ? 'horizontal' : 'vertical');
    };

    updateOrientation();
    compactViewport.addEventListener('change', updateOrientation);

    return () => compactViewport.removeEventListener('change', updateOrientation);
  }, []);

  useEffect(() => {
    const tabList = tabListRef.current;
    if (!tabList || orientation !== 'horizontal') return;

    const scrollTabsFromVerticalWheel = (event: WheelEvent) => {
      if (
        event.ctrlKey
        || event.deltaY === 0
        || Math.abs(event.deltaY) <= Math.abs(event.deltaX)
      ) {
        return;
      }

      const maximumScrollLeft = tabList.scrollWidth - tabList.clientWidth;
      if (maximumScrollLeft <= 0) return;

      const horizontalDelta = event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaY * 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaY * tabList.clientWidth
          : event.deltaY;
      const canScrollInWheelDirection = horizontalDelta > 0
        ? tabList.scrollLeft < maximumScrollLeft
        : horizontalDelta < 0 && tabList.scrollLeft > 0;

      // At either horizontal edge, keep the default vertical page scroll.
      if (!canScrollInWheelDirection) return;

      event.preventDefault();
      tabList.scrollLeft = Math.min(
        maximumScrollLeft,
        Math.max(0, tabList.scrollLeft + horizontalDelta),
      );
    };

    tabList.addEventListener('wheel', scrollTabsFromVerticalWheel, {
      passive: false,
    });

    return () => {
      tabList.removeEventListener('wheel', scrollTabsFromVerticalWheel);
    };
  }, [orientation]);

  const activateSectionAtIndex = (index: number) => {
    const nextSection = sections[index];
    if (!nextSection) return;

    onSectionChange(nextSection.id);
    tabRefs.current.get(nextSection.id)?.focus();
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;

    if (
      (orientation === 'horizontal' && event.key === 'ArrowRight')
      || (orientation === 'vertical' && event.key === 'ArrowDown')
    ) {
      nextIndex = (currentIndex + 1) % sections.length;
    } else if (
      (orientation === 'horizontal' && event.key === 'ArrowLeft')
      || (orientation === 'vertical' && event.key === 'ArrowUp')
    ) {
      nextIndex = (currentIndex - 1 + sections.length) % sections.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = sections.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    activateSectionAtIndex(nextIndex);
  };

  return (
    <div className={styles.navigation} data-orientation={orientation}>
      <div
        ref={tabListRef}
        role="tablist"
        aria-label={ariaLabel}
        aria-orientation={orientation}
        className={styles.tabList}
      >
        {sections.map((section, index) => {
          const isActive = section.id === activeSectionId;
          const SectionIcon = PARAMETER_SECTION_ICON_DICTIONARY.get(section.id) ?? CircleHelp;

          return (
            <button
              key={section.id}
              ref={(element) => {
                if (element) {
                  tabRefs.current.set(section.id, element);
                } else {
                  tabRefs.current.delete(section.id);
                }
              }}
              id={getParameterSectionTabId(idPrefix, section.id)}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={getParameterSectionPanelId(idPrefix, section.id)}
              tabIndex={isActive ? 0 : -1}
              title={section.detail ? `${section.label} · ${section.detail}` : section.label}
              className={styles.tabTrigger}
              style={{
                gridColumn: Math.floor(index / rowCount) + 1,
                gridRow: (index % rowCount) + 1,
              }}
              onClick={() => onSectionChange(section.id)}
              onKeyDown={event => handleTabKeyDown(event, index)}
            >
              <SectionIcon
                className={styles.tabIcon}
                aria-hidden="true"
              />
              <span className={styles.tabLabel}>{section.label}</span>
              {section.detail && (
                <span className={styles.detailLabel}>
                  {section.detail}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
