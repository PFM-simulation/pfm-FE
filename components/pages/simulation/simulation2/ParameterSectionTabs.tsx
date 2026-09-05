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
  BookOpenText,
  ChevronsLeft,
  ChevronsRight,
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

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  createParameterCategoryDictionary,
  type ParameterCategoryId,
  UNCATEGORIZED_PARAMETER_CATEGORY_ID,
} from './parameterCategories';
import { ParameterSectionSelector } from './ParameterSectionSelector';
import styles from './ParameterSectionTabs.module.css';

const PHASE_COUNT_INPUT_NAME = 'NPHAT';

export const PARAMETER_INPUT_SETUP_SECTION_ID = 'input-setup';
export const PARAMETER_PROFILE_SECTION_ID = 'profile';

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
  [PARAMETER_PROFILE_SECTION_ID, BookOpenText],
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
  hasAiReviewRequired?: boolean;
}

interface ParameterSectionTabsProps {
  sections: ParameterSectionTabItem[];
  activeSectionId: string;
  idPrefix: string;
  ariaLabel: string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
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
  reviewRequiredParameterInputNames?: ReadonlySet<string>,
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
      },
      {
        id: PARAMETER_PROFILE_SECTION_ID,
        label: language === 'ko' ? '프로필' : 'Profile',
      },
      ...parameterGroups.map(category => ({
        id: category.id,
        label: category.label[language],
        hasAiReviewRequired: category.parameters.some(({ parameter }) => (
          reviewRequiredParameterInputNames?.has(parameter.inputName) === true
        )),
      })),
    ];
  }, [language, parameters, reviewRequiredParameterInputNames]);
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
 * Collapsible vertical section rail for the parameter editor. It remains to the
 * left of the form at every viewport size and can be reduced to icons.
 */
export function ParameterSectionTabs({
  sections,
  activeSectionId,
  idPrefix,
  ariaLabel,
  collapsed,
  onCollapsedChange,
  onSectionChange,
}: ParameterSectionTabsProps) {
  const { t } = useOptionalLanguage();
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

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

    if (event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % sections.length;
    } else if (event.key === 'ArrowUp') {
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
    <>
      <div
        className={`${styles.navigation} ${styles.desktopNavigation}`}
        data-desktop-parameter-section-navigation="true"
        data-collapsed={collapsed ? 'true' : 'false'}
        data-orientation="vertical"
      >
        <div className={styles.collapseControl}>
          <button
            type="button"
            className={styles.collapseToggle}
            title={collapsed
              ? t('simulation2.parameters.navigationExpand')
              : t('simulation2.parameters.navigationCollapse')}
            aria-label={collapsed
              ? t('simulation2.parameters.navigationExpand')
              : t('simulation2.parameters.navigationCollapse')}
            aria-controls={`${idPrefix}-section-tabs`}
            aria-expanded={!collapsed}
            onClick={() => onCollapsedChange(!collapsed)}
          >
            {collapsed
              ? <ChevronsRight className={styles.collapseToggleIcon} aria-hidden="true" />
              : <ChevronsLeft className={styles.collapseToggleIcon} aria-hidden="true" />}
          </button>
        </div>
        <div
          id={`${idPrefix}-section-tabs`}
          role="tablist"
          aria-label={ariaLabel}
          aria-orientation="vertical"
          className={styles.tabList}
        >
          {sections.map((section, index) => {
            const isActive = section.id === activeSectionId;
            const SectionIcon = PARAMETER_SECTION_ICON_DICTIONARY.get(section.id) ?? CircleHelp;
            const sectionLabel = section.hasAiReviewRequired
              ? `${section.label}, ${t('simulation2.parameters.aiReviewRequiredSection')}`
              : section.label;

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
                aria-label={sectionLabel}
                tabIndex={isActive ? 0 : -1}
                title={sectionLabel}
                className={styles.tabTrigger}
                onClick={() => onSectionChange(section.id)}
                onKeyDown={event => handleTabKeyDown(event, index)}
              >
                <SectionIcon
                  className={styles.tabIcon}
                  aria-hidden="true"
                />
                <span className={styles.tabLabel}>{section.label}</span>
                {section.hasAiReviewRequired ? (
                  <span className={styles.reviewRequiredIndicator} aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      <ParameterSectionSelector
        sections={sections}
        activeSectionId={activeSectionId}
        onSectionChange={onSectionChange}
      />
    </>
  );
}
