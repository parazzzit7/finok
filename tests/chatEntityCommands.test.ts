import test from "node:test";
import assert from "node:assert/strict";
import { answerConfirmation, commandSummary, createConfirmationFlow, parseEntityCommand } from "../src/services/chatEntityCommands";

const defaults={currency:"RUB",accountId:"card",today:"2026-07-26"};
test("chat recognizes creation of accounts categories events and subscriptions",()=>{assert.equal(parseEntityCommand("создай счет Путешествия в USD",defaults)?.kind,"account");assert.equal(parseEntityCommand("добавь категорию Кафе для расходов",defaults)?.kind,"category");assert.equal(parseEntityCommand("создай событие Отпуск",defaults)?.kind,"event");assert.equal(parseEntityCommand("добавь подписку Музыка 599 ежемесячно",defaults)?.kind,"subscription")});
test("multi-stage confirmation advances one entity at a time",()=>{const flow=createConfirmationFlow(["Создать счёт","Создать категорию","Создать операцию"]);const account=answerConfirmation(flow,true);assert.equal(account.index,1);assert.equal(account.stages[0].status,"confirmed");const category=answerConfirmation(account,true);assert.equal(category.index,2);const operation=answerConfirmation(category,true);assert.equal(operation.status,"completed")});
test("rejecting a dependency cancels the complete dependent scenario",()=>{const flow=createConfirmationFlow(["Создать счёт","Создать операцию"]);const rejected=answerConfirmation(flow,false);assert.equal(rejected.status,"cancelled");assert.equal(rejected.stages[0].status,"rejected");assert.ok(commandSummary({kind:"event",name:"Отпуск",date:"2026-08-01"}).includes("Отпуск"))});
