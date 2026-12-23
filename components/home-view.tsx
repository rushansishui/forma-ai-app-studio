"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  Clock3,
  Database,
  ExternalLink,
  Globe2,
  History,
  Layers3,
  LoaderCircle,
  MousePointer2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { TEMPLATES, type TemplateDefinition } from "@/lib/template-meta";
import type { EngineInfo, Project } from "@/lib/types";
import { cn, formatRelativeTime, statusLabel } from "@/lib/utils";
import { EngineInfoModal } from "./engine-info-modal";
import { Brand } from "./logo";
import { Modal } from "./modal";
import { ProjectThumbnail } from "./project-thumbnail";
import { PromptComposer } from "./prompt-composer";

const PROMPT_IDEAS = [
  {
    label: "快闪活动报名页",
    text: "做一个周末城市灵感活动的报名页：展示活动亮点和日程，选择票种并填写信息，报名成功后生成电子票。",
  },
  {
    label: "客户线索看板",
    text: "做一个轻量 CRM 客户线索管理工具：用看板按阶段管理客户，能新增、编辑和推进线索，并展示管道金额和成交统计。",
  },
  {
    label: "有温度的个人账本",
    text: "做一个个人月度记账应用：记录支出和收入，按类型与分类筛选流水，查看本月结余、预算进度和分类占比。",
  },
];

interface ToastState {
  text: string;
  kind: "success" | "error";
}

function scrollToComposer(focus = true) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("composer")?.scrollIntoView({
    behavior: reduce ? "auto" : "smooth",
    block: "center",
  });
  if (focus) {
    window.setTimeout(
      () => document.getElementById("prompt-input")?.focus({ preventScroll: true }),
      reduce ? 40 : 420,
    );
  }
}

function HeroStage() {
  return (
    <div className="hero-stage" aria-hidden="true">
      <div className="stage-sun" />
      <div className="stage-grid" />
      <svg className="stage-doodle" viewBox="0 0 120 90" fill="none">
        <path
          d="M5 76C31 22 63 66 93 13"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="3 8"
        />
        <path
          d="M80 12L95 10L93 25"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="stage-window">
        <div className="stage-chrome">
          <div className="chrome-dots">
            <i />
            <i />
            <i />
          </div>
          <span className="chrome-address">拾光咖啡 / 在线点单</span>
          <span className="chrome-live">
            <i />
            live
          </span>
        </div>
        <div className="stage-app">
          <div className="mock-nav">
            <span className="mock-brand">
              <i>拾</i>
              拾光咖啡
            </span>
            <span className="mock-links">菜单 · 品牌故事 · 门店</span>
            <span className="mock-bag">
              购物袋 <b>2</b>
            </span>
          </div>
          <div className="mock-hero">
            <div className="mock-copy">
              <span className="mock-kicker">SEASONAL BLEND · 01</span>
              <strong>
                慢一点，
                <br />
                喝杯好的。
              </strong>
              <p>本周限定 · 桂花拿铁与秋日烘焙</p>
              <span className="mock-cta">
                探索今日菜单 <ArrowUpRight size={11} />
              </span>
            </div>
            <div className="mock-art">
              <span className="mock-art-orbit" />
              <span className="mock-steam steam-a" />
              <span className="mock-steam steam-b" />
              <span className="mock-cup">
                <i className="mock-handle" />
              </span>
              <span className="mock-saucer" />
              <span className="mock-stamp">
                今日烘焙
                <b>FRESH</b>
              </span>
            </div>
          </div>
          <div className="mock-products">
            <div className="mock-product">
              <span className="mock-pic pic-a">☁</span>
              <span>
                <b>桂花拿铁</b>
                <small>¥ 32</small>
              </span>
            </div>
            <div className="mock-product">
              <span className="mock-pic pic-b">✿</span>
              <span>
                <b>海盐可颂</b>
                <small>¥ 22</small>
              </span>
            </div>
            <div className="mock-product">
              <span className="mock-pic pic-c">◐</span>
              <span>
                <b>山茶澳白</b>
                <small>¥ 29</small>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="stage-phone">
        <div className="phone-notch" />
        <div className="phone-head">
          <span>一隅专注</span>
          <span>•••</span>
        </div>
        <span className="phone-label">FOCUS SESSION · 03</span>
        <div className="phone-ring">
          <div>
            <b>24:18</b>
            <small>深度工作</small>
          </div>
        </div>
        <div className="phone-task">
          <i />
          完成 Forma 的产品笔记
        </div>
        <div className="phone-task phone-task-done">
          <i>✓</i>
          回复三封邮件
        </div>
      </div>

      <div className="stage-saved">
        <span className="saved-check">
          <Check size={15} strokeWidth={3} />
        </span>
        <span>
          <b>已自动保存</b>
          <small>应用数据 · 刚刚</small>
        </span>
      </div>

      <div className="stage-sticker">
        <Sparkles size={17} />
        <span>
          IDEA
          <br />
          TO APP
        </span>
      </div>
    </div>
  );
}

function TemplateCard({
  template,
  index,
  onUse,
}: {
  template: TemplateDefinition;
  index: number;
  onUse: (template: TemplateDefinition) => void;
}) {
  return (
    <article
      className={`template-card template-${template.id}`}
      style={
        {
          "--c1": template.swatches[0],
          "--c2": template.swatches[1],
          "--c3": template.swatches[2],
        } as CSSProperties
      }
    >
      <div className="template-cover">
        <span className="template-index">0{index + 1}</span>
        <span className="template-category">{template.category}</span>
        <div className="template-art">
          <span className="tpl-disc tpl-disc-a" />
          <span className="tpl-disc tpl-disc-b" />
          <span className="tpl-icon">{template.icon}</span>
          <span className="tpl-headline">{template.headline}</span>
        </div>
      </div>
      <div className="template-body">
        <div className="template-title-row">
          <h3>{template.name}</h3>
          <span className="template-arrow">
            <ArrowUpRight size={16} />
          </span>
        </div>
        <p>{template.blurb}</p>
        <button
          type="button"
          className="template-use"
          onClick={() => onUse(template)}
          aria-label={`用「${template.name}」灵感开始`}
        >
          用这个灵感
          <ArrowRight size={15} />
        </button>
      </div>
    </article>
  );
}

function ProjectCard({
  project,
  onDelete,
}: {
  project: Project;
  onDelete: (project: Project) => void;
}) {
  const hasPreview = project.status === "ready" && Boolean(project.code);
  const isPublished = project.published && project.slug;
  return (
    <article className="project-card">
      <Link
        href={`/build/${project.id}`}
        className="project-cover"
        aria-label={`打开应用 ${project.name}`}
      >
        {hasPreview ? (
          <ProjectThumbnail project={project} />
        ) : (
          <div className={`project-placeholder project-placeholder-${project.status}`}>
            <span className="placeholder-icon">{project.icon}</span>
            <span className="placeholder-state">
              {project.status === "error" ? "等待重试" : statusLabel(project.status)}
            </span>
            <span className="placeholder-lines" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        {project.published ? (
          <span className="project-live-pill">
            <Globe2 size={12} />
            已发布
          </span>
        ) : null}
        <span className="project-open-hint">
          打开工作台
          <ArrowUpRight size={15} />
        </span>
      </Link>
      <div className="project-info">
        <span className="project-icon" aria-hidden="true">
          {project.icon}
        </span>
        <div className="project-copy">
          <h3>{project.name}</h3>
          <p>
            {hasPreview ? `v${project.version}` : statusLabel(project.status)}
            <span>·</span>
            <time dateTime={project.updatedAt} suppressHydrationWarning>
              {formatRelativeTime(project.updatedAt)}
            </time>
            {project.description ? (
              <>
                <span className="project-desc-dot">·</span>
                <span className="project-description">{project.description}</span>
              </>
            ) : null}
          </p>
          {isPublished ? (
            <a
              className="project-public-link"
              href={`/p/${project.slug}`}
              target="_blank"
              rel="noreferrer"
            >
              打开公开页
              <ExternalLink size={12} />
            </a>
          ) : null}
        </div>
        <button
          type="button"
          className="project-delete"
          aria-label={`删除应用 ${project.name}`}
          onClick={() => onDelete(project)}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </article>
  );
}

export function HomeView({
  initialProjects,
  engine,
}: {
  initialProjects: Project[];
  engine: EngineInfo;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState(initialProjects);
  const [prompt, setPrompt] = useState("");
  const [creating, setCreating] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredProjects = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((project) =>
      `${project.name} ${project.description} ${project.prompt}`
        .toLowerCase()
        .includes(needle),
    );
  }, [projects, query]);

  const handleGenerate = async () => {
    if (creating) return;
    const clean = prompt.trim();
    if (clean.length < 4) {
      setToast({ text: "再多描述一点吧，至少写 4 个字。", kind: "error" });
      return;
    }
    setCreating(true);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: clean }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { project?: Project; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.project) {
        throw new Error(payload?.error?.message || "创建应用失败，请稍后重试。");
      }
      router.push(`/build/${payload.project.id}`);
    } catch (error) {
      setCreating(false);
      setToast({
        text: error instanceof Error ? error.message : "创建应用失败，请稍后重试。",
        kind: "error",
      });
    }
  };

  const useTemplate = (template: TemplateDefinition) => {
    setPrompt(template.prompt);
    setPulse(false);
    window.requestAnimationFrame(() => setPulse(true));
    window.setTimeout(() => setPulse(false), 1100);
    scrollToComposer();
  };

  const applyIdea = (text: string) => {
    setPrompt(text);
    scrollToComposer();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/projects/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message || "删除失败，请稍后重试。");
      }
      setProjects((items) => items.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      setToast({ text: "应用已删除。", kind: "success" });
    } catch (error) {
      setToast({
        text: error instanceof Error ? error.message : "删除失败，请稍后重试。",
        kind: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  const goToComposer = (event: FormEvent) => {
    event.preventDefault();
    scrollToComposer();
  };

  return (
    <div className="home">
      <header className="site-header">
        <div className="site-header-inner">
          <Brand />
          <nav className="site-nav" aria-label="主导航">
            <a href="#templates">灵感模板</a>
            {projects.length > 0 ? <a href="#projects">我的应用</a> : null}
            <a href="#how">如何工作</a>
          </nav>
          <div className="site-actions">
            <button
              type="button"
              className="engine-pill"
              onClick={() => setEngineOpen(true)}
              title={engine.hint}
            >
              <span className={cn("engine-pill-dot", engine.mode === "ai" && "is-ai")} />
              {engine.label}
            </button>
            <a href="#composer" className="header-cta" onClick={goToComposer}>
              <Plus size={16} strokeWidth={2.4} />
              新建应用
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="hero-section" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-line" />
              <span>AI PRODUCT STUDIO</span>
              <span className="eyebrow-chip">
                <i />
                无需注册
              </span>
            </div>
            <h1 id="hero-title">
              把一句想法，
              <br />
              变成<span className="headline-serif">能用</span>的应用。
            </h1>
            <p className="hero-lead">
              告诉 Forma 你想做什么。它会把想法拆成页面、交互与数据结构，直接交给你一个可以点、可以改、可以保存的原型。
            </p>

            <PromptComposer
              value={prompt}
              onChange={setPrompt}
              onSubmit={handleGenerate}
              busy={creating}
              engine={engine}
              pulse={pulse}
            />

            <div className="prompt-ideas" aria-label="灵感示例">
              <span className="prompt-ideas-label">没想好？试试</span>
              {PROMPT_IDEAS.map((idea) => (
                <button
                  key={idea.label}
                  type="button"
                  className="prompt-idea"
                  onClick={() => applyIdea(idea.text)}
                >
                  {idea.label}
                </button>
              ))}
            </div>

            {engine.mode === "demo" ? (
              <button
                type="button"
                className="engine-inline-note"
                onClick={() => setEngineOpen(true)}
              >
                <Sparkles size={14} />
                <span>当前由演示引擎驱动，内置 7 类真实可操作的应用</span>
                <ArrowUpRight size={14} />
              </button>
            ) : null}
          </div>
          <HeroStage />
        </section>

        <section className="process-wrap" aria-label="Forma 的工作方式">
          <div className="process-band">
            <div className="process-intro">
              <span className="process-kicker">HOW FORMA WORKS</span>
              <h2>
                从想法到原型，
                <br />
                中间不用换工具。
              </h2>
            </div>
            <ol className="process-list">
              <li>
                <span>01</span>
                <b>说清楚</b>
                <p>用自然语言描述用户、场景和关键流程。</p>
              </li>
              <li>
                <span>02</span>
                <b>由它搭建</b>
                <p>规划结构，写出界面、交互与持久化逻辑。</p>
              </li>
              <li>
                <span>03</span>
                <b>立刻试用</b>
                <p>在真实的预览里点一遍，数据会留下来。</p>
              </li>
              <li>
                <span>04</span>
                <b>继续打磨</b>
                <p>用对话修改，每一次变化都有版本可回退。</p>
              </li>
            </ol>
          </div>
        </section>

        <section id="templates" className="content-section templates-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">STARTING POINTS · 07</span>
              <h2>
                或者，从一个<span className="headline-serif-cn">好起点</span>出发。
              </h2>
            </div>
            <p>
              点一下就能把灵感带进输入框。每一套都不是静态样稿，你可以真的点、真的改、真的保存。
            </p>
          </div>
          <div className="template-grid">
            {TEMPLATES.map((template, index) => (
              <TemplateCard
                key={template.id}
                template={template}
                index={index}
                onUse={useTemplate}
              />
            ))}
            <article className="template-card template-cta">
              <div className="template-cta-top">
                <span className="template-cta-icon">
                  <Sparkles size={24} />
                </span>
                <span className="template-cta-label">YOUR OWN IDEA</span>
              </div>
              <div className="template-cta-body">
                <h3>
                  没找到想要的？
                  <br />
                  那就直接写下来。
                </h3>
                <p>
                  演示引擎提供现成起点；接入任意 OpenAI 兼容模型后，Forma
                  可以根据任意描述生成全新应用。
                </p>
              </div>
              <button type="button" className="template-cta-button" onClick={() => scrollToComposer()}>
                回到输入框
                <ArrowUpRight size={17} />
              </button>
            </article>
          </div>
        </section>

        {projects.length > 0 ? (
          <section id="projects" className="content-section projects-section">
            <div className="section-heading projects-heading">
              <div>
                <span className="section-kicker">YOUR STUDIO</span>
                <h2>
                  你的工作台<span className="heading-count">{projects.length}</span>
                </h2>
              </div>
              <div className="projects-tools">
                <label className="project-search">
                  <Search size={16} />
                  <span className="sr-only">搜索应用</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索应用…"
                  />
                </label>
                <a href="#composer" className="new-project-button" onClick={goToComposer}>
                  <Plus size={16} />
                  新建
                </a>
              </div>
            </div>
            {filteredProjects.length > 0 ? (
              <div className="project-grid">
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </div>
            ) : (
              <div className="project-empty">
                <Search size={22} />
                <h3>没有找到“{query}”</h3>
                <p>换一个关键词，或者清空搜索重新看看。</p>
                <button type="button" onClick={() => setQuery("")}>
                  清空搜索
                </button>
              </div>
            )}
          </section>
        ) : null}

        <section id="how" className="content-section how-section">
          <div className="how-card">
            <div className="how-intro">
              <span className="section-kicker">BUILT FOR MOMENTUM</span>
              <h2>
                不是一张会过期的效果图，
                <br />
                是一个<span className="headline-serif-cn">能继续长</span>的原型。
              </h2>
              <p>
                一个好原型，应该经得起“点一下看看”。所以 Forma
                把生成、预览、持久化和版本放在同一个工作台里。
              </p>
              <div className="how-note">
                <span className="how-note-mark">f</span>
                <span>
                  <b>Prefer making things real?</b>
                  <small>你也可以切换到真实大模型，生成任意应用。</small>
                </span>
              </div>
            </div>
            <div className="how-features">
              <div className="how-feature">
                <span className="how-feature-icon">
                  <MousePointer2 size={19} />
                </span>
                <span className="how-feature-index">01</span>
                <h3>真实交互</h3>
                <p>按钮会响应，表单会校验，流程能走完。不是只能看的截图。</p>
              </div>
              <div className="how-feature">
                <span className="how-feature-icon">
                  <Database size={19} />
                </span>
                <span className="how-feature-index">02</span>
                <h3>数据会留下</h3>
                <p>预览里的每次操作都会同步保存，刷新、分享之后依然在。</p>
              </div>
              <div className="how-feature">
                <span className="how-feature-icon">
                  <History size={19} />
                </span>
                <span className="how-feature-index">03</span>
                <h3>每一步可回退</h3>
                <p>每次生成都会留下版本，可以放心尝试，也能随时恢复。</p>
              </div>
              <div className="how-feature">
                <span className="how-feature-icon">
                  <Globe2 size={19} />
                </span>
                <span className="how-feature-index">04</span>
                <h3>一键分享</h3>
                <p>发布一个公开链接，让同事或用户直接打开并体验。</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Brand />
            <p>把想法，做成可以用的东西。</p>
          </div>
          <div className="footer-meta">
            <span className="footer-engine">
              <span className={cn("engine-pill-dot", engine.mode === "ai" && "is-ai")} />
              {engine.label}
              {engine.mode === "ai" ? ` · ${engine.model}` : " · 7 templates"}
            </span>
            <span>Forma Studio · Built for builders</span>
          </div>
        </div>
      </footer>

      <EngineInfoModal open={engineOpen} onClose={() => setEngineOpen(false)} engine={engine} />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        labelledBy="delete-project-title"
        className="confirm-modal"
      >
        <div className="modal-kicker modal-kicker-danger">
          <Trash2 size={13} />
          删除应用
        </div>
        <h2 id="delete-project-title" className="modal-title">
          要和「{deleteTarget?.name}」说再见吗？
        </h2>
        <p className="modal-copy">
          应用代码、对话记录和预览里保存的数据都会被永久删除，这个操作无法撤销。
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
          >
            先留着
          </button>
          <button
            type="button"
            className="button-danger"
            onClick={confirmDelete}
            disabled={deleting}
          >
            {deleting ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />}
            {deleting ? "正在删除…" : "确认删除"}
          </button>
        </div>
      </Modal>

      {toast ? (
        <div
          className={cn("toast", toast.kind === "error" && "toast-error")}
          role="status"
          aria-live="polite"
        >
          {toast.kind === "error" ? (
            <CircleAlert size={17} />
          ) : (
            <span className="toast-check">
              <Check size={13} strokeWidth={3} />
            </span>
          )}
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
