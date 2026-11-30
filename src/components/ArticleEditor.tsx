import { lazy, Suspense, useState } from 'react';
import { parseMarkdownImport } from '../lib/markdown-import';
import { estimateReadTime } from '../lib/reading-time';
const MarkdownBody = lazy(() => import('./MarkdownBody'));
import type { Article } from '../../backend/src/articles/article.types';
import type { ArticleWriteInput } from '../lib/article-form';

interface ArticleEditorProps {
  initialArticle?: Article;
  categories: string[];
  busy: boolean;
  error: string | null;
  onSave: (input: ArticleWriteInput) => Promise<void>;
  onCancel: () => void;
}

const toInitialState = (article?: Article) => ({
  slug: article?.slug.split('/').pop() ?? '',
  title: article?.title ?? '',
  excerpt: article?.excerpt ?? '',
  content: article?.content ?? '',
  category: article?.category ?? '',
  subcategory: article?.subcategory ?? '',
  tagsText: article?.tags.join(', ') ?? '',
});

const ArticleEditor = ({ initialArticle, categories, busy, error, onSave, onCancel }: ArticleEditorProps) => {
  const [form, setForm] = useState(() => toInitialState(initialArticle));
  const [preview, setPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');

  const importFile = async (file?: File) => {
    if (!file) return;
    if (form.content && !window.confirm('导入将替换当前正文和文件中提供的文章信息，是否继续？')) return;
    setImporting(true);
    setImportMessage('');
    try {
      if (!/\.(md|markdown)$/i.test(file.name)) throw new Error('请选择 .md 或 .markdown 文件');
      if (file.size > 2_000_000) throw new Error('文件不能超过 2 MB');
      const { fields, content } = parseMarkdownImport(await file.text());
      const { tags, ...textFields } = fields;
      setForm((current) => ({
        ...current,
        ...textFields,
        // Keep an existing article's URL stable when importing replacement content.
        slug: initialArticle ? current.slug : textFields.slug ?? current.slug,
        content,
        tagsText: tags ? tags.join(', ') : current.tagsText,
      }));
      setImportMessage(`已导入 ${file.name}，请核对分类、标签和 Slug 后保存。图片需要使用已上线的 URL 或站点路径。`);
    } catch (cause) {
      setImportMessage(cause instanceof Error ? cause.message : '文件读取失败');
    } finally {
      setImporting(false);
    }
  };

  const update = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || importing) return;
    if (!form.content.trim()) { setImportMessage('Markdown 正文不能为空'); return; }
    await onSave({
      slug: form.slug.trim(),
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      content: form.content,
      // 封面 URL 后台不再提供输入框（前台没有任何地方读它）：编辑老文章时沿用文件里的值，新建时是空串（空即不写）。
      coverUrl: initialArticle?.coverUrl ?? '',
      category: form.category.trim(),
      subcategory: form.subcategory.trim(),
      readTime: estimateReadTime(form.content),
      tags: form.tagsText.split(',').map((tag) => tag.trim()).filter(Boolean),
    });
  };

  const importFailed = /失败|不能|请选择/.test(importMessage);

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      <fieldset disabled={busy || importing}>
        <div className="admin-row">
          <label className="admin-field">
            <span className="admin-label">标题</span>
            <input className="admin-input" required value={form.title} onChange={(event) => update('title', event.target.value)} />
          </label>
          <label className="admin-field">
            <span className="admin-label">Slug</span>
            <input className="admin-input" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(event) => update('slug', event.target.value)} />
          </label>
          <label className="admin-field">
            <span className="admin-label">分类（栏目）</span>
            <input className="admin-input" required list="article-category-options" value={form.category} onChange={(event) => update('category', event.target.value)} placeholder="直接输入就是新栏目" />
            <datalist id="article-category-options">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>
        </div>

        <label className="admin-field">
          <span className="admin-label">摘要</span>
          <textarea className="admin-input" required value={form.excerpt} onChange={(event) => update('excerpt', event.target.value)} rows={3} style={{ minHeight: '90px' }} />
        </label>

        <label className="admin-field">
          <span className="admin-label">标签（用逗号分隔）</span>
          <input className="admin-input" value={form.tagsText} onChange={(event) => update('tagsText', event.target.value)} placeholder="React, TypeScript" />
        </label>

        <div className="admin-section-head">
          <span className="admin-section-title">Markdown 正文</span>
          <div className="admin-toolbar">
            <label className="admin-file">
              {importing ? '读取中…' : '导入 Markdown'}
              <input aria-label="选择 Markdown 文件" type="file" accept=".md,.markdown,text/markdown" disabled={busy || importing} onChange={(event) => { void importFile(event.target.files?.[0]); event.currentTarget.value = ''; }} />
            </label>
            <button type="button" className="admin-btn admin-btn--sm" onClick={() => setPreview((value) => !value)}>
              {preview ? '返回编辑' : '预览渲染'}
            </button>
          </div>
        </div>

        {importMessage && (
          <p role="status" className={`admin-note${importFailed ? ' admin-note--error' : ''}`}>{importMessage}</p>
        )}

        {preview ? (
          <div className="admin-preview">
            <Suspense fallback={<p role="status" className="admin-status">加载预览…</p>}>
              <MarkdownBody content={form.content} />
            </Suspense>
          </div>
        ) : (
          <textarea className="admin-input admin-input--code" aria-label="Markdown 正文" required value={form.content} onChange={(event) => update('content', event.target.value)} />
        )}

        {error && <p role="alert" className="admin-note admin-note--error">{error}</p>}

        <div className="admin-form-actions">
          <button type="button" className="admin-btn" onClick={onCancel} disabled={busy}>
            取消
          </button>
          <button type="submit" className="admin-btn admin-btn--primary" disabled={busy}>
            {busy ? '保存中…' : initialArticle ? '保存修改' : '保存文章'}
          </button>
        </div>
      </fieldset>
    </form>
  );
};

export default ArticleEditor;
