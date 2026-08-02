import type { ConfidenceFactor, ConfidenceLevel, DecisionConfidence } from "../lib/types";

export const DEFAULT_REVIEW_THRESHOLD = 0.84;

export function confidenceLevel(score:number):ConfidenceLevel {
  return score >= 0.84 ? "high" : score >= 0.62 ? "medium" : "low";
}

export function confidenceDecision(input:{score:number;threshold?:number;method:string;factors?:ConfidenceFactor[]}):DecisionConfidence {
  const score=clamp(input.score);
  const threshold=input.threshold??DEFAULT_REVIEW_THRESHOLD;
  return {score,threshold,level:confidenceLevel(score),requiresReview:score<threshold,method:input.method,factors:input.factors??[]};
}

export function confidenceFactor(id:string,label:string,score:number,weight:number,reason:string):ConfidenceFactor {
  const normalizedScore=clamp(score),normalizedWeight=clamp(weight);
  return{id,label,score:normalizedScore,weight:normalizedWeight,contribution:normalizedScore*normalizedWeight,reason};
}

export function weightedConfidence(method:string,factors:ConfidenceFactor[],threshold=DEFAULT_REVIEW_THRESHOLD):DecisionConfidence {
  const totalWeight=factors.reduce((sum,item)=>sum+item.weight,0);
  const score=totalWeight?factors.reduce((sum,item)=>sum+item.score*item.weight,0)/totalWeight:0;
  return confidenceDecision({score,threshold,method,factors});
}

export function mergeConfidence(base:DecisionConfidence,extra:ConfidenceFactor,method=base.method):DecisionConfidence {
  return weightedConfidence(method,[...base.factors,extra],base.threshold);
}

function clamp(value:number){return Math.max(0,Math.min(1,Number.isFinite(value)?value:0))}
