type Values = { angle?: string | null; situation?: string | null; actions?: string | null; results?: string | null; bestFor?: string | null };

export default function StoryFields({ values = {} }: { values?: Values }) {
  return (
    <>
      <p>
        <label>
          어필 방향(예: 문제 해결, 협업)
          <br />
          <input name="angle" defaultValue={values.angle ?? ""} required />
        </label>
      </p>
      {(
        [
          ["situation", "문제·배경"],
          ["actions", "내가 한 일 (비어 있으면 초안이며 자소서 추천·변환에 쓰지 않습니다)"],
          ["results", "결과"],
          ["bestFor", "잘 맞는 문항 유형(예: 갈등 해결, 실패 경험, 리더십). 자소서 추천에 참고합니다"],
        ] as const
      ).map(([name, label]) => (
        <p key={name}>
          <label>
            {label}
            <br />
            <textarea name={name} defaultValue={values[name] ?? ""} rows={5} cols={60} />
          </label>
        </p>
      ))}
    </>
  );
}
