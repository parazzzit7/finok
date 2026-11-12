import { OperationPart } from "../lib/types";
import { OperationCommitActions, PendingOperation } from "../types/operations";
import { createRepository, hasCommittedOperation, markOperationCommitted } from "../repositories/operationsRepository";
import { validatePendingOperation } from "./operationValidator";

export type CommitResult =
  | { ok: true; message: string; operation: PendingOperation }
  | { ok: false; message: string; operation: PendingOperation };

export function commitPendingOperation(operation: PendingOperation, actions: OperationCommitActions): CommitResult {
  if (operation.status === "completed" || hasCommittedOperation(operation)) {
    return { ok: true, message: "Операция уже сохранена. Повторное подтверждение не создало дубль.", operation: { ...operation, status: "completed" } };
  }
  if (operation.status !== "awaiting_confirmation") {
    return { ok: false, message: "Операция ещё не заполнена полностью.", operation };
  }
  if (operation.operationType === "expense" && validatePendingOperation(operation).status !== "awaiting_confirmation") {
    return { ok: false, message: "Проверьте сумму и распределение оплаты.", operation };
  }

  const repository = createRepository(actions);
  const fields = operation.fields;

  try {
    if (operation.operationType === "investment_buy") {
      if (!fields.assetSymbol || !fields.totalAmount || !fields.accountId || !fields.operationDate) {
        return { ok: false, message: "Не хватает данных для покупки актива.", operation };
      }

      repository.addInvestmentAsset({
        assetType: fields.portfolioAssetType ?? "crypto",
        name: fields.assetSymbol,
        purchaseAmount: fields.totalAmount,
        purchaseCommission: fields.feeAmount ?? 0,
        purchaseAccountId: fields.accountId,
        quantity: fields.quantity,
        currency: fields.paymentCurrency ?? fields.currency ?? "RUB",
        purchaseDate: fields.operationDate,
        comment: fields.comment
      });

      repository.addTransaction({
        type: "investment",
        amount: fields.totalAmount,
        baseAmount: fields.totalAmount,
        accountId: fields.accountId,
        title: `Покупка ${fields.assetSymbol}`,
        date: fields.operationDate,
        comment: fields.comment,
        parts: [{
          id: crypto.randomUUID(),
          operationGroupId: operation.id,
          accountId: fields.accountId,
          currency: fields.paymentCurrency ?? fields.currency ?? "RUB",
          amount: fields.totalAmount + (fields.feeAmount ?? 0),
          exchangeRate: 1,
          baseAmount: fields.totalAmount + (fields.feeAmount ?? 0),
          direction: "out"
        }]
      });
    } else if(operation.operationType==="investment_sell"){
      if(!fields.assetId||!fields.totalAmount||!fields.accountId||!fields.operationDate||!actions.sellInvestmentAsset)return{ok:false,message:"Не хватает актива, суммы или счёта для продажи.",operation};
      const currency=fields.paymentCurrency??fields.currency??"RUB";actions.sellInvestmentAsset(fields.assetId,{saleAmount:fields.totalAmount,saleCommission:fields.feeAmount??0,saleCurrency:currency,saleCommissionCurrency:fields.feeCurrency??currency,saleExchangeRate:1,saleCommissionExchangeRate:1,saleAccountExchangeRate:1,saleAccountAmount:fields.totalAmount-(fields.feeAmount??0),saleBaseAmount:fields.totalAmount-(fields.feeAmount??0),saleAccountId:fields.accountId,saleDate:fields.operationDate,saleComment:fields.comment,saleQuantity:fields.quantity});
    } else {
      if (!fields.amount || !fields.accountId || !fields.operationDate) {
        return { ok: false, message: "Не хватает данных для сохранения операции.", operation };
      }

      const saved = repository.addTransaction({
        type: operation.operationType === "income" ? "income" : operation.operationType === "reimbursement"?"reimbursement":operation.operationType === "transfer" ? "transfer" : "expense",
        amount: fields.amount,
        baseAmount: fields.amount,
        accountId: fields.accountId,
        destinationAccountId: fields.destinationAccountId,
        categoryId: fields.categoryId,
        linkedExpenseId:fields.linkedExpenseId,
        receiptFingerprint: fields.receiptFingerprint,
        receiptFingerprintV2: fields.receiptFingerprintV2,
        receiptSourceHash: fields.receiptSourceHash,
        receiptGroupId: fields.receiptGroupId,
        title: fields.comment,
        date: fields.operationDate,
        comment: fields.comment,
        parts: buildMoneyParts(operation)
      });
      if (typeof saved !== "string" && !saved.ok) return { ok: false, message: saved.error ?? "Не удалось сохранить операцию.", operation };
    }

    markOperationCommitted(operation);
    return { ok: true, message: "Операция сохранена.", operation: { ...operation, status: "completed" } };
  } catch {
    return { ok: false, message: "Не удалось сохранить операцию. Данные не были подтверждены повторно.", operation };
  }
}

function buildMoneyParts(operation: PendingOperation) {
  const fields = operation.fields;
  if (operation.operationType === "expense" && fields.paymentParts?.length) {
    return fields.paymentParts.map(part => ({
      id: crypto.randomUUID(),
      operationGroupId: operation.id,
      accountId: part.accountId!,
      currency: fields.currency ?? part.currency ?? "RUB",
      amount: part.amount,
      exchangeRate: 1,
      baseAmount: part.amount,
      direction: "out" as const
    }));
  }
  const direction: OperationPart["direction"] = operation.operationType === "income"||operation.operationType==="reimbursement" ? "in" : "out";
  const parts: OperationPart[] = [{
    id: crypto.randomUUID(),
    operationGroupId: operation.id,
    accountId: fields.accountId!,
    currency: fields.currency ?? "RUB",
    amount: fields.amount!,
    exchangeRate: 1,
    baseAmount: fields.amount!,
    direction
  }];

  if (operation.operationType === "transfer" && fields.destinationAccountId) {
    parts.push({
      id: crypto.randomUUID(),
      operationGroupId: operation.id,
      accountId: fields.destinationAccountId,
      currency: fields.currency ?? "RUB",
      amount: fields.amount!,
      exchangeRate: 1,
      baseAmount: fields.amount!,
      direction: "in"
    });
  }

  return parts;
}
