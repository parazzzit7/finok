import assert from "node:assert/strict";
import test from "node:test";
import { chooseChatRoute } from "../src/services/chatRouting";
import { parseChatOperationMessage } from "../src/services/chatOperationParser";
import { ChatContext } from "../src/types/operations";

const context:ChatContext={accounts:[{id:"card",name:"Карта",type:"debit",currency:"RUB",initialBalance:0,icon:"💳"}],categories:[{id:"food",name:"Еда",type:"expense",icon:"🍔"}],knownAssets:[],currentDate:new Date(2026,6,24),timeZone:"Europe/Moscow",defaultAccountId:"card",defaultCurrency:"RUB"};

test("routes a complete everyday expense locally",()=>{const text="Потратил 500 рублей на еду";assert.equal(chooseChatRoute(text,parseChatOperationMessage(text,null,context),null),"local")});
test("routes an ambiguous request to the economy model",()=>{const text="Оплатил что-то вчера";assert.equal(chooseChatRoute(text,parseChatOperationMessage(text,null,context),null),"economy")});
test("routes compound investment requests to the premium model",()=>{const text="Купил биткоин на 10000, затем акции на 20000 с комиссией 100";assert.equal(chooseChatRoute(text,parseChatOperationMessage(text,null,context),null),"premium")});
