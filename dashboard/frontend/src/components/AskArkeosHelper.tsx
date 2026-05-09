import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { BrainCircuit, ChevronDown, MessageSquareText, X } from "lucide-react";
import { fetchAskArkeosContext } from "../lib/api";
import { buildAskArkeosAnswer } from "../lib/askArkeosAnswerEngine";
import {
  formatConnectionStatus,
  formatPageRouteLabel,
  humanizeMachineText,
  humanizeTitleCase,
} from "../lib/askArkeosHumanize";
import type { AskArkeosContextLookup, AskArkeosContextPacket } from "../types/askArkeos";
import "../styles/platform.css";

type HelperMode = "signals" | "education" | "terminal" | "intelligence" | "news" | "default";

const PAGE_COPY: Record<
  HelperMode,
  {
    title: string;
    body: string;
    questions: string[];
  }
> = {
  signals: {
    title: "Ask Arkeos about signals",
    body: "Explains why a signal fired, what supports it, what conflicts, and what to verify before you lean on it.",
    questions: [
      "Why did this signal fire?",
      "What supports this direction?",
      "What should I inspect before trusting it?",
    ],
  },
  education: {
    title: "Ask Arkeos to teach the framework",
    body: "Learn how the terminal is organized and how to read evidence without touching live risk.",
    questions: ["What is Confluence Atom Theory?", "How do I inspect a signal?", "What does each dashboard page show?"],
  },
  terminal: {
    title: "Ask Arkeos about this view",
    body: "Reads the selected symbol, page, and what the desk currently holds for this context.",
    questions: [
      "What am I looking at on this page?",
      "What matters for the selected symbol?",
      "Is this context supporting or fighting the read?",
    ],
  },
  intelligence: {
    title: "Ask Arkeos about the analyst desk",
    body: "Summarizes market-state narratives, evidence, and trade-health stories from the same packet the desk uses.",
    questions: ["Summarize this symbol today.", "Which trade is most fragile?", "What changed in the last few hours?"],
  },
  news: {
    title: "Ask Arkeos about narrative",
    body: "Places headlines and sentiment in context — grounded in what the pipeline actually ingested.",
    questions: ["What news matters today?", "What move could this imply?", "Is this narrative already priced in?"],
  },
  default: {
    title: "Ask Arkeos",
    body: "Page-aware guidance grounded in local data and evidence — not free-form speculation.",
    questions: ["Where should I start?", "What is Arkeos seeing?", "What should I inspect next?"],
  },
};

function modeFromPath(pathname: string): HelperMode {
  if (pathname.startsWith("/signals")) return "signals";
  if (pathname.startsWith("/education")) return "education";
  if (pathname.startsWith("/terminal")) return "terminal";
  if (pathname.startsWith("/intelligence")) return "intelligence";
  if (pathname.startsWith("/news")) return "news";
  return "default";
}

function confidenceLabel(packet?: AskArkeosContextPacket): string {
  if (!packet) return "Not loaded";
  return humanizeTitleCase(packet.confidence.replace(/_/g, " "));
}

function joinBullets(items: string[]): string {
  const xs = items.filter(Boolean);
  if (!xs.length) return "";
  return xs.join("; ");
}

export function AskArkeosHelper({
  mode,
  contextPacket,
}: {
  mode?: HelperMode;
  contextPacket?: AskArkeosContextPacket;
}) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [lookup, setLookup] = useState<AskArkeosContextLookup | undefined>();
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<string | null>(null);
  const activeMode = mode ?? modeFromPath(location.pathname);
  const copy = PAGE_COPY[activeMode] ?? PAGE_COPY.default;
  const questions = contextPacket?.suggested_questions?.length ? contextPacket.suggested_questions : copy.questions;
  const answer = useMemo(
    () => buildAskArkeosAnswer(contextPacket, lookup, selectedQuestion),
    [contextPacket, lookup, selectedQuestion]
  );

  useEffect(() => {
    if (!open || !contextPacket?.symbol) return;
    let cancelled = false;

    async function loadLookup() {
      try {
        const data = await fetchAskArkeosContext(String(contextPacket?.symbol));
        if (!cancelled) {
          setLookup(data);
          setLookupError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLookup(undefined);
          setLookupError(err instanceof Error ? err.message : "Could not load context stream.");
        }
      }
    }

    loadLookup();
    const id = window.setInterval(loadLookup, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [open, contextPacket?.symbol]);

  useEffect(() => {
    setSelectedQuestion(null);
  }, [location.pathname, contextPacket?.symbol, contextPacket?.selected_section]);

  const pageLabel = useMemo(() => formatPageRouteLabel(location.pathname), [location.pathname]);

  return (
    <aside className={`ask-arkeos${open ? " ask-arkeos--open" : ""}`} aria-label="Ask Arkeos helper">
      <button type="button" className="ask-arkeos-toggle" onClick={() => setOpen((v) => !v)}>
        <BrainCircuit size={16} />
        <span>Ask Arkeos</span>
        {open ? <X size={14} /> : <ChevronDown size={14} />}
      </button>

      {open ? (
        <div className="ask-arkeos-panel">
          <h3>{copy.title}</h3>

          <div className="ask-arkeos-question-list">
            {questions.map((q) => (
              <button
                type="button"
                key={q}
                className={selectedQuestion === q ? "ask-arkeos-question--active" : undefined}
                onClick={() => setSelectedQuestion((current) => (current === q ? null : q))}
              >
                <MessageSquareText size={13} />
                {q}
              </button>
            ))}
          </div>

          {selectedQuestion ? (
            <div className="ask-arkeos-selected-question">
              <span className="ask-arkeos-label-sans">Reading</span>
              <strong>{selectedQuestion}</strong>
            </div>
          ) : null}

          {answer ? (
            <div className="ask-arkeos-answer">
              <p className="ask-arkeos-answer-para">{answer.direct_answer}</p>
              {answer.what_matters.length ? (
                <ul className="ask-arkeos-bullets">
                  {answer.what_matters.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <p className="ask-arkeos-lead">{copy.body}</p>
          )}

          {answer?.inspect_next?.length ? (
            <div className="ask-arkeos-inspect-next">
              <span className="ask-arkeos-label-sans">Inspect next</span>
              {answer.inspect_next.slice(0, 2).map((item) => (
                <p key={item} className="ask-arkeos-inspect-item">{item}</p>
              ))}
            </div>
          ) : null}

          {lookup?.freshness && lookup.freshness.status !== "FRESH" && lookup.freshness.status !== "UNKNOWN" ? (
            <p className="ask-arkeos-note ask-arkeos-note--warn">
              Context stream is {lookup.freshness.status.toLowerCase()}
              {lookup.freshness.age_minutes != null ? ` · ${lookup.freshness.age_minutes.toFixed(0)} min old` : ""}.
            </p>
          ) : null}

          {answer && (answer.supports.length > 0 || answer.conflicts.length > 0) ? (
            <details className="ask-arkeos-details">
              <summary>Supports &amp; conflicts</summary>
              <div className="ask-arkeos-details-body">
                <div className="ask-arkeos-decision-grid">
                  <div>
                    <span className="ask-arkeos-label-sans">Supports</span>
                    <strong>
                      {answer.supports.length
                        ? joinBullets(answer.supports.slice(0, 2))
                        : "Nothing strongly supportive extracted yet."}
                    </strong>
                  </div>
                  <div>
                    <span className="ask-arkeos-label-sans">Conflicts</span>
                    <strong>
                      {answer.conflicts.length
                        ? joinBullets(answer.conflicts.slice(0, 2))
                        : "No major conflict flagged."}
                    </strong>
                  </div>
                  {answer.uncertainty.length ? (
                    <div>
                      <span className="ask-arkeos-label-sans">Uncertainty</span>
                      <strong>{joinBullets(answer.uncertainty.slice(0, 2))}</strong>
                    </div>
                  ) : null}
                </div>
              </div>
            </details>
          ) : null}

          <details className="ask-arkeos-details">
            <summary>Evidence &amp; sources</summary>
            <div className="ask-arkeos-details-body">
              {contextPacket?.current_context?.length ? (
                <div className="ask-arkeos-evidence">
                  {contextPacket.current_context.slice(0, 6).map((item) => (
                    <div
                      key={`${item.label}-${item.value}`}
                      className={`ask-arkeos-evidence-row ask-arkeos-evidence-row--${item.tone || "neutral"}`}
                    >
                      <span>{humanizeTitleCase(item.label)}</span>
                      <strong>{humanizeMachineText(String(item.value))}</strong>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="ask-arkeos-context-grid" style={{ marginTop: contextPacket?.current_context?.length ? "10px" : "0" }}>
                <div>
                  <span className="ask-arkeos-label-sans">Page</span>
                  <strong>{contextPacket?.page_label || pageLabel}</strong>
                </div>
                <div>
                  <span className="ask-arkeos-label-sans">Confidence</span>
                  <strong>{confidenceLabel(contextPacket)}</strong>
                </div>
                {contextPacket?.symbol ? (
                  <div>
                    <span className="ask-arkeos-label-sans">Symbol</span>
                    <strong>{contextPacket.symbol}</strong>
                  </div>
                ) : null}
                {lookup ? (
                  <div>
                    <span className="ask-arkeos-label-sans">Stream</span>
                    <strong>{formatConnectionStatus(lookup.status)}</strong>
                  </div>
                ) : null}
              </div>
              {lookupError ? (
                <p className="ask-arkeos-note ask-arkeos-note--warn" style={{ marginTop: "8px" }}>{lookupError}</p>
              ) : null}
            </div>
          </details>

          <p className="ask-arkeos-note ask-arkeos-note--muted">
            Deterministic read from local evidence. LLM layer comes later.
          </p>
        </div>
      ) : null}
    </aside>
  );
}
