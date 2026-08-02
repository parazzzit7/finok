import type { Category, CategoryLearningRule, CategoryLearningSource } from "../lib/types";
import { normalizeCategoryText } from "./categoryMatcher";

export type CategoryLearningDecision={sourceText:string;parentText?:string;type:Category["type"];targetCategoryId:string;icon?:string;source:CategoryLearningSource};

export function learnCategoryDecision(current:CategoryLearningRule[],decision:CategoryLearningDecision,now=new Date()):CategoryLearningRule[] {
  const normalizedSource=normalizeCategoryText(decision.sourceText);
  if(!normalizedSource||!decision.targetCategoryId)return current;
  const key=learningKey(normalizedSource,decision.parentText,decision.type);
  const existing=current.find(item=>learningKey(item.normalizedSource,item.parentText,item.type)===key);
  if(existing)return current.map(item=>item.id===existing.id?{...item,sourceText:decision.sourceText,parentText:decision.parentText,targetCategoryId:decision.targetCategoryId,icon:decision.icon??item.icon,uses:item.uses+1,sources:[...new Set([...item.sources,decision.source])],updatedAt:now.toISOString()}:item);
  return[...current,{id:`category-learning:${stableHash(key)}`,sourceText:decision.sourceText,normalizedSource,parentText:decision.parentText,type:decision.type,targetCategoryId:decision.targetCategoryId,icon:decision.icon,uses:1,sources:[decision.source],updatedAt:now.toISOString()}];
}

export function learnCategoryDecisions(current:CategoryLearningRule[],decisions:CategoryLearningDecision[],now=new Date()){
  return decisions.reduce((rules,decision)=>learnCategoryDecision(rules,decision,now),current);
}

export function updateLearnedCategoryIcon(current:CategoryLearningRule[],categoryId:string,icon:string,now=new Date()){
  return current.map(rule=>rule.targetCategoryId===categoryId?{...rule,icon,updatedAt:now.toISOString()}:rule);
}

export function removeStaleCategoryLearning(current:CategoryLearningRule[],categories:Category[]){const ids=new Set(categories.map(item=>item.id));return current.filter(item=>ids.has(item.targetCategoryId))}

function learningKey(source:string,parent:string|undefined,type:Category["type"]){return[type,normalizeCategoryText(parent??""),normalizeCategoryText(source)].join("|")}
function stableHash(value:string){let hash=2166136261;for(const char of value){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619)}return(hash>>>0).toString(36)}
