import type { ReactNode } from "react";
import { Link } from "react-router";
import { useApi } from "../api";
import { PageHead } from "../ui";

const EFFECTIVE = "2026년 12월 23일";

function Contact() {
  const email = useApi<{ email: string }>("/api/contact").data?.email;
  return email ? <a href={`mailto:${email}`}>{email}</a> : null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="legal-section">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

// The retention period is applied in backend/app/main.py (KEEP).
export function PrivacyPage() {
  return (
    <main className="legal">
      <PageHead title="개인정보처리방침">시행일 {EFFECTIVE}</PageHead>
      <Section title="수집하는 정보">
        <dl className="facts">
          <dt>자동으로 수집</dt>
          <dd>IP 주소, 접속 시각, 연 화면, 로그인 쿠키, AI 사용량(호출 수, 토큰, 처리 시간), 오류 기록</dd>
          <dt>Google 로그인에서 받음</dt>
          <dd>이메일, 이름, 프로필 사진 주소, Google 계정 식별자</dd>
          <dt>직접 입력</dt>
          <dd>이력서, 경험, 스토리, 자소서, 채용 공고와 AI 질문에 적은 답</dd>
        </dl>
        <p>주민등록번호, 건강 정보처럼 서비스에 필요 없는 민감한 정보는 넣지 마세요.</p>
      </Section>
      <Section title="이용 목적">
        <p>서비스 제공, 문제 확인, 비용 관리에만 씁니다. 운영자는 입력한 글을 AI 모델 학습에 쓰지 않습니다.</p>
      </Section>
      <Section title="보관 기간과 파기">
        <dl className="facts">
          <dt>접속 기록과 오류 기록</dt>
          <dd>90일이 지나면 자동으로 삭제합니다.</dd>
          <dt>나머지 정보</dt>
          <dd>
            계정을 삭제할 때까지 보관합니다. 계정을 삭제하면 데이터베이스에서 바로 지우며, 데이터베이스의 복구용 이력에는 잠시
            남을 수 있습니다.
          </dd>
        </dl>
      </Section>
      <Section title="운영자의 열람">
        <p>
          <b>운영자는 문제를 확인하기 위해 이력서와 자소서 본문을 볼 수 있습니다.</b>
        </p>
      </Section>
      <Section title="맡기거나 국외로 보내는 곳">
        <p>
          다른 회사에 정보를 팔거나 제공하지 않습니다. 서비스를 운영하기 위해 아래 회사에 처리를 맡기며, 정보는 서비스를 쓰는 동안
          인터넷으로 전송됩니다.
        </p>
        <dl className="facts">
          <dt>Cloudflare, Inc. (미국 등)</dt>
          <dd>접속 경유와 화면 제공. 서비스와 주고받는 모든 정보가 거쳐 갑니다.</dd>
          <dt>Neon (싱가포르)</dt>
          <dd>데이터베이스 보관. 수집한 모든 정보를 위의 보관 기간 동안 저장합니다.</dd>
          <dt>Google LLC (미국 등)</dt>
          <dd>
            로그인과 AI 처리(Gemini API). AI 기능을 쓸 때 이력서, 경험, 스토리, 문항, 공고 텍스트를 보냅니다. 전화번호와 이메일은
            가리고 보내지만 이름과 주소는 그대로 전송됩니다. AI 요청은 중계 서비스(게이트웨이)를 거칠 수 있고, 이때 중계 서비스의
            운영자도 전송한 내용을 볼 수 있습니다.
          </dd>
        </dl>
        <p>
          AI 전송은 경력 가져오기와 자소서 작성을 실행할 때만 합니다. 이 기능을 쓰지 않아도 경험을 직접 정리할 수 있습니다. 위
          회사로 보내는 것을 원하지 않으면 약관에 동의하지 않거나 계정을 삭제해 주세요.
        </p>
      </Section>
      <Section title="쿠키">
        <p>
          로그인 상태를 유지하는 쿠키만 쓰고 광고나 추적용 쿠키는 쓰지 않습니다. 브라우저 설정에서 쿠키를 막을 수 있지만, 그러면
          로그인할 수 없습니다.
        </p>
      </Section>
      <Section title="안전하게 지키는 방법">
        <p>모든 전송은 암호화하고(HTTPS), 관리 화면은 운영자 한 명의 계정으로만 열 수 있습니다.</p>
      </Section>
      <Section title="내 권리">
        <p>
          경험과 스토리는 서비스에서 직접 보고 고칠 수 있습니다. <Link to="/account">마이페이지</Link>의 &ldquo;계정과 데이터 전체
          삭제&rdquo;로 모든 정보를 지울 수 있습니다. 열람, 정정, 삭제, 처리 정지는 아래 연락처로도 요청할 수 있습니다.
        </p>
      </Section>
      <Section title="개인정보 보호책임자와 문의">
        <p>
          서비스 운영자 · <Contact />
        </p>
        <p>
          다른 기관의 도움이 필요하면 개인정보침해 신고센터(privacy.kisa.or.kr, 국번 없이 118)에 문의할 수 있습니다. 이 방침이
          바뀌면 서비스 화면에서 알립니다.
        </p>
      </Section>
    </main>
  );
}

export function TermsPage() {
  return (
    <main className="legal">
      <PageHead title="이용약관">시행일 {EFFECTIVE}</PageHead>
      <Section title="서비스">
        <p>
          career-db는 경력을 정리하고 자기소개서 초안을 만드는 도구입니다. 개인이 무료로 시험 운영하며, 기능이 바뀌거나 서비스가
          중단될 수 있습니다. 중단할 때는 데이터를 옮길 수 있도록 미리 알립니다.
        </p>
      </Section>
      <Section title="계정">
        <p>
          Google 계정으로 로그인하며 만 14세 이상만 쓸 수 있습니다. 언제든 마이페이지에서 계정과 데이터를 모두 삭제할 수 있습니다.
        </p>
      </Section>
      <Section title="내가 쓴 글">
        <p>
          입력한 글과 만들어진 답변은 이용자의 것입니다. 운영자는 서비스를 제공하고 문제를 확인하는 데에만 씁니다. 다른 사람의
          개인정보나 회사 기밀은 넣지 마세요.
        </p>
      </Section>
      <Section title="AI 처리">
        <p>
          약관에 동의하면 경력 가져오기와 자소서 작성을 쓸 때 입력한 글을 Google의 AI로 보내는 데에도 동의하는 것입니다. 보내는
          내용과 받는 곳은 <Link to="/privacy">개인정보처리방침</Link>에 있습니다.
        </p>
      </Section>
      <Section title="AI가 만든 결과">
        <p>
          AI가 만든 글에는 사실과 다른 내용이 있을 수 있고, 근거 확인 표시도 틀릴 수 있습니다. 제출하기 전에 직접 확인해야 하며,
          제출한 내용의 책임은 이용자에게 있습니다. 합격을 보장하지 않습니다.
        </p>
      </Section>
      <Section title="하지 말아야 할 일">
        <p>
          다른 사람의 계정이나 데이터에 접근하는 행위, 서비스에 무리를 주는 자동 요청, 법을 어기는 내용의 입력을 금지합니다. 이런
          일이 있으면 이용을 제한할 수 있습니다.
        </p>
      </Section>
      <Section title="개인정보와 문의">
        <p>
          개인정보는 <Link to="/privacy">개인정보처리방침</Link>에 따라 처리합니다. 문의: <Contact />
        </p>
      </Section>
    </main>
  );
}
