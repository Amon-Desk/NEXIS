export {
  buildYleGoldenTemplate,
  YLE_FORMAT_REGISTRY,
  getYleLevelSpec,
  getYlePartSpec,
  inferYleValidationMode,
  isCanonicalYleManualQuestion,
  isYleLevel,
  resolveYleQuestionSlot,
  type YleGradingMethod,
  type YleLevelFormatSpec,
  type YleLevelId,
  type YlePartFormatSpec,
  type YleQuestionSlotSpec,
  type YleSection,
  type YleValidationMode,
} from "./formatRegistry";

export {
  validateYleExamFormat,
  validateYlePartFormat,
  type ValidateYleOptions,
} from "./validator";

export {
  computeYleShieldSummary,
  percentageToYleShields,
  type YleSkillShieldResult,
} from "./shields";
