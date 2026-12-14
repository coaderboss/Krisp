export type TagColorValue = "GREEN" | "YELLOW" | "RED";
export type TagFilterValue = "ALL" | TagColorValue | "UNTAGGED";
export type ExportScope = "SELECTED" | "ALL_FILTERED";
export type BuilderView = "INSTRUCTIONS" | "FIELDS" | "DECLARATION" | "PREVIEW";
export type InstructionTheme = "classic" | "cyber" | "clay" | "editorial" | "cobalt";
export type InstructionBlockType = "h3" | "p" | "bullet" | "number" | "alert";

export interface InstructionBlock {
  id: string;
  type: InstructionBlockType;
  content: string;
}

export interface InstructionData {
  isEnabled: boolean;
  theme: InstructionTheme;
  blocks: InstructionBlock[];
}

export interface ConditionalRule {
  dependsOnFieldLabel: string;
  operator: "equals" | "not_equals";
  value: string;
}

export interface FormQuestionItem {
  id: string;
  fieldName: string;
  fieldLabel: string;
  fieldType: string;
  options: string[];
  isRequired: boolean;
  isHighlighted: boolean;
  isTopicField?: boolean;
  conditionalRule?: ConditionalRule | null;
  optionLimits?: Record<string, number | null> | null;
  maxLength?: number | null;
  isMultiSelect?: boolean;
  placeholder?: string | null;
  orderIndex?: number;
}

export interface FormItem {
  id: string;
  serial?: number;
  title: string;
  description?: string | null;
  instructionText?: string | null;
  isMaster: boolean;
  isActive: boolean;
  execVaultAccess: boolean;
  formMode: string;
  hasDeclaration: boolean;
  declarationText?: string | null;
  opensAt?: Date | string | null;
  closesAt?: Date | string | null;
  maxSubmissions?: number | null;
  questions: FormQuestionItem[];
  _count?: {
    responses: number;
  };
}

export interface VaultUser {
  id: string;
  name: string;
  email: string;
  rollNumber?: string | null;
  college?: string | null;
  department?: string | null;
}

export interface VaultRow {
  id: string;
  formId: string;
  name: string;
  email: string;
  rollNumber?: string;
  topicInterested: string;
  dynamicData: string;
  highlightedData: string | null;
  status: string;
  appliedAt: Date | string;
  date: string;
  hasIntegritySeal?: boolean;
  integrityVerified?: boolean;
  user: VaultUser | null;
}

export interface ReviewerEvaluation {
  score: number | null;
  note: string;
}

export interface VaultTagCounts {
  ALL: number;
  GREEN: number;
  YELLOW: number;
  RED: number;
  UNTAGGED: number;
}

export interface ExportColumnDef {
  id: string;
  label: string;
  getVal: (row: VaultRow, parsed: Record<string, unknown>, tags: Record<string, TagColorValue>) => string;
}
