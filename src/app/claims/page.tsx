import Link from "next/link";
import { requireUserId } from "@/auth";
import { listClaims } from "@/db/claims";
import { saveClaimsAction } from "./actions";

export const instant = false;

const CHOICES = [
  ["correct", "맞음"],
  ["exact_value", "정확한 값"],
  ["narrative_only", "서사로만 사용"],
  ["unknown", "모름"],
] as const;

// The sentence that contains the claim, for context.
const sentenceOf = (text: string | null, claim: string) => text?.split(/\n|(?<=[.!?])\s/).find((s) => s.includes(claim)) ?? "";

export default async function ClaimsPage() {
  const rows = await listClaims(await requireUserId());
  return (
    <main>
      <h1>수치 확인</h1>
      <p>아래 수치는 AI가 쓴 문장에 있지만 원문에는 같은 표기가 없습니다. 각 수치를 어떻게 쓸지 골라 주세요. 고르지 않은 수치는 자소서 생성에 쓰지 않습니다.</p>
      {rows.length === 0 ? (
        <p>확인할 수치가 없습니다.</p>
      ) : (
        <form action={saveClaimsAction}>
          {rows.map(({ claim: c, experience: e }) => (
            <fieldset key={c.id}>
              <legend>
                <Link href={`/experiences/${e.id}`}>{e.title}</Link> · {c.claim}
              </legend>
              <p>{sentenceOf(e[c.field], c.claim)}</p>
              {CHOICES.map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name={`s:${c.id}`} value={value} defaultChecked={c.status === value} /> {label}
                </label>
              ))}{" "}
              <input name={`v:${c.id}`} defaultValue={c.exactValue ?? ""} placeholder="정확한 값" maxLength={100} />
            </fieldset>
          ))}
          <button type="submit">저장</button>
        </form>
      )}
      <Link href="/experiences">경험 목록</Link>
    </main>
  );
}
