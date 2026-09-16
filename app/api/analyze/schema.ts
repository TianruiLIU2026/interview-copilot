const stringArray = {
  type: "array",
  items: { type: "string" },
} as const;

const confidenceLevel = {
  type: "string",
  enum: ["high", "medium", "low"],
} as const;

const interviewerType = {
  type: "string",
  enum: ["HR", "business", "technical", "management"],
} as const;

export const analysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    companyIntelligence: {
      type: "object",
      additionalProperties: false,
      properties: {
        summary: { type: "string" },
        roleContext: { type: "string" },
        signals: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              insight: { type: "string" },
              basis: { type: "string" },
              confidence: confidenceLevel,
            },
            required: ["insight", "basis", "confidence"],
          },
        },
        uncertainties: stringArray,
      },
      required: ["summary", "roleContext", "signals", "uncertainties"],
    },
    roleAnalysis: {
      type: "object",
      additionalProperties: false,
      properties: {
        roleFocus: { type: "string" },
        successCriteria: stringArray,
        coreResponsibilities: stringArray,
        capabilityRequirements: stringArray,
        candidatePositioning: {
          type: "object",
          additionalProperties: false,
          properties: {
            statement: { type: "string" },
            careerNarrative: { type: "string" },
            keyMessages: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  title: { type: "string" },
                  message: { type: "string" },
                  targetRequirement: { type: "string" },
                  evidence: stringArray,
                  proofStrength: confidenceLevel,
                },
                required: ["title", "message", "targetRequirement", "evidence", "proofStrength"],
              },
            },
            concerns: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  concern: { type: "string" },
                  whyItMatters: { type: "string" },
                  responseStrategy: { type: "string" },
                  evidenceNeeded: stringArray,
                },
                required: ["concern", "whyItMatters", "responseStrategy", "evidenceNeeded"],
              },
            },
          },
          required: ["statement", "careerNarrative", "keyMessages", "concerns"],
        },
      },
      required: [
        "roleFocus",
        "successCriteria",
        "coreResponsibilities",
        "capabilityRequirements",
        "candidatePositioning",
      ],
    },
    interviewStrategy: {
      type: "object",
      additionalProperties: false,
      properties: {
        interviewerPerspectives: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              type: interviewerType,
              validates: stringArray,
              emphasize: stringArray,
              avoid: stringArray,
            },
            required: ["type", "validates", "emphasize", "avoid"],
          },
        },
        projectStories: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              project: { type: "string" },
              targetKeyMessages: stringArray,
              storyOutline: {
                type: "object",
                additionalProperties: false,
                properties: {
                  context: { type: "string" },
                  challenge: { type: "string" },
                  action: { type: "string" },
                  result: { type: "string" },
                },
                required: ["context", "challenge", "action", "result"],
              },
              transferStatement: { type: "string" },
              likelyFollowUps: stringArray,
              factsToVerify: stringArray,
            },
            required: [
              "project",
              "targetKeyMessages",
              "storyOutline",
              "transferStatement",
              "likelyFollowUps",
              "factsToVerify",
            ],
          },
        },
        answerPrinciples: stringArray,
        reverseQuestions: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              question: { type: "string" },
              purpose: { type: "string" },
              followUpOpportunity: { type: "string" },
            },
            required: ["question", "purpose", "followUpOpportunity"],
          },
        },
      },
      required: ["interviewerPerspectives", "projectStories", "answerPrinciples", "reverseQuestions"],
    },
    interviewPreparation: {
      type: "object",
      additionalProperties: false,
      properties: {
        questions: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              category: { type: "string" },
              priority: confidenceLevel,
              interviewerType,
              question: { type: "string" },
              intent: { type: "string" },
              answerApproach: { type: "string" },
              evidence: stringArray,
              followUps: stringArray,
              knowledge: stringArray,
              caution: { type: "string" },
            },
            required: [
              "category",
              "priority",
              "interviewerType",
              "question",
              "intent",
              "answerApproach",
              "evidence",
              "followUps",
              "knowledge",
              "caution",
            ],
          },
        },
        knowledge: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              topic: { type: "string" },
              whyRelevant: { type: "string" },
              priority: confidenceLevel,
              keyPoints: stringArray,
              factsToVerify: stringArray,
            },
            required: ["topic", "whyRelevant", "priority", "keyPoints", "factsToVerify"],
          },
        },
      },
      required: ["questions", "knowledge"],
    },
  },
  required: ["companyIntelligence", "roleAnalysis", "interviewStrategy", "interviewPreparation"],
} as const;
