import Link from "next/link";
import { requireUserId } from "@/auth";
import { listExperiences, listExperienceTags } from "@/db/experiences";
import ExperienceList from "./experience-list";

export const instant = false;

export default async function ExperiencesPage() {
  const userId = await requireUserId();
  const [experiences, tags] = await Promise.all([listExperiences(userId), listExperienceTags(userId)]);
  const rows = experiences.map((e) => ({
    ...e,
    tags: tags.filter((t) => t.experienceId === e.id).map((t) => t.name),
  }));
  return (
    <main>
      <div className="v2pagehead">
        <div>
          <span className="v2kicker">YOUR CAREER LIBRARY</span>
          <h1>경험</h1>
          <p>직접 한 일과 근거를 기록하고, 지원할 때 다시 활용하세요.</p>
        </div>
        <Link className="v2primary link-button" href="/experiences/new">
          ＋ 경험 추가
        </Link>
      </div>
      <div className="library-summary">
        <div>
          <b>{rows.length}</b>
          <span>저장한 경험</span>
        </div>
        <div>
          <b>—</b>
          <span>스토리</span>
        </div>
        <div>
          <b>—</b>
          <span>확인할 수치</span>
        </div>
      </div>
      <ExperienceList rows={rows} />
    </main>
  );
}
