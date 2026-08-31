"use client";

import { Pause, Play, Trash2, Type } from "lucide-react";
import { useState } from "react";
import type { ChatMessage } from "@/lib/types";
import { todayDateOnly } from "@/lib/dateOnly";

type Props = { messages: ChatMessage[]; pendingOperation: boolean; attachmentUrls?: Record<string, string | undefined>; onDelete: (id: string) => void; onConfirm: () => void; onCancel: () => void };

export function ChatTimeline({ messages, pendingOperation, attachmentUrls = {}, onDelete, onConfirm, onCancel }: Props) {
  const [pendingDeleteMessageId, setPendingDeleteMessageId] = useState<string | null>(null);
  let previousDay = "";
  return <>{messages.map((message, index) => { const day = messageDay(message.createdAt); const separator = day !== previousDay ? <div className="chat-date-separator" key={`${message.id}-date`}>{day}</div> : null; previousDay = day; const proposal = pendingOperation && index === messages.length - 1 && /подтвердить операцию\?/i.test(message.text); const pendingDelete = pendingDeleteMessageId === message.id; return <div className={`chat-message-row ${message.author}`} key={message.id}>{separator}<ChatBubble message={message} attachmentUrl={message.attachment ? attachmentUrls[message.attachment.id] : undefined} proposal={proposal} pendingDelete={pendingDelete} onRequestDelete={() => setPendingDeleteMessageId(message.id)} onCancelDelete={() => setPendingDeleteMessageId(null)} onConfirmDelete={() => { onDelete(message.id); setPendingDeleteMessageId(null); }} onConfirm={onConfirm} onCancel={onCancel}/></div>; })}</>;
}

function ChatBubble({ message, attachmentUrl, proposal, pendingDelete, onRequestDelete, onCancelDelete, onConfirmDelete, onConfirm, onCancel }: { message: ChatMessage; attachmentUrl?: string; proposal: boolean; pendingDelete: boolean; onRequestDelete: () => void; onCancelDelete: () => void; onConfirmDelete: () => void; onConfirm: () => void; onCancel: () => void }) {
  const [playing, setPlaying] = useState(false), [showTranscript, setShowTranscript] = useState(false);
  const voice = message.kind === "voice" && message.voice;
  const lines = message.text.split("\n").map(item => item.trim()).filter(Boolean);
  const structured = message.author === "system" && /^(расход|доход|перевод|покупка|понял как:)/i.test(lines[0] ?? "");
  return <article className={`chat-bubble chat-message ${message.author} ${message.author === "user" ? "outgoing" : "incoming"} ${message.status ?? ""} ${voice ? "voice" : ""} ${pendingDelete ? "chat-delete-confirm" : ""}`}>
    {pendingDelete ? <div className="chat-delete-confirmation"><strong>Хотите удалить?</strong><div><button type="button" className="chat-delete-yes" onClick={onConfirmDelete}>Да</button><button type="button" onClick={onCancelDelete}>Нет</button></div></div> : <>
    {message.author === "system" && message.status && <span className="chat-status-badge">{message.status === "success" ? "Готово" : "Нужно уточнить"}</span>}
    {voice ? <><div className="voice-message-row"><button type="button" className="voice-play" aria-label={playing ? "Пауза" : "Воспроизвести"} onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={16}/> : <Play size={16}/>}</button><span className="voice-waveform" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></span><small>{formatDuration(voice.durationSeconds)}</small><button type="button" className="voice-transcript-toggle" aria-expanded={showTranscript} aria-label="Показать транскрипцию" onClick={() => setShowTranscript(value => !value)}><Type size={15}/></button></div>{showTranscript && <p className="voice-transcript">{voice.transcript ?? message.text}</p>}</> : structured ? <StructuredMessage lines={lines}/> : <p>{message.text}</p>}
    {message.attachment && (attachmentUrl ? <button type="button" className="chat-image-preview" aria-label={`Открыть ${message.attachment.name}`} onClick={() => window.open(attachmentUrl, "_blank", "noopener,noreferrer")}><img src={attachmentUrl} alt={message.attachment.name}/></button> : <span className="chat-image-unavailable">Фото доступно только на устройстве, с которого оно было отправлено.</span>)}
    {proposal && <div className="chat-bubble-actions"><button type="button" onClick={onCancel}>Отменить</button><button type="button" className="primary-button" onClick={onConfirm}>Подтвердить</button></div>}
    </>}
    <time dateTime={message.createdAt}>{message.createdAt ? new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(new Date(message.createdAt)) : ""}</time>
    {!pendingDelete && <button className="chat-message-delete" aria-label="Удалить сообщение" title="Удалить сообщение" onClick={onRequestDelete}><Trash2 size={14}/></button>}
  </article>;
}

function StructuredMessage({ lines }: { lines: string[] }) {
  const [title, ...rest] = lines;
  return <div className="chat-structured-message"><strong>{title}</strong>{rest.map((line, index) => <span key={`${line}-${index}`} className={/^сумма:/i.test(line) ? "chat-structured-amount" : ""}>{line.replace(/^сумма:\s*/i, "")}</span>)}</div>;
}

function messageDay(value?: string) { const date = value ? new Date(value) : new Date(), today = new Date(), yesterday = new Date(); yesterday.setDate(today.getDate() - 1); return todayDateOnly(date) === todayDateOnly(today) ? "Сегодня" : todayDateOnly(date) === todayDateOnly(yesterday) ? "Вчера" : new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(date); }
function formatDuration(seconds: number) { const safe = Math.max(0, Math.round(seconds)); return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`; }
