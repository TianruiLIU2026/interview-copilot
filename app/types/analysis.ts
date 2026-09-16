export type AnalyzeRequest = {
  resumeText: string;
  jdText: string;
};

export type ConfidenceLevel = "high" | "medium" | "low";
export type PriorityLevel = "high" | "medium" | "low";
export type InterviewerType = "HR" | "business" | "technical" | "management";

export type AnalysisResult = {
  companyIntelligence: {
    summary: string;
    roleContext: string;
    signals: Array<{
      insight: string;
      basis: string;
      confidence: ConfidenceLevel;
    }>;
    uncertainties: string[];
  };
  roleAnalysis: {
    roleFocus: string;
    successCriteria: string[];
    coreResponsibilities: string[];
    capabilityRequirements: string[];
    candidatePositioning: {
      statement: string;
      careerNarrative: string;
      keyMessages: Array<{
        title: string;
        message: string;
        targetRequirement: string;
        evidence: string[];
        proofStrength: ConfidenceLevel;
      }>;
      concerns: Array<{
        concern: string;
        whyItMatters: string;
        responseStrategy: string;
        evidenceNeeded: string[];
      }>;
    };
  };
  interviewStrategy: {
    interviewerPerspectives: Array<{
      type: InterviewerType;
      validates: string[];
      emphasize: string[];
      avoid: string[];
    }>;
    projectStories: Array<{
      project: string;
      targetKeyMessages: string[];
      storyOutline: {
        context: string;
        challenge: string;
        action: string;
        result: string;
      };
      transferStatement: string;
      likelyFollowUps: string[];
      factsToVerify: string[];
    }>;
    answerPrinciples: string[];
    reverseQuestions: Array<{
      question: string;
      purpose: string;
      followUpOpportunity: string;
    }>;
  };
  interviewPreparation: {
    questions: Array<{
      category: string;
      priority: PriorityLevel;
      interviewerType: InterviewerType;
      question: string;
      intent: string;
      answerApproach: string;
      evidence: string[];
      followUps: string[];
      knowledge: string[];
      caution: string;
    }>;
    knowledge: Array<{
      topic: string;
      whyRelevant: string;
      priority: PriorityLevel;
      keyPoints: string[];
      factsToVerify: string[];
    }>;
  };
};

export type AnalyzeResponse =
  | {
      ok: true;
      result: AnalysisResult;
    }
  | {
      ok: false;
      error: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isArrayOf(value: unknown, guard: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(guard);
}

function isConfidenceLevel(value: unknown): value is ConfidenceLevel {
  return value === "high" || value === "medium" || value === "low";
}

function isPriorityLevel(value: unknown): value is PriorityLevel {
  return value === "high" || value === "medium" || value === "low";
}

function isInterviewerType(value: unknown): value is InterviewerType {
  return value === "HR" || value === "business" || value === "technical" || value === "management";
}

function isCompanySignal(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.insight === "string" &&
    typeof value.basis === "string" &&
    isConfidenceLevel(value.confidence)
  );
}

function isKeyMessage(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.title === "string" &&
    typeof value.message === "string" &&
    typeof value.targetRequirement === "string" &&
    isStringArray(value.evidence) &&
    isConfidenceLevel(value.proofStrength)
  );
}

function isConcern(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.concern === "string" &&
    typeof value.whyItMatters === "string" &&
    typeof value.responseStrategy === "string" &&
    isStringArray(value.evidenceNeeded)
  );
}

function isInterviewerPerspective(value: unknown): boolean {
  return (
    isRecord(value) &&
    isInterviewerType(value.type) &&
    isStringArray(value.validates) &&
    isStringArray(value.emphasize) &&
    isStringArray(value.avoid)
  );
}

function isProjectStory(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.storyOutline)) {
    return false;
  }

  return (
    typeof value.project === "string" &&
    isStringArray(value.targetKeyMessages) &&
    typeof value.storyOutline.context === "string" &&
    typeof value.storyOutline.challenge === "string" &&
    typeof value.storyOutline.action === "string" &&
    typeof value.storyOutline.result === "string" &&
    typeof value.transferStatement === "string" &&
    isStringArray(value.likelyFollowUps) &&
    isStringArray(value.factsToVerify)
  );
}

function isReverseQuestion(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.question === "string" &&
    typeof value.purpose === "string" &&
    typeof value.followUpOpportunity === "string"
  );
}

function isInterviewQuestion(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.category === "string" &&
    isPriorityLevel(value.priority) &&
    isInterviewerType(value.interviewerType) &&
    typeof value.question === "string" &&
    typeof value.intent === "string" &&
    typeof value.answerApproach === "string" &&
    isStringArray(value.evidence) &&
    isStringArray(value.followUps) &&
    isStringArray(value.knowledge) &&
    typeof value.caution === "string"
  );
}

function isKnowledgeItem(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.topic === "string" &&
    typeof value.whyRelevant === "string" &&
    isPriorityLevel(value.priority) &&
    isStringArray(value.keyPoints) &&
    isStringArray(value.factsToVerify)
  );
}

export function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!isRecord(value)) {
    return false;
  }

  const companyIntelligence = value.companyIntelligence;
  const roleAnalysis = value.roleAnalysis;
  const interviewStrategy = value.interviewStrategy;
  const interviewPreparation = value.interviewPreparation;

  if (
    !isRecord(companyIntelligence) ||
    !isRecord(roleAnalysis) ||
    !isRecord(interviewStrategy) ||
    !isRecord(interviewPreparation) ||
    !isRecord(roleAnalysis.candidatePositioning)
  ) {
    return false;
  }

  const candidatePositioning = roleAnalysis.candidatePositioning;

  return (
    typeof companyIntelligence.summary === "string" &&
    typeof companyIntelligence.roleContext === "string" &&
    isArrayOf(companyIntelligence.signals, isCompanySignal) &&
    isStringArray(companyIntelligence.uncertainties) &&
    typeof roleAnalysis.roleFocus === "string" &&
    isStringArray(roleAnalysis.successCriteria) &&
    isStringArray(roleAnalysis.coreResponsibilities) &&
    isStringArray(roleAnalysis.capabilityRequirements) &&
    typeof candidatePositioning.statement === "string" &&
    typeof candidatePositioning.careerNarrative === "string" &&
    isArrayOf(candidatePositioning.keyMessages, isKeyMessage) &&
    isArrayOf(candidatePositioning.concerns, isConcern) &&
    isArrayOf(interviewStrategy.interviewerPerspectives, isInterviewerPerspective) &&
    isArrayOf(interviewStrategy.projectStories, isProjectStory) &&
    isStringArray(interviewStrategy.answerPrinciples) &&
    isArrayOf(interviewStrategy.reverseQuestions, isReverseQuestion) &&
    isArrayOf(interviewPreparation.questions, isInterviewQuestion) &&
    isArrayOf(interviewPreparation.knowledge, isKnowledgeItem)
  );
}
