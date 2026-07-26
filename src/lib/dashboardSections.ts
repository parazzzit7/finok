import { DashboardSection, DashboardWidgetId } from "./types";
export const MAIN_DASHBOARD_WIDGETS:DashboardWidgetId[]=["categories","cashflow","expenseKinds","savingsRate","netWorth","capitalStructure"];
export const DASHBOARD_TEMPLATES:Array<{id:string;name:string;widgets:DashboardWidgetId[]}>= [
 {id:"investments",name:"Инвестиции",widgets:["investments","currencyAllocation","currencyEffect","capitalStructure","netWorth"]},
 {id:"budget",name:"Бюджет",widgets:["budget","budgetForecast","budgetPace","savingsRate","fixedRatio","categoryStats","expenseChange","calendar"]},
 {id:"assets",name:"Активы",widgets:["netWorth","capitalStructure","currencyAllocation","runway"]},
 {id:"goals",name:"Цели",widgets:["goals","savingsRate","runway","budget"]},
 {id:"spending",name:"Расходы",widgets:["categories","expenseKinds","weekday","categoryStats","anomalies","expenseChange"]}
];
export const defaultDashboardSections=():DashboardSection[]=>[{id:"main",name:"Основное",widgets:MAIN_DASHBOARD_WIDGETS,order:0,system:true}];
export function normalizeDashboardSections(value?:DashboardSection[]){const custom=(value??[]).filter(item=>item.id!=="main"&&!item.system).map((item,index)=>({...item,order:index+1}));return[defaultDashboardSections()[0],...custom].sort((a,b)=>a.order-b.order)}
export function createDashboardSection(sections:DashboardSection[],name:string,templateId:string,id:string){const template=DASHBOARD_TEMPLATES.find(item=>item.id===templateId);return normalizeDashboardSections([...sections,{id,name:name.trim()||template?.name||"Новый раздел",widgets:[...(template?.widgets??MAIN_DASHBOARD_WIDGETS)],order:sections.length,template:templateId}])}
export function moveDashboardSection(sections:DashboardSection[],id:string,direction:-1|1){const normalized=normalizeDashboardSections(sections);const index=normalized.findIndex(item=>item.id===id);const target=index+direction;if(index<=0||target<=0||target>=normalized.length)return normalized;[normalized[index],normalized[target]]=[normalized[target],normalized[index]];return normalized.map((item,order)=>({...item,order}))}
export function deleteDashboardSection(sections:DashboardSection[],id:string){return id==="main"?normalizeDashboardSections(sections):normalizeDashboardSections(sections.filter(item=>item.id!==id))}
