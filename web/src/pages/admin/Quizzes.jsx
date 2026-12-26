import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../../api/client";
import { Badge, KIND_LABELS, KIND_TONE, Empty } from "../../components/bits";
import { Skeleton } from "../../components/Skeleton";
import CollapsibleRows from "../../components/CollapsibleRows";
import { readCollapse, writeCollapse } from "../../lib/collapse";
import { useAuth } from "../../context/AuthContext";
import { useConfirm } from "../../components/ConfirmDialog";
import { subjectLabel } from "../../lib/subjectLabel";

export default function AdminQuizzes() {
  const confirm = useConfirm();
  const [quizzes, setQuizzes] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [grades, setGrades] = useState([]);
  const [filter, setFilter] = useState({ q: "", subject: "", kind: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter.subject) params.set("subject", filter.subject);
      if (filter.kind) params.set("kind", filter.kind);
      const [quizRes, subjectRes, gradeRes] = await Promise.all([
        api(`/admin/quizzes?${params.toString()}`),
        subjects.length
          ? Promise.resolve({ items: subjects })
          : api("/admin/subjects"),
        api("/admin/grades").catch(() => ({ items: [] })),
      ]);
      setGrades(gradeRes.items || []);
      setQuizzes(quizRes.items);
      setSubjects(subjectRes.items);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter.subject, filter.kind]);

  const subjectTitle = useMemo(() => {
    const map = new Map();
    subjects.forEach((subject) => map.set(subject._id, subject.title));
    return map;
  }, [subjects]);

  const [groupState, setGroupState] = useState({});
  const visible = useMemo(() => {
    const term = filter.q.trim();
    if (!term) return quizzes;
    return quizzes.filter((quiz) => quiz.title.includes(term));
  }, [quizzes, filter.q]);

  async function remove(quiz) {
    const sure = await confirm({
      title: "تحذف الكويز ده؟",
      body: `«${quiz.title}» وكل محاولات الطلبة عليه هيتشالوا، ومش هينفع نرجّعهم.`,
      confirmLabel: "أيوه، احذفه",
      danger: true,
    });
    if (!sure) return;
    try {
      await api(`/admin/quizzes/${quiz._id}`, { method: "DELETE" });
      setQuizzes((current) => current.filter((item) => item._id !== quiz._id));
      toast.success("الكويز اتشال");
    } catch (err) {
      toast.error(err.message);
    }
  }

  const { user } = useAuth();
  const savedGroups = {
    ...(readCollapse(
      `abn.collapse.${user ? user.email || user.id : "guest"}.admin.quizzes`,
    ) || {}),
    ...groupState,
  };
  const groupOpen = (key) =>
    savedGroups[key] === undefined ? true : Boolean(savedGroups[key]);
  const toggleGroup = (key) => {
    const next = { ...savedGroups, [key]: !groupOpen(key) };
    setGroupState(next);
    writeCollapse(
      `abn.collapse.${user ? user.email || user.id : "guest"}.admin.quizzes`,
      next,
    );
  };
  const groups = [];
  const seen = new Map();
  for (const quiz of visible) {
    const key = String(quiz.subject || "none");
    if (!seen.has(key)) {
      const subj = (subjects || []).find((entry) => String(entry._id) === key);
      const gradeOf = subj
        ? (grades || []).find(
            (entry) =>
              String(entry._id) ===
              String(
                subj.grade && subj.grade._id ? subj.grade._id : subj.grade,
              ),
          )
        : null;
      const g = {
        key,
        title: subj
          ? gradeOf
            ? `${gradeOf.title} — ${subj.title}`
            : subj.title
          : "بدون مادة",
        items: [],
        unpublished: 0,
      };
      seen.set(key, g);
      groups.push(g);
    }
    const g = seen.get(key);
    g.items.push(quiz);
    if (quiz.isPublished === false) g.unpublished += 1;
  }

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2>الكويزات والامتحانات</h2>
          <p className="small muted">
            كل كويز وواجب وامتحان في مكان واحد، وكل واحد ليه فيديو حل.
          </p>
        </div>
        <Link className="btn" to="/admin/quizzes/new">
          كويز جديد
        </Link>
      </div>

      <div className="filters-bar">
        <input
          value={filter.q}
          onChange={(event) =>
            setFilter((current) => ({ ...current, q: event.target.value }))
          }
          placeholder="دوّر باسم الكويز…"
          aria-label="بحث في الكويزات"
        />
        <select
          value={filter.subject}
          onChange={(event) =>
            setFilter((current) => ({
              ...current,
              subject: event.target.value,
            }))
          }
          aria-label="المادة"
        >
          <option value="">كل المواد</option>
          {subjects.map((subject) => (
            <option key={subject._id} value={subject._id}>
              {subjectLabel(subject, grades)}
            </option>
          ))}
        </select>
        <select
          value={filter.kind}
          onChange={(event) =>
            setFilter((current) => ({ ...current, kind: event.target.value }))
          }
          aria-label="النوع"
        >
          <option value="">كل الأنواع</option>
          <option value="quiz">كويز</option>
          <option value="homework">واجب</option>
          <option value="exam">امتحان</option>
        </select>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <div className="card table-card">
        {loading ? (
          <div style={{ padding: 12 }}>
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} style={{ marginBottom: 12 }}>
                <Skeleton height={16} width={`${70 - index * 6}%`} />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Empty
            title="مفيش كويزات هنا"
            body={
              filter.q || filter.subject || filter.kind
                ? "جرّب تشيل الفلتر أو تدوّر بكلمة تانية."
                : "اعمل أول كويز، واختار أسئلته من بنك الأسئلة."
            }
            action={
              <Link className="btn btn-ghost btn-sm" to="/admin/quizzes/new">
                كويز جديد
              </Link>
            }
          />
        ) : (
          <table className="lesson-table">
            <thead>
              <tr>
                <th>الكويز</th>
                <th>النوع</th>
                <th>المادة</th>
                <th>أسئلة</th>
                <th>المدة</th>
                <th />
              </tr>
            </thead>
            {groups.map((group) => (
              <CollapsibleRows
                key={group.key}
                id={group.key}
                title={group.title}
                meta={`${group.items.length} كويز`}
                badge={
                  group.unpublished ? (
                    <span className="badge badge-warn">
                      فيه {group.unpublished} مش منشور
                    </span>
                  ) : null
                }
                open={groupOpen(group.key)}
                onToggle={() => toggleGroup(group.key)}
                colSpan={6}
              >
                {group.items.map((quiz) => (
                  <tr key={quiz._id}>
                    <td className="cell-main">
                      <Link to={`/admin/quizzes/${quiz._id}`}>
                        {quiz.title}
                      </Link>
                      <div className="tiny muted">
                        {quiz.isFreeForAll ? "مفتوح للجميع · " : ""}
                        {quiz.isPublished === false ? "مش منشور" : "منشور"}
                      </div>
                    </td>
                    <td data-label="النوع">
                      <Badge tone={KIND_TONE[quiz.kind]}>
                        {KIND_LABELS[quiz.kind]}
                      </Badge>
                    </td>
                    <td className="small muted" data-label="المادة">
                      {subjectTitle.get(String(quiz.subject)) || "—"}
                    </td>
                    <td className="small muted" data-label="أسئلة">
                      {(quiz.questions || []).length}
                    </td>
                    <td className="small muted" data-label="المدة">
                      {quiz.durationMinutes
                        ? `${quiz.durationMinutes} د`
                        : "مفتوح"}
                    </td>
                    <td className="cell-actions">
                      <div
                        style={{
                          display: "flex",
                          gap: 6,
                          justifyContent: "flex-end",
                        }}
                      >
                        <Link
                          className="btn btn-ghost btn-sm"
                          to={`/admin/quizzes/${quiz._id}/results`}
                        >
                          النتايج
                        </Link>
                        <Link
                          className="btn btn-ghost btn-sm"
                          to={`/admin/quizzes/${quiz._id}`}
                        >
                          تعديل
                        </Link>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => remove(quiz)}
                        >
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </CollapsibleRows>
            ))}
          </table>
        )}
      </div>
    </div>
  );
}
