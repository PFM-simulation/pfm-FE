import type { ReferenceSelection } from '@/lib/api/parameterEvidence';

/** Explicit catalog selection only. Agent owns its values and reviewed-source eligibility. */
export const ALFE_REVIEWED_REFERENCE: Readonly<ReferenceSelection> = Object.freeze({
  schemaVersion: 1,
  referenceId: 'alfe-1p6-reference-v1',
  inputSha256: 'fffe80d5a1daed451abde61bc61a05989db0ebdb501f402025931d30f1cdbca9',
  paperDoi: '10.11279/jfes.91.730',
});

export const ALFE_REVIEWED_PAPER_URL = 'https://www.jstage.jst.go.jp/article/jfes/91/10/91_730/_article/-char/en';
