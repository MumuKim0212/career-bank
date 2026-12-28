import { Link, Navigate, useSearchParams } from "react-router";
import { LOGIN, useMe } from "../api";
import { Loaded, Mark } from "../ui";

// Google refuses to sign in inside an app's own browser, and KakaoTalk opens links in one.
const IN_KAKAOTALK = /kakaotalk/i.test(navigator.userAgent);

export function HomePage() {
  return (
    <Loaded query={useMe()}>
      {(me) => (me ? <Navigate to={me.termsAccepted ? "/experiences" : "/accept"} replace /> : <Landing />)}
    </Loaded>
  );
}

const start = (
  <a className="button is-large" href={LOGIN}>
    Google로 시작하기
  </a>
);

function Landing() {
  const failed = useSearchParams()[0].has("login"); // set by the API's /auth/google/callback
  return (
    <main className="land">
      <section className="land-hero">
        <h1>
          자소서의 모든 문장에
          <br />
          근거를 남깁니다.
        </h1>
        <div>
          <p>
            경험을 한 번 적어 두면 문항에 맞는 답변 초안을 씁니다. 문장마다 내 기록 어디에서 왔는지 보여 주고, 기록에 없는 말은
            따로 표시합니다.
          </p>
          {failed && (
            <p className="failed" role="alert">
              로그인하지 못했습니다. 다시 시도해 주세요.
            </p>
          )}
          {IN_KAKAOTALK && (
            <p className="notice">카카오톡 안에서는 Google 로그인이 막힐 수 있습니다. 이 주소를 크롬이나 사파리에서 열어 주세요.</p>
          )}
          {start}
        </div>
      </section>

      <section className="land-diff" aria-label="예시: 내 기록과 답변을 문장마다 대조한 결과">
        <table>
          <thead>
            <tr>
              <th scope="col">내 기록</th>
              <th scope="col">
                <span className="sr-only">대조 결과</span>
              </th>
              <th scope="col">답변 초안</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                슬로우 쿼리 로그를 분석해 주문 목록 쿼리에 <mark>복합 인덱스를 추가</mark>하고
              </td>
              <td>
                <Mark kind="ok" label="근거 있음" />
              </td>
              <td>
                먼저 슬로우 쿼리 로그를 분석해 주문 목록 쿼리에 <mark>복합 인덱스를 추가</mark>했습니다.
              </td>
            </tr>
            <tr>
              <td>
                자주 조회되는 상품 정보를 <mark>Redis에 캐싱</mark>했다.
              </td>
              <td>
                <Mark kind="ok" label="근거 있음" />
              </td>
              <td>
                자주 조회되는 상품 정보는 <mark>Redis에 캐싱</mark>했습니다.
              </td>
            </tr>
            <tr>
              <td>
                p95 응답시간이 <mark>820ms에서 310ms</mark>로 줄었다.
              </td>
              <td>
                <Mark kind="ok" label="근거 있음" />
              </td>
              <td>
                그 결과 p95 응답시간이 <mark>820ms에서 310ms</mark>로 줄었습니다.
              </td>
            </tr>
            <tr className="is-missing">
              <td>
                <span>기록에 없음</span>
              </td>
              <td>
                <Mark kind="bad" label="근거 없음" />
              </td>
              <td>서버 비용도 줄었고 사용자 이탈률도 낮아졌습니다.</td>
            </tr>
            <tr>
              <td>
                배포 후 <mark>한 달간</mark> 해당 API 관련 <mark>타임아웃 알림은 발생하지 않았다.</mark>
              </td>
              <td>
                <Mark kind="ok" label="근거 있음" />
              </td>
              <td>
                배포 후 <mark>한 달 동안</mark> 이 API의 <mark>타임아웃 알림은</mark> 한 번도 <mark>발생하지 않았습니다.</mark>
              </td>
            </tr>
          </tbody>
        </table>
        <p>가상 경력으로 만든 예시입니다. 기록에 없는 문장은 지울지, 근거를 더할지, 그대로 둘지 직접 고릅니다.</p>
      </section>

      <section className="land-catch">
        <h2>
          AI가 쓴 자소서에는
          <br />
          하지 않은 일이 섞입니다.
        </h2>
        <dl>
          <div>
            <dt>바뀐 수치</dt>
            <dd>
              p95 응답시간이 820ms에서 <del>310ms</del> <ins>210ms</ins>로 줄었습니다.
            </dd>
          </div>
          <div>
            <dt>부풀린 역할</dt>
            <dd>
              <del>API 담당자로</del> <ins>팀 리더로서</ins> 성능 개선을 이끌었습니다.
            </dd>
          </div>
          <div>
            <dt>안 쓴 기술</dt>
            <dd>
              <del>CloudWatch</del> <ins>Datadog</ins> 로그를 분석해 원인을 찾았습니다.
            </dd>
          </div>
          <div>
            <dt>없던 결과</dt>
            <dd>
              응답시간이 줄었고 <ins>서버 비용도 절감했습니다.</ins>
            </dd>
          </div>
        </dl>
        <p className="land-key">
          <del>내 기록</del> <ins>지어낸 내용</ins>
        </p>
      </section>

      {/* Measured numbers: evals/verification/README.md, 서비스 경로 기준선 A. Change them together with the check. */}
      <section className="land-test">
        <div>
          <h2>검증기도 따로 시험합니다.</h2>
          <p>
            가상 경력으로 만든 73문장을 서비스와 같은 방식으로 10회 검증했습니다. 실제 사용자의 글로는 아직 시험하지 않았습니다.
          </p>
          <p>2026년 12월 23일 측정</p>
        </div>
        <dl>
          <div>
            <dt>
              지어낸 문장 37개 중 <b>35개</b>를 찾았습니다.
            </dt>
            <Cells className="cells" count={37} off={2} />
            <dd>놓친 2개는 계산을 과장한 문장과 팀의 성과를 내 성과로 쓴 문장입니다.</dd>
          </div>
          <div>
            <dt>
              사실인 문장 36개 중 <b>2개</b>를 잘못 표시했습니다.
            </dt>
            <Cells className="cells is-true" count={36} off={2} />
            <dd>10회의 중앙값입니다. 회차마다 0개에서 4개 사이였습니다.</dd>
          </div>
        </dl>
      </section>

      <section className="land-how">
        <div>
          <h2>한 번 적고, 문항마다 꺼내 씁니다.</h2>
          <ol>
            <li>
              <strong>경험을 적습니다.</strong> 이력서(PDF, DOCX, TXT)를 올리면 경험별로 나눠 드립니다. 직접 적어도 됩니다.
            </li>
            <li>
              <strong>문항을 붙여 넣습니다.</strong> 공고와 문항에 맞는 경험을 추천하고, 쓸 경험은 직접 고릅니다.
            </li>
            <li>
              <strong>초안을 대조합니다.</strong> 문장마다 근거를 확인하고 지원서에 옮깁니다.
            </li>
          </ol>
        </div>
        <div className="land-privacy">
          <h2>내 기록을 다루는 방식</h2>
          <ul>
            <li>전화번호와 이메일은 가리고 AI에 보냅니다. 이름과 주소는 가리지 않습니다.</li>
            <li>AI 처리는 직접 실행할 때만 시작됩니다.</li>
            <li>계정을 삭제하면 저장한 기록을 모두 지웁니다.</li>
          </ul>
          <Link to="/privacy">개인정보처리방침</Link>
        </div>
      </section>

      <section className="land-close">
        <h2>지난 경험 하나부터 적어 보세요.</h2>
        {start}
      </section>
    </main>
  );
}

// One cell per tested sentence. The last `off` are the ones the check got wrong.
function Cells({ className, count, off }: { className: string; count: number; off: number }) {
  return (
    <dd className={className} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < count - off ? undefined : "is-off"} />
      ))}
    </dd>
  );
}
