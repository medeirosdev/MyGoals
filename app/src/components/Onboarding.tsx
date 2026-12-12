import { useReactFlow } from "@xyflow/react";
import { ArrowRight, Compass } from "lucide-react";
import { useState } from "react";
import { makeEdge, makeNode, useStore } from "../store";
import type { GoalEdge, GoalNode } from "../types";

const QUESTIONS = [
  { key: "where", label: "Onde eu quero chegar?", placeholder: "Ex.: ter liberdade para viver do que eu amo, com saúde e perto da família" },
  { key: "life", label: "O que eu gostaria de fazer da vida?", placeholder: "Ex.: criar coisas que ajudem pessoas, viajar, ensinar" },
  { key: "work", label: "Com o que eu gostaria de trabalhar?", placeholder: "Ex.: desenvolvimento de jogos, design de produto" },
] as const;

type Answers = Record<(typeof QUESTIONS)[number]["key"], string>;

export function Onboarding() {
  const [answers, setAnswers] = useState<Answers>({ where: "", life: "", work: "" });
  const [hidden, setHidden] = useState(false);
  const insertMany = useStore((s) => s.insertMany);
  const rf = useReactFlow();

  if (hidden) return null;

  const filled = Object.values(answers).some((v) => v.trim());

  const create = () => {
    const nodes: GoalNode[] = [];
    const edges: GoalEdge[] = [];
    const vision = makeNode("vision", { x: 120, y: 170 }, "long", {
      title: answers.where.trim() || "Minha visão de vida",
    });
    nodes.push(vision);
    if (answers.life.trim()) {
      const n = makeNode("goal", { x: 540, y: 60 }, "long", { title: answers.life.trim(), area: "purpose" });
      nodes.push(n);
      edges.push(makeEdge(n.id, vision.id));
    }
    if (answers.work.trim()) {
      const n = makeNode("goal", { x: 540, y: 300 }, "long", { title: answers.work.trim(), area: "career" });
      nodes.push(n);
      edges.push(makeEdge(n.id, vision.id));
    }
    insertMany(nodes, edges);
    requestAnimationFrame(() => rf.fitView({ padding: 0.35, duration: 500, maxZoom: 1.05 }));
  };

  return (
    <div className="onboard">
      <div className="onboard-card">
        <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Compass size={13} /> Comece pelo destino
        </span>
        <h1>Para onde a sua vida está indo?</h1>
        <p>
          Responda o que vier à cabeça, sem pressão. Vamos transformar isso no primeiro esboço do seu mapa, e depois
          você quebra cada parte em metas médias, pequenas e ações.
        </p>

        {QUESTIONS.map((q, i) => (
          <div className="onboard-q" key={q.key}>
            <label htmlFor={`ob-${q.key}`}>
              <span className="n">{i + 1}</span>
              {q.label}
            </label>
            <textarea
              id={`ob-${q.key}`}
              className="textarea"
              rows={2}
              placeholder={q.placeholder}
              value={answers[q.key]}
              autoFocus={i === 0}
              onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && filled) create();
              }}
            />
          </div>
        ))}

        <div className="onboard-actions">
          <button className="skip" onClick={() => setHidden(true)}>
            Começar em branco
          </button>
          <button className="btn btn-primary" disabled={!filled} onClick={create}>
            Criar meu mapa <ArrowRight />
          </button>
        </div>
      </div>
    </div>
  );
}
