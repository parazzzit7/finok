import { Category } from "./types";

export const EXPENSE_CATEGORY_ICONS = ["❓","🛒","🍔","🍽️","☕","🏠","🚕","🚌","🚗","⛽","💊","🩺","👕","💅","🎮","🎓","✈️","🎁","📱","🌐","💡","🐾","🧾","💳","📦","🔁"];
export const INCOME_CATEGORY_ICONS = ["❓","💼","💰","📈","🏦","🎁","🪙","₿","🏠","💻","🤝","💵","🎯","🧾"];
export const CATEGORY_COLORS = ["#6D5DFC","#00A884","#E85D75","#FF9F43","#4C9AFF","#9B59B6","#14B8A6","#F59E0B","#EF4444","#3B82F6","#84CC16","#EC4899"];

export function defaultCategoryIcon(type: Category["type"]) { return type === "income" ? "💰" : "🛒"; }
export function defaultCategoryColor(type: Category["type"], index = 0) {
  return CATEGORY_COLORS[(index + (type === "income" ? 1 : 0)) % CATEGORY_COLORS.length];
}
export function readableColor(color?: string) { return /^#[0-9a-f]{6}$/i.test(color ?? "") ? color! : "#64748B"; }
