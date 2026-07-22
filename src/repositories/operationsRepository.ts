import { OperationCommitActions, PendingOperation } from "../types/operations";

const committedKeys = new Set<string>();

export function hasCommittedOperation(operation: PendingOperation) {
  return committedKeys.has(operation.idempotencyKey);
}

export function markOperationCommitted(operation: PendingOperation) {
  committedKeys.add(operation.idempotencyKey);
}

export function createRepository(actions: OperationCommitActions) {
  return actions;
}
