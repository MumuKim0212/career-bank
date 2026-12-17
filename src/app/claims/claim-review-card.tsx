"use client";

import { useState } from "react";

const choices = [
  ["correct", "맞는 수치"],
  ["exact_value", "정확한 값 입력"],
  ["narrative_only", "서사로만 사용"],
  ["unknown", "모름"],
] as const;

type Props = {
  id: string;
  title: string;
  claim: string;
  sentence: string;
  status: string | null;
  exactValue: string | null;
};

export default function ClaimReviewCard({ id, title, claim, sentence, status, exactValue }: Props) {
  const [decision, setDecision] = useState(status ?? "");

  return (
    <article className="claim-review-card">
      <header className="claim-review-head">
        <div>
          <span className="claim-review-label">검토할 경험</span>
          <h2>{title}</h2>
        </div>
        <span className="claim-review-status">{status && status !== "unconfirmed" ? "검토 내용 있음" : "확인 필요"}</span>
      </header>
      <div className="claim-review-value">
        <span>확인할 수치</span>
        <strong>{claim}</strong>
      </div>
      <blockquote>{sentence ? <>&ldquo;{sentence}&rdquo;</> : "수치가 포함된 원문 문장을 찾지 못했습니다."}</blockquote>
      <fieldset>
        <legend>이 수치를 어떻게 사용할까요?</legend>
        <div className="claim-review-choices">
          {choices.map(([value, label]) => (
            <label className="claim-review-choice" key={value}>
              <input
                type="radio"
                name={`s:${id}`}
                value={value}
                checked={decision === value}
                onChange={() => setDecision(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {decision === "exact_value" && (
        <label className="claim-review-exact">
          원문에 맞는 정확한 값
          <input name={`v:${id}`} defaultValue={exactValue ?? ""} placeholder="예: 76% 또는 1.8초 → 420ms" maxLength={100} required />
        </label>
      )}
    </article>
  );
}
